import { useEffect, useState } from 'react'
import { fetchBoard, fetchPositions, gnot, timeLeft, type Market } from '../lib/gno'

interface Row { market: Market; stake: number; claimable: number; claimed: boolean }

export default function Portfolio({ addr }: { addr: string | null }) {
  const [rows, setRows] = useState<Row[] | null>(null)

  useEffect(() => {
    if (!addr) return
    ;(async () => {
      const b = await fetchBoard()
      const out: Row[] = []
      for (const m of b.markets) {
        try {
          const p = await fetchPositions(m.id, addr)
          const stake = p.positions.reduce((a, x) => a + x, 0)
          if (stake > 0 || (p.claimable ?? 0) > 0) {
            out.push({ market: m, stake, claimable: p.claimable ?? 0, claimed: p.claimed })
          }
        } catch { /* market gone */ }
      }
      setRows(out)
    })()
  }, [addr])

  if (!addr) return <p className="text-mute mt-8">Connect your wallet to see your tankards.</p>
  if (!rows) return <p className="text-mute mt-8">Counting your coins...</p>
  if (rows.length === 0) return <p className="text-mute mt-8">No stakes yet. Pull up a stool on the board.</p>

  return (
    <div className="mt-4">
      <h1 className="font-display text-3xl mb-4">My tankards</h1>
      <div className="grid gap-3">
        {rows.map(({ market: m, stake, claimable, claimed }) => (
          <a key={m.id} href={`#/market/${m.id}`} className="card p-4 flex justify-between items-center">
            <div>
              <span className="font-display">{m.question}</span>
              <div className="text-xs text-mute mt-1">
                staked {gnot(stake)} · {m.status === 'open' ? timeLeft(m.closeTime) : m.status}
              </div>
            </div>
            <span className={`text-sm ${claimable > 0 && !claimed ? 'text-glow' : 'text-mute'}`}>
              {claimable > 0 && !claimed ? `claim ${gnot(claimable)}` : claimed ? 'claimed' : ' riding'}
            </span>
          </a>
        ))}
      </div>
    </div>
  )
}
