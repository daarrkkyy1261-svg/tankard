import { useEffect, useState } from 'react'
import { fetchBoard, gnot, countdown, shortAddr, type Market, type Claim } from '../lib/gno'
import { Pill, Empty, ErrorBox, Skeleton } from './ui'

const BARKEEP = 'g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq'

/** One case: the claim chain on the table, the money at stake, and the clock. */
function Case({ m }: { m: Market }) {
  const claims: Claim[] = m.claims
  const last = claims[claims.length - 1]
  const bonds = claims.reduce((a, c) => a + c.bond, 0)
  const closed = m.phase === 'resolved' || m.phase === 'void'
  const next =
    m.phase === 'awaiting' ? `Be the first to propose; bond ${gnot(m.nextBond || 1_000_000)}`
      : m.phase === 'finalizable' ? 'Nobody countered. Finalize and pay out'
        : m.phase === 'court' ? 'The barkeep rules'
          : closed ? 'Settled'
            : `Counter with ${gnot(m.nextBond)} (double the last bond)`
  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <a href={`#/market/${m.id}`} className="font-display text-lg hover:text-glow">{m.question}</a>
        <span className="flex items-center gap-2 text-xs text-mute"><Pill phase={m.phase} /><span className="num">#{m.id}</span></span>
      </div>
      {claims.length > 0 ? (
        <ol className="mt-3 grid gap-2">
          {claims.map((c, i) => {
            const lastOne = i === claims.length - 1
            const held = lastOne && !closed
            // In court nobody can counter any more and there is no clock left:
            // the claim is simply waiting on the ruling.
            const status = m.phase === 'court' && lastOne ? 'waiting on the ruling'
              : m.phase === 'finalizable' && lastOne ? 'nobody countered'
                : held ? `holds it, ${countdown(c.endsAt)} left`
                  : 'countered'
            return (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="text-mute text-xs w-20 shrink-0">{i === 0 ? 'Proposal' : `Counter ${i}`}</span>
                <b className={held ? 'text-glow' : ''}>{m.outcomes[c.outcome].name}</b>
                <a className="underline" href={`#/profile/${c.by}`}>{shortAddr(c.by)}</a>
                <span className="text-mute num">{gnot(c.bond)}</span>
                <span className="text-xs text-mute">{status}</span>
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="text-sm text-mute mt-2">Betting closed {countdown(m.closeTime) === 'now' ? 'just now' : `at ${new Date(m.closeTime * 1000).toLocaleString()}`}. Nobody has proposed a result yet.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-edge text-xs">
        <span className="text-mute">{claims.length > 1 ? `Bonds at stake: ${gnot(bonds)}` : claims.length === 1 ? `Bond at stake: ${gnot(bonds)}` : 'No bonds at stake yet'}</span>
        <span className="text-glow">{next}</span>
      </div>
      {last && !closed && m.phase !== 'court' && (
        <p className="text-xs text-mute mt-2">Claim closes {new Date(last.endsAt * 1000).toLocaleString()}.</p>
      )}
    </li>
  )
}

export default function Court({ addr: _a }: { addr: string | null }) {
  const [ms, setMs] = useState<Market[] | null>(null)
  const [err, setErr] = useState('')
  const load = () => fetchBoard().then((b) => { setMs(b.markets); setErr('') }).catch((e) => { setMs(null); setErr(String(e?.message ?? e)) })
  useEffect(() => { load(); const t = setInterval(load, 20_000); return () => clearInterval(t) }, [])
  const group = (...ph: string[]) => (ms ?? []).filter((m) => ph.includes(m.phase))
  const Section = ({ title, hint, list }: { title: string; hint: string; list: Market[] }) => (
    <section className="mt-8">
      <h2 className="font-display text-2xl">{title}</h2>
      <p className="text-sm text-mute mb-3">{hint}</p>
      {list.length === 0 ? <Empty title="Nothing here" hint="This docket is empty right now." /> : <ul className="grid gap-2">{list.map((m) => <Case key={m.id} m={m} />)}</ul>}
    </section>
  )
  return (
    <div className="pt-10">
      <h1 className="font-display text-4xl">The Tavern Court</h1>
      <p className="text-cream/70 max-w-2xl mt-2">
        Nobody trusts a single oracle. Anyone proposes a result with a bond, anyone can counter with double the bond,
        and after three claims the barkeep rules. If the court stays silent for 14 days everything is refunded.
        Honest solvers earn a quarter of the fee.
      </p>
      <p className="text-xs text-mute mt-2">The barkeep is <span className="num">{shortAddr(BARKEEP)}</span>. Every bond, note and ruling below is stored on chain.</p>
      {err ? <div className="mt-6"><ErrorBox message={err} retry={load} realm={`${BARKEEP}/tankardv3`} /></div> : null}
      {!ms ? <div className="grid gap-2 mt-8"><Skeleton className="h-32" /><Skeleton className="h-32" /></div> : (<>
        <Section title="Needs a proposal" hint="Betting closed. Be first and earn the solver cut." list={group('awaiting')} />
        <Section title="Open challenge rounds" hint="A claim is on the table and the clock is running. Counter it with double the bond, or let it stand." list={group('proposed', 'finalizable', 'disputed')} />
        <Section title="In court" hint="Both sides have bonded. Waiting for the barkeep's ruling." list={group('court')} />
      </>)}
    </div>
  )
}
