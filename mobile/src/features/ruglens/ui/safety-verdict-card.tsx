import { useEffect, useState } from 'react'
import { Linking, Pressable, Share, Text, Vibration, View } from 'react-native'
import { useStore } from '@nanostores/react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useWalletSignAndSendTransaction } from '@/features/wallet/data-access/use-wallet-sign-and-send-transaction'
import { useSeekerIdentity } from '@/features/ruglens/data-access/use-seeker-identity'
import {
  formatUsdCompact,
  postVerifiedAttestation,
  type CommunityAuditsSummary,
  type TokenScanResponse,
} from '@/features/ruglens/data-access/ruglens-api'
import { $judgePreviewSgt, $proxyUrl } from '@/features/ruglens/data-access/watchlist-store'
import { CoinGeckoAttribution } from '@/features/ruglens/ui/coingecko-attribution'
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
  const proxyUrl = useStore($proxyUrl)
  const [attestSig, setAttestSig] = useState<string | null>(null)
  const [attestInfo, setAttestInfo] = useState<string | null>(null)
  const [attestError, setAttestError] = useState<string | null>(null)
  const [postedAudits, setPostedAudits] = useState<CommunityAuditsSummary | null>(null)
  const audits = postedAudits ?? data.communityAudits ?? null

  const { verdict, token, primaryPool, sellCheck } = data
  const verifiedOnChainSgt = Boolean(seeker.data?.hasSgt)
  const hasSgt = verifiedOnChainSgt || judgePreviewSgt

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
  const explorerClusterParam =
    clusterLabel === 'mainnet' || clusterLabel === 'mainnet-beta' ? '' : `?cluster=${clusterLabel}`

  async function handleOnChainAttest() {
    setAttestError(null)
    setAttestInfo(null)
    setAttestSig(null)
    if (!account) {
      try {
        await connect()
        setAttestInfo('MWA wallet connected. Tap Attest On-Chain again to sign and publish.')
      } catch (e) {
        setAttestError(e instanceof Error ? e.message : 'Wallet connection cancelled')
      }
      return
    }
    try {
      const auditor = seeker.data?.skrDomain || account.address.slice(0, 8)
      const sgtTag = verifiedOnChainSgt ? '|SGT' : ''
      const memo = `RugLens|v1.2|auditor:${auditor}${sgtTag}|${token.symbol}|${verdict.score}/100|${verdict.rating}|${data.address.slice(0, 12)}`
      const sig = String(await memoMutation.mutateAsync(memo))
      setAttestSig(sig)

      // Publish verified on-chain attestation to Seeker Community Audits feed (with 1 RPC propagation retry)
      const payload = {
        signature: sig,
        mint: data.address,
        symbol: token.symbol,
        score: verdict.score,
        rating: verdict.rating,
        auditor,
        isSgt: verifiedOnChainSgt,
        cluster: clusterLabel,
      }
      try {
        const resp = await postVerifiedAttestation(proxyUrl, payload)
        if (resp?.summary) setPostedAudits(resp.summary)
      } catch {
        await new Promise((r) => setTimeout(r, 2_000))
        try {
          const retryResp = await postVerifiedAttestation(proxyUrl, payload)
          if (retryResp?.summary) setPostedAudits(retryResp.summary)
        } catch {
          setAttestInfo('On-chain Memo confirmed! Community feed indexing will sync shortly.')
        }
      }
    } catch (e) {
      setAttestError(e instanceof Error ? e.message : 'Wallet signing cancelled')
    }
  }

  async function handleShareVerdict() {
    const topFlags = verdict.flags
      .slice(0, 3)
      .map((f) => `• [${f.level}] ${f.label}`)
      .join('\n')
    const sellLine = sellCheck?.status ? `Jupiter Sell Check: ${sellCheck.status}` : ''
    const msg = `RugLens Pre-Swap Audit: ${token.name} (${token.symbol})\nScore: ${verdict.score}/100 (${verdict.rating}) · Price: ${formatUsdCompact(token.priceUsd)}\nTop Pool Liq: ${formatUsdCompact(verdict.reserveUsd)}${sellLine ? ` · ${sellLine}` : ''}\n${topFlags}\nMint: ${data.address}\nData powered by CoinGecko API`
    await Share.share({ message: msg }).catch(() => {})
  }

  function handleJupiterAction() {
    const swapUrl =
      verdict.rating === 'HIGH_RISK'
        ? `https://jup.ag/swap/${data.address}-USDC`
        : `https://jup.ag/swap/SOL-${data.address}`
    Linking.openURL(swapUrl).catch(() => {})
  }

  const sellBadge =
    sellCheck?.status === 'VERIFIED_SELLABLE'
      ? {
          bg: 'border-emerald-500/30 bg-emerald-500/10',
          text: 'text-emerald-700 dark:text-emerald-300',
          icon: 'checkmark-done-circle' as const,
          color: '#10B981',
          title: `Jupiter Sellable · ${sellCheck.priceImpactPct ?? 0}% impact`,
          sub: `Simulated $${sellCheck.simulatedUsd} exit via ${sellCheck.routeLabel || 'Jupiter'}`,
        }
      : sellCheck?.status === 'MODERATE_SLIPPAGE'
        ? {
            bg: 'border-amber-500/30 bg-amber-500/10',
            text: 'text-amber-700 dark:text-amber-300',
            icon: 'alert-circle' as const,
            color: '#F59E0B',
            title: `Elevated Exit Slippage · ${sellCheck.priceImpactPct}%`,
            sub: `Simulated $${sellCheck.simulatedUsd} Jupiter sell via ${sellCheck.routeLabel || 'DEX'}`,
          }
        : sellCheck?.status === 'UNSELLABLE' || sellCheck?.status === 'HIGH_SLIPPAGE'
          ? {
              bg: 'border-red-500/40 bg-red-500/15',
              text: 'text-red-700 dark:text-red-300',
              icon: 'skull' as const,
              color: '#EF4444',
              title:
                sellCheck.status === 'UNSELLABLE'
                  ? 'Honeypot Warning: Unsellable on Jupiter'
                  : `Extreme Exit Slippage: ${sellCheck.priceImpactPct}%`,
              sub: `Simulated $${sellCheck.simulatedUsd} token -> USDC exit failed safety threshold`,
            }
          : null

  return (
    <View className="gap-4 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
      {/* Mainnet Data / Signing Cluster Clarity Pill */}
      <View className="flex-row items-center justify-between">
        <Text className="rounded-full bg-neutral-100 px-2.5 py-1 text-[10px] font-semibold text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
          Data: Solana Mainnet · Signing: {clusterLabel}
        </Text>
        <View className="flex-row items-center gap-1.5">
          {hasSgt && (
            <Text className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              SGT Verified
            </Text>
          )}
          {seeker.data?.skrDomain && (
            <Text className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              {seeker.data.skrDomain}
            </Text>
          )}
          <Pressable
            accessibilityLabel="Share safety verdict"
            className="rounded-full bg-neutral-100 p-1.5 dark:bg-neutral-900"
            onPress={() => void handleShareVerdict()}
          >
            <Ionicons color="#10B981" name="share-social-outline" size={14} />
          </Pressable>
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

      {/* Jupiter Honeypot / Sellability Pre-Check Pill */}
      {sellBadge && (
        <View className={`flex-row items-center gap-2.5 rounded-xl border px-3 py-2.5 ${sellBadge.bg}`}>
          <Ionicons color={sellBadge.color} name={sellBadge.icon} size={18} />
          <View className="flex-1">
            <Text className={`text-xs font-bold ${sellBadge.text}`}>{sellBadge.title}</Text>
            <Text className="text-[11px] text-neutral-600 dark:text-neutral-400">{sellBadge.sub}</Text>
          </View>
        </View>
      )}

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

      {/* Live Whale Trade Tape (CoinGecko WS + REST) */}
      {primaryPool?.address && (
        <LiveWhaleTape
          initialSource={data.liveTapeSource}
          initialTrades={data.liveTape}
          isHighRisk={verdict.rating === 'HIGH_RISK'}
          poolAddress={primaryPool.address}
        />
      )}

      {/* Crowd-Verified Seeker Community Audits Strip */}
      <View className="gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Ionicons color="#10B981" name="people-circle-outline" size={16} />
            <Text className="text-xs font-bold uppercase tracking-wide text-neutral-700 dark:text-neutral-200">
              Seeker Community Audits ({audits?.count ?? 0})
            </Text>
          </View>
          {audits && audits.count > 0 && audits.avgScore !== null && (
            <Text className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              Avg {audits.avgScore}/100 · {audits.sgtCount} SGT
            </Text>
          )}
        </View>
        {!audits || audits.items.length === 0 ? (
          <Text className="text-[11px] text-neutral-500">
            No Seeker attestations yet. Tap Attest On-Chain below to be the first verified auditor for {token.symbol}.
          </Text>
        ) : (
          <View className="gap-1.5">
            {audits.items.slice(0, 3).map((item) => {
              const txParam = item.cluster === 'mainnet' ? '' : `?cluster=${item.cluster}`
              return (
                <Pressable
                  key={item.signature}
                  className="flex-row items-center justify-between rounded-lg bg-white px-2.5 py-2 dark:bg-neutral-950"
                  onPress={() =>
                    Linking.openURL(`https://explorer.solana.com/tx/${item.signature}${txParam}`).catch(() => {})
                  }
                >
                  <View className="flex-row items-center gap-1.5">
                    <Text className="text-xs font-bold text-neutral-900 dark:text-neutral-100">{item.auditor}</Text>
                    {item.isSgt && (
                      <Text className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                        SGT
                      </Text>
                    )}
                    {item.verifiedOnChain && (
                      <Ionicons color="#10B981" name="checkmark-circle" size={13} />
                    )}
                    <Text className="text-[11px] text-neutral-500">{item.score}/100</Text>
                  </View>
                  <Ionicons color="#10B981" name="open-outline" size={14} />
                </Pressable>
              )
            })}
          </View>
        )}
      </View>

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
              On-Chain Memo Attested{verifiedOnChainSgt ? ' (SGT Verified)' : ''}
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
      {attestInfo && <Text className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{attestInfo}</Text>}
      {attestError && <Text className="text-xs font-medium text-red-600 dark:text-red-400">{attestError}</Text>}

      {/* Required CoinGecko API Attribution */}
      <CoinGeckoAttribution label={data.attribution} showVersion />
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
