import { useRef } from 'react'
import { Modal, Pressable, Text, Vibration, View } from 'react-native'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import Ionicons from '@expo/vector-icons/Ionicons'
import { extractSolanaAddress } from '@/features/ruglens/data-access/ruglens-api'

interface QrScannerModalProps {
  visible: boolean
  onClose: () => void
  onScannedAddress: (address: string) => void
}

export function QrScannerModal({ visible, onClose, onScannedAddress }: QrScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions()
  const handledRef = useRef(false)

  function handleBarcode(result: BarcodeScanningResult) {
    if (handledRef.current) return
    const addr = extractSolanaAddress(result.data || '')
    if (!addr) return
    handledRef.current = true
    Vibration.vibrate(45)
    onScannedAddress(addr)
    onClose()
    setTimeout(() => {
      handledRef.current = false
    }, 800)
  }

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent={false} visible={visible}>
      <View className="flex-1 bg-black">
        <View className="flex-row items-center justify-between px-5 pb-3 pt-12">
          <View>
            <Text className="text-base font-extrabold text-white">Scan Solana Token QR</Text>
            <Text className="text-xs text-neutral-400">
              Supports raw mints, Solana Pay QRs &amp; DexScreener links
            </Text>
          </View>
          <Pressable className="rounded-full bg-neutral-800 p-2.5" onPress={onClose}>
            <Ionicons color="#FFFFFF" name="close" size={20} />
          </Pressable>
        </View>

        {!permission ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-sm text-neutral-400">Checking camera permission...</Text>
          </View>
        ) : !permission.granted ? (
          <View className="flex-1 items-center justify-center gap-4 px-6">
            <Ionicons color="#10B981" name="camera-outline" size={48} />
            <Text className="text-center text-base font-bold text-white">Camera Permission Needed</Text>
            <Text className="text-center text-xs text-neutral-400">
              RugLens uses your phone camera only to read Solana token mint QR codes locally on-device.
            </Text>
            <Pressable className="rounded-xl bg-emerald-600 px-6 py-3" onPress={requestPermission}>
              <Text className="text-sm font-bold text-white">Enable Camera</Text>
            </Pressable>
          </View>
        ) : (
          <View className="flex-1 overflow-hidden">
            <CameraView
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              facing="back"
              onBarcodeScanned={handleBarcode}
              style={{ flex: 1 }}
            />
            <View className="pointer-events-none absolute inset-0 items-center justify-center">
              <View className="h-60 w-60 rounded-3xl border-2 border-emerald-400 bg-transparent" />
              <Text className="mt-4 rounded-full bg-black/70 px-4 py-1.5 text-xs font-semibold text-emerald-300">
                Point at any Solana token QR code
              </Text>
            </View>
          </View>
        )}
      </View>
    </Modal>
  )
}
