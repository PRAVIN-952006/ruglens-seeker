import { useEffect, useRef } from 'react'
import { Text, Vibration, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { useStore } from '@nanostores/react'
import { fetchLiveTape, formatUsdCompact, type LiveTrade } from '@/features/ruglens/data-access/ruglens-api'
import { $proxyUrl } from '@/features/ruglens/data-access/watchlist-store'

interface LiveWhaleTapeProps {
  poolAddress: string | null
  initialTrades?: LiveTrade[]
  initialSource?: 'ws' | 'rest'
  isHighRisk?: boolean
}

export function LiveWhaleTape({
  poolAddress,
  initialTrades = [],
  initialSource = 'rest',
  isHighRisk = false,
}: LiveWhaleTapeProps) {
  const proxyUrl = useStore($proxyUrl)
  const lastWhaleTx = useRef<string>('')

  const tapeQuery = useQuery({
    queryKey: ['ruglens-live-tape', proxyUrl, poolAddress],
    queryFn: () => fetchLiveTape(proxyUrl, poolAddress!),
    enabled: Boolean(poolAddress),
    refetchInterval: 5_000,
    staleTime: 4_000,
  })

  const trades = tapeQuery.data?.trades?.length ? tapeQuery.data.trades : initialTrades
  const isWsLive = tapeQuery.data?.source === 'ws' || Boolean(tapeQuery.data?.wsConnected) || initialSource === 'ws'

  // Subtle haptic tick when a $5K+ whale sell hits a HIGH_RISK token
  useEffect(() => {
    const firstWhaleSell = trades.find((t) => t.isWhale && t.kind === 'sell')
    if (isHighRisk && firstWhaleSell && firstWhaleSell.txHash && firstWhaleSell.txHash !== lastWhaleTx.current) {
      lastWhaleTx.current = firstWhaleSell.txHash
      Vibration.vibrate([0, 45, 45, 45])
    }
  }, [trades, isHighRisk])

  if (!trades || trades.length === 0) return null

  return (
    <View className="gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <View className={`h-2 w-2 rounded-full ${isWsLive ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <Text className="text-xs font-bold uppercase tracking-wide text-neutral-700 dark:text-neutral-200">
            Live Whale Tape
          </Text>
        </View>
        <View
          className={`rounded-full px-2 py-0.5 ${
            isWsLive ? 'bg-emerald-500/15' : 'bg-neutral-200 dark:bg-neutral-800'
          }`}
        >
          <Text
            className={`text-[10px] font-bold ${
              isWsLive ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
            }`}
          >
            {isWsLive ? 'LIVE WS · CoinGecko' : '8s Poll · CoinGecko'}
          </Text>
        </View>
      </View>

      <View className="gap-1.5">
        {trades.slice(0, 6).map((t, idx) => {
          const isBuy = t.kind === 'buy'
          return (
            <View
              key={`${t.txHash}-${idx}`}
              className="flex-row items-center justify-between rounded-lg bg-white px-2.5 py-1.5 dark:bg-neutral-950"
            >
              <View className="flex-row items-center gap-2">
                <Text
                  className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                    isBuy
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-red-500/15 text-red-600 dark:text-red-400'
                  }`}
                >
                  {isBuy ? 'BUY' : 'SELL'}
                </Text>
                <Text className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                  {formatUsdCompact(t.volumeUsd)}
                </Text>
                {t.isWhale && (
                  <Text className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400">
                    WHALE
                  </Text>
                )}
              </View>
              <Text className="text-[11px] text-neutral-500">{formatUsdCompact(t.priceUsd)}</Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}
