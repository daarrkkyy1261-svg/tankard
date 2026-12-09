import { useEffect, useState } from 'react'
import {
  fetchMarket, fetchPositions, placeBet, claim,
  gnot, timeLeft, marketUrl, type Market as MarketT, type Positions,
} from '../lib/gno'

export default function Market({ id, addr }: { id: number; addr: string | null }) {
  const [m, setM] = useState<MarketT | null>(null)
  const [pos, setPos] = useState<Positions | null>(null)
  const [outcome, setOutcome] = useState(0)
  const [amount, setAmount] = useState('1')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  const load = () => {
    fetchMarket(id, addr ?? undefined).then(setM).catch((e) => setErr(String(e)))
    if (addr) fetchPositions(id, addr).then(setPos).catch(() => setPos(null))
  }
  useEffect(() => {
    load()
    const t = setInterval(load, 15_000)
    return () => clearInterval(t)
  }, [id, addr])

  if (err) return <p className="text-bad mt-8">{err}</p>
  if (!m) return <p className="text-mute mt-8">Pouring...</p>

  const stakeU = Math.floor(parseFloat(amount) * 1e6)
  const preview = (() => {
    if (!stakeU || stakeU <= 0 || !m.outcomes[outcome]) return 0
    const winPool = m.outcomes[outcome].pool + stakeU
    const losing = m.totalPool - m.outcomes[outcome].pool
    // estimate at current pools, 2% fee on the losing side (parimutuel: odds move as others bet)
    return Math.floor(stakeU + (losing * 0.98 * stakeU) / winPool)
  })()
  const myTotal = pos ? pos.positions.reduce((a, b) => a + b, 0) : 0
  const claimable = pos?.claimable ?? 0

  const bet = async () => {
    if (!addr) return setNote('Connect your wallet first.')
    const ugnot = Math.floor(parseFloat(amount) * 1e6)
    if (!ugnot || ugnot < m.minBet) return setNote(`Minimum stake is ${gnot(m.minBet)}.`)
    setBusy(true); setNote('')
    try {
      await placeBet(addr, m.id, outcome, ugnot)
      setNote('Bet placed. The barkeep chalks it up.')
      setTimeout(load, 3000)
    } catch (e: any) {
      setNote(e?.message ?? 'Bet failed')
    } finally { setBusy(false) }
  }

  const doClaim = async () => {
    if (!addr) return
    setBusy(true); setNote('')
    try {
      await claim(addr, m.id)
      setNote(`${gnot(claimable)} claimed. Cheers!`)
      setTimeout(load, 3000)
    } catch (e: any) {
      setNote(e?.message ?? 'Claim failed')
    } finally { setBusy(false) }
  }

  return (
    <div className="mt-4">
      <a href="#/" className="text-mute text-sm">&larr; all markets</a>
      <div className="card p-6 mt-3">
        <div className="flex justify-between items-start gap-4">
          <h1 className="font-display text-3xl leading-snug">{m.question}</h1>
          <span className={`text-xs px-2 py-1 rounded whitespace-nowrap ${m.status === 'open' ? 'text-glow' : m.status === 'resolved' ? 'text-good' : 'text-bad'}`}>
            {m.status === 'open' ? timeLeft(m.closeTime) : m.status}
          </span>
        </div>
        <p className="text-mute text-sm mt-1">
          {m.category} · resolves on {m.source} · min stake {gnot(m.minBet)} ·{' '}
          <a className="underline" href={marketUrl(m.id)} target="_blank" rel="noreferrer">view on gnoweb</a>
        </p>
        {m.resolutionNote && <p className="text-cream text-sm mt-2">Evidence: {m.resolutionNote}</p>}

        <div className="grid gap-3 mt-6">
          {m.outcomes.map((o, i) => {
            const winner = m.status === 'resolved' && i === m.winningOutcome
            const selected = outcome === i
            return (
              <button
                key={i}
                disabled={!m.acceptingBets}
                onClick={() => setOutcome(i)}
                className={`card p-4 text-left transition-colors ${selected && m.acceptingBets ? 'border-deep' : ''} ${winner ? 'border-good' : ''}`}
              >
                <div className="flex justify-between items-center">
                  <span className="font-display text-lg">{o.name} {winner && '· winner'}</span>
                  <span className="text-glow text-sm">{o.multiplier}</span>
                </div>
                <div className="bar-track h-2 mt-2">
                  <div className="bar-fill" style={{ width: `${o.probBps / 100}%` }} />
                </div>
                <div className="flex justify-between text-xs text-mute mt-1">
                  <span>{(o.probBps / 100).toFixed(1)}% implied</span>
                  <span>{gnot(o.pool)} staked{o.myStake ? ` · you: ${gnot(o.myStake)}` : ''}</span>
                </div>
              </button>
            )
          })}
        </div>

        {m.acceptingBets && (
          <div className="flex gap-3 mt-6 items-end">
            <div className="flex-1">
              <label className="text-xs text-mute">Stake (GNOT)</label>
              <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min="0" step="0.1" />
            </div>
            {preview && <span className="text-xs text-mute self-center">wins ~{gnot(preview)} if right</span>}
            <button className="btn btn-primary" disabled={busy} onClick={bet}>
              {busy ? 'Placing...' : `Bet on ${m.outcomes[outcome]?.name}`}
            </button>
          </div>
        )}

        {claimable > 0 && !pos?.claimed && (
          <button className="btn btn-primary mt-6 w-full" disabled={busy} onClick={doClaim}>
            {m.status === 'void' ? `Claim refund (${gnot(claimable)})` : `Claim winnings (${gnot(claimable)})`}
          </button>
        )}
        {pos?.claimed && <p className="text-good text-sm mt-4">Winnings claimed.</p>}
        {myTotal > 0 && m.status === 'open' && (
          <p className="text-mute text-sm mt-4">Your stake on this market: {gnot(myTotal)}</p>
        )}
        {note && <p className="text-glow text-sm mt-4">{note}</p>}
      </div>
    </div>
  )
}
