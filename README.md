# RugLens — Solana Seeker "Scan Before You Buy" Companion

Native Android app built for the **Long Tail: Seeker Mobile Apps with CoinGecko Data** hackathon (`1–15 December 2026`). Scaffolded directly from the official Solana Mobile Expo template (`npx solana-mobile@latest create` → `expo-kit-wallet`).

## What RugLens Does
- **Instant Pre-Swap Token Safety Score (0–100):** Paste any Solana mint address (or tap a trending / newly launched pool) to see liquidity depth, pool age, mint/freeze authority status, top-10 holder concentration, and live buy-vs-sell pressure in plain English.
- **Native Android Haptic Risk Feedback:** Distinct vibration patterns for `SAFE`, `CAUTION`, and `HIGH_RISK` verdicts.
- **24h Native SVG OHLCV Sparklines:** Live hourly pool candles rendered natively with `react-native-svg`.
- **Long-Tail Solana Radar:** Browse live **Trending Solana Pools** and **New Pools (Megafilter)** with 1-tap safety scanning, plus a local MMKV-persisted **Watchlist**.
- **On-Chain MWA Safety Attestations:** Connect via **Mobile Wallet Adapter (MWA)** and sign/submit an on-chain Solana Memo (`RugLens|v1|<SYMBOL>|<SCORE>/100|<RATING>|<MINT>`) directly from your phone.

## How CoinGecko API Is Used
All CoinGecko Analyst Plan calls are routed exclusively through `backend/server.js` (zero API keys are bundled in the Android APK or committed to Git), with 15–60s TTL caching and clear `Data powered by CoinGecko API` attribution on every data screen:
- `GET /onchain/networks/solana/tokens/{address}/info` — token metadata, GT score, mint & freeze authority flags
- `GET /onchain/networks/solana/tokens/{address}/pools` — primary DEX pool liquidity, age, and 24h volume
- `GET /onchain/networks/solana/tokens/{address}/top_holders` — top-10 whale concentration
- `GET /onchain/networks/solana/pools/{pool}/trades` — recent trade flow & sell-pressure ratio
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` — 24h hourly pool OHLCV candles
- `GET /onchain/networks/solana/trending_pools` — live trending Solana pools
- `GET /onchain/pools/megafilter` — Analyst-exclusive newly launched Solana pools (`reserve_in_usd_min=15000`)
- `GET /onchain/simple/networks/solana/token_price/{addresses}` — live USD prices & 24h changes

## How Solana Mobile Is Used
- Scaffolded from `npx solana-mobile@latest create` (`expo-kit-wallet`) with `@wallet-ui/react-native-kit`, `@solana/kit`, `@solana-program/memo`, `@solana-mobile/skr-domain`, and `@solana-mobile/skr-genesis-token`.
- Native **Mobile Wallet Adapter (MWA)** connect, sign-in, message signing, and on-chain Memo safety attestation transactions (works on Seeker, any Android phone with Phantom/Solflare, or Android Emulator + Fake Wallet).
- Cluster switcher (`Devnet` / `Mainnet-Beta` / `Testnet`) built directly into the header.

## Setup & Run

### 1. Start the Secure CoinGecko Proxy Backend
```bash
cd backend
cp .env.example .env
# Add your COINGECKO_API_KEY in backend/.env (never commit .env!)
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
*(Or build a standalone installable `.apk` via Expo EAS Build: `npx eas build -p android --profile preview`.)*

## Attribution
Market, pool, holder, OHLCV, and trade data is **powered by [CoinGecko API](https://www.coingecko.com/en/api)**.
