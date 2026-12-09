import { useEffect, useState } from 'react'
import { fetchBoard, gnot, countdown, type Market } from '../lib/gno'
import { Pill, Empty, ErrorBox, Skeleton } from './ui'

export default function Court({ addr: _a }: { addr: string | null }) {
  const [ms, setMs] = useState<Market[] | null>(null)
  const [err, setErr] = useState('')
  const load = () => fetchBoard().then((b) => { setMs(b.markets); setErr('') }).catch((e) => { setMs(null); setErr(String(e?.message ?? e)) })
  useEffect(() => { load() }, [])
  const group = (ph: string[]) => (ms ?? []).filter((m) => ph.includes(m.phase))
  const Section = ({ title, hint, list }: { title: string; hint: string; list: Market[] }) => (
    <section className="mt-8">
      <h2 className="font-display text-2xl">{title}</h2><p className="text-sm text-mute mb-3">{hint}</p>
      {list.length === 0 ? <Empty title="Nothing here" /> : <div className="grid gap-2">{list.map((m) => (
        <a key={m.id} href={`#/market/${m.id}`} className="card card-hover px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-display">{m.question}</span>
          <span className="flex items-center gap-3 text-xs text-mute"><Pill phase={m.phase} />{m.claims.length > 0 && <span>{m.claims.length} claim{m.claims.length > 1 ? 's' : ''} · latest {gnot(m.claims[m.claims.length - 1].bond)} · ends {countdown(m.claims[m.claims.length - 1].endsAt)}</span>}</span>
        </a>))}</div>}
    </section>
  )
  return (
    <div className="pt-10">
      <h1 className="font-display text-4xl">The Tavern Court</h1>
      <p className="text-cream/70 max-w-2xl mt-2">Nobody trusts a single oracle. Anyone proposes a result with a bond, anyone can counter with double the bond, and after three claims the barkeep rules. If the court stays silent for 14 days everything is refunded. Honest solvers earn a quarter of the fee.</p>
      {err ? <ErrorBox message={err} retry={load} realm="g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3" /> : null}
      {!ms ? <Skeleton className="h-40 mt-8" /> : (<>
        <Section title="Needs a proposal" hint="Betting closed. Be first, earn the solver cut." list={group(['awaiting'])} />
        <Section title="Challenge rounds" hint="Counter a claim with double the bond." list={group(['proposed', 'finalizable', 'disputed'])} />
        <Section title="In court" hint="Waiting for the ruling." list={group(['court'])} />
      </>)}
    </div>
  )
}
