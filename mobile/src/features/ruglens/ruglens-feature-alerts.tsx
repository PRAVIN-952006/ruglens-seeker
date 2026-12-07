import { useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, Vibration, View } from 'react-native'
import { useStore } from '@nanostores/react'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ShellUiThemeSwitcher } from '@/features/shell/ui/shell-ui-theme-switcher'
import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import { formatUsdCompact } from '@/features/ruglens/data-access/ruglens-api'
import { fireGuardianNotification } from '@/features/ruglens/data-access/guardian-notifications'
import {
  $proxyUrl,
  $selectedScanAddress,
  $watchlist,
  removeWatchlist,
  setProxyUrl,
} from '@/features/ruglens/data-access/watchlist-store'

export function RuglensFeatureAlerts() {
  const router = useRouter()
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

    // Fire a real Android system notification that deep-links back to /scan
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
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <Text className="text-base font-bold text-neutral-950 dark:text-white">
                Watchlist Guardian ({watchlist.length})
              </Text>
              <Text className="text-xs text-neutral-500">
                Native Android push alerts on score drop &gt;15 pts or liquidity drain
              </Text>
            </View>
            <Pressable className="rounded-xl bg-red-600 px-3 py-2" onPress={triggerSimulatedRugAlert}>
              <Text className="text-[11px] font-bold text-white">Test Push</Text>
            </Pressable>
          </View>

          {watchlist.length === 0 ? (
            <View className="items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 p-6 dark:border-neutral-800 dark:bg-neutral-900">
              <Ionicons color="#9CA3AF" name="notifications-outline" size={24} />
              <Text className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                No Guardian alerts armed yet
              </Text>
              <Text className="text-center text-[11px] text-neutral-500">
                Scan any Solana token and tap Watch Alert to track its safety score and liquidity on your phone.
              </Text>
            </View>
          ) : (
            watchlist.map((item) => (
              <Pressable
                key={item.address}
                className="flex-row items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900"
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
            ))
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
              RugLens v1.1.0 · Data powered by CoinGecko API
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </ShellUiPage>
  )
}
