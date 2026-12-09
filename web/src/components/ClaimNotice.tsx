import { useEffect, useState } from 'react'
import { fetchMarket, fetchProfile, gnot } from '../lib/gno'

/**
 * "You have money waiting" is the one notification a bettor actually wants.
 * It reads the connected wallet's profile, then the markets that wallet touched,
 * and sums what is claimable right now.
 */
export default function ClaimNotice({ addr }: { addr: string | null }) {
  const [sum, setSum] = useState<{ total: number; markets: number[] } | null>(null)

  useEffect(() => {
    let live = true
    if (!addr) { setSum(null); return }
    fetchProfile(addr)
      .then(async (p) => {
        const markets = await Promise.all(p.marketIds.map((id) => fetchMarket(id, addr).catch(() => null)))
        if (!live) return
        const open = (markets.filter(Boolean) as any[]).filter((m) => (m.claimable ?? 0) > 0 && !m.claimed)
        setSum({ total: open.reduce((a, m) => a + m.claimable, 0), markets: open.map((m) => m.id) })
      })
      .catch(() => { if (live) setSum(null) })
    return () => { live = false }
  }, [addr])

  if (!addr || !sum || sum.total <= 0) return null
  return (
    <a href={`#/profile/${addr}`} className="card card-hover px-4 py-3 mb-5 flex flex-wrap items-center justify-between gap-2 border-good">
      <span className="text-sm">
        <b className="text-good num">{gnot(sum.total)}</b> is waiting for you
        {sum.markets.length > 1 ? ` across ${sum.markets.length} settled markets` : ''}.
      </span>
      <span className="text-xs text-glow">Claim it on your portfolio &rarr;</span>
    </a>
  )
}
