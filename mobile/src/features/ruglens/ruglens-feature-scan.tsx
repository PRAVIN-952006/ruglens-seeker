import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useSeekerIdentity } from '@/features/ruglens/data-access/use-seeker-identity'
import {
  extractSolanaAddress,
  scanSolanaToken,
  SOLANA_QUICK_PRESETS,
} from '@/features/ruglens/data-access/ruglens-api'
import {
  $judgePreviewSgt,
  $proxyUrl,
  $selectedScanAddress,
  $watchlist,
  removeWatchlist,
  upsertWatchlist,
} from '@/features/ruglens/data-access/watchlist-store'
import { CoinGeckoAttribution } from '@/features/ruglens/ui/coingecko-attribution'
import { SafetyVerdictCard } from '@/features/ruglens/ui/safety-verdict-card'
import { QrScannerModal } from '@/features/ruglens/ui/qr-scanner-modal'

export function RuglensFeatureScan() {
  const { account } = useMobileWallet()
  const seeker = useSeekerIdentity(account?.address)
  const judgePreviewSgt = useStore($judgePreviewSgt)
  const hasSgt = Boolean(seeker.data?.hasSgt) || judgePreviewSgt

  const proxyUrl = useStore($proxyUrl)
  const activeAddress = useStore($selectedScanAddress)
  const watchlist = useStore($watchlist)

  const [input, setInput] = useState(activeAddress)
  const [syncedAddress, setSyncedAddress] = useState(activeAddress)
  const [inputError, setInputError] = useState<string | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const [slowWarmupAddr, setSlowWarmupAddr] = useState<string | null>(null)
  const [clipboardMint, setClipboardMint] = useState<string | null>(null)
  const dismissedClipRef = useRef<string | null>(null)

  if (syncedAddress !== activeAddress) {
    setSyncedAddress(activeAddress)
    setInput(activeAddress)
    setInputError(null)
  }

  // Zero-Tap Clipboard Pre-Swap Shield: auto-detects Solana mints when returning from Telegram/X/DexScreener
  useEffect(() => {
    async function inspectClipboard() {
      try {
        const hasStr = await Clipboard.hasStringAsync()
        if (!hasStr) return
        const clip = await Clipboard.getStringAsync()
        const detected = extractSolanaAddress(clip || '')
        if (detected && detected !== activeAddress && detected !== dismissedClipRef.current) {
          setClipboardMint(detected)
        }
      } catch {
        // Ignore clipboard permission denials cleanly
      }
    }

    void inspectClipboard()
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void inspectClipboard()
    })
    return () => sub.remove()
  }, [activeAddress])

  const scanQuery = useQuery({
    queryKey: ['ruglens-scan', proxyUrl, activeAddress],
    queryFn: () => scanSolanaToken(proxyUrl, activeAddress),
    enabled: Boolean(activeAddress),
    staleTime: 20_000,
    retry: 2,
    retryDelay: 2_500,
  })

  useEffect(() => {
    if (!scanQuery.isLoading) return
    const timer = setTimeout(() => setSlowWarmupAddr(activeAddress), 4_000)
    return () => clearTimeout(timer)
  }, [scanQuery.isLoading, activeAddress])

  const slowWarmup = scanQuery.isLoading && slowWarmupAddr === activeAddress

  function handleScanSubmit(rawValue?: string) {
    const addr = extractSolanaAddress(rawValue ?? input)
    if (!addr) {
      setInputError('Enter a valid 32-byte Solana mint address or DexScreener / Pump.fun / Solana Pay link.')
      return
    }
    setInputError(null)
    setClipboardMint(null)
    setInput(addr)
    $selectedScanAddress.set(addr)
  }

  async function handlePasteFromClipboard() {
    try {
      const clip = await Clipboard.getStringAsync()
      if (!clip || !clip.trim()) {
        setInputError('Clipboard is empty. Copy a Solana mint or DexScreener/Pump.fun link first.')
        return
      }
      handleScanSubmit(clip)
    } catch {
      setInputError('Could not read clipboard.')
    }
  }

  const isSaved = watchlist.some((w) => w.address === activeAddress)
  const freeSlotLimitReached = !hasSgt && !isSaved && watchlist.length >= 3

  return (
    <ShellUiPage>
      <View className="gap-4 pb-10">
        {/* Zero-Tap Clipboard Pre-Swap Shield Banner */}
        {clipboardMint && (
          <View className="flex-row items-center justify-between gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3">
            <View className="flex-1 flex-row items-center gap-2">
              <Ionicons color="#10B981" name="shield-checkmark" size={18} />
              <View className="flex-1">
                <Text className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  Solana Mint Detected in Clipboard
                </Text>
                <Text className="text-[11px] text-neutral-600 dark:text-neutral-400" numberOfLines={1}>
                  {clipboardMint.slice(0, 8)}...{clipboardMint.slice(-6)} · Tap for instant rug check
                </Text>
              </View>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Pressable
                className="rounded-lg bg-emerald-600 px-2.5 py-1.5"
                onPress={() => handleScanSubmit(clipboardMint)}
              >
                <Text className="text-[11px] font-bold text-white">Scan Now</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Dismiss clipboard banner"
                className="p-1"
                onPress={() => {
                  dismissedClipRef.current = clipboardMint
                  setClipboardMint(null)
                }}
              >
                <Ionicons color="#9CA3AF" name="close" size={16} />
              </Pressable>
            </View>
          </View>
        )}

        <View className="gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <Text className="text-base font-bold text-neutral-950 dark:text-white">Scan Before You Buy</Text>
              <Text className="text-xs text-neutral-500">
                QR scan, paste any DexScreener/Pump.fun link, or tap a token
              </Text>
            </View>
            <View className="flex-row gap-2">
              <Pressable
                accessibilityLabel="Paste from clipboard"
                className="flex-row items-center gap-1 rounded-xl border border-neutral-200 bg-neutral-100 px-2.5 py-2 dark:border-neutral-800 dark:bg-neutral-900"
                onPress={handlePasteFromClipboard}
              >
                <Ionicons color="#10B981" name="clipboard-outline" size={16} />
                <Text className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200">Paste</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Scan QR code"
                className="flex-row items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-2"
                onPress={() => setQrOpen(true)}
              >
                <Ionicons color="#FFFFFF" name="qr-code-outline" size={16} />
                <Text className="text-[11px] font-bold text-white">QR</Text>
              </Pressable>
            </View>
          </View>

          <View className="flex-row gap-2">
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              className="flex-1 rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              onChangeText={setInput}
              onSubmitEditing={() => handleScanSubmit()}
              placeholder="Solana mint address or DEX link..."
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
          <View className="gap-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-950">
            <View className="items-center gap-2 py-2">
              <ActivityIndicator color="#10B981" size="large" />
              <Text className="text-center text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {slowWarmup
                  ? 'Waking CoinGecko Analyst engine...'
                  : 'Checking CoinGecko pools, Solana RPC authorities & Jupiter exit route...'}
              </Text>
              {slowWarmup && (
                <Text className="text-center text-[11px] text-neutral-500">
                  First cold request can take a few seconds. Subsequent scans render in &lt;300ms.
                </Text>
              )}
            </View>
            <CoinGeckoAttribution showVersion />
          </View>
        )}

        {scanQuery.isError && (
          <View className="gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
            <Text className="text-sm font-bold text-red-700 dark:text-red-300">Scan unavailable</Text>
            <Text className="text-xs text-red-600 dark:text-red-400">
              {scanQuery.error instanceof Error ? scanQuery.error.message : 'Unable to reach CoinGecko proxy'}
            </Text>
            <Pressable
              className="self-start rounded-lg bg-red-600 px-3 py-1.5"
              onPress={() => scanQuery.refetch()}
            >
              <Text className="text-xs font-bold text-white">Retry Scan</Text>
            </Pressable>
            <CoinGeckoAttribution showVersion />
          </View>
        )}

        {scanQuery.data && (
          <SafetyVerdictCard
            key={scanQuery.data.address}
            data={scanQuery.data}
            isSaved={isSaved}
            onToggleSave={() => {
              if (isSaved) {
                removeWatchlist(activeAddress)
              } else if (freeSlotLimitReached) {
                setInputError(
                  'Standard wallets can guard up to 3 tokens. Hold a Seeker Genesis Token (SGT) or enable SGT Preview in Portfolio for unlimited Guardian slots.'
                )
              } else {
                setInputError(null)
                upsertWatchlist({
                  address: activeAddress,
                  symbol: scanQuery.data.token.symbol,
                  name: scanQuery.data.token.name,
                  lastScore: scanQuery.data.verdict.score,
                  lastRating: scanQuery.data.verdict.rating,
                  lastPriceUsd: scanQuery.data.token.priceUsd,
                  alertPriceDropPct: 10,
                  alertScoreDropPts: 15,
                  savedAt: Date.now(),
                })
              }
            }}
          />
        )}
      </View>

      <QrScannerModal
        onClose={() => setQrOpen(false)}
        onScannedAddress={(addr) => handleScanSubmit(addr)}
        visible={qrOpen}
      />
    </ShellUiPage>
  )
}
