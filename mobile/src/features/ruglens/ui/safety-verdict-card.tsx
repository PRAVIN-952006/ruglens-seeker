import { useEffect, useState } from 'react'
import { Linking, Pressable, Text, Vibration, View } from 'react-native'
import { useStore } from '@nanostores/react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useWalletSignAndSendTransaction } from '@/features/wallet/data-access/use-wallet-sign-and-send-transaction'
import { useSeekerIdentity } from '@/features/ruglens/data-access/use-seeker-identity'
import { formatUsdCompact, type TokenScanResponse } from '@/features/ruglens/data-access/ruglens-api'
import { $judgePreviewSgt } from '@/features/ruglens/data-access/watchlist-store'
import { SparklineChart } from '@/features/ruglens/ui/sparkline-chart'
import { LiveWhaleTape } from '@/features/ruglens/ui/live-whale-tape'

interface SafetyVerdictCardProps {
  data: TokenScanResponse
  isSaved: boolean
  onToggleSave: () => void
}

export function SafetyVerdictCard({ data, isSaved, onToggleSave }: SafetyVerdictCardProps) {
  const { account, connect, getTransactionSigner } = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const seeker = useSeekerIdentity(account?.address)
  const judgePreviewSgt = useStore($judgePreviewSgt)
  const [attestSig, setAttestSig] = useState<string | null>(null)
  const [attestError, setAttestError] = useState<string | null>(null)

  const { verdict, token, primaryPool } = data
  const hasSgt = Boolean(seeker.data?.hasSgt) || judgePreviewSgt

  useEffect(() => {
    setAttestSig(null)
    setAttestError(null)
  }, [data.address])

  useEffect(() => {
    if (verdict.rating === 'HIGH_RISK') {
      Vibration.vibrate([0, 90, 70, 90, 70, 120])
    } else if (verdict.rating === 'CAUTION') {
      Vibration.vibrate([0, 60, 60, 60])
    } else {
      Vibration.vibrate(35)
    }
  }, [data.address, verdict.rating])

  const badgeColors =
    verdict.rating === 'SAFE'
      ? { bg: 'bg-emerald-500/15', text: 'text-emerald-600 dark:text-emerald-400', label: 'SAFE TO REVIEW' }
      : verdict.rating === 'CAUTION'
        ? { bg: 'bg-amber-500/15', text: 'text-amber-600 dark:text-amber-400', label: 'CAUTION' }
        : { bg: 'bg-red-500/15', text: 'text-red-600 dark:text-red-400', label: 'HIGH RUG RISK' }

  const memoMutation = useWalletSignAndSendTransaction({
    account,
    client,
    getTransactionSigner,
  })

  const clusterLabel = String(cluster.id || 'devnet').replace('solana:', '')
  const explorerClusterParam = clusterLabel === 'mainnet' || clusterLabel === 'mainnet-beta' ? '' : `?cluster=${clusterLabel}`

  async function handleOnChainAttest() {
    setAttestError(null)
    setAttestSig(null)
    try {
      if (!account) {
        await connect()
        return
      }
      const auditor = seeker.data?.skrDomain || account.address.slice(0, 8)
      const sgtTag = hasSgt ? '|SGT' : ''
      const memo = `RugLens|v1|auditor:${auditor}${sgtTag}|${token.symbol}|${verdict.score}/100|${verdict.rating}|${data.address.slice(0, 12)}`
      const sig = await memoMutation.mutateAsync(memo)
      setAttestSig(String(sig))
    } catch (e) {
      setAttestError(e instanceof Error ? e.message : 'Wallet signing cancelled')
    }
  }

  function handleJupiterAction() {
    const swapUrl =
      verdict.rating === 'HIGH_RISK'
        ? `https://jup.ag/swap/${data.address}-USDC`
        : `https://jup.ag/swap/SOL-${data.address}`
    Linking.openURL(swapUrl).catch(() => {})
  }

  return (
    <View className="gap-4 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
      {/* Mainnet Data / Signing Cluster Clarity Pill */}
      <View className="flex-row items-center justify-between">
        <Text className="rounded-full bg-neutral-100 px-2.5 py-1 text-[10px] font-semibold text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
          Data: Solana Mainnet · Signing: {clusterLabel}
        </Text>
        <View className="flex-row items-center gap-1.5">
          {hasSgt && (
            <Text className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              SGT
            </Text>
          )}
          {seeker.data?.skrDomain && (
            <Text className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              {seeker.data.skrDomain}
            </Text>
          )}
        </View>
      </View>

      {/* Token Header + Score */}
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-lg font-bold text-neutral-950 dark:text-white" numberOfLines={1}>
            {token.name} ({token.symbol})
          </Text>
          <Text className="text-xs text-neutral-500" numberOfLines={1}>
            {data.address}
          </Text>
          <View className="mt-1 flex-row items-center gap-2">
            <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {formatUsdCompact(token.priceUsd)}
            </Text>
            <Text
              className={`text-xs font-semibold ${
                token.change24h >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {token.change24h >= 0 ? '+' : ''}
              {token.change24h.toFixed(2)}% (24h)
            </Text>
          </View>
        </View>

        <View className={`items-center rounded-2xl px-3.5 py-2.5 ${badgeColors.bg}`}>
          <Text className={`text-2xl font-extrabold ${badgeColors.text}`}>{verdict.score}</Text>
          <Text className={`text-[10px] font-bold ${badgeColors.text}`}>{badgeColors.label}</Text>
        </View>
      </View>

      {/* 24h OHLCV Sparkline */}
      <SparklineChart ohlcv={data.ohlcv24h} />

      {/* 4 Key Metrics Grid */}
      <View className="flex-row flex-wrap gap-2">
        <MetricTile label="Top Pool Liquidity" value={formatUsdCompact(verdict.reserveUsd)} />
        <MetricTile label="Pool Age" value={verdict.ageDays !== null ? `${verdict.ageDays}d` : 'N/A'} />
        <MetricTile label="Top-10 Holders" value={verdict.top10Pct !== null ? `${verdict.top10Pct}%` : 'N/A'} />
        <MetricTile
          label="Recent Sell Pressure"
          value={verdict.sellRatioPct !== null ? `${verdict.sellRatioPct}%` : 'N/A'}
        />
      </View>

      {/* Plain-English Security Flags */}
      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Plain-English Pre-Swap Checks
        </Text>
        {verdict.flags.map((flag, i) => (
          <View
            key={`${flag.label}-${i}`}
            className="flex-row items-start gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-2.5 dark:border-neutral-800 dark:bg-neutral-900"
          >
            <Ionicons
              color={flag.level === 'OK' ? '#10B981' : flag.level === 'MEDIUM' ? '#F59E0B' : '#EF4444'}
              name={flag.level === 'OK' ? 'checkmark-circle' : 'warning'}
              size={18}
            />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{flag.label}</Text>
              <Text className="text-xs text-neutral-600 dark:text-neutral-400">{flag.detail}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Live Whale Trade Tape (seeded from scan response to eliminate extra request) */}
      {primaryPool?.address && (
        <LiveWhaleTape
          initialTrades={data.liveTape}
          isHighRisk={verdict.rating === 'HIGH_RISK'}
          poolAddress={primaryPool.address}
        />
      )}

      {/* Primary Pool Info */}
      {primaryPool && (
        <Text className="text-xs text-neutral-500">
          Primary pool: {primaryPool.name} ({primaryPool.dex}) · 24h Vol {formatUsdCompact(primaryPool.volume24hUsd)}
        </Text>
      )}

      {/* Action Buttons: Watch Alert + MWA Attestation + Jupiter Swap/Exit */}
      <View className="flex-row gap-2">
        <Pressable
          className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-neutral-100 py-3 dark:border-neutral-700 dark:bg-neutral-900"
          onPress={onToggleSave}
        >
          <Ionicons color={isSaved ? '#10B981' : '#6B7280'} name={isSaved ? 'bookmark' : 'bookmark-outline'} size={16} />
          <Text className="text-sm font-semibold text-neutral-900 dark:text-white">
            {isSaved ? 'Watching' : 'Watch Alert'}
          </Text>
        </Pressable>

        <Pressable
          className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3"
          disabled={memoMutation.isPending}
          onPress={handleOnChainAttest}
        >
          <Ionicons color="#FFFFFF" name="shield-checkmark" size={16} />
          <Text className="text-sm font-semibold text-white">
            {memoMutation.isPending ? 'Signing...' : account ? 'Attest On-Chain' : 'Connect MWA'}
          </Text>
        </Pressable>
      </View>

      <Pressable
        className={`flex-row items-center justify-center gap-1.5 rounded-xl py-3 ${
          verdict.rating === 'HIGH_RISK' ? 'bg-red-600' : 'bg-blue-600'
        }`}
        onPress={handleJupiterAction}
      >
        <Ionicons color="#FFFFFF" name={verdict.rating === 'HIGH_RISK' ? 'exit-outline' : 'swap-horizontal'} size={16} />
        <Text className="text-sm font-bold text-white">
          {verdict.rating === 'HIGH_RISK' ? 'Emergency Exit via Jupiter' : 'Safe Swap via Jupiter'}
        </Text>
      </Pressable>

      {attestSig && (
        <Pressable
          className="flex-row items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5"
          onPress={() =>
            Linking.openURL(`https://explorer.solana.com/tx/${attestSig}${explorerClusterParam}`).catch(() => {})
          }
        >
          <View className="flex-1 pr-2">
            <Text className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              On-Chain Memo Attested{hasSgt ? ' (SGT Verified)' : ''}
            </Text>
            <Text className="text-[11px] text-neutral-600 dark:text-neutral-400" numberOfLines={1}>
              Tx: {attestSig.slice(0, 22)}...
            </Text>
          </View>
          <View className="flex-row items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5">
            <Text className="text-[11px] font-bold text-white">Explorer</Text>
            <Ionicons color="#FFFFFF" name="open-outline" size={12} />
          </View>
        </Pressable>
      )}
      {attestError && <Text className="text-xs font-medium text-red-600 dark:text-red-400">{attestError}</Text>}

      {/* Required CoinGecko API Attribution */}
      <View className="flex-row items-center justify-between border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
        <Text className="text-[11px] font-medium text-neutral-500">{data.attribution}</Text>
        <Text className="text-[11px] text-neutral-400">RugLens v1.1.1</Text>
      </View>
    </View>
  )
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-[47%] flex-1 rounded-xl border border-neutral-200 bg-neutral-50 p-2.5 dark:border-neutral-800 dark:bg-neutral-900">
      <Text className="text-[11px] text-neutral-500">{label}</Text>
      <Text className="mt-0.5 text-sm font-bold text-neutral-950 dark:text-white">{value}</Text>
    </View>
  )
}
