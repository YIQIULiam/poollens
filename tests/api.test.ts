import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onRequestGet } from '../functions/api/analyze.ts'
import type { Analysis } from '../shared/types.ts'

const sol = 'So11111111111111111111111111111111111111112'
const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const pool = '11111111111111111111111111111111'
const demo = { COINGECKO_DEMO_API_KEY: 'demo-test-value' }
const pro = { COINGECKO_PRO_API_KEY: 'pro-test-value' }

function request(query: string, env: Parameters<typeof onRequestGet>[0]['env']) {
  return onRequestGet({ request: new Request('https://example.test/api/analyze?' + query), env })
}

function mockResponse(path: string, mint: string) {
  if (path.endsWith('/info')) {
    return Response.json({
      data: { attributes: { address: mint, name: 'Test token', symbol: 'TEST', mint_authority: 'no' } },
    })
  }
  if (path.endsWith('/pools')) {
    return Response.json({
      data: [
        { attributes: { address: usdc, reserve_in_usd: '20' } },
        { attributes: { address: pool, reserve_in_usd: '80' } },
      ],
    })
  }
  return Response.json({
    data: [{ attributes: { from_token_address: pool, to_token_address: mint, volume_in_usd: '5' } }],
  })
}

test('status only discloses mode, and invalid or unconfigured requests never reach CoinGecko', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network request'))
  assert.deepEqual(await (await request('status=1', {})).json(), { mode: 'none' })
  assert.deepEqual(await (await request('status=1', demo)).json(), { mode: 'demo' })
  assert.deepEqual(await (await request('status=1', { ...demo, ...pro })).json(), { mode: 'pro' })
  const missing = await request('mint=' + sol, { COINGECKO_PRO_API_KEY: '   ' })
  assert.equal(missing.status, 503)
  assert.equal((await missing.json()).code, 'NO_KEY')
  const invalid = await request('mint=../../anything', pro)
  assert.equal(invalid.status, 400)
  assert.equal((await invalid.json()).code, 'INVALID_MINT')
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('Pro uses token trades, Demo uses the largest reserve pool, and their 60s caches are separate', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const calls: { url: URL; headers: Headers }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({ url: new URL(url), headers: new Headers(init.headers) })
    return mockResponse(url, sol)
  })

  const query = 'mint=' + sol
  const res = await request(query, { ...demo, ...pro })
  assert.equal(res.status, 200)
  const result: Analysis = await res.json()
  assert.equal(result.mode, 'pro')
  assert.equal(result.symbol, 'TEST')
  assert.equal(result.safety.mintAuthority, 'no')
  assert.equal(result.liquidity.totalUsd, 100)
  assert.equal(result.trades.coverage, 'token')
  assert.equal(result.trades.poolAddress, null)
  assert.equal(result.trades.buyUsd, 5)
  assert.ok(!JSON.stringify(result).includes('test-value'))
  assert.deepEqual(result.warnings, [])
  assert.equal(calls.length, 3)
  for (const [i, { url, headers }] of calls.entries()) {
    assert.equal(url.origin, 'https://pro-api.coingecko.com')
    assert.equal(url.pathname, '/api/v3/onchain/networks/solana/tokens/' + sol + '/' + ['info', 'pools', 'trades'][i])
    assert.equal(url.search, '')
    assert.equal(headers.get('x-cg-pro-api-key'), pro.COINGECKO_PRO_API_KEY)
    assert.equal(headers.get('x-cg-demo-api-key'), null)
  }

  now += 59_999
  assert.deepEqual(await (await request(query, pro)).json(), result)
  assert.equal(calls.length, 3)
  const singlePool: Analysis = await (await request(query, demo)).json()
  assert.equal(singlePool.trades.coverage, 'pool')
  assert.equal(singlePool.trades.poolAddress, pool)
  assert.equal(calls.length, 6)
  for (const { url, headers } of calls.slice(3)) {
    assert.equal(url.origin, 'https://api.coingecko.com')
    assert.equal(headers.get('x-cg-demo-api-key'), demo.COINGECKO_DEMO_API_KEY)
    assert.equal(headers.get('x-cg-pro-api-key'), null)
  }
  assert.equal(calls[5].url.pathname, '/api/v3/onchain/networks/solana/pools/' + pool + '/trades')
  now += 1
  await request(query, pro)
  assert.equal(calls.length, 9)
  assert.equal((await request(query, {})).status, 503)
})

test('failed requests are retried and upstream error bodies stay private', async (t) => {
  let status = 429
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('private error details', { status }))
  for (const [upstream, expected, code] of [
    [429, 429, 'RATE_LIMITED'],
    [401, 502, 'KEY_REJECTED'],
    [404, 404, 'NOT_FOUND'],
    [504, 504, 'TIMEOUT'],
    [500, 502, 'UPSTREAM_ERROR'],
  ] as const) {
    status = upstream
    const response = await request('mint=' + usdc, pro)
    assert.equal(response.status, expected)
    const data = await response.json()
    assert.equal(data.code, code)
    assert.doesNotMatch(data.error, /private error details/)
  }
  assert.equal(fetchMock.mock.callCount(), 15)
})

test('partial Demo results do not invent trades or suppress a later recovery', async (t) => {
  let broken = true
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.endsWith('/pools') && broken) return Response.json({ data: {} })
    return mockResponse(url, usdc)
  })
  const query = 'mint=' + usdc
  const partial: Analysis = await (await request(query, demo)).json()
  assert.equal(partial.safety.mintAuthority, 'no')
  assert.equal(partial.liquidity.totalUsd, null)
  assert.equal(partial.trades.coverage, 'unavailable')
  assert.equal(partial.trades.buyUsd, null)
  assert.ok(partial.warnings.some((msg) => msg.includes('Pool data')))
  assert.equal(fetchMock.mock.callCount(), 2)
  broken = false
  const full: Analysis = await (await request(query, demo)).json()
  assert.equal(full.trades.count, 1)
  assert.equal(fetchMock.mock.callCount(), 5)
})

test('valid metadata with no matching pool is still a useful result', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.endsWith('/info') ? mockResponse(url, pool) : Response.json({ data: [] }),
  )
  const result: Analysis = await (await request('mint=' + pool, demo)).json()
  assert.equal(fetchMock.mock.callCount(), 2)
  assert.equal(result.liquidity.poolCount, 0)
  assert.equal(result.trades.coverage, 'unavailable')
  assert.ok(result.warnings.length > 0)
})
