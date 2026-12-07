# Solana dApp Store Publishing Package

This directory contains the release assets and manifest required to publish **RugLens** (`com.ruglens.seeker`) to the Solana dApp Store.

## Included Assets
- `config.yaml` — Schema-aligned Solana dApp Store publisher, app, and release configuration (v1.1.0)
- `assets/icon-512.png` — 512×512 brand app icon
- `assets/banner-1200x600.png` — 1200×600 feature banner graphic

## Validation & Publishing Commands
```bash
npm install -g @solana-mobile/dapp-store-cli
cd dapp-store
# Place release-signed APK at ./ruglens-v1.1.0-release.apk
# Place 4 device screenshots at ./assets/screenshot-{1..4}-*.png
dapp-store validate
dapp-store create app -k <publisher-keypair.json> -u https://api.mainnet-beta.solana.com
dapp-store create release -k <publisher-keypair.json> -u https://api.mainnet-beta.solana.com
```
