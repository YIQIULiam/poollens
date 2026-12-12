import { analyzeLiquidity, analyzeSafety, analyzeTrades } from '../shared/engine.ts'
import type { Analysis } from '../shared/types.ts'

// Local-only illustration. Neither symbol nor input is a live token lookup.
// The fixture runs through the same calculation path as a live report.
export function sampleReport(now = Date.now()): Analysis {
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString()
  const parts = [1_860_000, 340_000, 122_000, 79_000, 45_000, 34_000]
  const trades = Array.from({ length: 120 }, (_, index) => {
    const buy = index % 5 < 3
    return {
      attributes: {
        from_token_address: buy ? 'example-quote' : 'example-token',
        to_token_address: buy ? 'example-token' : 'example-quote',
        volume_in_usd: (buy ? 1070 : 960) + (index % 3 - 1) * 100,
        block_timestamp: at(index),
      },
    }
  })
  return {
    mint: '', name: 'Orbit Token', symbol: 'ORBT', mode: 'sample', fetchedAt: at(0),
    warnings: [],
    safety: analyzeSafety({ data: { attributes: {
      mint_authority: 'no', freeze_authority: 'no',
      holders: { distribution_percentage: { top_10: '38.6' }, last_updated: at(10) },
    } } }),
    liquidity: analyzeLiquidity({ data: parts.map(reserve_in_usd => ({ attributes: { reserve_in_usd } })) }),
    trades: analyzeTrades({ data: trades }, 'example-token', 'token', null),
  }
}
