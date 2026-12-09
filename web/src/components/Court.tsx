import { useEffect, useState } from 'react'
import { fetchBoard, gnot, shortAddr, countdown, type Market } from '../lib/gno'
import { Pill, Empty, Skeleton } from './ui'

export default function Court({ addr: _a }: { addr: string | null }) {
  const [ms, setMs] = useState<Market[] | null>(null)
  useEffect(() => { fetchBoard().then((b) => setMs(b.markets)).catch(() => setMs([])) }, [])
  const group = (ph: string[]) => (ms ?? []).filter((m) => ph.includes(m.phase))
  const Section = ({ title, hint, list }: { title: string; hint: string; list: Market[] }) => (
    <section className="mt-8">
      <h2 className="font-display text-2xl">{title}</h2><p className="text-sm text-mute mb-3">{hint}</p>
      {list.length === 0 ? <Empty title="Nothing here" /> : <div className="grid gap-2">{list.map((m) => (
        <a key={m.id} href={`#/market/${m.id}`} className="card card-hover px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-display">{m.question}</span>
          <span className="flex items-center gap-3 text-xs text-mute"><Pill phase={m.phase} />{m.proposal && <span>{shortAddr(m.proposal.by)} · {gnot(m.proposal.bond)} · ends {countdown(m.proposal.endsAt)}</span>}</span>
        </a>))}</div>}
    </section>
  )
  return (
    <div className="pt-10">
      <h1 className="font-display text-4xl">The Tavern Court</h1>
      <p className="text-cream/70 max-w-2xl mt-2">Nobody trusts a single oracle. Anyone proposes a result with a bond, anyone can dispute with a bigger one, and if the court stays silent for 14 days everything is refunded. Honest solvers earn a quarter of the fee.</p>
      {!ms ? <Skeleton className="h-40 mt-8" /> : (<>
        <Section title="Needs a proposal" hint="Betting closed. Be first, earn the solver cut." list={group(['awaiting'])} />
        <Section title="Challenge window" hint="Dispute if the proposal is wrong." list={group(['proposed', 'finalizable'])} />
        <Section title="In court" hint="Waiting for the ruling." list={group(['disputed'])} />
      </>)}
    </div>
  )
}
