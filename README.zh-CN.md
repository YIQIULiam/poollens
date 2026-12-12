# PoolLens

[![CI](https://github.com/YIQIULiam/poollens/actions/workflows/ci.yml/badge.svg)](https://github.com/YIQIULiam/poollens/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-2563eb)](https://yiqiuliam.github.io/poollens/)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate.svg)](LICENSE)

[English](README.md) | 简体中文

PoolLens 为刚接触链上资产的用户提供**只读**的 Solana 代币健康检查，并直观演示**如果最大流动性池撤出，剩余池子还能保留多少流动性**。

**在线演示（Live Demo）** — [https://yiqiuliam.github.io/poollens/](https://yiqiuliam.github.io/poollens/) *（GitHub Pages 静态交互预览，可直接体验 Orbit Token 示例与流动性压力测试；配置 CoinGecko API Key 本地运行或部署至 Cloudflare Pages 即可开启实时链上查询）*。

[本地运行](#本地运行) · [CoinGecko API 用法](#coingecko-api-用法) · [Solana 数据说明](#solana-数据说明) · [测试与构建](#测试与构建)

## 体验流动性压力测试

打开页面自带的 **Orbit Token** 示例，开启 **Remove largest pool（移除最大池）** 开关。在这个虚构示例中，6 个流动性池共持有 $2,480,000，其中最大的一个池子占了 $1,860,000；移除它之后，其余 5 个池子仅剩 **$620,000（25%）**。点击 **View data** 可核对图表背后的原始明细数据。

下方三张截图均来自该标注示例，无需 API Key 或连接钱包即可完整复现。

![桌面端示例：展示代币权限、6 个池子的流动性分布及近期买卖成交额](docs/desktop.png)

<p align="center">
  <a href="docs/stress-test.png"><img src="docs/stress-test.png" alt="开启压力测试开关后，其余 5 个池子保留 25% 的已统计流动性" width="460"></a>
  <a href="docs/mobile.png"><img src="docs/mobile.png" alt="手机端纵向排布的三张报告卡片" width="100"></a>
</p>

## 本地运行

需要 Node.js 22.18+ 与 npm。前端采用 React、TypeScript、Vite 和 Tailwind CSS；实时查询由 Cloudflare Pages Function 在服务端代理完成。

```sh
git clone https://github.com/YIQIULiam/poollens.git
cd poollens
npm ci --ignore-scripts
npm run dev
```

在浏览器打开 Vite 输出的本地地址（通常为 [http://127.0.0.1:5173](http://127.0.0.1:5173)）。首页默认展示标注好的示例报告；点击 USDC、BONK、JUP、WIF 快捷按钮或粘贴任意 Mint 地址会发起真实报告请求。未配置密钥时页面会明确提示错误，**绝不会用示例数值填充或伪装实时报告**。

### 开启实时查询

先停止开发服务器。在 [`.env.example`](.env.example) 中查看两个服务端环境变量名。请保持模板文件为空，在当前终端会话中临时注入其中一个变量，**切勿为密钥添加 `VITE_` 前缀**（否则会被打包进前端产物）。

| 环境变量 | 适用计划 | 报告中的成交覆盖范围 |
| --- | --- | --- |
| `COINGECKO_DEMO_API_KEY` | Demo | 仅最大流动性池 |
| `COINGECKO_PRO_API_KEY` | Analyst 或 Pro | 跨池汇总 |

在 PowerShell 7.1+ 中使用掩码输入（若使用 Analyst / Pro，替换两处变量名即可）：

```powershell
$env:COINGECKO_DEMO_API_KEY = Read-Host 'CoinGecko Demo key' -MaskInput
try {
    npm.cmd run dev
} finally {
    Remove-Item Env:COINGECKO_DEMO_API_KEY -ErrorAction SilentlyContinue
}
```

在 Bash 中使用子进程作用域，服务停止后自动失效：

```bash
(
  read -rs -p 'CoinGecko Demo key: ' COINGECKO_DEMO_API_KEY
  echo
  export COINGECKO_DEMO_API_KEY
  npm run dev
)
```

点击 **USDC** 并核对覆盖范围标签与 UTC 更新时间。`GET /api/analyze?status=1` 会返回当前生效模式（`none`、`demo` 或 `pro`），但只有发起真实代币查询时才会实际校验密钥和套餐权限。

## CoinGecko API 用法

数据由 [CoinGecko API](https://www.coingecko.com/en/api) 提供。浏览器请求 `GET /api/analyze?mint={mint}`，由服务端 [Pages Function](functions/api/analyze.ts) 持有密钥并附加对应的请求头，避免密钥暴露给客户端。

Demo 请求发送至 `https://api.coingecko.com/api/v3`，Analyst / Pro 请求发送至 `https://pro-api.coingecko.com/api/v3`：

| 接口路径 | 用途 |
| --- | --- |
| [`/onchain/networks/solana/tokens/{mint}/info`](https://docs.coingecko.com/reference/token-info-contract-address) | 代币名称、符号、增发（Mint）与冻结（Freeze）权限、前十大持仓占比及更新时间。 |
| [`/onchain/networks/solana/tokens/{mint}/pools`](https://docs.coingecko.com/reference/top-pools-contract-address) | 头部流动性池地址与美元储备，用于流动性压力测试及确定 Demo 成交采样池。 |
| [`/onchain/networks/solana/tokens/{mint}/trades`](https://docs.coingecko.com/reference/token-trades-contract-address) | Analyst / Pro 权限下的近期跨池成交记录。 |
| [`/onchain/networks/solana/pools/{pool_address}/trades`](https://docs.coingecko.com/demo/reference/pool-trades-contract-address) | Demo 权限下最大池子的近期成交记录。 |

Pro 密钥优先；未设置时回退到 Demo 密钥并将成交统计收窄到单个最大池。三个上游请求全部成功时，服务端按实例、代币和套餐缓存最多 60 秒。

## Solana 数据说明

PoolLens 通过 CoinGecko 只读查询 Solana 链上数据，**从不连接钱包、不请求签名、不执行交易**。

- **Mint 地址**：浏览器与服务端均会[校验 Base58 地址能否解码为 32 字节](shared/address.ts)。格式合法仅代表地址有效，不代表代币真实可靠。
- **代币权限安全**：Mint 权限可继续增发代币；Freeze 权限可冻结特定账户转账；前十大持仓占比可能包含交易所地址，缺失数据会明确显示 **Insufficient data**。
- **流动性压力测试**：[分析引擎](shared/engine.ts)对池子去重并汇总已知美元储备，开关会单独计算其余池子的总和。该数值仅反映公开储备估算，不等同于实际卖出滑点报价。
- **买卖压力**：买入与卖出按采样时间窗内的美元成交额对比；若单笔成交占总采样额 25% 以上会提示大单偏斜警告。

所有指标仅描述采样快照，不构成安全承诺或价格预测。

## 测试与构建

```sh
npm test
npm run typecheck
npm run build
npm run preview
```

单元测试完全离线运行。构建产物输出至 `dist/`。本地 `vite` 与 `vite preview` 均挂载了相同的服务端处理器；纯静态托管 `dist/`（如 GitHub Pages）仅提供前端与示例交互，不响应实时 API 查询。

构建后还可运行 `npm run test:browser` 执行离线无头 Chrome 冒烟测试。

## 许可证

[MIT](LICENSE)。示例按钮中的代币图标来自 CoinGecko CDN，版权归各自项目方所有。
