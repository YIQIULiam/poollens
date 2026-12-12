import { useEffect, useRef } from 'react'
import { ExternalLink, X } from 'lucide-react'
import type { Analysis } from '../shared/types'
import type { Detail } from './Report'
import { missing, time } from './format'

const titles = {
  help: 'How PoolLens works', all: 'Report data', safety: 'Token safety',
  liquidity: 'Liquidity stress test', trades: 'Buy / sell pressure',
}

function Facts({ items }: { items: [string, string | null | number][] }) {
  return <dl>{items.map(([name, value]) =>
    <div className="fact" key={name}><dt>{name}</dt><dd>{value ?? missing}</dd></div>)}</dl>
}

function Reference({ endpoint, title }: { endpoint: string; title: string }) {
  return <a target="_blank" rel="noreferrer" className="source-link"
    href={'https://docs.coingecko.com/reference/' + endpoint}>
    CoinGecko · {title} <ExternalLink size={13} />
  </a>
}

function SourceData({ data: d, section }: { data: Analysis; section: Detail }) {
  const { safety: s, liquidity: l, trades: t } = d
  const sample = d.mode === 'sample'
  return <>
    {sample ? <p className="notice">These figures are simulated for a fictional token. The references below describe the sources used for live reports.</p> :
      <p className="break-all">Solana mint · {d.mint}</p>}
    <p>{sample ? 'Sample generated ' : 'Retrieved '}{time(d.fetchedAt)}. All amounts are in USD.</p>
    {(section === 'all' || section === 'safety') && <section>
      <h3>Token safety</h3>
      <p>Mint authority allows new tokens to be issued. Freeze authority lets an issuer stop transfers from an account. Disabled permissions alone do not prove a token is safe.</p>
      <Facts items={[
        ['Mint authority', s.mintAuthority], ['Freeze authority', s.freezeAuthority],
        ['Top 10 share (%)', s.top10Pct], ['Holders updated', time(s.holdersUpdatedAt)],
      ]}/>
      <p>Beta: coverage can lag. The largest addresses may include exchanges, liquidity pools or treasuries. They do not necessarily represent 10 people.</p>
      <Reference endpoint="token-info-contract-address" title="Token info" />
    </section>}
    {(section === 'all' || section === 'liquidity') && <section>
      <h3>Liquidity stress test</h3>
      <p>A pool holds assets people can exchange. We add the reported dollar values from the first page of top pools (up to 20), then recalculate without the largest measured pool.</p>
      <Facts items={[
        ['Pools returned', l.poolCount], ['Pools without USD values', l.missingCount],
        ['Known reserves ($)', l.totalUsd], ['Largest pool ($)', l.largestUsd],
        ['Largest share (%)', l.largestPct], ['Remaining ($)', l.remainingUsd],
        ['Largest pool address', sample ? 'Simulated pool' : l.largestAddress],
      ]}/>
      <p>More liquidity in one pool means more dependence on that pool. This hypothetical test cannot predict your execution price, fees or slippage.</p>
      <Reference endpoint="top-pools-contract-address" title="Top pools by token" />
    </section>}
    {(section === 'all' || section === 'trades') && <section>
      <h3>Buy / sell pressure</h3>
      <p>Buys receive this token. Sells give it up. We compare their dollar values in up to 300 recent swaps from the past day. This is a sample, not a full day of volume.</p>
      <Facts items={[
        ['Coverage', t.coverage === 'pool' ? 'Largest pool only' : t.coverage === 'token' ? 'Across pools' : null],
        ...(t.poolAddress ? [['Sample pool', t.poolAddress] as [string, string]] : []),
        ['Trades measured', t.count], ['Excluded trades', t.skipped],
        ['First trade', time(t.from)], ['Last trade', time(t.to)],
        ['Buy volume ($)', t.buyUsd], ['Sell volume ($)', t.sellUsd],
        ['Buys (%)', t.buyPct], ['Sells (%)', t.buyPct === null ? null : 100 - t.buyPct],
        ['Largest trade (%)', t.largestPct],
      ]}/>
      <p>One trade worth at least 25% of the sample triggers a warning. Trades with missing amounts or unclear direction are excluded.</p>
      {d.mode === 'demo' ? <Reference endpoint="pool-trades-contract-address" title="Pool trades" /> :
        <Reference endpoint="token-trades-contract-address" title="Token trades" />}
    </section>}
  </>
}

export default function Details({ section, data, close }: {
  section: Detail; data: Analysis | null; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={close}
    onClick={event => { if (event.target === dialog.current) close() }}>
    <div className="dialog-inner">
      <div className="dialog-head"><h2 id="dialog-title">{titles[section]}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={close}><X size={20}/></button>
      </div>
      <div className="dialog-content">
        {section === 'help' ? <>
          <h3>1. Paste a Solana token address</h3>
          <p>Use a token’s mint address, not its ticker or your account address. You can also pick a token below the search box. No wallet connection is needed.</p>
          <h3>2. Read the three checks</h3>
          <p>See who can issue or freeze tokens, test what happens if the largest pool disappears, and compare recent buys with sells. Open “View data” to inspect the numbers and sources.</p>
          <h3>3. Check the coverage</h3>
          <p>Live reports use CoinGecko’s Solana data. Pro covers trades across pools. Demo covers the largest measured pool only. Results can be cached for 60 seconds.</p>
          <p>“Insufficient data” means we can’t draw a conclusion. A token can still be risky even when both permissions are disabled.</p>
          <h3>About the sample</h3>
          <p>Orbit Token is fictional. Sample figures show how to read a report and are never used to fill gaps in a real query.</p>
        </> : data && <SourceData data={data} section={section}/>}
      </div>
    </div>
  </dialog>
}
