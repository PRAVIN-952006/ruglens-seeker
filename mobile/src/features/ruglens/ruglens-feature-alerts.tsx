import { useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, Vibration, View } from 'react-native'
import { useStore } from '@nanostores/react'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ShellUiThemeSwitcher } from '@/features/shell/ui/shell-ui-theme-switcher'
import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import { useSeekerIdentity } from '@/features/ruglens/data-access/use-seeker-identity'
import { formatUsdCompact } from '@/features/ruglens/data-access/ruglens-api'
import { fireGuardianNotification } from '@/features/ruglens/data-access/guardian-notifications'
import {
  $judgePreviewSgt,
  $proxyUrl,
  $selectedScanAddress,
  $watchlist,
  removeWatchlist,
  setProxyUrl,
  updateWatchlistThresholds,
} from '@/features/ruglens/data-access/watchlist-store'

const PRICE_DROP_PRESETS = [10, 20] as const
const SCORE_DROP_PRESETS = [10, 15, 25] as const

export function RuglensFeatureAlerts() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const seeker = useSeekerIdentity(account?.address)
  const judgePreviewSgt = useStore($judgePreviewSgt)
  const hasSgt = Boolean(seeker.data?.hasSgt) || judgePreviewSgt

  const watchlist = useStore($watchlist)
  const proxyUrl = useStore($proxyUrl)
  const [simulatedAlert, setSimulatedAlert] = useState<string | null>(null)
  const [showDevServer, setShowDevServer] = useState(false)
  const [serverDraft, setServerDraft] = useState(proxyUrl)

  async function triggerSimulatedRugAlert() {
    Vibration.vibrate([0, 120, 70, 120, 70, 180])
    const targetSymbol = watchlist[0]?.symbol || 'JUP'
    const targetAddress = watchlist[0]?.address || 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
    const body = `${targetSymbol} liquidity dropped -18.4% & sell pressure spiked to 84%. Tap to open Emergency Exit.`

    setSimulatedAlert(`GUARDIAN ALERT: ${body}`)

    await fireGuardianNotification({
      title: `RugLens Guardian: ${targetSymbol} Risk Spike`,
      body,
      address: targetAddress,
    })
  }

  return (
    <ShellUiPage>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 pb-10" showsVerticalScrollIndicator={false}>
        {/* Guardian Alert Banner */}
        {simulatedAlert && (
          <Pressable
            className="flex-row items-start gap-2.5 rounded-2xl border border-red-500 bg-red-500/15 p-4"
            onPress={() => {
              if (watchlist[0]?.address) {
                $selectedScanAddress.set(watchlist[0].address)
              }
              router.navigate('/scan')
            }}
          >
            <Ionicons color="#EF4444" name="alert-circle" size={22} />
            <View className="flex-1">
              <Text className="text-xs font-extrabold uppercase text-red-600 dark:text-red-400">
                RugLens Guardian Triggered
              </Text>
              <Text className="mt-0.5 text-xs text-neutral-900 dark:text-neutral-100">{simulatedAlert}</Text>
            </View>
          </Pressable>
        )}

        {/* Watchlist Guardian Card */}
        <View className="gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1">
              <View className="flex-row items-center gap-2">
                <Text className="text-base font-bold text-neutral-950 dark:text-white">
                  Watchlist Guardian ({watchlist.length}/{hasSgt ? '∞' : '3'})
                </Text>
                {hasSgt && (
                  <Text className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    SGT Pro
                  </Text>
                )}
              </View>
              <Text className="text-xs text-neutral-500">
                Per-token Android push thresholds · {hasSgt ? 'Unlimited SGT slots' : '3 free slots (SGT unlocks unlimited)'}
              </Text>
            </View>
          </View>

          <Pressable
            className="flex-row items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5"
            onPress={triggerSimulatedRugAlert}
          >
            <Ionicons color="#FFFFFF" name="notifications" size={15} />
            <Text className="text-xs font-bold text-white">Simulate Rug Drain (Judge Demo)</Text>
          </Pressable>

          {watchlist.length === 0 ? (
            <View className="items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 p-6 dark:border-neutral-800 dark:bg-neutral-900">
              <Ionicons color="#9CA3AF" name="notifications-outline" size={24} />
              <Text className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                No Guardian alerts armed yet
              </Text>
              <Text className="text-center text-[11px] text-neutral-500">
                Scan any Solana token and tap Watch Alert to track its safety score and price drop thresholds.
              </Text>
            </View>
          ) : (
            watchlist.map((item) => {
              const priceDrop = item.alertPriceDropPct || 10
              const scoreDrop = item.alertScoreDropPts ?? 15
              return (
                <View
                  key={item.address}
                  className="gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900"
                >
                  <Pressable
                    className="flex-row items-center justify-between"
                    onPress={() => {
                      $selectedScanAddress.set(item.address)
                      router.navigate('/scan')
                    }}
                  >
                    <View className="flex-1 pr-2">
                      <Text className="text-sm font-bold text-neutral-950 dark:text-white">
                        {item.name} ({item.symbol})
                      </Text>
                      <Text className="text-xs text-neutral-500">
                        Baseline {item.lastScore}/100 ({item.lastRating}) · {formatUsdCompact(item.lastPriceUsd)}
                      </Text>
                    </View>
                    <Pressable className="p-2" onPress={() => removeWatchlist(item.address)}>
                      <Ionicons color="#EF4444" name="trash-outline" size={18} />
                    </Pressable>
                  </Pressable>

                  {/* Editable Per-Token Threshold Chips */}
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text className="text-[10px] font-semibold text-neutral-500">Alert on:</Text>
                    {PRICE_DROP_PRESETS.map((pct) => {
                      const active = priceDrop === pct
                      return (
                        <Pressable
                          key={`p-${pct}`}
                          className={`rounded-full px-2 py-0.5 ${
                            active ? 'bg-emerald-600' : 'bg-neutral-200 dark:bg-neutral-800'
                          }`}
                          onPress={() => updateWatchlistThresholds(item.address, { alertPriceDropPct: pct })}
                        >
                          <Text
                            className={`text-[10px] font-bold ${
                              active ? 'text-white' : 'text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            -{pct}% price
                          </Text>
                        </Pressable>
                      )
                    })}
                    {SCORE_DROP_PRESETS.map((pts) => {
                      const active = scoreDrop === pts
                      return (
                        <Pressable
                          key={`s-${pts}`}
                          className={`rounded-full px-2 py-0.5 ${
                            active ? 'bg-amber-600' : 'bg-neutral-200 dark:bg-neutral-800'
                          }`}
                          onPress={() => updateWatchlistThresholds(item.address, { alertScoreDropPts: pts })}
                        >
                          <Text
                            className={`text-[10px] font-bold ${
                              active ? 'text-white' : 'text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            -{pts} pts
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              )
            })
          )}
        </View>

        {/* Compact Network & Appearance Controls */}
        <View className="gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
          <Text className="text-xs font-bold uppercase tracking-wide text-neutral-500">
            Solana Cluster &amp; Appearance
          </Text>
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Signing Cluster</Text>
            <ClusterUiSelect contentWidth={260} triggerClassName="min-w-36 rounded-xl px-3 py-2" />
          </View>
          <ShellUiThemeSwitcher />

          {/* Hidden Developer Proxy Override (long-press version footer) */}
          {showDevServer && (
            <View className="gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
              <Text className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Custom Proxy URL (Developer)
              </Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                onChangeText={setServerDraft}
                placeholder="https://your-proxy-host"
                placeholderTextColor="#9CA3AF"
                value={serverDraft}
              />
              <Pressable
                className="items-center rounded-lg bg-emerald-600 py-2"
                onPress={() => {
                  setProxyUrl(serverDraft)
                  setShowDevServer(false)
                }}
              >
                <Text className="text-xs font-semibold text-white">Save Proxy URL</Text>
              </Pressable>
            </View>
          )}

          <Pressable
            onLongPress={() => {
              setServerDraft(proxyUrl)
              setShowDevServer((v) => !v)
            }}
          >
            <Text className="text-center text-[11px] text-neutral-500">
              RugLens v1.2.0 · Data powered by CoinGecko API
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </ShellUiPage>
  )
}
