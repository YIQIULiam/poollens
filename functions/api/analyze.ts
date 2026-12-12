import { isValidMint } from '../../shared/address.ts'
import { analyzeLiquidity, analyzeSafety, analyzeTrades } from '../../shared/engine.ts'
import type { Analysis, Coverage } from '../../shared/types.ts'

interface Environment {
  COINGECKO_PRO_API_KEY?: string
  COINGECKO_DEMO_API_KEY?: string
}

interface PagesContext {
  request: Request
  env: Environment
  waitUntil?: (work: Promise<unknown>) => void
}

interface Connection {
  mode: 'pro' | 'demo'
  origin: string
  header: string
  key: string
}

type Payload = { data: { attributes: Record<string, unknown> } } | { data: unknown[] }
type Result = { ok: true; value: Payload } | { ok: false; status: number }

// Keep only completed, public analysis objects in this worker isolate.
const cache = new Map<string, { expiresAt: number; value: Analysis }>()
const ttlMs = 60_000
const cacheLimit = 256
const timeoutMs = 8_000

function connection(env: Environment): Connection | null {
  const pro = env.COINGECKO_PRO_API_KEY?.trim()
  if (pro) {
    return { mode: 'pro', origin: 'https://pro-api.coingecko.com', header: 'x-cg-pro-api-key', key: pro }
  }
  const demo = env.COINGECKO_DEMO_API_KEY?.trim()
  if (demo) {
    return { mode: 'demo', origin: 'https://api.coingecko.com', header: 'x-cg-demo-api-key', key: demo }
  }
  return null
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function fetchSection(config: Connection, path: string): Promise<Result> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`${config.origin}/api/v3/onchain/networks/solana/${path}`, {
      headers: { Accept: 'application/json', [config.header]: config.key },
      redirect: 'error',
      signal: controller.signal,
    })
    if (!response.ok) {
      return { ok: false, status: response.status }
    }
    const payload: unknown = await response.json()
    if (!isObject(payload)) return { ok: false, status: 502 }
    const data = payload.data
    if (path.endsWith('/info')) {
      if (!isObject(data) || !isObject(data.attributes)) return { ok: false, status: 502 }
    } else if (!Array.isArray(data)) {
      return { ok: false, status: 502 }
    }
    return { ok: true, value: payload as Payload }
  } catch {
    return { ok: false, status: controller.signal.aborted ? 504 : 502 }
  } finally {
    clearTimeout(timer)
  }
}

function upstreamError(statuses: number[]): Response {
  if (statuses.includes(429)) {
    return json({ code: 'RATE_LIMITED', error: 'CoinGecko is rate limiting requests. Try again in a minute.' }, 429)
  }
  if (statuses.includes(401) || statuses.includes(403)) {
    return json({ code: 'KEY_REJECTED', error: 'Check the server’s CoinGecko API key and plan access.' }, 502)
  }
  if (statuses.includes(504)) {
    return json({ code: 'TIMEOUT', error: 'CoinGecko took too long to respond. Try again.' }, 504)
  }
  if (statuses.every((status) => status === 404)) {
    return json({ code: 'NOT_FOUND', error: 'No CoinGecko data found. Check the Solana mint address.' }, 404)
  }
  return json({ code: 'UPSTREAM_ERROR', error: 'Unable to load CoinGecko data. Try again shortly.' }, 502)
}

function sectionWarning(section: string, status: number): string {
  if (status === 504) return `${section} timed out. Try again shortly.`
  if (status === 429) return `${section} hit the CoinGecko rate limit. Try again in a minute.`
  if (status === 401 || status === 403) return `${section} is unavailable with the configured CoinGecko key.`
  return `${section} is currently unavailable from CoinGecko.`
}

function displayText(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() || null : null
}

export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const params = new URL(request.url).searchParams
  const config = connection(env)
  if (params.get('status') === '1') return json({ mode: config?.mode ?? 'none' })
  const mint = params.get('mint')?.trim() ?? ''
  if (!isValidMint(mint)) {
    return json({ code: 'INVALID_MINT', error: 'Enter a valid Solana token mint address.' }, 400)
  }
  if (!config) {
    return json({ code: 'NO_KEY', error: 'Configure a CoinGecko Demo or Pro API key on the server.' }, 503)
  }

  const cacheKey = `${config.mode}:${mint}`
  const cached = cache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return json(cached.value)
  cache.delete(cacheKey)

  const token = `tokens/${mint}`
  const [info, pools, tokenTrades] = await Promise.all([
    fetchSection(config, `${token}/info`),
    fetchSection(config, `${token}/pools`),
    config.mode === 'pro' ? fetchSection(config, `${token}/trades`) : null,
  ])
  const liquidity = analyzeLiquidity(pools.ok ? pools.value : null)
  const pool = config.mode === 'demo' ? liquidity.largestAddress : null
  let trades = tokenTrades
  if (pool && isValidMint(pool)) {
    trades = await fetchSection(config, `pools/${pool}/trades`)
  }
  const sections = [info, pools, trades]
  const noData = sections.every((result) =>
    !result?.ok || (Array.isArray(result.value.data) && result.value.data.length === 0),
  )
  if (noData) {
    return upstreamError(sections.flatMap((result) => result && !result.ok ? [result.status] : []))
  }

  const warnings: string[] = []
  if (!info.ok) warnings.push(sectionWarning('Token metadata', info.status))
  if (!pools.ok) warnings.push(sectionWarning('Pool data', pools.status))
  else if (!liquidity.poolCount) warnings.push('CoinGecko returned no pools for this mint.')
  else if (liquidity.missingCount) warnings.push('Some pools have no USD reserve data. Liquidity totals are partial.')

  let coverage: Coverage = 'unavailable'
  if (!trades) warnings.push('No usable largest pool was available for a trade sample.')
  else if (!trades.ok) warnings.push(sectionWarning('Recent trades', trades.status))
  else coverage = config.mode === 'pro' ? 'token' : 'pool'

  const activity = analyzeTrades(trades?.ok ? trades.value : null, mint, coverage, pool)
  if (trades?.ok && !activity.count) warnings.push('No usable recent trades were returned for this mint.')
  const attributes = info.ok && !Array.isArray(info.value.data) ? info.value.data.attributes : null
  const analysis: Analysis = {
    mint,
    mode: config.mode,
    name: displayText(attributes?.name),
    symbol: displayText(attributes?.symbol),
    fetchedAt: new Date().toISOString(),
    safety: analyzeSafety(info.ok ? info.value : null),
    liquidity,
    trades: activity,
    warnings,
  }

  if (info.ok && pools.ok && trades?.ok) {
    if (cache.size >= cacheLimit) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(cacheKey, { expiresAt: Date.now() + ttlMs, value: analysis })
  }
  return json(analysis)
}
