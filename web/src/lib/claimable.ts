import { useEffect, useState } from 'react'
import { fetchMarket, fetchProfile } from './gno'

export interface Claimable { total: number; markets: number[] }

/**
 * What the connected wallet can claim right now. One place computes it, so the
 * header badge and the board banner can never disagree. Polls slowly: winnings
 * appear when a market settles, which is not a second-by-second event.
 */
export function useClaimable(addr: string | null, everyMs = 60_000): Claimable | null {
  const [sum, setSum] = useState<Claimable | null>(null)
  useEffect(() => {
    let live = true
    if (!addr) { setSum(null); return }
    const load = () => {
      fetchProfile(addr)
        .then(async (p) => {
          const markets = await Promise.all(p.marketIds.map((id) => fetchMarket(id, addr).catch(() => null)))
          if (!live) return
          const open = (markets.filter(Boolean) as any[]).filter((m) => (m.claimable ?? 0) > 0 && !m.claimed)
          setSum({ total: open.reduce((a, m) => a + m.claimable, 0), markets: open.map((m) => m.id) })
        })
        .catch(() => { if (live) setSum(null) })
    }
    load()
    const t = setInterval(load, everyMs)
    return () => { live = false; clearInterval(t) }
  }, [addr, everyMs])
  return sum
}
