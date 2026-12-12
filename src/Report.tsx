import { useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, Check, CircleCheck, CircleHelp, CircleAlert,
  Clock3, Copy, Database, Droplets, ExternalLink, FlaskConical, Info, RefreshCw,
  ShieldCheck, TriangleAlert, type LucideIcon,
} from 'lucide-react'
import type { Analysis, Authority } from '../shared/types'
import { duration, missing, money, pct, shortAddress, time, compactMoney } from './format'
import { examples } from './tokens'
import { SampleIcon } from './Artwork'

export type Detail = 'safety' | 'liquidity' | 'trades' | 'all' | 'help'
type Show = (detail: Detail) => void

export function Credit({ sample = false }: { sample?: boolean }) {
  return <a className="credit" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
    {sample && <span>Live reports · </span>}Data provided by <strong>CoinGecko</strong> <ExternalLink size={12} />
  </a>
}

function Header({ icon: Icon, title, onInfo }: { icon: LucideIcon; title: string; onInfo: () => void }) {
  return <div className="card-head flex items-center">
    <span className="card-icon grid place-items-center"><Icon size={21} strokeWidth={2.1}/></span>
    <h3>{title}</h3>
    <button type="button" className="icon-button ml-auto" aria-label={'About ' + title} title="See details and sources" onClick={onInfo}>
      <Info size={17}/>
    </button>
  </div>
}

function AuthorityRow({ label, value, yes, no }: { label: string; value: Authority; yes: string; no: string }) {
  const Icon = value === 'yes' ? CircleAlert : value === 'no' ? CircleCheck : CircleHelp
  return <div className="safety-row">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4>{label}</h4>
      <span className={'badge ' + (value === 'yes' ? 'amber' : value === 'no' ? 'green' : 'neutral')}>
        <Icon size={14} strokeWidth={2.2} />
        {value === 'yes' ? 'Enabled' : value === 'no' ? 'Disabled' : missing}
      </span>
    </div>
    <p>{value === 'yes' ? yes : value === 'no' ? no : 'CoinGecko has not confirmed this permission.'}</p>
  </div>
}

function SafetyCard({ safety, show }: { safety: Analysis['safety']; show: Show }) {
  const share = safety.top10Pct
  return <section className="panel safety">
    <Header icon={ShieldCheck} title="Token safety" onInfo={() => show('safety')} />
    <AuthorityRow label="Mint authority" value={safety.mintAuthority}
      yes="The issuer can create more tokens, which may dilute existing holdings."
      no="The issuer can’t create more tokens with this permission." />
    <AuthorityRow label="Freeze authority" value={safety.freezeAuthority}
      yes="The issuer can block transfers from individual token accounts."
      no="The issuer can’t freeze transfers with this permission." />
    <div className="safety-row">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2">Top 10 holders <span className="beta">Beta</span></h4>
        <strong className={share === null ? 'missing' : 'share'}>{pct(share)}</strong>
      </div>
      <p>{share === null ? 'Holder data is incomplete for this token.' :
        'Share of all tokens held by the 10 largest addresses, including exchanges.'}</p>
    </div>
  </section>
}

function Ring({ value, removed }: { value: number; removed: boolean }) {
  const gap = value > 1.5 && value < 98.5 ? 0.88 : 0
  const rest = 100 - value
  return <div className="pool-ring" role="img" aria-label={pct(value) + ' in the largest pool. ' + pct(rest) + ' in all other measured pools.'}>
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <g fill="none" strokeWidth="14" transform="rotate(-90 60 60)">
        <circle cx="60" cy="60" r="51" pathLength="100" stroke={removed ? '#e5ebf6' : '#3766fa'}
          strokeDasharray={`${value - gap} ${100 - value + gap}`} />
        <circle cx="60" cy="60" r="51" pathLength="100" stroke={removed ? '#3766fa' : '#adc7ff'}
          strokeDasharray={`${rest - gap} ${100 - rest + gap}`} strokeDashoffset={-value} />
      </g>
    </svg>
    <div className="ring-text"><strong>{pct(removed ? rest : value)}</strong><span>{removed ? 'Remaining' : 'Largest pool'}</span></div>
  </div>
}

function LiquidityCard({ liquidity: l, show }: { liquidity: Analysis['liquidity']; show: Show }) {
  const [removed, setRemoved] = useState(false)
  const known = l.poolCount - l.missingCount
  const share = l.largestPct
  return <section className="panel liquidity">
    <Header icon={Droplets} title="Liquidity stress test" onInfo={() => show('liquidity')} />
    <div className="liquidity-stats">
      {share !== null ? <Ring value={share} removed={removed}/> : <div className="no-chart">{missing}</div>}
      <div className="amounts">
        <div><span>Total liquidity</span><strong title={money(l.totalUsd)}>{compactMoney(l.totalUsd)}</strong></div>
        <div><span><i className={removed ? 'dot gray' : 'dot blue'}/>Largest pool</span><b title={money(l.largestUsd)}>{compactMoney(l.largestUsd)}</b></div>
        <div><span><i className={removed ? 'dot blue' : 'dot pale'}/>Other pools</span><b title={money(l.remainingUsd)}>{compactMoney(l.remainingUsd)}</b></div>
      </div>
    </div>
    <div className="scenario">
      <button className="switch-row" type="button" role="switch" aria-checked={removed}
        disabled={share === null} onClick={() => setRemoved(!removed)}>
        <span>Remove largest pool</span><span className="switch-knob" aria-hidden="true"/>
      </button>
      <p aria-live="polite">{share === null ? 'No positive reserve total is available for this test.' : removed ?
        <><b>{money(l.remainingUsd)}</b> would remain, or <b>{pct(100 - share)}</b> of measured liquidity.</> :
        <>If the largest pool disappeared, <b>{money(l.remainingUsd)}</b> would remain across the other pools.</>}</p>
    </div>
    <p className="fine">{l.poolCount ? <>{known} of {l.poolCount} pools measured. </> : 'No pool data. '}Public reserve estimates only, not a slippage quote.</p>
  </section>
}

function PressureBar({ value }: { value: number }) {
  const split = 320 * value / 100
  const gap = split > 4 && split < 316 ? 1.6 : 0
  return <svg className="pressure-bar" viewBox="0 0 320 14" preserveAspectRatio="none" role="img"
    aria-label={'Buy volume ' + pct(value) + ', sell volume ' + pct(100 - value)}>
    <rect x="0" width={split - gap} height="14" rx="4" fill="#16b78c"/>
    <rect x={split + gap} width={320 - split - gap} height="14" rx="4" fill="#fa737b"/>
  </svg>
}

function TradeCard({ trades: t, show }: { trades: Analysis['trades']; show: Show }) {
  const buy = t.buyPct
  const isPool = t.coverage === 'pool'
  const scope = isPool ? 'Largest pool only' : t.coverage === 'token' ? 'Across pools' : 'Unavailable'
  return <section className="panel trades">
    <Header icon={Activity} title="Buy / sell pressure" onInfo={() => show('trades')} />
    <div className="trade-head">
      <div className="buy"><h4><ArrowUpRight size={17}/> Buys</h4>
        {buy !== null && <strong>{pct(buy)}</strong>}<span>{money(t.buyUsd)}</span></div>
      <div className="sell"><h4><ArrowDownRight size={17}/> Sells</h4>
        {buy !== null && <strong>{pct(100 - buy)}</strong>}<span>{money(t.sellUsd)}</span></div>
    </div>
    {buy !== null ? <PressureBar value={buy} /> : <div className="no-volume">{missing}</div>}
    <div className="sample-line">
      <span>{t.count} {t.count === 1 ? 'trade' : 'trades'}{t.count > 0 && <> · {duration(t.from, t.to)}</>}</span>
      <span className={isPool ? 'limit' : ''}>{scope}</span>
    </div>
    <div className="trade-story">
      <h4>{buy === null ? 'No volume to compare' : buy === 50 ? 'Balanced volume' :
        buy > 50 ? 'More buying than selling' : 'More selling than buying'}</h4>
      <p>{buy === null ? t.count === 0 && t.coverage !== 'unavailable' ?
        'No usable trades were found in this sample.' : 'There is not enough data to measure buying or selling pressure.' :
        <>{buy < 50 ? 'Sells' : 'Buys'} made up <b>{pct(buy < 50 ? 100 - buy : buy)}</b> of the sampled dollar volume. This doesn’t predict the next price move.</>}</p>
    </div>
    {t.outlier && <p className="outlier"><TriangleAlert size={15}/>One trade represents {pct(t.largestPct)} of the volume and may skew this split.</p>}
  </section>
}

function MintAddress({ mint }: { mint: string }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(mint)
      setCopied('done')
    } catch {
      setCopied('failed')
    }
    setTimeout(() => setCopied('idle'), 3200)
  }
  return <button className="address" type="button" aria-label="Copy token address" title={mint} onClick={copy}>
    {copied === 'done' ? <><Check size={14}/> Copied</> :
      copied === 'failed' ? <span className="select-text break-all">{mint}</span> : <>{shortAddress(mint)} <Copy size={13}/></>}
  </button>
}

export function Report({ data, show, refresh }: { data: Analysis; show: Show; refresh: () => void }) {
  const sample = data.mode === 'sample'
  const token = examples.find(item => item.mint === data.mint)
  const name = data.name || token?.symbol || data.symbol || 'Unknown token'
  return <div className="report" aria-label="Token report">
    <div className="report-head">
      <div className="token-group">
        {sample ? <SampleIcon/> : token ? <img src={import.meta.env.BASE_URL + token.image.replace(/^\//, '')} width={46} height={46} alt=""/> :
          <span className="letter">{name.slice(0, 1).toUpperCase()}</span>}
        <div className="min-w-0">
          <div className="token-title flex items-center flex-wrap gap-x-2 gap-y-1">
            <h2 dir="auto">{name}</h2>
            {data.symbol && data.symbol !== name && <span className="ticker" dir="auto">{data.symbol}</span>}
            {sample && <span className="badge sample-badge" title="Illustrative figures, not live data"><FlaskConical size={13}/> Sample data</span>}
          </div>
          <div className="report-sub">{sample ? 'Fictional token for preview only' : <><MintAddress mint={data.mint}/> · {data.mode === 'demo' ? 'Demo API' : 'Pro API'}</>}</div>
        </div>
      </div>
      <div className="report-actions">
        <span title={time(data.fetchedAt)}><Clock3 size={14}/> {sample ? 'Sample created' : 'Updated'} {data.fetchedAt.slice(11, 19)} UTC</span>
        {!sample && <button className="icon-button refresh" type="button" aria-label="Refresh report" title="Refresh report (60-second cache)" onClick={refresh}><RefreshCw size={15}/></button>}
        <button className="outline-button" type="button" onClick={() => show('all')}><Database size={15}/> View data</button>
      </div>
    </div>
    {data.warnings.length > 0 && <div className="warning" role="status"><TriangleAlert size={17}/><p>{data.warnings.join(' ')}</p></div>}
    <div className="cards">
      <SafetyCard safety={data.safety} show={show}/>
      <LiquidityCard liquidity={data.liquidity} show={show}/>
      <TradeCard trades={data.trades} show={show}/>
    </div>
    <div className="report-foot"><Credit sample={sample}/><span>{sample ? 'Simulated figures' : time(data.fetchedAt)} · For information only. Not investment advice.</span></div>
  </div>
}
