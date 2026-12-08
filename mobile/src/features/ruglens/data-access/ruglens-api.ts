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
  liveTape: LiveTrade[]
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

const SOLANA_MAINNET_RPC = 'https://api.mainnet-beta.solana.com'
const SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112'

export interface WalletTokenBalance {
  address: string
  balance: number
}

async function fetchBackendJson<T>(baseUrl: string, endpoint: string): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 35_000)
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

export function wakeBackend(baseUrl: string): void {
  const cleanBase = baseUrl.replace(/\/+$/, '')
  fetch(`${cleanBase}/api/health`, { headers: { accept: 'application/json' } }).catch(() => {})
}

export function scanSolanaToken(baseUrl: string, address: string): Promise<TokenScanResponse> {
  return fetchBackendJson<TokenScanResponse>(baseUrl, `/api/solana/scan/${address}`)
}

export function fetchLiveTape(baseUrl: string, poolAddress: string): Promise<LiveTapeResponse> {
  return fetchBackendJson<LiveTapeResponse>(baseUrl, `/api/solana/live-tape/${poolAddress}`)
}

export function fetchPortfolioAudit(
  baseUrl: string,
  items: WalletTokenBalance[]
): Promise<PortfolioAuditResponse> {
  const encoded = items
    .slice(0, 20)
    .map((x) => `${x.address}:${x.balance}`)
    .join(',')
  return fetchBackendJson<PortfolioAuditResponse>(
    baseUrl,
    `/api/solana/portfolio-audit?items=${encodeURIComponent(encoded)}`
  )
}

export function fetchDemoPortfolioAudit(baseUrl: string): Promise<PortfolioAuditResponse> {
  return fetchBackendJson<PortfolioAuditResponse>(baseUrl, '/api/solana/demo-portfolio')
}

export async function fetchMainnetWalletHoldings(
  ownerAddress: string
): Promise<{ holdings: WalletTokenBalance[]; rpcError: string | null }> {
  const rpcCall = async (method: string, params: unknown[]) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12_000)
    try {
      const res = await fetch(SOLANA_MAINNET_RPC, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: controller.signal,
      })
      if (!res.ok) throw new Error(`Solana RPC ${res.status}`)
      const json = (await res.json()) as { result?: unknown; error?: { message?: string } }
      if (json.error) throw new Error(json.error.message || 'Solana RPC error')
      return json.result
    } finally {
      clearTimeout(timer)
    }
  }

  try {
    const [balRes, splRes, t22Res] = await Promise.allSettled([
      rpcCall('getBalance', [ownerAddress, { commitment: 'confirmed' }]),
      rpcCall('getParsedTokenAccountsByOwner', [
        ownerAddress,
        { programId: SPL_TOKEN_PROGRAM },
        { encoding: 'jsonParsed', commitment: 'confirmed' },
      ]),
      rpcCall('getParsedTokenAccountsByOwner', [
        ownerAddress,
        { programId: TOKEN_2022_PROGRAM },
        { encoding: 'jsonParsed', commitment: 'confirmed' },
      ]),
    ])

    const map = new Map<string, number>()

    if (balRes.status === 'fulfilled') {
      const lamports = Number((balRes.value as { value?: number })?.value || 0)
      const sol = lamports / 1_000_000_000
      if (sol >= 0.001) {
        map.set(WRAPPED_SOL_MINT, Number(sol.toFixed(6)))
      }
    }

    const ingestAccounts = (res: PromiseSettledResult<unknown>) => {
      if (res.status !== 'fulfilled') return
      const list = ((res.value as { value?: unknown[] })?.value || []) as Array<{
        account?: {
          data?: {
            parsed?: {
              info?: {
                mint?: string
                tokenAmount?: { uiAmount?: number | null; decimals?: number }
              }
            }
          }
        }
      }>
      for (const acc of list) {
        const info = acc.account?.data?.parsed?.info
        const mint = info?.mint
        const amt = Number(info?.tokenAmount?.uiAmount || 0)
        const decimals = Number(info?.tokenAmount?.decimals ?? 0)
        // Skip zero balances and 0-decimal NFTs (amount === 1)
        if (!mint || !Number.isFinite(amt) || amt <= 0) continue
        if (decimals === 0 && amt === 1) continue
        map.set(mint, (map.get(mint) || 0) + amt)
      }
    }

    if (balRes.status === 'rejected' && splRes.status === 'rejected' && t22Res.status === 'rejected') {
      return { holdings: [], rpcError: 'Solana Mainnet RPC rate-limited' }
    }

    ingestAccounts(splRes)
    ingestAccounts(t22Res)

    const holdings: WalletTokenBalance[] = Array.from(map.entries())
      .map(([address, balance]) => ({ address, balance }))
      .sort((a, b) => {
        if (a.address === WRAPPED_SOL_MINT) return -1
        if (b.address === WRAPPED_SOL_MINT) return 1
        return b.balance - a.balance
      })
      .slice(0, 20)

    return { holdings, rpcError: null }
  } catch (e) {
    return { holdings: [], rpcError: e instanceof Error ? e.message : 'Mainnet RPC unavailable' }
  }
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
