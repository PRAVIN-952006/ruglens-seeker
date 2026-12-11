import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

const GUARDIAN_CHANNEL_ID = 'ruglens-guardian'
const ANDROID_IMPORTANCE_MAX = 5

let handlerConfigured = false

function ensureNotificationHandler() {
  if (handlerConfigured) return
  handlerConfigured = true
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    })
  } catch {
    // Graceful no-op on Android builds without push notification runtime
  }
}

export async function ensureGuardianNotificationChannel(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(GUARDIAN_CHANNEL_ID, {
      name: 'RugLens Guardian Alerts',
      importance: ANDROID_IMPORTANCE_MAX,
      vibrationPattern: [0, 180, 90, 180, 90, 240],
      lightColor: '#EF4444',
    })
  }

  const existing = await Notifications.getPermissionsAsync()
  if (existing.status === 'granted') return true

  const requested = await Notifications.requestPermissionsAsync()
  return requested.status === 'granted'
}

export async function fireGuardianNotification({
  title,
  body,
  address,
}: {
  title: string
  body: string
  address: string
}): Promise<boolean> {
  try {
    ensureNotificationHandler()
    const granted = await ensureGuardianNotificationChannel()
    if (!granted) return false

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { address, type: 'guardian_alert' },
        sound: true,
        ...(Platform.OS === 'android' ? { channelId: GUARDIAN_CHANNEL_ID } : {}),
      },
      trigger: null,
    })
    return true
  } catch {
    return false
  }
}
