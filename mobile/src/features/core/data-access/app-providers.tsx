import { useEffect, type PropsWithChildren, type ReactNode } from 'react'
import { View } from 'react-native'
import * as Linking from 'expo-linking'
import * as Notifications from 'expo-notifications'
import { useRouter } from 'expo-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AppIdentity } from '@wallet-ui/react-native-kit'
import { MobileWalletProvider } from '@wallet-ui/react-native-kit'
import { HeroUINativeProvider } from 'heroui-native/provider'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { ClusterProvider, useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { createClusterProps } from '@/features/cluster/data-access/create-cluster-props'
import { ShellUiThemeStatusBar } from '@/features/shell/ui/shell-ui-theme-status-bar'
import {
  DEFAULT_PROXY_URL,
  extractSolanaAddress,
  scanSolanaToken,
  wakeBackend,
} from '@/features/ruglens/data-access/ruglens-api'
import { fireGuardianNotification } from '@/features/ruglens/data-access/guardian-notifications'
import {
  $proxyUrl,
  $selectedScanAddress,
  $watchlist,
  upsertWatchlist,
} from '@/features/ruglens/data-access/watchlist-store'

const identity: AppIdentity = { name: 'RugLens', uri: DEFAULT_PROXY_URL, icon: '/icon.png' }
const queryClient = new QueryClient()
const clusterConfig = createClusterProps()

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider config={{ devInfo: { stylingPrinciples: false } }}>
        <QueryClientProvider client={queryClient}>
          <ClusterProvider store={clusterConfig.store}>
            <AppWalletProviders>{children}</AppWalletProviders>
          </ClusterProvider>
        </QueryClientProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  )
}

function AppWalletProviders({ children }: PropsWithChildren) {
  const { cluster } = useAppCluster()
  const router = useRouter()

  useEffect(() => {
    const proxy = $proxyUrl.get()
    // 1. Silently wake backend proxy on launch to absorb cold starts
    wakeBackend(proxy)

    // 2. Foreground Watchlist Guardian delta check (respects per-token price & score thresholds)
    const watched = $watchlist.get().slice(0, 5)
    if (watched.length > 0) {
      Promise.allSettled(
        watched.map(async (item) => {
          const live = await scanSolanaToken(proxy, item.address)
          const scoreDrop = item.lastScore - live.verdict.score
          const scoreThreshold = item.alertScoreDropPts ?? 15
          const priceDropPct =
            item.lastPriceUsd > 0 ? ((item.lastPriceUsd - live.token.priceUsd) / item.lastPriceUsd) * 100 : 0
          const priceThreshold = item.alertPriceDropPct || 10

          if (scoreDrop >= scoreThreshold || priceDropPct >= priceThreshold) {
            const reason =
              scoreDrop >= scoreThreshold
                ? `Safety score fell -${scoreDrop} pts to ${live.verdict.score}/100 (${live.verdict.rating})`
                : `Price dropped -${priceDropPct.toFixed(1)}% below your -${priceThreshold}% threshold`
            await fireGuardianNotification({
              title: `RugLens Alert: ${item.symbol} Risk Trigger`,
              body: `${reason}. Tap to review or exit.`,
              address: item.address,
            })
            upsertWatchlist({
              ...item,
              lastScore: live.verdict.score,
              lastRating: live.verdict.rating,
              lastPriceUsd: live.token.priceUsd,
            })
          }
        })
      ).catch(() => {})
    }

    // 3. Handle ruglens://scan/<mint> deep links (initial URL + live events)
    const routeDeepLink = (url: string | null) => {
      if (!url) return
      const addr = extractSolanaAddress(url)
      if (addr) {
        $selectedScanAddress.set(addr)
        router.navigate('/scan')
      }
    }
    Linking.getInitialURL().then(routeDeepLink).catch(() => {})
    const linkSub = Linking.addEventListener('url', (ev) => routeDeepLink(ev.url))

    // 4. Handle tapping a native Android Guardian push notification
    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const addr = response.notification.request.content.data?.address
      if (typeof addr === 'string') {
        const clean = extractSolanaAddress(addr)
        if (clean) {
          $selectedScanAddress.set(clean)
          router.navigate('/scan')
        }
      }
    })

    return () => {
      linkSub.remove()
      notifSub.remove()
    }
  }, [router])

  return (
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <View className="flex-1 bg-white dark:bg-black">
        {children}
        <ShellUiThemeStatusBar />
      </View>
    </MobileWalletProvider>
  )
}
