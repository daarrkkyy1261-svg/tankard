import { gnot } from '../lib/gno'
import type { Claimable } from '../lib/claimable'

/**
 * "You have money waiting" is the one notification a bettor actually wants.
 * The value is computed once in App and shared with the header badge.
 */
export default function ClaimNotice({ addr, sum }: { addr: string | null; sum: Claimable | null }) {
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
