import { getPrimarySkrDomain } from '@solana-mobile/skr-domain'
import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token'
import type { Address } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { mainnetRpc } from '@/features/wallet/data-access/mainnet-rpc'

export interface SeekerIdentityResult {
  skrDomain: string | null
  hasSgt: boolean
  sgtMemberNumber: string | null
}

export function useSeekerIdentity(address: Address | undefined) {
  return useQuery<SeekerIdentityResult>({
    queryKey: ['seeker-identity', address],
    enabled: Boolean(address),
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      if (!address) return { skrDomain: null, hasSgt: false, sgtMemberNumber: null }
      const [domainRes, sgtRes] = await Promise.allSettled([
        getPrimarySkrDomain(mainnetRpc, address),
        getSeekerGenesisTokens(mainnetRpc, address),
      ])

      const skrDomain = domainRes.status === 'fulfilled' ? domainRes.value : null
      const sgts = sgtRes.status === 'fulfilled' ? sgtRes.value : []
      return {
        skrDomain: skrDomain ?? null,
        hasSgt: sgts.length > 0,
        sgtMemberNumber: sgts.length > 0 ? sgts[0].memberNumber.toString() : null,
      }
    },
  })
}
