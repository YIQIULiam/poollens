export type Authority = 'yes' | 'no' | null
export type Coverage = 'token' | 'pool' | 'unavailable'

export interface Analysis {
  mint: string
  name: string | null
  symbol: string | null
  fetchedAt: string
  mode: 'pro' | 'demo' | 'sample'
  safety: {
    mintAuthority: Authority
    freezeAuthority: Authority
    top10Pct: number | null
    holdersUpdatedAt: string | null
  }
  liquidity: {
    poolCount: number
    missingCount: number
    totalUsd: number | null
    largestUsd: number | null
    largestAddress: string | null
    largestPct: number | null
    remainingUsd: number | null
  }
  trades: {
    coverage: Coverage
    poolAddress: string | null
    count: number
    skipped: number
    buyUsd: number | null
    sellUsd: number | null
    buyPct: number | null
    from: string | null
    to: string | null
    largestPct: number | null
    outlier: boolean
  }
  warnings: string[]
}
