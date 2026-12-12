import { isValidMint } from './address.ts'
import type { Analysis, Authority, Coverage } from './types.ts'

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

function nonnegative(value: unknown): number | null {
  if (typeof value === 'string' && /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)) {
    value = Number(value)
  }
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function isoTime(value: unknown): string | null {
  // Reject timezone-free dates so results do not depend on the host's timezone.
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    return null
  }
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return null
  const day = value.slice(0, 10)
  if (!new Date(day).toISOString().startsWith(day)) return null
  return new Date(time).toISOString()
}

function authority(value: unknown): Authority {
  return value === 'yes' || value === 'no' ? value : null
}

export function analyzeSafety(info: unknown): Analysis['safety'] {
  const attributes = record(record(record(info).data).attributes)
  const holders = record(attributes.holders)
  const top10 = nonnegative(record(holders.distribution_percentage).top_10)
  return {
    mintAuthority: authority(attributes.mint_authority),
    freezeAuthority: authority(attributes.freeze_authority),
    top10Pct: top10 !== null && top10 <= 100 ? top10 : null,
    holdersUpdatedAt: isoTime(holders.last_updated),
  }
}

export function analyzeLiquidity(pools: unknown): Analysis['liquidity'] {
  const data = record(pools).data
  const reserves = new Map<string | number, { address: string | null; usd: number | null }>()
  if (Array.isArray(data)) {
    for (const [index, item] of data.entries()) {
      const pool = record(item)
      const attributes = record(pool.attributes)
      const id = typeof pool.id === 'string' && pool.id ? pool.id : null
      const candidate = id?.replace(/^solana_/, '')
      let address: string | null = null
      if (typeof attributes.address === 'string' && isValidMint(attributes.address)) {
        address = attributes.address
      } else if (candidate && isValidMint(candidate)) {
        address = candidate
      }
      // Prefer the first known reserve when a pool appears on adjacent pages.
      const key = address ?? id ?? index
      if (reserves.get(key)?.usd != null) continue
      reserves.set(key, { address, usd: nonnegative(attributes.reserve_in_usd) })
    }
  }

  let largestAddress: string | null = null
  let largestUsd: number | null = null
  let remaining = 0
  let missingCount = 0
  for (const { address, usd } of reserves.values()) {
    if (usd === null) {
      missingCount++
    } else if (largestUsd === null || usd > largestUsd) {
      remaining += largestUsd ?? 0
      largestUsd = usd
      largestAddress = address
    } else {
      remaining += usd
    }
  }
  // Sum the other pools directly: subtracting a dominant pool can lose small balances.
  const totalUsd = largestUsd === null ? null : nonnegative(largestUsd + remaining)
  return {
    poolCount: reserves.size,
    missingCount,
    totalUsd,
    largestUsd,
    largestAddress,
    largestPct: totalUsd && largestUsd !== null ? (largestUsd / totalUsd) * 100 : null,
    remainingUsd: largestUsd === null ? null : nonnegative(remaining),
  }
}

export function analyzeTrades(
  raw: unknown,
  mint: string,
  coverage: Coverage,
  poolAddress: string | null,
): Analysis['trades'] {
  const data = record(raw).data
  const available = coverage !== 'unavailable' && Array.isArray(data)
  const trades = available ? data : []
  let buys = 0
  let sells = 0
  let count = 0
  let largest = 0
  let from: string | null = null
  let to: string | null = null
  let missingTime = false

  for (const item of trades) {
    const attributes = record(record(item).attributes)
    const source = attributes.from_token_address
    const destination = attributes.to_token_address
    const amount = nonnegative(attributes.volume_in_usd)
    if (amount === null || typeof source !== 'string' || !source ||
        typeof destination !== 'string' || !destination || source === destination) continue

    // Pool-relative kind may describe the opposite side of the requested token.
    if (destination === mint) buys += amount
    else if (source === mint) sells += amount
    else continue

    count++
    largest = Math.max(largest, amount)
    const time = isoTime(attributes.block_timestamp)
    if (time === null) {
      missingTime = true
    } else {
      if (from === null || time < from) from = time
      if (to === null || time > to) to = time
    }
  }

  const hasAmounts = available && (trades.length === 0 || count > 0)
  const volume = buys + sells
  const hasVolume = volume > 0 && Number.isFinite(volume)
  const largestPct = hasVolume ? (largest / volume) * 100 : null
  return {
    coverage: available ? coverage : 'unavailable',
    poolAddress: coverage === 'pool' ? poolAddress : null,
    count,
    skipped: trades.length - count,
    buyUsd: hasAmounts ? nonnegative(buys) : null,
    sellUsd: hasAmounts ? nonnegative(sells) : null,
    buyPct: hasVolume ? (buys / volume) * 100 : null,
    from: missingTime ? null : from,
    to: missingTime ? null : to,
    largestPct,
    outlier: largestPct !== null && largestPct >= 25,
  }
}
