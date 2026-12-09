import { useState } from 'react'
import { createMarket, CREATOR_BOND, gnot } from '../lib/gno'
import { useToast } from './ui'

const CATS = ['crypto', 'tech', 'gno', 'sports', 'culture', 'other']
const WINDOWS: [string, number][] = [['10 minutes (demo)', 600], ['1 hour', 3600], ['6 hours', 21600], ['24 hours', 86400]]

export default function Create({ addr }: { addr: string | null }) {
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [q, setQ] = useState('')
  const [outs, setOuts] = useState(['Yes', 'No'])
  const [cat, setCat] = useState('crypto')
  const [src, setSrc] = useState('')
  const [close, setClose] = useState(() => new Date(Date.now() + 86400_000 * 2 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16))
  const [minBet, setMinBet] = useState('0.5')
  const [win, setWin] = useState(3600)
  const [busy, setBusy] = useState(false)

  const clean = outs.map((s) => s.trim()).filter(Boolean)
  const closeUnix = Math.floor(new Date(close).getTime() / 1000)
  const errs: string[] = []
  if (q.trim().length < 10 || !q.trim().endsWith('?')) errs.push('Write the question in full, ending with "?".')
  if (clean.length < 2 || new Set(clean.map((s) => s.toLowerCase())).size !== clean.length) errs.push('Need at least 2 distinct outcomes.')
  if (clean.some((s) => s.includes(','))) errs.push('Outcomes cannot contain commas.')
  if (src.trim().length < 3) errs.push('Name the source that decides the result.')
  if (!(closeUnix > Date.now() / 1000 + 300)) errs.push('Close time must be at least 5 minutes away.')

  const submit = async () => {
    if (!addr) return toast('err', 'Connect your wallet first.')
    setBusy(true)
    try {
      await createMarket(addr, q.trim(), clean.join(','), cat, src.trim(), closeUnix, Math.floor(parseFloat(minBet) * 1e6), win)
      toast('ok', 'Market opened. It shows on the board in a few seconds.')
      setTimeout(() => { window.location.hash = '#/' }, 2500)
    } catch (e: any) { toast('err', e?.message ?? 'Transaction failed') } finally { setBusy(false) }
  }

  return (
    <div className="pt-10 max-w-2xl mx-auto">
      <h1 className="font-display text-4xl mb-1">Open a market</h1>
      <p className="text-mute mb-6">Anyone can. You post a {gnot(CREATOR_BOND)} bond, refunded when the market settles, forfeited if nobody ever resolves it. You earn a quarter of the fee.</p>
      <div className="flex gap-2 mb-6" role="group" aria-label="Steps">{['Question', 'Rules', 'Review'].map((s, i) => <button key={s} onClick={() => setStep(i)} aria-current={step === i ? 'step' : undefined} className={`flex-1 text-sm py-2 rounded-full border ${step === i ? 'border-glow text-glow' : 'border-edge text-mute'}`}>{i + 1}. {s}</button>)}</div>
      <div className="card p-6 grid gap-4">
        {step === 0 && (<>
          <div><label className="field" htmlFor="q">Question</label><input id="q" value={q} maxLength={140} aria-describedby="q-help" onChange={(e) => setQ(e.target.value)} placeholder="Will gno.land mainnet launch before July 2027?" />
            <p className="text-xs text-mute mt-1" id="q-help">Write it so a stranger can settle it: a full question ending in "?", with a date or a threshold in it.</p></div>
          <div><label className="field">Outcomes</label>
            {outs.map((o, i) => <div key={i} className="flex gap-2 mb-2"><input aria-label={`Outcome ${i + 1}`} value={o} onChange={(e) => setOuts(outs.map((x, j) => (j === i ? e.target.value : x)))} />{outs.length > 2 && <button className="btn btn-ghost" aria-label={`Remove outcome ${i + 1}`} onClick={() => setOuts(outs.filter((_, j) => j !== i))}>x</button>}</div>)}
            {outs.length < 6 && <button className="btn btn-ghost text-xs" onClick={() => setOuts([...outs, ''])}>+ add outcome</button>}
          </div>
          <div><span className="field">Category</span><div className="flex flex-wrap gap-2" role="group" aria-label="Category">{CATS.map((c) => <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={`text-xs px-3 py-1.5 rounded-full border ${cat === c ? 'border-glow text-glow' : 'border-edge text-mute'}`}>{c}</button>)}</div></div>
        </>)}
        {step === 1 && (<>
          <div><label className="field" htmlFor="src">Resolution source</label><input id="src" value={src} aria-describedby="src-help" onChange={(e) => setSrc(e.target.value)} placeholder="e.g. coingecko.com daily close, gno.land blog" />
            <p className="text-xs text-mute mt-1" id="src-help">The page a stranger would open to check the result. Whoever proposes the outcome cites it, and anyone can dispute them.</p></div>
          <div><label className="field" htmlFor="close">Betting closes</label><input id="close" type="datetime-local" value={close} onChange={(e) => setClose(e.target.value)} /></div>
          <div><label className="field" htmlFor="minbet">Minimum bet (GNOT)</label><input id="minbet" type="number" inputMode="decimal" min="0.1" step="0.1" value={minBet} onChange={(e) => setMinBet(e.target.value)} /></div>
          <div><span className="field">Challenge window after a proposal</span><div className="flex flex-wrap gap-2" role="group" aria-label="Challenge window">{WINDOWS.map(([l, s]) => <button key={s} onClick={() => setWin(s)} aria-pressed={win === s} className={`text-xs px-3 py-1.5 rounded-full border ${win === s ? 'border-glow text-glow' : 'border-edge text-mute'}`}>{l}</button>)}</div>
            <p className="text-xs text-mute mt-1">How long someone has to counter the proposed result. Short windows settle fast; long ones leave room for a slow source.</p></div>
        </>)}
        {step === 2 && (<>
          <div className="text-sm grid gap-2">
            <div><span className="text-mute">Question </span>{q || '-'}</div>
            <div><span className="text-mute">Outcomes </span>{clean.join(' / ')}</div>
            <div><span className="text-mute">Source </span>{src || '-'} · {cat}</div>
            <div><span className="text-mute">Closes </span>{new Date(close).toLocaleString()}</div>
            <div><span className="text-mute">Bond </span>{gnot(CREATOR_BOND)} (sent with the transaction)</div>
          </div>
          <div aria-live="polite">{errs.map((e) => <p key={e} className="text-bad text-sm">{e}</p>)}</div>
          <button className="btn btn-primary" disabled={busy || errs.length > 0} onClick={submit}>{busy ? 'Confirm in wallet...' : 'Open market'}</button>
        </>)}
        <div className="flex justify-between">
          <button className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
          {step < 2 && <button className="btn btn-primary" onClick={() => setStep(step + 1)}>Next</button>}
        </div>
      </div>
    </div>
  )
}
