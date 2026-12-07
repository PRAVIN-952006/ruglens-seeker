import { Text, View } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'
import { formatUsdCompact } from '@/features/ruglens/data-access/ruglens-api'

interface SparklineChartProps {
  ohlcv: number[][]
  height?: number
}

export function SparklineChart({ ohlcv, height = 96 }: SparklineChartProps) {
  const closes = ohlcv.map((row) => Number(row[4] ?? 0)).filter((v) => Number.isFinite(v) && v > 0)

  if (closes.length < 2) {
    return (
      <View className="items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 py-5 dark:border-neutral-800 dark:bg-neutral-900">
        <Text className="text-xs text-neutral-500">24h OHLCV candles unavailable for this pool</Text>
      </View>
    )
  }

  const width = 300
  const padY = 8
  const min = Math.min(...closes)
  const max = Math.max(...closes)
  const span = max - min || min * 0.01 || 1
  const isUp = closes[closes.length - 1] >= closes[0]
  const stroke = isUp ? '#10B981' : '#EF4444'

  const points = closes.map((val, idx) => {
    const x = (idx / (closes.length - 1)) * width
    const y = padY + (1 - (val - min) / span) * (height - padY * 2)
    return { x, y }
  })

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`

  return (
    <View className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="text-xs font-medium text-neutral-500">24h Pool OHLCV ({closes.length}h)</Text>
        <Text className="text-xs text-neutral-500">
          L {formatUsdCompact(min)} · H {formatUsdCompact(max)}
        </Text>
      </View>
      <Svg height={height} viewBox={`0 0 ${width} ${height}`} width="100%">
        <Defs>
          <LinearGradient id="cgSparkFill" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <Stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </LinearGradient>
        </Defs>
        <Path d={areaPath} fill="url(#cgSparkFill)" />
        <Path d={linePath} fill="none" stroke={stroke} strokeWidth={2.5} />
      </Svg>
    </View>
  )
}
