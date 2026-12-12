# RugLens v1.2.0 — Solana Seeker Pre-Swap Token Security & Live Whale Tape

> **Download Release APK:** [ruglens-v1.2.0-release.apk](https://github.com/PRAVIN-952006/ruglens-seeker/releases/latest/download/ruglens-v1.2.0-release.apk)  
> **Live CoinGecko Proxy:** [https://ruglens-seeker-ko4k.onrender.com/api/health](https://ruglens-seeker-ko4k.onrender.com/api/health)  
> **Build Window:** 100% of commits were authored from December 2, 2026 onwards (zero pre-Dec 1 code).

Native Android app built for the **Long Tail: Seeker Mobile Apps with CoinGecko Data** hackathon (`1–15 December 2026`). Scaffolded directly from the official Solana Mobile Expo template (`npx solana-mobile@latest create`) and hardened for Solana Mobile Seeker & Android release distribution (`com.ruglens.seeker`, `versionCode: 4`).

## Screenshots
| Pre-Swap Verdict & Sell Check | Long-Tail Radar | Portfolio Rug Audit | Guardian Alerts & Cluster Settings |
| :---: | :---: | :---: | :---: |
| ![Scan Verdict](./dapp-store/assets/screenshot-1-scan.png) | ![Long-Tail Radar](./dapp-store/assets/screenshot-2-radar.png) | ![Portfolio Rug Audit](./dapp-store/assets/screenshot-3-portfolio.png) | ![Guardian Alerts & Cluster Settings](./dapp-store/assets/screenshot-4-alerts.png) |

## Why RugLens Is Different
Most token scanners stop at static metadata or wrap a web page. **RugLens** is a native Solana Mobile Seeker companion that combines **real-time CoinGecko Analyst REST + WebSocket streams**, **direct Solana Mainnet RPC authority verification**, **Jupiter Quote API honeypot sellability simulation**, and **crowd-verified MWA on-chain Seeker audits** in one sub-second pre-swap flow.

## Core Features (v1.2.0)
- **Instant Pre-Swap Safety Score (0–100) & Zero-Tap Clipboard Shield:** Scan via native **Camera QR scanner**, **automatic foreground Clipboard Pre-Swap Shield** (auto-detects Solana mints when switching back from Telegram, X, or DexScreener), 1-tap **Clipboard paste** (strict 32-byte Base58 parser supporting `solana:<addr>?spl-token=<mint>`, DexScreener, Pump.fun, Birdeye, Solscan, and Jupiter links), or quick presets.
- **Direct On-Chain Mint & Freeze Authority Verification:** Queries Solana Mainnet RPC (`getAccountInfo` with `jsonParsed`) on every scan to verify ground-truth SPL Token and Token-2022 Mint & Freeze authorities—even for brand-new launches not yet indexed in metadata.
- **Jupiter Honeypot / Sellability Pre-Check:** Simulates a `$100` token-to-USDC exit route via Jupiter Quote API on every scan, flagging unsellable honeypots or `>25%` exit slippage (`-30 pts`) and displaying a verified green sellability pill with live AMM route & price impact.
- **Real-Time Live Trade Tape & Risk-Scored Long-Tail Radar:** Server-side CoinGecko Analyst WebSocket (`OnchainTrade` G2 + `OnchainNewToken` G4) merged into `/api/solana/live-tape/:poolAddress` (5s mobile live sync with `Whales ≥$1K` filter and haptic alerts on `$5K+` whale sells) and `/api/solana/new-pools` (live risk pills `SAFE` / `CAUTION` / `NEW` / `THIN LIQ` + age badges).
- **Crowd-Verified On-Chain Seeker Audits (Read + Write):** Connect via **Mobile Wallet Adapter (MWA)** to sign and publish on-chain Solana Memo safety attestations (`RugLens|v1.2|auditor:<.skr>|SGT|...`). The backend strictly verifies transaction signatures and Memo contents (mint, score, and `|SGT` tag) on-chain via `getTransaction` and displays community scores, `.skr` handles, `SGT Verified` badges, and clickable Solana Explorer links inside every token verdict card.
- **Live Mainnet Portfolio Rug Audit:** Reads connected wallet SOL, SPL Token, and Token-2022 holdings via backend-proxied Mainnet RPC, USD-ranks holdings via CoinGecko batch pricing, and surfaces highest-risk bags first.
- **Watchlist Guardian & SGT Pro Perks:** Native Android push notifications with editable per-token thresholds (`-10%`/`-20%` price drop, `-10`/`-15`/`-25` score drop), deep-linking back to `/scan`. Verified **Seeker Genesis Token (SGT)** holders unlock unlimited Guardian watchlist slots (vs. 3 standard) and `SGT Verified` on-chain audit badges.
- **24h Native SVG OHLCV Sparklines & Haptic Risk Feedback:** Distinct Android vibration patterns for `SAFE`, `CAUTION`, and `HIGH_RISK` verdicts.

## How CoinGecko API Is Used
All CoinGecko Analyst Plan calls (both REST and WebSocket) are routed exclusively through `backend/server.js` using a server-side `COINGECKO_API_KEY` environment variable—**zero API keys are bundled in the Android APK or committed to Git**. Features a 500-entry LRU stale-while-revalidate cache, startup cache pre-warming, per-IP rate limiting (`120 req/min`), and clear `Data powered by CoinGecko API` attribution across every data screen:

- **WebSocket (`wss://stream.coingecko.com/v1`)**: `OnchainTrade` (G2) real-time Solana pool swaps + `OnchainNewToken` (G4) live Solana launches
- `GET /onchain/networks/solana/tokens/{address}/info` — token metadata, GT trust score, authority fields
- `GET /onchain/networks/solana/tokens/{address}/pools` — primary DEX pool liquidity, age, and 24h volume
- `GET /onchain/networks/solana/tokens/{address}/top_holders` — top-10 whale concentration
- `GET /onchain/networks/solana/pools/{pool}/trades` — recent trade flow & sell-pressure ratio
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` — 24h hourly pool OHLCV candles
- `GET /onchain/networks/solana/trending_pools` — live trending Solana pools
- `GET /onchain/pools/megafilter` — Analyst-exclusive newly launched Solana pools (`reserve_in_usd_min=15000`)
- `GET /onchain/simple/networks/solana/token_price/{addresses}` — live USD prices, 24h changes & portfolio USD ranking

## How Solana Mobile Is Used
- Built on `@wallet-ui/react-native-kit`, `@solana/kit`, `@solana-program/memo`, `@solana-mobile/skr-domain`, and `@solana-mobile/skr-genesis-token`.
- Native **Mobile Wallet Adapter (MWA)** connection with live `AppIdentity` (`/icon.png` + landing page), `.skr` primary domain resolution, on-chain SGT verification, and Memo transaction signing on Mainnet-Beta / Devnet / Testnet (cluster switcher in the Alerts/Settings tab).
- Ready for the **2026 Solana dApp Publisher Portal** (`publish.solanamobile.com`) with `dapp-store/config.yaml`, 512×512 icon, 1200×600 banner, [`PRIVACY.md`](./PRIVACY.md), and [`TERMS.md`](./TERMS.md).

## Architecture
- `backend/server.js` — Zero-dependency Node.js HTTP proxy, SWR LRU cache, rate limiter, MWA identity assets (`/` and `/icon.png`)
- `backend/ws-stream.js` — CoinGecko Analyst WebSocket (`native-node-ws` / `ws` fallback) + SSE relay
- `backend/solana-rpc.js` — On-chain Mint/Freeze Authority (`getAccountInfo`), wallet SPL/Token-2022 holdings proxy, and attestation tx verification (`getTransaction`)
- `backend/jupiter-check.js` — Jupiter Quote API `$100` exit sellability & honeypot simulator
- `backend/attestations-store.js` — Crowd-verified Seeker Community Audits store
- `mobile/` — Native Expo / React Native Android app (`com.ruglens.seeker`, `v1.2.0`, `versionCode: 4`)

## Setup & Run

### 1. Start the Secure CoinGecko Proxy Backend
```bash
cd backend
cp .env.example .env
# Add COINGECKO_API_KEY (and optional SOLANA_MAINNET_RPC_URL) in backend/.env
npm start
# Health check: curl http://localhost:8787/api/health
```

### 2. Run / Build the Native Android App
```bash
cd mobile
npm install
npx tsc --noEmit
npm run android
```
Build a standalone production `.apk` via Expo EAS Build:
```bash
cd mobile
npx eas-cli build -p android --profile production
```

## Security & Legal
- **Zero bundled secrets**: Verified `0` API keys in compiled `assets/index.android.bundle`.
- **Minimal Android permissions**: Only `CAMERA` (for local QR scanning); `RECORD_AUDIO` and `SYSTEM_ALERT_WINDOW` explicitly blocked in `app.json`.
- **Policies**: [`PRIVACY.md`](./PRIVACY.md) | [`TERMS.md`](./TERMS.md)

## Attribution
Market, pool, holder, OHLCV, and live WebSocket trade data is **powered by [CoinGecko API](https://www.coingecko.com/en/api)**.
