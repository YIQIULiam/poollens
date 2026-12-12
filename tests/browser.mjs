// Offline Chrome smoke tests. The upstream is intercepted in the Vite process,
// so these exercise the real HTTP handler without a live key or external calls.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { examples } from '../src/tokens.ts'

const scratch = resolve('.local')
await mkdir(scratch, { recursive: true })
process.env.TEMP = process.env.TMP = process.env.TMPDIR = scratch
const { chromium } = await import('playwright-core')
const { preview, createServer } = await import('vite')
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const original = globalThis.fetch
const errors = []
const calls = []
const mainPool = '11111111111111111111111111111111'
const quotes = 'So11111111111111111111111111111111111111112'
const [usdc, bonk, jup, wif] = examples.map(item => item.mint)

globalThis.fetch = async (input, options) => {
  const target = new URL(input instanceof Request ? input.url : input)
  if (target.hostname === '127.0.0.1') return original(input, options)
  assert.ok(['api.coingecko.com', 'pro-api.coingecko.com'].includes(target.hostname))
  calls.push(target.pathname)
  const mint = target.pathname.split('/').at(-2)
  if (mint === jup) return new Response('private error body', { status: 429 })
  if (mint === wif) await new Promise(done => setTimeout(done, 400))
  if (target.pathname.endsWith('/info')) {
    return Response.json({ data: { attributes: {
      name: mint === usdc ? 'Test Dollar' : 'Test Token', symbol: 'FIXTURE',
      mint_authority: 'yes', freeze_authority: null,
      holders: { distribution_percentage: { top_10: 41.18 } },
    } } })
  }
  if (target.pathname.endsWith('/pools')) {
    return Response.json({ data: [{ attributes: { address: mainPool, reserve_in_usd: '54321000.40' } }] })
  }
  const token = mint === mainPool ? usdc : mint
  return Response.json({ data: token === bonk ? [] : [{ attributes: {
    from_token_address: token, to_token_address: quotes, volume_in_usd: '157.15',
    block_timestamp: '2026-01-01T10:00:00Z',
  } }] })
}

async function run(mode) {
  // Only throwaway markers are used. Never read a developer's real credentials.
  process.env.COINGECKO_DEMO_API_KEY = mode === 'none' ? '' : 'offline-browser-fixture'
  process.env.COINGECKO_PRO_API_KEY = mode === 'pro' ? 'offline-pro-fixture' : ''
  calls.length = 0
  const server = mode === 'none'
    ? await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
    : await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
  if (mode === 'none') await server.listen()
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  page.setDefaultTimeout(6500)
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1' || url.protocol === 'data:') return route.continue()
    errors.push('Unexpected browser request to ' + url.hostname)
    return route.abort()
  })
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const visible = async text => page.getByText(text, { exact: true }).first().waitFor()
  async function checkSize(width, label) {
    await page.setViewportSize({ width, height: 840 })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    assert.equal(overflow, false, 'Overflow at ' + width)
    if ([390, 1366].includes(width)) {
      await page.screenshot({ path: resolve(scratch, label + '-' + width + '.png'), fullPage: true })
    }
  }
  try {
    const origin = server.resolvedUrls.local[0]
    await page.goto(origin)
    await visible('Sample data')
    const status = await page.request.get(origin + 'api/analyze?status=1')
    assert.deepEqual(await status.json(), { mode })
    assert.equal(calls.length, 0)
    if (mode === 'none') {
      const denied = await page.request.get(origin + '.env.example')
      assert.ok([403, 404].includes(denied.status()))
      for (const width of [320, 390, 560, 640, 768, 980, 1366]) await checkSize(width, 'sample')
      const hidden = await page.request.get(origin + '.local/sample-390.png')
      assert.ok([403, 404].includes(hidden.status()))
      assert.equal(await page.locator('.examples img').evaluateAll(imgs => imgs.every(i => i.naturalWidth > 0)), true)
      await click('How it works')
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await page.getByRole('switch').click()
      await visible('Remaining')
      await visible('25%')
      await click('View data')
      await visible('Largest share (%)')
      await click('Close')
      await page.getByRole('textbox').fill('not_a_mint')
      await click('Analyze')
      await page.getByRole('alert').getByText(/valid Solana/).waitFor()
      for (const token of examples) {
        await click(token.symbol)
        await page.getByText(/Live checks are off/).waitFor()
        assert.equal(await page.locator('.panel').count(), 0)
      }
      await click('View sample report')
      await visible('Sample data')
      assert.equal(calls.length, 0)
    } else {
      await click('USDC')
      await visible('Test Dollar')
      await visible('Enabled')
      await visible('Insufficient data')
      await visible('100%')
      await visible(mode === 'demo' ? 'Largest pool only' : 'Across pools')
      assert.ok(calls.includes('/api/v3/onchain/networks/solana/' +
        (mode === 'demo' ? 'pools/' + mainPool : 'tokens/' + usdc) + '/trades'))
      await page.getByText(/may skew/).waitFor()
      await click('Refresh report')
      await visible('Test Dollar')
      assert.equal(calls.length, 3)
      await click('About Buy / sell pressure')
      await visible('Trades measured')
      await click('Close')
      for (const width of [1366, 320, 390]) await checkSize(width, mode)
      const content = await page.content()
      assert.doesNotMatch(content, /offline-browser-fixture|offline-pro-fixture|Orbit Token|Sample data/)
      await click('JUP')
      await page.getByText(/rate limiting/).waitFor()
      assert.equal(await page.locator('.panel').count(), 0)
      if (mode === 'pro') {
        await click('WIF')
        await click('BONK')
        await visible('No volume to compare')
        await page.waitForTimeout(550)
        await visible('No volume to compare')
        assert.ok(calls.some(path => path.includes(wif)))
      }
    }
    console.log('PASS ' + mode + ' · browser, layout and API')
  } finally {
    await page.close()
    await server.close()
  }
}

try {
  for (const mode of ['none', 'demo', 'pro']) await run(mode)
  assert.deepEqual(errors, [])
} finally {
  globalThis.fetch = original
  await browser.close()
}
