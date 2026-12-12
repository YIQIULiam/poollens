import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isValidMint } from '../shared/address.ts'
import { examples } from '../src/tokens.ts'
import { sampleReport } from '../src/sample.ts'
import { duration, money, compactMoney, pct, missing, time } from '../src/format.ts'

test('shortcuts are four distinct, valid 32-byte Solana addresses', () => {
  assert.deepEqual(examples.map(item => item.symbol), ['USDC', 'BONK', 'JUP', 'WIF'])
  assert.equal(new Set(examples.map(item => item.mint)).size, 4)
  for (const item of examples) assert.ok(isValidMint(item.mint), item.symbol)
})

test('only the fictional preview uses the sample marker and no real mint', () => {
  const result = sampleReport(Date.UTC(2026, 11, 12, 6))
  assert.equal(result.mode, 'sample')
  assert.equal(result.mint, '')
  assert.equal(result.liquidity.largestPct, 75)
  assert.equal(result.liquidity.remainingUsd, 620000)
  assert.equal(result.trades.count, 120)
  assert.equal(duration(result.trades.from, result.trades.to), '1h 59m')
  assert.equal(result.trades.outlier, false)
  assert.equal(pct(result.trades.buyPct), '62.6%')
})

test('small, extreme and absent values do not silently become zero or 100%', () => {
  assert.equal(money(null), missing)
  assert.equal(money(0), '$0')
  assert.equal(money(0.000001), '<$0.01')
  assert.equal(compactMoney(198468000.12), '$198.47M')
  assert.equal(pct(null), missing)
  assert.equal(pct(0), '0%')
  assert.equal(pct(0.00001), '<0.1%')
  assert.equal(pct(99.99), '>99.9%')
  assert.equal(pct(100), '100%')
  assert.equal(time(null), missing)
  assert.equal(duration(null, null), missing)
  assert.equal(duration('2026-01-01T23:59:19Z', '2026-01-02T00:00:01Z'), '42s')
})
