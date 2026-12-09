import { useEffect, useState } from 'react'
import { fetchBoard, gnot, timeLeft, type Board as BoardT } from '../lib/gno'

function OddsBar({ outcomes }: { outcomes: BoardT['markets'][0]['outcomes'] }) {
  return (
    <div className="flex flex-col gap-1 mt-3">
      {outcomes.map((o, i) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="w-20 truncate text-mute">{o.name}</span>
          <div className="bar-track flex-1 h-2">
            <div className="bar-fill" style={{ width: `${o.probBps / 100}%` }} />
          </div>
          <span className="w-10 text-right text-cream">{(o.probBps / 100).toFixed(0)}%</span>
          <span className="w-14 text-right text-glow">{o.multiplier}</span>
        </div>
      ))}
    </div>
  )
}

export default function Board() {
  const [board, setBoard] = useState<BoardT | null>(null)
  const [err, setErr] = useState('')
  const [cat, setCat] = useState('all')

  useEffect(() => {
    const load = () => fetchBoard().then(setBoard).catch((e) => setErr(String(e)))
    load()
    const t = setInterval(load, 15_000)
    return () => clearInterval(t)
  }, [])

  if (err) return <p className="text-bad mt-8">Could not reach the tavern chain: {err}</p>
  if (!board) return <p className="text-mute mt-8">Raising tankards...</p>

  const cats = ['all', ...Array.from(new Set(board.markets.map((m) => m.category)))]
  const inCat = (m: { category: string }) => cat === 'all' || m.category === cat
  const totalStaked = board.markets.reduce((a, m) => a + m.totalPool, 0)
  const open = board.markets.filter((m) => m.status === 'open' && inCat(m))
  const settled = board.markets.filter((m) => m.status !== 'open' && inCat(m))

  return (
    <div>
      <div className="flex items-baseline justify-between mt-4 mb-4">
        <h1 className="font-display text-3xl">Open markets</h1>
        <p className="text-mute text-sm">house fee {(board.feeBps / 100).toFixed(0)}% on the losing side</p>
      </div>
      <p className="text-mute text-xs mb-3">{board.count} markets · {gnot(totalStaked)} ever staked</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`text-xs px-3 py-1 rounded-full border ${cat === c ? 'border-glow text-glow' : 'border-edge text-mute'}`}>{c}</button>
        ))}
      </div>
      {open.length === 0 && <p className="text-mute">No open markets right now. The barkeep is chalking up the next one.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {open.map((m) => (
          <a key={m.id} href={`#/market/${m.id}`} className="card p-5 block hover:border-deep transition-colors">
            <div className="flex justify-between items-start gap-3">
              <h2 className="font-display text-xl leading-snug">{m.question}</h2>
              <span className="text-xs text-mute whitespace-nowrap">{m.acceptingBets ? timeLeft(m.closeTime) : 'awaiting result'}</span>
            </div>
            <OddsBar outcomes={m.outcomes} />
            <div className="flex justify-between mt-3 text-xs text-mute">
              <span>{m.category}</span>
              <span>{gnot(m.totalPool)} staked · {m.bettors} at the bar</span>
            </div>
          </a>
        ))}
      </div>

      {settled.length > 0 && (
        <>
          <h2 className="font-display text-2xl mt-10 mb-4">Settled</h2>
          <div className="grid gap-3">
            {settled.map((m) => (
              <a key={m.id} href={`#/market/${m.id}`} className="card p-4 flex justify-between items-center opacity-80 hover:opacity-100">
                <div>
                  <span className="font-display">{m.question}</span>
                  <span className="text-xs text-mute ml-3">{gnot(m.totalPool)} pool</span>
                </div>
                <span className={`text-xs px-2 py-1 rounded ${m.status === 'resolved' ? 'text-good' : 'text-bad'}`}>
                  {m.status === 'resolved' ? `won: ${m.outcomes[m.winningOutcome]?.name}` : 'void - refunded'}
                </span>
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
