import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'
import { DEFAULT_PROXY_URL } from '@/features/ruglens/data-access/ruglens-api'

export interface WatchlistEntry {
  address: string
  symbol: string
  name: string
  lastScore: number
  lastRating: 'SAFE' | 'CAUTION' | 'HIGH_RISK'
  lastPriceUsd: number
  alertPriceDropPct: number
  alertScoreDropPts?: number
  savedAt: number
}

const storage = createMMKV({ id: 'ruglens-storage' })
const WATCHLIST_KEY = 'ruglens.watchlist.v1'
const PROXY_URL_KEY = 'ruglens.proxyUrl.v1'

function loadWatchlist(): WatchlistEntry[] {
  try {
    const raw = storage.getString(WATCHLIST_KEY)
    return raw ? (JSON.parse(raw) as WatchlistEntry[]) : []
  } catch {
    return []
  }
}

export const $watchlist = atom<WatchlistEntry[]>(loadWatchlist())
export const $proxyUrl = atom<string>(storage.getString(PROXY_URL_KEY) || DEFAULT_PROXY_URL)
export const $selectedScanAddress = atom<string>('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')
export const $judgePreviewSgt = atom<boolean>(false)

export function setProxyUrl(url: string) {
  const clean = url.trim() || DEFAULT_PROXY_URL
  storage.set(PROXY_URL_KEY, clean)
  $proxyUrl.set(clean)
}

export function upsertWatchlist(entry: WatchlistEntry) {
  const normalized: WatchlistEntry = {
    ...entry,
    alertPriceDropPct: entry.alertPriceDropPct || 10,
    alertScoreDropPts: entry.alertScoreDropPts ?? 15,
  }
  const current = $watchlist.get().filter((x) => x.address !== entry.address)
  const next = [normalized, ...current].slice(0, 30)
  storage.set(WATCHLIST_KEY, JSON.stringify(next))
  $watchlist.set(next)
}

export function updateWatchlistThresholds(
  address: string,
  thresholds: { alertPriceDropPct?: number; alertScoreDropPts?: number }
) {
  const next = $watchlist.get().map((item) =>
    item.address === address
      ? {
          ...item,
          alertPriceDropPct: thresholds.alertPriceDropPct ?? item.alertPriceDropPct ?? 10,
          alertScoreDropPts: thresholds.alertScoreDropPts ?? item.alertScoreDropPts ?? 15,
        }
      : item
  )
  storage.set(WATCHLIST_KEY, JSON.stringify(next))
  $watchlist.set(next)
}

export function removeWatchlist(address: string) {
  const next = $watchlist.get().filter((x) => x.address !== address)
  storage.set(WATCHLIST_KEY, JSON.stringify(next))
  $watchlist.set(next)
}
