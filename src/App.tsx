import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CircleAlert, CircleHelp, Clipboard, FlaskConical, LoaderCircle, Search, X } from 'lucide-react'
import { isValidMint } from '../shared/address'
import type { Analysis } from '../shared/types'
import { SolanaMark, Waves } from './Artwork'
import { Credit, Report, type Detail } from './Report'
import { sampleReport } from './sample'
import { examples } from './tokens'
import Details from './Details'

const invalid = 'Enter a valid Solana token address. Check for missing characters or extra spaces.'
const noKey = 'Live checks are off. Add a CoinGecko API key on the server and restart, or view the sample report.'
const base = import.meta.env.BASE_URL

export default function App() {
  const [address, setAddress] = useState('')
  const [data, setData] = useState<Analysis | null>(() => sampleReport())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<Detail | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController | null>(null)
  const report = useRef<HTMLDivElement>(null)
  useEffect(() => () => pending.current?.abort(), [])

  function cancel() {
    pending.current?.abort()
    pending.current = null
    setLoading(false)
  }

  async function analyze(text: string) {
    const mint = text.trim()
    cancel()
    setAddress(mint)
    setData(null)
    setError('')
    if (!isValidMint(mint)) {
      setError(invalid)
      input.current?.focus()
      return
    }
    const controller = new AbortController()
    pending.current = controller
    const timeout = setTimeout(() => controller.abort('timeout'), 22_000)
    setLoading(true)
    try {
      const response = await fetch(base + 'api/analyze?mint=' + encodeURIComponent(mint), {
        signal: controller.signal, cache: 'no-store',
      })
      const contentType = response.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        if (pending.current === controller) {
          setError(response.status === 404 ? noKey : 'Could not reach the analysis service. Check your connection and try again.')
        }
        return
      }
      const body = await response.json()
      if (pending.current !== controller) return
      if (!response.ok) {
        setError(body.code === 'NO_KEY' ? noKey : body.error || 'This report is unavailable. Please try again.')
      } else if (body.mint === mint && ['pro', 'demo'].includes(body.mode) && body.trades && body.liquidity && body.safety) {
        setData(body)
        if (window.innerWidth < 760) {
          requestAnimationFrame(() => report.current?.scrollIntoView({ block: 'start' }))
        }
      } else {
        setError('The server returned an incomplete report. Please try again later.')
      }
    } catch {
      if (pending.current === controller) setError(controller.signal.aborted ?
        'This check took too long. Please try again.' : 'Could not reach the analysis service. Check your connection and try again.')
    } finally {
      clearTimeout(timeout)
      if (pending.current === controller) {
        pending.current = null
        setLoading(false)
      }
    }
  }

  function edit(text: string) {
    cancel()
    setError('')
    setAddress(text)
  }

  function showSample() {
    edit('')
    setData(sampleReport())
  }

  async function paste() {
    try {
      edit((await navigator.clipboard.readText()).trim())
    } catch {
      setError('Clipboard access is unavailable. Paste the address directly into the search box.')
    }
    input.current?.focus()
  }

  return <>
    <header className="navbar">
      <div className="wrap flex items-center justify-between h-full">
        <a href={base} className="logo flex items-center gap-2" aria-label="PoolLens home">
          <img src={base + 'lens.svg'} width="35" height="35" alt=""/>PoolLens
        </a>
        <nav className="flex items-center" aria-label="About">
          <button className="help" onClick={() => setDetail('help')}><CircleHelp size={17}/> How it works</button>
          <span className="network"><SolanaMark/>Solana</span>
        </nav>
      </div>
    </header>
    <main>
      <div className="hero">
        <Waves/>
        <div className="relative z-10">
          <h1>Solana token <span>health check</span></h1>
          <p className="tagline">Understand token risks, liquidity and trading activity. No wallet needed.</p>
          <form onSubmit={event => { event.preventDefault(); void analyze(address) }} className="lookup">
            <div className={'search-box' + (error === invalid ? ' invalid' : '')}>
              <Search className="search-icon" size={21} aria-hidden="true"/>
              <input aria-label="Solana token address" aria-invalid={error === invalid}
                aria-describedby={error ? 'search-error' : undefined} autoCorrect="off"
                autoCapitalize="off" spellCheck={false} autoComplete="off" ref={input}
                placeholder="Paste a Solana token address" value={address}
                onChange={event => edit(event.target.value)}/>
              {address ? <button type="button" className="icon-button clear" aria-label="Clear address" onClick={() => { edit(''); input.current?.focus() }}>
                <X size={18}/></button> :
                <button type="button" className="paste" aria-label="Paste from clipboard" onClick={paste}>
                  <Clipboard size={16}/><span>Paste</span>
                </button>}
              <button type="submit" disabled={loading} className="analyze">
                {loading ? <><LoaderCircle size={18} className="animate-spin"/>Checking</> : <>Analyze <ArrowRight size={18}/></>}
              </button>
            </div>
            <div className="examples flex items-center justify-center">
              <span>Try an example</span>
              {examples.map(token => <button type="button" key={token.mint} onClick={() => analyze(token.mint)}
                title={'Analyze ' + token.symbol} aria-pressed={address === token.mint}>
                <img src={base + token.image.replace(/^\//, '')} width={18} height={18} alt=""/>{token.symbol}
              </button>)}
            </div>
            {error && <div id="search-error" role="alert" className="search-error"><CircleAlert size={17}/>{error}</div>}
          </form>
        </div>
      </div>
      <div className="wrap report-wrap" ref={report} aria-busy={loading}>
        {loading ? <div className="empty-state" role="status"><LoaderCircle size={29} className="animate-spin"/>
          <h2>Checking this token</h2><p>Getting Solana pool and trade data from CoinGecko…</p>
          <button className="outline-button" onClick={cancel}>Cancel</button></div> :
          data ? <Report key={data.mint + data.fetchedAt} data={data} show={setDetail} refresh={() => analyze(data.mint)}/> :
            <div className="empty-state"><Search size={27}/><h2>No report to show</h2>
              <p>Check the address or explore a fictional token.</p>
              <button className="outline-button" onClick={showSample}><FlaskConical size={15}/>View sample report</button>
            </div>}
      </div>
    </main>
    <footer><div className="wrap">
      <div className="foot-brand"><img src={base + 'lens.svg'} alt="" width="20" height="20" />PoolLens</div>
      <div className="footer-copy"><Credit sample={data?.mode === 'sample'}/>
        {data && <span>{data.mode === 'sample' ? 'Preview' : 'Updated'} · {data.fetchedAt.slice(0, 19).replace('T', ' ')} UTC</span>}
      </div>
    </div></footer>
    {detail && <Details section={detail} data={data} close={() => setDetail(null)}/>}
  </>
}
