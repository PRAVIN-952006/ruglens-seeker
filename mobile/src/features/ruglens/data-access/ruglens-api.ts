export interface SafetyFlag {
  level: 'HIGH' | 'MEDIUM' | 'OK'
  label: string
  detail: string
}

export interface SafetyVerdict {
  score: number
  rating: 'SAFE' | 'CAUTION' | 'HIGH_RISK'
  reserveUsd: number
  ageDays: number | null
  top10Pct: number | null
  sellRatioPct: number | null
  recentTradeCounts: {
    buys: number
    sells: number
    buyVolUsd: number
    sellVolUsd: number
  }
  flags: SafetyFlag[]
}

export interface TokenScanResponse {
  address: string
  token: {
    name: string
    symbol: string
    imageUrl: string | null
    priceUsd: number
    change24h: number
    vol24h: number
    gtScore: number | null
    websites: string[]
  }
  verdict: SafetyVerdict
  primaryPool: {
    address: string | null
    name: string
    dex: string
    reserveUsd: number
    volume24hUsd: number
    createdAt: string | null
  } | null
  ohlcv24h: number[][]
  attribution: string
}

export interface RadarPool {
  poolAddress: string
  tokenAddress: string
  name: string
  priceUsd: number
  change24h: number
  reserveUsd: number
  volume24hUsd: number
  createdAt: string | null
}

export interface RadarResponse {
  cached: boolean
  pools: RadarPool[]
  attribution: string
}

export const DEFAULT_PROXY_URL = 'https://ruglens-seeker-ko4k.onrender.com'

export const SOLANA_QUICK_PRESETS: Array<{ symbol: string; name: string; address: string }> = [
  { symbol: 'SOL', name: 'Wrapped SOL', address: 'So11111111111111111111111111111111111111112' },
  { symbol: 'JUP', name: 'Jupiter', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { symbol: 'BONK', name: 'Bonk', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { symbol: 'PYTH', name: 'Pyth Network', address: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3' },
]

export function extractSolanaAddress(raw: string): string | null {
  const trimmed = raw.trim()
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) return trimmed
  const match = trimmed.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)
  return match ? match[0] : null
}

export interface LiveTrade {
  txHash: string
  kind: 'buy' | 'sell'
  volumeUsd: number
  priceUsd: number
  timestamp: string | null
  isWhale: boolean
}

export interface LiveTapeResponse {
  cached: boolean
  poolAddress: string
  trades: LiveTrade[]
  attribution: string
}

export interface PortfolioHolding {
  address: string
  symbol: string
  name: string
  balance: number
  priceUsd: number
  change24h: number
  valueUsd: number
  score: number
  rating: 'SAFE' | 'CAUTION' | 'HIGH_RISK'
  topFlag: string
}

export interface PortfolioAuditResponse {
  isDemo: boolean
  walletSafetyScore: number
  totalValueUsd: number
  valueAtRiskUsd: number
  holdings: PortfolioHolding[]
  attribution: string
}

async function fetchBackendJson<T>(baseUrl: string, endpoint: string): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const res = await fetch(`${cleanBase}${endpoint}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error((json as { error?: string }).error || `Backend error (${res.status})`)
    }
    return json as T
  } finally {
    clearTimeout(timer)
  }
}

export function scanSolanaToken(baseUrl: string, address: string): Promise<TokenScanResponse> {
  return fetchBackendJson<TokenScanResponse>(baseUrl, `/api/solana/scan/${address}`)
}

export function fetchLiveTape(baseUrl: string, poolAddress: string): Promise<LiveTapeResponse> {
  return fetchBackendJson<LiveTapeResponse>(baseUrl, `/api/solana/live-tape/${poolAddress}`)
}

export function fetchDemoPortfolioAudit(baseUrl: string): Promise<PortfolioAuditResponse> {
  return fetchBackendJson<PortfolioAuditResponse>(baseUrl, '/api/solana/demo-portfolio')
}

export function fetchTrendingPools(baseUrl: string): Promise<RadarResponse> {
  return fetchBackendJson<RadarResponse>(baseUrl, '/api/solana/trending')
}

export function fetchNewPoolsMegafilter(baseUrl: string): Promise<RadarResponse> {
  return fetchBackendJson<RadarResponse>(baseUrl, '/api/solana/new-pools')
}

export function formatUsdCompact(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '$0'
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`
  if (n >= 1) return `$${n.toFixed(2)}`
  if (n >= 0.001) return `$${n.toFixed(5)}`
  return `$${n.toExponential(2)}`
}
