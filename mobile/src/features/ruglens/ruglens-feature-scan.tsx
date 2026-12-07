import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import Ionicons from '@expo/vector-icons/Ionicons'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import {
  extractSolanaAddress,
  scanSolanaToken,
  SOLANA_QUICK_PRESETS,
} from '@/features/ruglens/data-access/ruglens-api'
import {
  $proxyUrl,
  $selectedScanAddress,
  $watchlist,
  removeWatchlist,
  setProxyUrl,
  upsertWatchlist,
} from '@/features/ruglens/data-access/watchlist-store'
import { SafetyVerdictCard } from '@/features/ruglens/ui/safety-verdict-card'

export function RuglensFeatureScan() {
  const proxyUrl = useStore($proxyUrl)
  const activeAddress = useStore($selectedScanAddress)
  const watchlist = useStore($watchlist)

  const [input, setInput] = useState(activeAddress)
  const [inputError, setInputError] = useState<string | null>(null)
  const [showServerEdit, setShowServerEdit] = useState(false)
  const [serverDraft, setServerDraft] = useState(proxyUrl)

  const scanQuery = useQuery({
    queryKey: ['ruglens-scan', proxyUrl, activeAddress],
    queryFn: () => scanSolanaToken(proxyUrl, activeAddress),
    enabled: Boolean(activeAddress),
    staleTime: 20_000,
    retry: 1,
  })

  function handleScanSubmit(rawValue?: string) {
    const addr = extractSolanaAddress(rawValue ?? input)
    if (!addr) {
      setInputError('Enter a valid Solana token mint address.')
      return
    }
    setInputError(null)
    setInput(addr)
    $selectedScanAddress.set(addr)
  }

  const isSaved = watchlist.some((w) => w.address === activeAddress)

  return (
    <ShellUiPage>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 pb-10" showsVerticalScrollIndicator={false}>
        <View className="gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-base font-bold text-neutral-950 dark:text-white">Scan Before You Buy</Text>
              <Text className="text-xs text-neutral-500">
                Paste any Solana mint address from 51M+ tokens
              </Text>
            </View>
            <Pressable
              className="rounded-lg border border-neutral-200 p-2 dark:border-neutral-800"
              onPress={() => {
                setServerDraft(proxyUrl)
                setShowServerEdit((v) => !v)
              }}
            >
              <Ionicons color="#6B7280" name="server-outline" size={16} />
            </Pressable>
          </View>

          {showServerEdit && (
            <View className="gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
              <Text className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                API Server URL
              </Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                onChangeText={setServerDraft}
                placeholder="http://localhost:8787"
                placeholderTextColor="#9CA3AF"
                value={serverDraft}
              />
              <Pressable
                className="items-center rounded-lg bg-emerald-600 py-2"
                onPress={() => {
                  setProxyUrl(serverDraft)
                  setShowServerEdit(false)
                }}
              >
                <Text className="text-xs font-semibold text-white">Save URL</Text>
              </Pressable>
            </View>
          )}

          <View className="flex-row gap-2">
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              className="flex-1 rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              onChangeText={setInput}
              onSubmitEditing={() => handleScanSubmit()}
              placeholder="Solana mint address..."
              placeholderTextColor="#9CA3AF"
              value={input}
            />
            <Pressable
              className="items-center justify-center rounded-xl bg-emerald-600 px-4"
              onPress={() => handleScanSubmit()}
            >
              <Text className="text-xs font-bold text-white">Scan</Text>
            </Pressable>
          </View>

          {inputError && <Text className="text-xs text-red-600 dark:text-red-400">{inputError}</Text>}

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row gap-2">
              {SOLANA_QUICK_PRESETS.map((p) => {
                const selected = activeAddress === p.address
                return (
                  <Pressable
                    key={p.symbol}
                    className={`rounded-full border px-3 py-1.5 ${
                      selected
                        ? 'border-emerald-600 bg-emerald-600'
                        : 'border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900'
                    }`}
                    onPress={() => handleScanSubmit(p.address)}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        selected ? 'text-white' : 'text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {p.symbol}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </ScrollView>
        </View>

        {scanQuery.isLoading && (
          <View className="items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-8 dark:border-neutral-800 dark:bg-neutral-950">
            <ActivityIndicator color="#10B981" size="large" />
            <Text className="text-xs text-neutral-500">Loading Solana pools, holders & trades...</Text>
          </View>
        )}

        {scanQuery.isError && (
          <View className="gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
            <Text className="text-sm font-bold text-red-700 dark:text-red-300">Request failed</Text>
            <Text className="text-xs text-red-600 dark:text-red-400">
              {scanQuery.error instanceof Error ? scanQuery.error.message : 'Unable to reach backend server'}
            </Text>
            <Text className="text-[11px] text-neutral-500">
              Tap the server icon above to configure your backend URL ({proxyUrl}).
            </Text>
          </View>
        )}

        {scanQuery.data && (
          <SafetyVerdictCard
            data={scanQuery.data}
            isSaved={isSaved}
            onToggleSave={() => {
              if (isSaved) {
                removeWatchlist(activeAddress)
              } else {
                upsertWatchlist({
                  address: activeAddress,
                  symbol: scanQuery.data.token.symbol,
                  name: scanQuery.data.token.name,
                  lastScore: scanQuery.data.verdict.score,
                  lastRating: scanQuery.data.verdict.rating,
                  lastPriceUsd: scanQuery.data.token.priceUsd,
                  alertPriceDropPct: 10,
                  savedAt: Date.now(),
                })
              }
            }}
          />
        )}
      </ScrollView>
    </ShellUiPage>
  )
}
