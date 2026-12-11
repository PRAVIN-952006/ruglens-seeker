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

export interface SellCheckResult {
  sellable: boolean | null
  status: 'VERIFIED_SELLABLE' | 'MODERATE_SLIPPAGE' | 'HIGH_SLIPPAGE' | 'UNSELLABLE' | 'UNAVAILABLE'
  priceImpactPct: number | null
  routeLabel: string | null
  simulatedUsd: number
}

export interface OnChainMintSummary {
  verifiedOnChain: boolean
  isToken2022: boolean
  mintAuthorityRenounced: boolean
  freezeAuthorityRenounced: boolean
}

export interface CommunityAttestation {
  signature: string
  mint: string
  symbol: string
  score: number
  rating: 'SAFE' | 'CAUTION' | 'HIGH_RISK'
  auditor: string
  isSgt: boolean
  cluster: 'mainnet' | 'devnet'
  verifiedOnChain: boolean
  createdAt: string
}

export interface CommunityAuditsSummary {
  mint: string
  count: number
  sgtCount: number
  avgScore: number | null
  items: CommunityAttestation[]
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
  sellCheck?: SellCheckResult | null
  onChainMint?: OnChainMintSummary | null
  communityAudits?: CommunityAuditsSummary | null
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
  liveTapeSource?: 'ws' | 'rest'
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
  riskBadge?: 'SAFE' | 'CAUTION' | 'NEW' | 'THIN'
  ageLabel?: string
  source?: 'trending' | 'megafilter' | 'ws'
}

export interface RadarResponse {
  cached: boolean
  pools: RadarPool[]
  attribution: string
}

export const DEFAULT_PROXY_URL = 'https://ruglens-seeker-ko4k.onrender.com'

export const SOLANA_QUICK_PRESETS: { symbol: string; name: string; address: string }[] = [
  { symbol: 'SOL', name: 'Wrapped SOL', address: 'So11111111111111111111111111111111111111112' },
  { symbol: 'JUP', name: 'Jupiter', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { symbol: 'BONK', name: 'Bonk', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { symbol: 'PYTH', name: 'Pyth Network', address: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3' },
]

// Strict 32-byte Base58 decoder (prevents false-positive English words or truncated strings)
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export function is32ByteSolanaAddress(candidate: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(candidate)) return false
  const bytes: number[] = [0]
  for (let i = 0; i < candidate.length; i++) {
    const val = BASE58_ALPHABET.indexOf(candidate[i])
    if (val < 0) return false
    let carry = val
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58
      bytes[j] = carry & 0xff
      carry >>= 8
    }
    while (carry > 0) {
      bytes.push(carry & 0xff)
      carry >>= 8
    }
  }
  let leadingZeros = 0
  for (let i = 0; i < candidate.length && candidate[i] === '1'; i++) {
    leadingZeros++
  }
  const decodedLength = leadingZeros + (bytes.length === 1 && bytes[0] === 0 ? 0 : bytes.length)
  return decodedLength === 32
}

export function extractSolanaAddress(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (is32ByteSolanaAddress(trimmed)) return trimmed

  // 1. Solana Pay QR: solana:<recipient>?spl-token=<mint> -> prioritize spl-token mint
  if (trimmed.toLowerCase().startsWith('solana:')) {
    const splTokenMatch = trimmed.match(/[?&]spl-token=([1-9A-HJ-NP-Za-km-z]{32,44})/i)
    if (splTokenMatch && is32ByteSolanaAddress(splTokenMatch[1])) return splTokenMatch[1]
    const baseMatch = trimmed.match(/^solana:([1-9A-HJ-NP-Za-km-z]{32,44})/i)
    if (baseMatch && is32ByteSolanaAddress(baseMatch[1])) return baseMatch[1]
  }

  // 2. Known Solana DEX / Explorer URL patterns
  const urlPatterns = [
    /dexscreener\.com\/solana\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /birdeye\.so\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /solscan\.io\/(?:token|account)\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /ruglens:\/\/scan\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /jup\.ag\/swap\/[^/?#]*-([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  ]
  for (const re of urlPatterns) {
    const m = trimmed.match(re)
    if (m && is32ByteSolanaAddress(m[1])) return m[1]
  }

  // 3. Fallback: scan all base58 tokens and return the first valid 32-byte pubkey
  const allMatches = trimmed.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g) || []
  for (const candidate of allMatches) {
    if (is32ByteSolanaAddress(candidate)) return candidate
  }
  return null
}

export interface LiveTrade {
  txHash: string
  kind: 'buy' | 'sell'
  volumeUsd: number
  priceUsd: number
  timestamp: string | null
  isWhale: boolean
  source?: 'ws' | 'rest'
}

export interface LiveTapeResponse {
  cached: boolean
  poolAddress: string
  wsConnected?: boolean
  source?: 'ws' | 'rest'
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

async function fetchBackendJson<T>(
  baseUrl: string,
  endpoint: string,
  init?: { method?: 'GET' | 'POST'; body?: unknown }
): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 45_000)
  try {
    const res = await fetch(`${cleanBase}${endpoint}`, {
      method: init?.method || 'GET',
      headers: {
        accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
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

export function fetchCommunityAttestations(baseUrl: string, mint: string): Promise<CommunityAuditsSummary> {
  return fetchBackendJson<CommunityAuditsSummary>(baseUrl, `/api/solana/attestations/${mint}`)
}

export function postVerifiedAttestation(
  baseUrl: string,
  payload: {
    signature: string
    mint: string
    symbol: string
    score: number
    rating: 'SAFE' | 'CAUTION' | 'HIGH_RISK'
    auditor: string
    isSgt: boolean
    cluster: string
  }
): Promise<{ entry: CommunityAttestation; summary: CommunityAuditsSummary }> {
  return fetchBackendJson(baseUrl, '/api/solana/attestations', {
    method: 'POST',
    body: payload,
  })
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
  ownerAddress: string,
  baseUrl?: string
): Promise<{ holdings: WalletTokenBalance[]; rpcError: string | null }> {
  // Prefer backend Mainnet RPC proxy first (avoids public client IP throttling)
  if (baseUrl) {
    try {
      const resp = await fetchBackendJson<{ holdings: WalletTokenBalance[] }>(
        baseUrl,
        `/api/solana/wallet-holdings/${ownerAddress}`
      )
      if (Array.isArray(resp.holdings)) {
        return { holdings: resp.holdings, rpcError: null }
      }
    } catch {
      // Fall through to direct public Mainnet RPC
    }
  }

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
      const list = ((res.value as { value?: unknown[] })?.value || []) as {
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
      }[]
      for (const acc of list) {
        const info = acc.account?.data?.parsed?.info
        const mint = info?.mint
        const amt = Number(info?.tokenAmount?.uiAmount || 0)
        const decimals = Number(info?.tokenAmount?.decimals ?? 0)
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

const SUBSCRIPT_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉']

function toSubscript(num: number): string {
  return String(num)
    .split('')
    .map((ch) => SUBSCRIPT_DIGITS[Number(ch)] ?? ch)
    .join('')
}

export function formatUsdCompact(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '$0'
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`
  if (abs >= 0.01) return `${sign}$${abs.toFixed(4)}`
  if (abs >= 0.0001) return `${sign}$${abs.toFixed(6)}`
  const fixed = abs.toFixed(14)
  const match = fixed.match(/^0\.(0+)([1-9]\d{0,3})/)
  if (match) {
    return `${sign}$0.0${toSubscript(match[1].length)}${match[2]}`
  }
  return `${sign}$${abs.toFixed(6)}`
}
