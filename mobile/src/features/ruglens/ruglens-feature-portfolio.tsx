import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { CoinGeckoAttribution } from '@/features/ruglens/ui/coingecko-attribution'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { WalletFeatureBalance } from '@/features/wallet/wallet-feature-balance'
import { useSeekerIdentity } from '@/features/ruglens/data-access/use-seeker-identity'
import {
  fetchDemoPortfolioAudit,
  fetchMainnetWalletHoldings,
  fetchPortfolioAudit,
  formatUsdCompact,
  type PortfolioAuditResponse,
  type PortfolioHolding,
} from '@/features/ruglens/data-access/ruglens-api'
import {
  $judgePreviewSgt,
  $proxyUrl,
  $selectedScanAddress,
} from '@/features/ruglens/data-access/watchlist-store'

interface PortfolioAuditViewResult {
  audit: PortfolioAuditResponse
  source: 'live-wallet' | 'demo-empty-wallet' | 'demo-rpc-limited' | 'demo-disconnected' | 'demo-manual'
  holdingCount: number
}

export function RuglensFeaturePortfolio() {
  const router = useRouter()
  const { account, connect, disconnect } = useMobileWallet()
  const proxyUrl = useStore($proxyUrl)
  const judgePreviewSgt = useStore($judgePreviewSgt)
  const [preferSampleWallet, setPreferSampleWallet] = useState(false)

  const seekerQuery = useSeekerIdentity(account?.address)
  const hasSgt = Boolean(seekerQuery.data?.hasSgt) || judgePreviewSgt
  const skrDomain = seekerQuery.data?.skrDomain

  const auditQuery = useQuery<PortfolioAuditViewResult>({
    queryKey: ['ruglens-portfolio-audit', proxyUrl, account?.address || 'disconnected', preferSampleWallet],
    staleTime: 45_000,
    retry: 1,
    queryFn: async () => {
      if (!account) {
        const audit = await fetchDemoPortfolioAudit(proxyUrl)
        return { audit, source: 'demo-disconnected', holdingCount: audit.holdings.length }
      }
      if (preferSampleWallet) {
        const audit = await fetchDemoPortfolioAudit(proxyUrl)
        return { audit, source: 'demo-manual', holdingCount: audit.holdings.length }
      }

      const { holdings, rpcError } = await fetchMainnetWalletHoldings(account.address, proxyUrl)
      if (holdings.length > 0) {
        const audit = await fetchPortfolioAudit(proxyUrl, holdings)
        if (audit.holdings.length > 0) {
          return { audit, source: 'live-wallet', holdingCount: audit.holdings.length }
        }
      }

      const demo = await fetchDemoPortfolioAudit(proxyUrl)
      return {
        audit: demo,
        source: rpcError ? 'demo-rpc-limited' : 'demo-empty-wallet',
        holdingCount: 0,
      }
    },
  })

  function inspectHolding(address: string) {
    $selectedScanAddress.set(address)
    router.navigate('/scan')
  }

  const auditSourceBadge =
    auditQuery.data?.source === 'live-wallet'
      ? {
          bg: 'bg-emerald-500/15',
          text: 'text-emerald-700 dark:text-emerald-300',
          label: `Live Mainnet Wallet (${auditQuery.data.holdingCount} SPL tokens)`,
        }
      : auditQuery.data?.source === 'demo-rpc-limited'
        ? {
            bg: 'bg-amber-500/15',
            text: 'text-amber-700 dark:text-amber-300',
            label: 'Mainnet RPC rate-limited · Showing Sample Wallet',
          }
      : auditQuery.data?.source === 'demo-empty-wallet'
        ? {
            bg: 'bg-amber-500/15',
            text: 'text-amber-700 dark:text-amber-300',
            label: 'Sample Mainnet Wallet (0 SPL tokens in connected wallet)',
          }
        : auditQuery.data?.source === 'demo-manual'
          ? {
              bg: 'bg-amber-500/15',
              text: 'text-amber-700 dark:text-amber-300',
              label: 'Sample Mainnet Wallet (Preview Mode)',
            }
          : {
              bg: 'bg-neutral-100 dark:bg-neutral-900',
              text: 'text-neutral-600 dark:text-neutral-400',
              label: 'Sample Mainnet Wallet · Connect MWA to audit yours',
            }

  return (
    <ShellUiPage>
      <View className="gap-4 pb-10">
        {/* MWA Identity + .skr Domain + Seeker Genesis Token Card */}
        <View className="gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Solana Mobile Identity
              </Text>
              <Text className="mt-0.5 text-lg font-extrabold text-neutral-950 dark:text-white" numberOfLines={1}>
                {account
                  ? skrDomain || `${account.address.slice(0, 6)}...${account.address.slice(-4)}`
                  : 'Connect MWA Wallet'}
              </Text>
              {account && (
                <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                  {skrDomain
                    ? `${account.address.slice(0, 10)}...${account.address.slice(-6)}`
                    : 'No .skr primary domain found on Mainnet'}
                </Text>
              )}
            </View>

            {account ? (
              <Pressable
                className="rounded-xl border border-neutral-300 px-3 py-2 dark:border-neutral-700"
                onPress={() => disconnect()}
              >
                <Text className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">Disconnect</Text>
              </Pressable>
            ) : null}
          </View>

          {!account ? (
            <WalletUiConnectButton connect={connect} size="lg">
              Connect Mobile Wallet (MWA)
            </WalletUiConnectButton>
          ) : (
            <WalletFeatureBalance account={account} />
          )}

          {/* Seeker Genesis Token (SGT) Verification Row */}
          <View className="flex-row items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <View className="flex-1 pr-2">
              <View className="flex-row items-center gap-1.5">
                <Ionicons color={hasSgt ? '#10B981' : '#9CA3AF'} name="ribbon" size={16} />
                <Text className="text-xs font-bold text-neutral-950 dark:text-white">
                  {hasSgt ? 'Seeker Genesis Pro Unlocked' : 'Seeker Genesis Token (SGT)'}
                </Text>
              </View>
              <Text className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                {seekerQuery.data?.hasSgt
                  ? `Verified on-chain SGT #${seekerQuery.data.sgtMemberNumber}`
                  : judgePreviewSgt
                    ? 'Judge Preview active (unlocks unlimited Watchlist UI locally; real SGT required for on-chain |SGT)'
                    : 'Not detected on connected wallet'}
              </Text>
            </View>
            {!seekerQuery.data?.hasSgt && (
              <Pressable
                className="rounded-lg bg-emerald-600 px-2.5 py-1.5"
                onPress={() => $judgePreviewSgt.set(!judgePreviewSgt)}
              >
                <Text className="text-[10px] font-bold text-white">
                  {judgePreviewSgt ? 'Exit Preview' : 'Judge Preview'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Live Multi-Token Portfolio Rug Audit */}
        <View className="gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <Text className="text-base font-bold text-neutral-950 dark:text-white">Portfolio Rug Audit</Text>
              <Text className="text-xs text-neutral-500">Live Mainnet SPL RPC + CoinGecko batch risk ranking</Text>
            </View>
            <View className="flex-row gap-1.5">
              {account && (
                <Pressable
                  className="rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 dark:border-neutral-800 dark:bg-neutral-900"
                  onPress={() => setPreferSampleWallet((v) => !v)}
                >
                  <Text className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                    {preferSampleWallet ? 'My Wallet' : 'Sample'}
                  </Text>
                </Pressable>
              )}
              <Pressable
                className="rounded-lg bg-neutral-100 px-2.5 py-1.5 dark:bg-neutral-900"
                onPress={() => auditQuery.refetch()}
              >
                <Text className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Refresh</Text>
              </Pressable>
            </View>
          </View>

          {/* Explicit Source Clarity Pill (Live Wallet vs Sample Fallback) */}
          <View className={`self-start rounded-full px-2.5 py-1 ${auditSourceBadge.bg}`}>
            <Text className={`text-[10px] font-bold ${auditSourceBadge.text}`}>{auditSourceBadge.label}</Text>
          </View>

          {auditQuery.isLoading ? (
            <View className="gap-4 py-4">
              <View className="items-center gap-2 py-2">
                <ActivityIndicator color="#10B981" size="large" />
                <Text className="text-center text-xs text-neutral-500">
                  {account
                    ? 'Reading Mainnet SPL holdings & scoring via CoinGecko Analyst API...'
                    : 'Loading live CoinGecko portfolio rug audit...'}
                </Text>
              </View>
              <CoinGeckoAttribution />
            </View>
          ) : auditQuery.data?.audit ? (
            <>
              <View className="flex-row gap-2">
                <View className="flex-1 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
                  <Text className="text-[10px] uppercase text-neutral-500">Wallet Safety</Text>
                  <Text
                    adjustsFontSizeToFit
                    className="mt-0.5 text-xl font-extrabold text-emerald-600 dark:text-emerald-400"
                    numberOfLines={1}
                  >
                    {auditQuery.data.audit.walletSafetyScore}/100
                  </Text>
                </View>
                <View className="flex-1 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
                  <Text className="text-[10px] uppercase text-neutral-500">Total Value</Text>
                  <Text
                    adjustsFontSizeToFit
                    className="mt-0.5 text-xl font-extrabold text-neutral-950 dark:text-white"
                    numberOfLines={1}
                  >
                    {formatUsdCompact(auditQuery.data.audit.totalValueUsd)}
                  </Text>
                </View>
                <View className="flex-1 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
                  <Text className="text-[10px] uppercase text-neutral-500">At Risk</Text>
                  <Text
                    adjustsFontSizeToFit
                    className="mt-0.5 text-xl font-extrabold text-amber-600 dark:text-amber-400"
                    numberOfLines={1}
                  >
                    {formatUsdCompact(auditQuery.data.audit.valueAtRiskUsd)}
                  </Text>
                </View>
              </View>

              <View className="gap-2">
                {auditQuery.data.audit.holdings.map((h: PortfolioHolding) => {
                  const color =
                    h.rating === 'SAFE'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : h.rating === 'CAUTION'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                  return (
                    <Pressable
                      key={h.address}
                      className="flex-row items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900"
                      onPress={() => inspectHolding(h.address)}
                    >
                      <View className="flex-1 pr-2">
                        <Text className="text-sm font-bold text-neutral-950 dark:text-white">
                          {h.symbol} · {formatUsdCompact(h.valueUsd)}
                        </Text>
                        <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                          {h.topFlag}
                        </Text>
                      </View>
                      <View className="items-end">
                        <Text className={`text-sm font-extrabold ${color}`}>{h.score}/100</Text>
                        <Text className="text-[10px] text-neutral-500">{h.rating}</Text>
                      </View>
                    </Pressable>
                  )
                })}
              </View>

              <CoinGeckoAttribution label={auditQuery.data.audit.attribution} />
            </>
          ) : auditQuery.isError ? (
            <View className="gap-2.5 rounded-xl border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
              <Text className="text-sm font-bold text-red-700 dark:text-red-300">Portfolio audit unavailable</Text>
              <Text className="text-xs text-red-600 dark:text-red-400">
                {auditQuery.error instanceof Error ? auditQuery.error.message : 'Unable to reach CoinGecko proxy'}
              </Text>
              <Pressable
                className="self-start rounded-lg bg-red-600 px-3 py-1.5"
                onPress={() => void auditQuery.refetch()}
              >
                <Text className="text-xs font-bold text-white">Retry Audit</Text>
              </Pressable>
              <CoinGeckoAttribution />
            </View>
          ) : null}
        </View>
      </View>
    </ShellUiPage>
  )
}
