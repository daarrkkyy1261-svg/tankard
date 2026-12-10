import { prefetchMarket } from '../lib/prefetch'
import { useEffect, useMemo, useState } from 'react'
import { fetchBoard, fetchActivity, gnot, countdown, ago, shortAddr, type Board as BoardT, type Market, type FeedEvent } from '../lib/gno'
import { Pill, Spark, Skeleton, Empty, ErrorBox, Avatar, outcomeColor } from './ui'
import { boardTag } from '../lib/quote'
import ClaimNotice from './ClaimNotice'
import type { Claimable } from '../lib/claimable'

/** What a market past betting is doing, in one line, instead of a stale odds figure. */
function caseLine(m: Market): string {
  const bonds = m.claims.reduce((a, c) => a + c.bond, 0)
  switch (m.phase) {
    case 'awaiting': return 'Betting closed, waiting for a result'
    case 'proposed': return `A result is proposed, ${gnot(bonds)} bonded`
    case 'disputed': return `Claim on the table, ${gnot(bonds)} in bonds`
    case 'finalizable': return `Ready to finalize, ${gnot(bonds)} bonded`
    case 'court': return `In court, ${gnot(bonds)} in bonds`
    default: return `${m.outcomes[m.winningOutcome]?.name ?? 'settled'} won`
  }
}

function Card({ m }: { m: Market }) {
  const lead = m.outcomes.reduce((b, o, i) => (o.probBps > m.outcomes[b].probBps ? i : b), 0)
  // A market that is still taking bets but cannot fill its own minimum on every
  // side is not "Open for bets" in the sense the card implies, so it says what
  // it actually is.
  const tag = boardTag(m.outcomes, m.totalPool, m.minBet, m.phase === 'betting')
  return (
    <a href={`#/market/${m.id}`} className="card card-hover p-5 block" onMouseEnter={prefetchMarket} onFocus={prefetchMarket}>
      <div className="flex justify-between items-start gap-3 mb-3">
        {tag ? <span className="pill pill-thin">{tag}</span> : <Pill phase={m.phase} />}
        <span className="text-xs text-mute num">{m.phase === 'betting' ? `closes in ${countdown(m.closeTime)}` : m.category}</span>
      </div>
      <h3 className="font-display text-xl leading-snug mb-4 min-h-[3.2rem]">{m.question}</h3>
      {m.phase === 'betting' ? (
        <>
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-xs text-mute">{m.outcomes[lead].name} leads</div>
              <div className="font-display text-3xl num" style={{ color: outcomeColor(lead) }}>{(m.outcomes[lead].probBps / 100).toFixed(0)}%</div>
            </div>
            <Spark history={m.history ?? undefined} outcome={lead} />
          </div>
          <div className="bar-track h-1.5 mt-4 flex">
            {m.outcomes.map((o, i) => <div key={i} style={{ width: `${o.probBps / 100}%`, background: outcomeColor(i) }} />)}
          </div>
        </>
      ) : (
        <div className="rounded-lg border border-edge px-3 py-2 text-sm text-cream/85">{caseLine(m)}</div>
      )}
      <div className="flex justify-between mt-3 text-xs text-mute num">
        <span>{gnot(m.totalPool)} in the pot</span>
        <span>{m.bettors} {m.bettors === 1 ? 'bettor' : 'bettors'}</span>
      </div>
    </a>
  )
}

const VERB: Record<string, string> = { bet: 'backed', created: 'opened', proposed: 'proposed', disputed: 'disputed with', resolved: 'settled on', void: 'voided', claim: 'claimed' }

export default function Board({ addr, claim }: { addr: string | null; claim: Claimable | null }) {
  const [board, setBoard] = useState<BoardT | null>(null)
  const [feed, setFeed] = useState<FeedEvent[]>([])
  const [err, setErr] = useState('')
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')

  const load = () => {
    fetchBoard().then((b) => { setBoard(b); setErr('') }).catch((e) => setErr(String(e?.message ?? e)))
    fetchActivity().then(setFeed).catch(() => {})
  }
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t) }, [])

  const cats = useMemo(() => ['all', ...Array.from(new Set((board?.markets ?? []).map((m) => m.category)))].filter((c) => c !== 'demo'), [board])
  // Practice markets exist so the agent and the court have something to chew on.
  // They are real chain state, but they are not what a visitor came to see, so
  // they stay behind their own tab instead of padding the board.
  const inCat = (m: { category: string }) => (cat === 'all' ? m.category !== 'demo' : m.category === cat)
  const shown = (board?.markets ?? []).filter((m) => inCat(m) && m.question.toLowerCase().includes(q.toLowerCase()))
  const hidden = (board?.markets ?? []).filter((m) => m.category === 'demo').length
  const live = shown.filter((m) => m.phase !== 'resolved' && m.phase !== 'void')
  const done = shown.filter((m) => m.phase === 'resolved' || m.phase === 'void')
  const staked = (board?.markets ?? []).reduce((a, m) => a + m.totalPool, 0)

  return (
    <div>
      <section className="pt-12 pb-8 text-center">
        <span className="pill pill-betting mb-4">Live on Gno.land onyx-1</span>
        <h1 className="font-display text-4xl sm:text-6xl leading-[1.05] max-w-3xl mx-auto">Bet on what happens next.<br /><span className="text-glow">Settled in public.</span></h1>
        <p className="text-cream/70 max-w-2xl mx-auto mt-4">Anyone opens a market. Anyone proposes the result with a bond. Anyone can counter with double the bond, up to three rounds, then the court rules. If nobody settles, everyone is refunded. One realm, no backend, no custody.</p>
        <div className="flex justify-center gap-3 mt-6">
          <a href="#/create" className="btn btn-primary">Open a market</a>
          <a href="#/court" className="btn btn-ghost">See the court</a>
        </div>
        <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto mt-8">
          {[['Markets', board ? String(board.count) : '...'], ['In the pots', board ? gnot(staked) : '...'], ['Forecasters', board ? String(board.bettors) : '...']].map(([k, v]) => (
            <div key={k} className="card py-3"><div className="font-display text-xl sm:text-2xl num whitespace-nowrap">{v}</div><div className="text-xs text-mute">{k}</div></div>
          ))}
        </div>
      </section>

      <ClaimNotice addr={addr} sum={claim} />

      <div className="grid lg:grid-cols-[1fr_280px] gap-6">
        <div>
          <div className="flex flex-wrap gap-2 items-center mb-4">
            {[...cats, 'demo'].map((c) => (
              <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
                className={`text-xs px-3 py-1.5 rounded-full border ${cat === c ? 'border-glow text-glow' : 'border-edge text-mute hover:text-cream'}`}>{c}</button>
            ))}
            <input type="search" aria-label="Search markets by question or source" className="!w-full sm:!w-44 !py-1.5 !text-sm sm:ml-auto"
              placeholder="Search markets" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {cat === 'all' && hidden > 0 && (
            <p className="text-xs text-mute mb-3">
              {hidden} practice market{hidden > 1 ? 's' : ''} hidden from the board. They are real chain state used to exercise the court and the agent, kept under the demo tab.
            </p>
          )}
          {err && <ErrorBox message={err} retry={load} />}
          {!board && !err && <div className="grid sm:grid-cols-2 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56" />)}</div>}
          <p className="sr-only" aria-live="polite">{board ? `${live.length} live markets shown` : 'loading markets'}</p>
          {board && live.length === 0 && <Empty title="No live markets match" hint={q ? 'Nothing matches that search. Try a shorter word, or the all tab.' : addr ? 'Open one yourself.' : 'Connect a wallet and open the first.'} />}
          <div className="grid sm:grid-cols-2 gap-4">{live.map((m) => <Card key={m.id} m={m} />)}</div>
          {done.length > 0 && (
            <>
              <h2 className="font-display text-2xl mt-10 mb-3">Settled</h2>
              <div className="grid gap-2">
                {done.map((m) => (
                  <a key={m.id} href={`#/market/${m.id}`} className="card card-hover px-4 py-3 flex items-center justify-between gap-3" onMouseEnter={prefetchMarket} onFocus={prefetchMarket}>
                    <span className="font-display">{m.question}</span>
                    <span className="text-xs text-mute whitespace-nowrap">{m.phase === 'resolved' ? `won: ${m.outcomes[m.winningOutcome]?.name}` : 'void, refunded'} · {gnot(m.totalPool)}</span>
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
        <aside>
          <h2 className="font-display text-xl mb-3">Tavern chatter</h2>
          <div className="card divide-y divide-edge">
            {feed.length === 0 && <p className="p-4 text-sm text-mute">Quiet for now.</p>}
            {feed.slice(0, 10).map((e, i) => (
              <a key={i} href={`#/market/${e.market}`} className="flex gap-3 p-3 hover:bg-white/5" onMouseEnter={prefetchMarket} onFocus={prefetchMarket}>
                <Avatar addr={e.who} size={24} />
                <div className="text-xs min-w-0">
                  <div className="text-cream/90"><span className="text-glow">{shortAddr(e.who)}</span> {VERB[e.kind] ?? e.kind} <span className="text-mute truncate">#{e.market}</span></div>
                  <div className="text-mute">{ago(e.t)}</div>
                </div>
              </a>
            ))}
          </div>
        </aside>
      </div>
    </div>
  )
}
