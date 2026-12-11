import { Linking, Pressable, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'

const COINGECKO_API_URL = 'https://www.coingecko.com/en/api'

interface CoinGeckoAttributionProps {
  label?: string
  showVersion?: boolean
  onLongPress?: () => void
}

export function CoinGeckoAttribution({
  label = 'Data powered by CoinGecko API',
  showVersion = false,
  onLongPress,
}: CoinGeckoAttributionProps) {
  return (
    <View className="flex-row flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
      <Pressable
        accessibilityRole="link"
        className="flex-row items-center gap-1"
        onLongPress={onLongPress}
        onPress={() => Linking.openURL(COINGECKO_API_URL).catch(() => {})}
      >
        <Text className="text-[11px] font-medium text-emerald-700 underline dark:text-emerald-400">{label}</Text>
        <Ionicons color="#10B981" name="open-outline" size={11} />
      </Pressable>
      {showVersion && <Text className="text-[11px] text-neutral-400">RugLens v1.2.0</Text>}
    </View>
  )
}
