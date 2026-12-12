# PoolLens

[![CI](https://github.com/YIQIULiam/poollens/actions/workflows/ci.yml/badge.svg)](https://github.com/YIQIULiam/poollens/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-2563eb)](https://yiqiuliam.github.io/poollens/)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate.svg)](LICENSE)

English | [简体中文](README.zh-CN.md)

PoolLens gives crypto newcomers a read-only Solana token health check and lets them see how much liquidity would remain if the largest trading pool disappeared.

**Live Demo** — [https://yiqiuliam.github.io/poollens/](https://yiqiuliam.github.io/poollens/) *(static interactive preview of the Orbit Token sample and liquidity stress test; run locally or deploy to Cloudflare Pages with a CoinGecko key for live token lookups)*.

[Run locally](#run-locally) · [How CoinGecko API is used](#coingecko-api-usage) · [How Solana is used](#solana-integration) · [Tests and build](#tests-and-build)

## Try the stress test

Open the **Orbit Token** sample and switch on **Remove largest pool**. Six pools hold $2,480,000 in this fictional example. One holds $1,860,000. Without it, the other five hold just **$620,000, or 25%**. Select **View data** to check the numbers behind the chart.

All three screenshots use the labeled sample. You can repeat this walkthrough without an API key or wallet.

![Desktop sample with token permissions, liquidity across six pools and recent buy and sell volume](docs/desktop.png)

<p align="center">
  <a href="docs/stress-test.png"><img src="docs/stress-test.png" alt="Stress test switched on. The remaining five pools hold 25% of measured liquidity." width="460"></a>
  <a href="docs/mobile.png"><img src="docs/mobile.png" alt="The same three report cards stacked on a phone screen" width="100"></a>
</p>

## Run locally

Use Node.js 22.18 or newer and npm. The app uses React, TypeScript, Vite and Tailwind CSS. A Cloudflare Pages Function handles live requests.

```sh
git clone https://github.com/YIQIULiam/poollens.git
cd poollens
npm ci --ignore-scripts
npm run dev
```

Open the local URL printed by Vite, usually [http://127.0.0.1:5173](http://127.0.0.1:5173). The first report is always the sample. The USDC, BONK, JUP and WIF shortcuts request real reports, as does pasting a mint address. Without a key, those requests show an explicit error. Sample values never fill gaps in live reports.

### Enable live reports

Stop the dev server. See [`.env.example`](.env.example) for the two server-side variable names. Leave the template blank and set one variable in a dedicated terminal. Never use a `VITE_` prefix for a secret.

| Variable | Access | Trade coverage shown in the report |
| --- | --- | --- |
| `COINGECKO_DEMO_API_KEY` | Demo | Largest pool only |
| `COINGECKO_PRO_API_KEY` | Analyst or Pro | Across pools |

In PowerShell 7.1+ use a masked prompt. For Analyst or Pro, replace the variable name in both places.

```powershell
$env:COINGECKO_DEMO_API_KEY = Read-Host 'CoinGecko Demo key' -MaskInput
try {
    npm.cmd run dev
} finally {
    Remove-Item Env:COINGECKO_DEMO_API_KEY -ErrorAction SilentlyContinue
}
```

In Bash, use a subshell so the variable expires when the server stops.

```bash
(
  read -rs -p 'CoinGecko Demo key: ' COINGECKO_DEMO_API_KEY
  echo
  export COINGECKO_DEMO_API_KEY
  npm run dev
)
```

Click **USDC** and check the coverage label and UTC refresh time. `GET /api/analyze?status=1` reports the configured mode (`none`, `demo` or `pro`). Only a live token query tests the key and plan permissions.

## CoinGecko API Usage

[Data provided by CoinGecko](https://www.coingecko.com/en/api). The browser calls `GET /api/analyze?mint={mint}`. The [Pages Function](functions/api/analyze.ts) keeps the key server-side and sends it in the appropriate CoinGecko request header.

All paths below are GET requests relative to `https://api.coingecko.com/api/v3` for Demo or `https://pro-api.coingecko.com/api/v3` for Analyst and Pro.

| Endpoint | What it supplies |
| --- | --- |
| [`/onchain/networks/solana/tokens/{mint}/info`](https://docs.coingecko.com/reference/token-info-contract-address) | Token name, symbol, mint and freeze permissions, top-ten holder share and holder update time. |
| [`/onchain/networks/solana/tokens/{mint}/pools`](https://docs.coingecko.com/reference/top-pools-contract-address) | Pool addresses and USD reserves from the first page of top pools. These power the stress test and identify the Demo trade sample. |
| [`/onchain/networks/solana/tokens/{mint}/trades`](https://docs.coingecko.com/reference/token-trades-contract-address) | Recent trades across pools with Analyst or Pro access. |
| [`/onchain/networks/solana/pools/{pool_address}/trades`](https://docs.coingecko.com/demo/reference/pool-trades-contract-address) | Recent trades in the largest measured pool with Demo access. |

The Pro key takes priority. If it is absent, the server uses the Demo key and narrows trade coverage to one pool. If that pool has no usable address, the app marks trades unavailable. A rejected Pro request surfaces an error or warning without silently switching plans.

The server caches reports for up to 60 seconds per instance, mint and plan when all three requests succeed. The report time shows when the server retrieved the data. Individual trades and holder figures can be older.

## Solana Integration

PoolLens reads Solana onchain data through CoinGecko. It never connects to a wallet, requests a signature, places a trade or sends a transaction.

- **Mint address.** A mint identifies a token on Solana. The browser and server [check that the Base58 address decodes to 32 bytes](shared/address.ts). A valid format alone cannot establish that the token exists or is genuine.
- **Token safety.** Mint authority can create more tokens. Freeze authority can stop transfers from individual token accounts. The beta holder figure measures the share held by the ten largest addresses, which may include exchanges. Unknown values show **Insufficient data**.
- **Liquidity.** The [analysis engine](shared/engine.ts) deduplicates pools and adds their known USD reserves. The switch sums the other pools separately. Missing reserves make the estimate partial. This scenario cannot quote slippage or predict how much a sale would return.
- **Buy and sell pressure.** A swap counts as a buy when the selected mint is received and a sell when it is spent. The report compares sampled USD volume and shows the time span when timestamps are available. A single swap worth at least 25% of measured volume triggers a warning. Zero volume has no meaningful buy/sell ratio.

These measures describe a sample. They cannot guarantee safety or predict the next price move.

## Tests and build

```sh
npm test
npm run typecheck
npm run build
npm run preview
```

The unit tests run offline. The build writes the client to `dist/`. Both Vite development and preview serve the Pages handler locally, so you can test the production build at the printed preview URL. A static server serving only `dist/` cannot answer live API requests.

For optional browser checks, run `npm run test:browser` after building. The tests use a locally installed Chrome browser by default, simulate the upstream responses and write screenshots to the ignored `.local/` directory. Set `BROWSER_CHANNEL` to select another installed Playwright-compatible Chromium channel.

## License

[MIT](LICENSE). Token icons in the example buttons come from CoinGecko's image CDN and belong to their respective owners.
