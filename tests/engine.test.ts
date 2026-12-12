import assert from 'node:assert/strict'
import test from 'node:test'

import { isValidMint } from '../shared/address.ts'
import { analyzeLiquidity, analyzeSafety, analyzeTrades } from '../shared/engine.ts'

const mint = 'So11111111111111111111111111111111111111112'
const other = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const poolA = '1'.repeat(32)
const poolB = '1'.repeat(31) + '2'
const timestamp = '2026-12-10T06:00:00Z'

function info(attributes: Record<string, unknown>) {
  return { data: { attributes } }
}

function pool(address: string, reserve: unknown) {
  return { id: 'solana_' + address, attributes: { address, reserve_in_usd: reserve } }
}

function trade(from: string, to: string, usd: unknown, at: unknown = timestamp) {
  return {
    attributes: {
      from_token_address: from,
      to_token_address: to,
      volume_in_usd: usd,
      block_timestamp: at,
    },
  }
}

test('Base58 counts leading zero bytes and accepts 32-byte addresses', () => {
  for (const address of [mint, other, poolA, poolB]) assert.equal(isValidMint(address), true)
})

test('Base58 rejects the wrong decoded size, forbidden letters, whitespace and Unicode', () => {
  for (const address of [
    '', '1'.repeat(31), '1'.repeat(33), '2'.repeat(32), 'z'.repeat(44),
    'z'.repeat(45), mint + ' ', '\n' + mint, ' ' + poolB, '🚀'.repeat(20),
  ]) {
    assert.equal(isValidMint(address), false, address)
  }
  for (const char of '0OIl+/_') assert.equal(isValidMint(poolA.slice(1) + char), false)
})

test('safety reads Solana authority flags and Beta holder percentages independently', () => {
  const raw = info({
    mint_authority: 'yes',
    freeze_authority: 'no',
    holders: { distribution_percentage: { top_10: '32.9547' }, last_updated: timestamp },
  })
  assert.deepEqual(analyzeSafety(raw), {
    mintAuthority: 'yes',
    freezeAuthority: 'no',
    top10Pct: 32.9547,
    holdersUpdatedAt: '2026-12-10T06:00:00.000Z',
  })
})

test('missing or ambiguous authority data never implies revoked authority', () => {
  const unknown = { mintAuthority: null, freezeAuthority: null, top10Pct: null, holdersUpdatedAt: null }
  for (const raw of [null, {}, { data: [] }, info({ mint_authority: false, freeze_authority: 'unknown' })]) {
    assert.deepEqual(analyzeSafety(raw), unknown)
  }
  assert.equal(analyzeSafety(info({ freeze_authority: 'yes' })).mintAuthority, null)
  assert.equal(analyzeSafety(info({ mint_authority: 'no' })).freezeAuthority, null)
})

test('holder percentages include 0 and 100, but reject invalid numbers and invalid dates', () => {
  for (const top_10 of [0, '0', '100', 100, 100.01, '-1', '', ' ', '0x10', null, true, Infinity]) {
    const holders = { distribution_percentage: { top_10 }, last_updated: '2026-02-29T00:00:00Z' }
    const summary = analyzeSafety(info({ holders }))
    const valid = [0, '0', '100', 100].includes(top_10 as number | string)
    assert.equal(summary.top10Pct, valid ? Number(top_10) : null)
    assert.equal(summary.holdersUpdatedAt, null)
  }
})

test('liquidity chooses by USD reserve, deduplicates pages and counts missing reserves', () => {
  const data = [
    pool(poolA, null), pool(poolB, '25'), pool(poolA, '75.00'),
    pool(poolB, '25'), pool(other, undefined),
  ]
  assert.deepEqual(analyzeLiquidity({ data }), {
    poolCount: 3, missingCount: 1, totalUsd: 100, largestUsd: 75,
    largestAddress: poolA, largestPct: 75, remainingUsd: 25,
  })
})

test('a solitary pool is 100% concentrated; pool ID supplies its missing address', () => {
  const raw = { data: [{ id: 'solana_' + poolB, attributes: { reserve_in_usd: '9.125' } }] }
  assert.deepEqual(analyzeLiquidity(raw), {
    poolCount: 1, missingCount: 0, totalUsd: 9.125, largestUsd: 9.125,
    largestAddress: poolB, largestPct: 100, remainingUsd: 0,
  })
})

test('remaining liquidity retains small reserves even under extreme dominance', () => {
  const data = [pool(poolA, '0.01'), pool(poolB, '1e18'), pool(mint, '0.02')]
  const result = analyzeLiquidity({ data })
  assert.equal(result.largestAddress, poolB)
  assert.equal(result.remainingUsd, 0.03)
  assert.equal(result.largestPct, 100)
})

test('absent reserves are unknown, explicit zero is known, and invalid pool addresses are never used', () => {
  for (const raw of [undefined, { data: [] }, { data: [pool(poolA, -1), pool(poolB, 'NaN')] }]) {
    const result = analyzeLiquidity(raw)
    assert.equal(result.poolCount, result.missingCount)
    assert.equal(result.totalUsd, null)
    assert.equal(result.largestUsd, null)
    assert.equal(result.remainingUsd, null)
    assert.equal(result.largestPct, null)
    assert.equal(result.largestAddress, null)
  }
  assert.deepEqual(analyzeLiquidity({ data: [pool('bad', '0')] }), {
    poolCount: 1, missingCount: 0, totalUsd: 0, largestUsd: 0,
    largestAddress: null, largestPct: null, remainingUsd: 0,
  })
})

test('trade direction is relative to the mint, with chronological UTC bounds across pools', () => {
  const buy = trade(other, mint, '75', '2026-12-10T14:01:00+08:00')
  const sell = trade(mint, other, '25')
  const data = [
    { attributes: { ...buy.attributes, kind: 'sell' } },
    { attributes: { ...sell.attributes, kind: 'buy' } },
  ]
  assert.deepEqual(analyzeTrades({ data }, mint, 'token', null), {
    coverage: 'token', poolAddress: null, count: 2, skipped: 0,
    buyUsd: 75, sellUsd: 25, buyPct: 75,
    from: '2026-12-10T06:00:00.000Z', to: '2026-12-10T06:01:00.000Z',
    largestPct: 75, outlier: true,
  })
})

test('pool-only fallback records its scope and flags the exact 25% boundary', () => {
  const data = Array.from({ length: 4 }, () => trade(mint, other, '2.5'))
  const result = analyzeTrades({ data }, mint, 'pool', poolA)
  assert.equal(result.coverage, 'pool')
  assert.equal(result.poolAddress, poolA)
  assert.equal(result.sellUsd, 10)
  assert.equal(result.buyPct, 0)
  assert.equal(result.largestPct, 25)
  assert.equal(result.outlier, true)
  const below = analyzeTrades({ data: [...data, trade(other, mint, 2.5)] }, mint, 'token', null)
  assert.equal(below.largestPct, 20)
  assert.equal(below.outlier, false)
})

test('a single large trade drives the outlier flag even in a long sample', () => {
  const data = Array.from({ length: 100 }, () => trade(other, mint, 1))
  data.push(trade(mint, other, '900'))
  const stats = analyzeTrades({ data }, mint, 'token', null)
  assert.equal(stats.count, 101)
  assert.equal(stats.largestPct, 90)
  assert.equal(stats.buyPct, 10)
  assert.equal(stats.outlier, true)
})

test('unmatched, ambiguous, incomplete and malformed trades cannot bias volume or dates', () => {
  const invalid = [
    null, {}, trade(mint, mint, 10), trade(other, poolA, 12), trade(mint, '', 100),
    trade(mint.toLowerCase(), other, 300),
    { attributes: { kind: 'buy', to_token_address: mint, volume_in_usd: '100' } },
    ...[null, NaN, Infinity, false, '', '1e500', '42foo', -1].map(usd => trade(other, mint, usd)),
  ]
  const result = analyzeTrades({ data: [...invalid, trade(other, mint, '9.5')] }, mint, 'token', null)
  assert.equal(result.skipped, invalid.length)
  assert.equal(result.count, 1)
  assert.equal(result.buyUsd, 9.5)
  assert.equal(result.sellUsd, 0)
  assert.equal(result.buyPct, 100)
  assert.equal(result.from, result.to)
  const malformed = analyzeTrades({ data: invalid }, mint, 'token', null)
  assert.equal(malformed.buyUsd, null)
  assert.equal(malformed.sellUsd, null)
})

test('empty, zero-volume, and unavailable trade samples stay distinct', () => {
  const empty = analyzeTrades({ data: [] }, mint, 'token', null)
  assert.deepEqual(empty, {
    coverage: 'token', poolAddress: null, count: 0, skipped: 0, buyUsd: 0, sellUsd: 0,
    buyPct: null, from: null, to: null, largestPct: null, outlier: false,
  })
  const zero = analyzeTrades({ data: [trade(mint, other, 0)] }, mint, 'token', null)
  assert.equal(zero.count, 1)
  assert.equal(zero.sellUsd, 0)
  assert.equal(zero.buyPct, null)
  assert.equal(zero.largestPct, null)
  assert.equal(zero.outlier, false)
  for (const absent of [analyzeTrades(null, mint, 'token', null), analyzeTrades({ data: [] }, mint, 'unavailable', null)]) {
    assert.equal(absent.coverage, 'unavailable')
    assert.equal(absent.buyUsd, null)
    assert.equal(absent.sellUsd, null)
  }
})

test('an unknown timestamp leaves the sample span unknown but retains measured USD amounts', () => {
  const data = [trade(other, mint, 5), trade(mint, other, 15, '2026-12-10T06:02:00')]
  const result = analyzeTrades({ data }, mint, 'token', null)
  assert.equal(result.from, null)
  assert.equal(result.to, null)
  assert.equal(result.buyPct, 25)
})
