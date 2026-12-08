# Solana dApp Store Publishing Package (v1.2.0)

This directory contains the release assets and manifest required to publish **RugLens** (`com.ruglens.seeker`) to the Solana dApp Store for Solana Mobile Seeker.

## Included Assets
- `config.yaml` — Schema-aligned Solana dApp Store publisher, app, and release configuration (`v1.2.0`)
- `assets/icon-512.png` — 512×512 brand app icon
- `assets/banner-1200x600.png` — 1200×600 feature banner graphic
- Legal URLs: `PRIVACY.md` and `TERMS.md` hosted in this repository

## Publishing via 2026 Solana dApp Publisher Portal (Recommended)
1. Sign in at **[publish.solanamobile.com](https://publish.solanamobile.com)** with your publisher wallet.
2. Upload the signed release APK (`ruglens-v1.2.0-release.apk`), `assets/icon-512.png`, `assets/banner-1200x600.png`, and 4 Seeker/Android device screenshots.
3. Reference the `PRIVACY.md` and `TERMS.md` links from `config.yaml` and submit for review.

## Optional CLI Validation
```bash
npm install -g @solana-mobile/dapp-store-cli
cd dapp-store
dapp-store validate
```
