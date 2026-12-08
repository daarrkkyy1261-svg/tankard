import { useEffect, useState } from 'react'
import { fetchLeaderboard, gnot, shortAddr, type Winner } from '../lib/gno'

export default function Leaderboard() {
  const [winners, setWinners] = useState<Winner[] | null>(null)
  useEffect(() => { fetchLeaderboard(20).then(setWinners).catch(() => setWinners([])) }, [])

  if (!winners) return <p className="text-mute mt-8">Reading the wall of fame...</p>

  return (
    <div className="mt-4">
      <h1 className="font-display text-3xl mb-1">Leaderboard</h1>
      <p className="text-mute text-sm mb-4">Net winnings across every settled market at the tavern.</p>
      {winners.length === 0 && <p className="text-mute">No winners yet. The first settled market starts the legend.</p>}
      <div className="grid gap-2">
        {winners.map((w, i) => (
          <div key={w.address} className="card p-4 flex items-center gap-4">
            <span className="font-display text-xl w-8 text-glow">{i + 1}</span>
            <span className="flex-1 text-cream text-sm">{shortAddr(w.address)}</span>
            <span className="text-xs text-mute">staked {gnot(w.staked)}</span>
            <span className={`font-display ${w.netWon >= 0 ? 'text-good' : 'text-bad'}`}>
              {w.netWon >= 0 ? '+' : ''}{gnot(w.netWon)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
