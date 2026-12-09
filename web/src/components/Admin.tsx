import { useEffect, useState } from 'react'
import { ADMIN, createMarketTx, resolveTx, voidTx, fetchBoard, type Market } from '../lib/gno'

export default function Admin({ addr }: { addr: string | null }) {
  const [markets, setMarkets] = useState<Market[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState({ q: '', outcomes: 'Yes,No', cat: 'general', src: '', close: '', minBet: '0.1' })
  const [res, setRes] = useState<Record<number, { win: number; note: string }>>({})

  const load = () => fetchBoard().then((b) => setMarkets(b.markets)).catch((e) => setNote(String(e)))
  useEffect(() => { load() }, [])

  if (!addr) return <p className="text-mute mt-8">Connect your wallet to reach the barkeep's desk.</p>
  if (addr !== ADMIN) return <p className="text-mute mt-8">Only the barkeep (realm admin) can open markets or settle them. Everyone else: pull up a stool on the board.</p>

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setNote('')
    try { await fn(); setNote(ok); setTimeout(load, 3000) }
    catch (e: any) { setNote(e?.message ?? 'Transaction failed') }
    finally { setBusy(false) }
  }

  const create = () => {
    const closeUnix = Math.floor(new Date(f.close).getTime() / 1000)
    const minBet = Math.floor(parseFloat(f.minBet) * 1e6)
    const names = f.outcomes.split(',').map((s) => s.trim()).filter(Boolean)
    if (f.q.trim().length < 5) return setNote('Write the question out properly.')
    if (names.length < 2) return setNote('Need at least two outcomes, comma separated.')
    if (!closeUnix || closeUnix * 1000 < Date.now()) return setNote('Pick a close time in the future.')
    if (!minBet || minBet < 1) return setNote('Minimum stake must be positive.')
    run(() => createMarketTx(addr, f.q.trim(), names.join(','), f.cat.trim() || 'general', f.src.trim(), closeUnix, minBet), 'Market opened.')
  }

  const now = Date.now() / 1000
  const toSettle = markets.filter((m) => m.status === 'open' && m.closeTime < now)

  return (
    <div className="mt-4">
      <h1 className="font-display text-3xl mb-4">Barkeep's desk</h1>
      <div className="card p-4 grid gap-2 mb-6">
        <h2 className="font-display text-xl">Open a market</h2>
        <input className="input" placeholder="Question" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <input className="input" placeholder="Outcomes, comma separated" value={f.outcomes} onChange={(e) => setF({ ...f, outcomes: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <input className="input" placeholder="Category" value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })} />
          <input className="input" placeholder="Resolution source" value={f.src} onChange={(e) => setF({ ...f, src: e.target.value })} />
          <input className="input" type="datetime-local" value={f.close} onChange={(e) => setF({ ...f, close: e.target.value })} />
          <input className="input" placeholder="Min stake (GNOT)" value={f.minBet} onChange={(e) => setF({ ...f, minBet: e.target.value })} />
        </div>
        <button className="btn btn-primary" disabled={busy} onClick={create}>Open market</button>
      </div>
      <h2 className="font-display text-xl mb-2">Waiting to be settled ({toSettle.length})</h2>
      <div className="grid gap-3">
        {toSettle.map((m) => {
          const r = res[m.id] ?? { win: 0, note: '' }
          return (
            <div key={m.id} className="card p-4 grid gap-2">
              <span className="font-display">#{m.id} {m.question}</span>
              <select className="input" value={r.win} onChange={(e) => setRes({ ...res, [m.id]: { ...r, win: Number(e.target.value) } })}>
                {m.outcomes.map((o, i) => <option key={i} value={i}>{o.name}</option>)}
              </select>
              <input className="input" placeholder="Evidence note (stored on-chain)" value={r.note} onChange={(e) => setRes({ ...res, [m.id]: { ...r, note: e.target.value } })} />
              <div className="flex gap-2">
                <button className="btn btn-primary" disabled={busy || r.note.trim().length < 3} onClick={() => run(() => resolveTx(addr, m.id, r.win, r.note.trim()), `Market ${m.id} resolved.`)}>Resolve</button>
                <button className="btn" disabled={busy || r.note.trim().length < 3} onClick={() => run(() => voidTx(addr, m.id, r.note.trim()), `Market ${m.id} voided, stakes refundable.`)}>Void and refund</button>
              </div>
            </div>
          )
        })}
        {toSettle.length === 0 && <p className="text-mute">Nothing past its closing time.</p>}
      </div>
      {note && <p className="text-glow mt-4">{note}</p>}
    </div>
  )
}
