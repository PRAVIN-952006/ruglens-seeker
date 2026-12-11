import { useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { CoinGeckoAttribution } from '@/features/ruglens/ui/coingecko-attribution'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import {
  fetchNewPoolsMegafilter,
  fetchTrendingPools,
  formatUsdCompact,
  type RadarPool,
} from '@/features/ruglens/data-access/ruglens-api'
import {
  $proxyUrl,
  $selectedScanAddress,
  $watchlist,
  removeWatchlist,
} from '@/features/ruglens/data-access/watchlist-store'

type RadarMode = 'trending' | 'megafilter' | 'watchlist'

function getRiskPillStyle(badge?: RadarPool['riskBadge']) {
  switch (badge) {
    case 'SAFE':
      return { bg: 'bg-emerald-500/15', text: 'text-emerald-700 dark:text-emerald-400', label: 'SAFE' }
    case 'NEW':
      return { bg: 'bg-sky-500/15', text: 'text-sky-700 dark:text-sky-400', label: 'NEW' }
    case 'THIN':
      return { bg: 'bg-red-500/15', text: 'text-red-700 dark:text-red-400', label: 'THIN LIQ' }
    default:
      return { bg: 'bg-amber-500/15', text: 'text-amber-700 dark:text-amber-400', label: 'CAUTION' }
  }
}

export function RuglensFeatureRadar() {
  const router = useRouter()
  const proxyUrl = useStore($proxyUrl)
  const watchlist = useStore($watchlist)
  const [mode, setMode] = useState<RadarMode>('trending')

  const trendingQuery = useQuery({
    queryKey: ['ruglens-trending', proxyUrl],
    queryFn: () => fetchTrendingPools(proxyUrl),
    enabled: mode === 'trending',
    staleTime: 30_000,
  })

  const megafilterQuery = useQuery({
    queryKey: ['ruglens-megafilter', proxyUrl],
    queryFn: () => fetchNewPoolsMegafilter(proxyUrl),
    enabled: mode === 'megafilter',
    staleTime: 30_000,
  })

  function openTokenScan(tokenAddress: string) {
    if (!tokenAddress) return
    $selectedScanAddress.set(tokenAddress)
    router.navigate('/scan')
  }

  const activeQuery = mode === 'trending' ? trendingQuery : megafilterQuery

  return (
    <ShellUiPage scrollable={false}>
      <View className="flex-1 gap-3">
        {/* Mode Switcher */}
        <View className="flex-row gap-1.5 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900">
          {(
            [
              { id: 'trending', label: 'Trending' },
              { id: 'megafilter', label: 'New Pools' },
              { id: 'watchlist', label: `Watchlist (${watchlist.length})` },
            ] as const
          ).map((tab) => (
            <Pressable
              key={tab.id}
              className={`flex-1 items-center rounded-lg py-2 ${
                mode === tab.id ? 'bg-emerald-600' : 'bg-transparent'
              }`}
              onPress={() => setMode(tab.id)}
            >
              <Text
                className={`text-xs font-bold ${
                  mode === tab.id ? 'text-white' : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-2.5 pb-4"
          refreshControl={
            mode !== 'watchlist' ? (
              <RefreshControl
                onRefresh={() => void activeQuery.refetch()}
                refreshing={activeQuery.isRefetching}
                tintColor="#10B981"
              />
            ) : undefined
          }
          showsVerticalScrollIndicator={false}
        >
          {mode === 'watchlist' ? (
            watchlist.length === 0 ? (
              <View className="items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-8 dark:border-neutral-800 dark:bg-neutral-950">
                <Ionicons color="#9CA3AF" name="bookmark-outline" size={28} />
                <Text className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                  No watched tokens yet
                </Text>
                <Text className="text-center text-xs text-neutral-500">
                  Scan any Solana token and tap Watch Alert to track its safety score and price on your phone.
                </Text>
              </View>
            ) : (
              watchlist.map((item) => (
                <Pressable
                  key={item.address}
                  className="flex-row items-center justify-between rounded-2xl border border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950"
                  onPress={() => openTokenScan(item.address)}
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-bold text-neutral-950 dark:text-white">
                      {item.name} ({item.symbol})
                    </Text>
                    <Text className="text-xs text-neutral-500">
                      Last score {item.lastScore}/100 ({item.lastRating}) · {formatUsdCompact(item.lastPriceUsd)}
                    </Text>
                  </View>
                  <Pressable className="p-2" onPress={() => removeWatchlist(item.address)}>
                    <Ionicons color="#EF4444" name="trash-outline" size={18} />
                  </Pressable>
                </Pressable>
              ))
            )
          ) : activeQuery.isLoading ? (
            <View className="items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-8 dark:border-neutral-800 dark:bg-neutral-950">
              <ActivityIndicator color="#10B981" size="large" />
              <Text className="text-xs text-neutral-500">Loading live Solana pools from CoinGecko Analyst API...</Text>
            </View>
          ) : activeQuery.isError ? (
            <View className="gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
              <Text className="text-xs text-red-600 dark:text-red-400">
                {activeQuery.error instanceof Error ? activeQuery.error.message : 'Unable to load pools'}
              </Text>
              <Pressable
                className="self-start rounded-lg bg-red-600 px-3 py-1.5"
                onPress={() => void activeQuery.refetch()}
              >
                <Text className="text-xs font-bold text-white">Retry</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {(activeQuery.data?.pools || []).map((pool: RadarPool) => {
                const risk = getRiskPillStyle(pool.riskBadge)
                return (
                  <Pressable
                    key={`${pool.poolAddress}-${pool.tokenAddress}`}
                    className="flex-row items-center justify-between rounded-2xl border border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950"
                    onPress={() => openTokenScan(pool.tokenAddress)}
                  >
                    <View className="flex-1 gap-1 pr-2">
                      <View className="flex-row items-center gap-1.5">
                        <Text className="shrink text-sm font-bold text-neutral-950 dark:text-white" numberOfLines={1}>
                          {pool.name}
                        </Text>
                        <Text className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${risk.bg} ${risk.text}`}>
                          {risk.label}
                        </Text>
                        {pool.source === 'ws' && (
                          <Text className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                            LIVE WS
                          </Text>
                        )}
                      </View>
                      <Text className="text-xs text-neutral-500">
                        Liq {formatUsdCompact(pool.reserveUsd)} · 24h Vol {formatUsdCompact(pool.volume24hUsd)}
                        {pool.ageLabel ? ` · ${pool.ageLabel}` : ''}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text className="text-sm font-semibold text-neutral-950 dark:text-white">
                        {formatUsdCompact(pool.priceUsd)}
                      </Text>
                      <Text
                        className={`text-xs font-semibold ${
                          pool.change24h >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {pool.change24h >= 0 ? '+' : ''}
                        {pool.change24h.toFixed(1)}%
                      </Text>
                    </View>
                  </Pressable>
                )
              })}
            </>
          )}
        </ScrollView>

        {/* Pinned Above-the-Fold CoinGecko API Attribution */}
        <View className="pb-1">
          <CoinGeckoAttribution label={activeQuery.data?.attribution || 'Data powered by CoinGecko API'} />
        </View>
      </View>
    </ShellUiPage>
  )
}
