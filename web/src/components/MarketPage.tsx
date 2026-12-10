import { useEffect, useRef, useState } from 'react'
import {
  ADMIN, fetchBoard, fetchMarket, gnot, countdown, shortAddr, marketUrl, placeBet, claim, propose, dispute, finalize, voidExpired, rule, ruleVoid,
  PROPOSE_BOND, type Market,
} from '../lib/gno'
import { OddsChart, Pill, Skeleton, ErrorBox, Avatar, outcomeColor, useToast } from './ui'
import { bettableOutcomes, defaultStakeU, impactText, quickStakes, quoteBet, stakeInput } from '../lib/quote'

const VOID_GRACE = 7 * 86400

/** "2 days", "6 hours", "30 minutes" rather than a raw minute count. */
function window_(secs: number): string {
  if (secs >= 86400) { const d = Math.round(secs / 86400); return `${d} day${d === 1 ? '' : 's'}` }
  if (secs >= 3600) { const h = Math.round(secs / 3600); return `${h} hour${h === 1 ? '' : 's'}` }
  const m = Math.max(1, Math.round(secs / 60)); return `${m} minute${m === 1 ? '' : 's'}`
}
const COURT_GRACE = 14 * 86400


// A market whose own minimum stake cannot be filled anywhere near the price it
// prints offers no bet at all. Saying "you would only get x1.04, not x2.96" is
// honest but reads as a broken product, so the panel is replaced by this.
function ThinPot({ id, pot, minBet }: { id: number; pot: number; minBet: number }) {
  const [live, setLive] = useState<Market[] | null>(null)
  useEffect(() => {
    let alive = true
    fetchBoard()
      .then((b) => {
        if (!alive) return
        setLive(b.markets
          .filter((x) => x.id !== id && x.phase === 'betting' && bettableOutcomes(x.outcomes, x.totalPool, x.minBet).length > 0)
          .slice(0, 3))
      })
      .catch(() => { if (alive) setLive([]) })
    return () => { alive = false }
  }, [id])
  return (
    <div className="rounded-xl border border-edge p-4">
      <h3 className="font-display text-xl mb-2">No bet on this one</h3>
      <p className="text-sm">
        The pot is <b className="num">{gnot(pot)}</b>, too thin to fill the <b className="num">{gnot(minBet)}</b> minimum
        at anything near the odds printed above. Rather than quote a price that cannot be filled, this market takes no bets.
      </p>
      {live && live.length > 0 && (
        <p className="text-sm mt-2">
          Betting is live on{' '}
          {live.map((x, i) => (
            <span key={x.id}>{i > 0 ? ', ' : ''}<a className="underline text-glow" href={`#/market/${x.id}`}>{x.question}</a></span>
          ))}.
        </p>
      )}
      {live && live.length === 0 && (
        <p className="text-sm mt-2 text-mute">
          No market on the board can take a bet at its own minimum right now. The odds you see are what the pools say, not prices you can trade.
        </p>
      )}
      <p className="text-xs text-mute mt-2">Every market stays open to read, and every settled market pays out on chain.</p>
    </div>
  )
}

function Timeline({ m }: { m: Market }) {
  const last = m.claims[m.claims.length - 1]
  const closed = m.phase === 'resolved' || m.phase === 'void'
  const steps = [
    { label: 'Betting', done: true, note: m.acceptingBets ? `closes in ${countdown(m.closeTime)}` : 'closed' },
    { label: 'Proposed', done: m.claims.length > 0, note: m.claims[0] ? `${m.outcomes[m.claims[0].outcome].name} by ${shortAddr(m.claims[0].by)}` : 'anyone can propose with a bond' },
    {
      label: m.claims.length > 1 ? `Disputed${m.claims.length > 2 ? ' x' + (m.claims.length - 1) : ''}` : 'Challenge window',
      done: m.claims.length > 1 || m.phase === 'resolved',
      note: m.claims.length > 1 ? `${m.outcomes[last.outcome].name} by ${shortAddr(last.by)}` : last && !closed ? `ends in ${countdown(last.endsAt)}` : closed && last ? 'nobody disputed' : `${window_(m.challengeSecs)} after a proposal`,
    },
    { label: m.phase === 'void' ? 'Void' : 'Settled', done: closed, note: m.phase === 'resolved' ? m.outcomes[m.winningOutcome].name : m.phase === 'void' ? 'refunds open' : 'bonds paid, fees split' },
  ]
  return (
    <ol className="grid sm:grid-cols-4 gap-3">
      {steps.map((s, i) => (
        <li key={i} className={`rounded-xl border p-3 ${s.done ? 'border-deep bg-white/5' : 'border-edge'}`}>
          <div className="flex items-center gap-2 text-sm font-semibold"><span className={`w-5 h-5 rounded-full text-[11px] grid place-items-center ${s.done ? 'bg-glow text-ink' : 'border border-edge text-mute'}`}>{s.done ? '✓' : i + 1}</span>{s.label}</div>
          <div className="text-xs text-mute mt-1">{s.note}</div>
        </li>
      ))}
    </ol>
  )
}

export default function MarketPage({ id, addr }: { id: number; addr: string | null }) {
  const toast = useToast()
  const [m, setM] = useState<Market | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState(0)
  const [amount, setAmount] = useState('')
  const stakeSide = useRef('')
  const [armed, setArmed] = useState(false)
  const [evidence, setEvidence] = useState('')
  const [bond, setBond] = useState('1')

  const load = () => fetchMarket(id, addr ?? undefined).then((x) => { setM(x); setErr('') }).catch((e) => setErr(String(e?.message ?? e)))
  useEffect(() => { load(); const t = setInterval(load, 12_000); return () => clearInterval(t) }, [id, addr])

  // Open the stake field on the smallest honest stake for the chosen side: the
  // market minimum, or the price-preserving cap when the minimum is already past
  // it. Only when the side or the market changes, so a poll does not wipe what
  // the bettor typed.
  useEffect(() => {
    if (!m || m.phase !== 'betting') return
    const key = `${m.id}:${outcome}`
    if (stakeSide.current === key) return
    const side = m.outcomes[outcome]
    if (!side) return
    const row = parseFloat(String(side.multiplier).replace(/^x/, '')) || 1
    setAmount(stakeInput(defaultStakeU(side.pool, m.totalPool - side.pool, row, m.minBet)))
    stakeSide.current = key
    setArmed(false)
  }, [m, outcome])

  if (err) return <div className="mt-10"><ErrorBox message={err} retry={load} /></div>
  if (!m) return <div className="grid gap-4 mt-10"><Skeleton className="h-16" /><Skeleton className="h-72" /></div>

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    if (!addr) return toast('err', 'Connect your wallet first.')
    setBusy(true)
    try { await fn(); toast('ok', ok); setTimeout(load, 3500) }
    catch (e: any) { toast('err', e?.message ?? 'Transaction failed') }
    finally { setBusy(false) }
  }

  const stakeU = Math.floor(parseFloat(amount) * 1e6)
  const o = m.outcomes[outcome]
  // What the realm's own payout math would pay for this stake, and how far that
  // is from the row price: a parimutuel row price is for the next small bet, not
  // for a stake that is large next to the pool.
  const quote = o ? quoteBet({
    stakeU,
    chosenPool: o.pool,
    otherPool: m.totalPool - o.pool,
    multiplier: parseFloat(String(o.multiplier).replace(/^x/, '')) || 1,
  }) : null
  const bondU = Math.floor(parseFloat(bond) * 1e6)
  const nowS = Math.floor(Date.now() / 1000)
  const myTotal = m.outcomes.reduce((a, x) => a + (x.myStake ?? 0), 0)
  const isAdmin = addr === ADMIN

  const bet = () => {
    if (!stakeU || stakeU < m.minBet) return toast('err', `Minimum stake is ${gnot(m.minBet)}.`)
    if (quote?.heavy && !armed) {
      setArmed(true)
      return toast('err', `That stake moves the price against you: you would get x${quote.avgMultiplier.toFixed(2)}, not the x${quote.rowMultiplier.toFixed(2)} row price. Press again to bet anyway.`)
    }
    setArmed(false)
    act(() => placeBet(addr!, m.id, outcome, stakeU), 'Bet placed. The barkeep chalks it up.')
  }
  const needEvidence = () => { if (evidence.trim().length < 5) { toast('err', 'Add a short evidence note (a source or link).'); return true } return false }

  const bettable = bettableOutcomes(m.outcomes, m.totalPool, m.minBet)
  let panel
  if (m.phase === 'betting' && bettable.length === 0) {
    panel = <ThinPot id={m.id} pot={m.totalPool} minBet={m.minBet} />
  } else if (m.phase === 'betting') {
    panel = (
      <>
        <h3 className="font-display text-xl mb-3">Place a bet</h3>
        <div className="grid gap-2 mb-3" role="radiogroup" aria-label="Which outcome are you backing?">
          {m.outcomes.map((x, i) => (
            <button key={i} role="radio" aria-checked={outcome === i} onClick={() => { setOutcome(i); setArmed(false) }}
              className={`rounded-xl border px-3 py-2 text-left flex justify-between ${outcome === i ? 'border-glow bg-white/5' : 'border-edge'}`}>
              <span><i className="inline-block w-2 h-2 rounded-full mr-2" aria-hidden="true" style={{ background: outcomeColor(i) }} />{x.name}</span>
              <span className="text-mute num">{(x.probBps / 100).toFixed(0)}% · {x.multiplier}</span>
            </button>
          ))}
        </div>
        <label className="field" htmlFor="stake">Stake (GNOT)</label>
        <input id="stake" type="number" inputMode="decimal" min="0" step="any" value={amount}
          aria-describedby="stake-help" onChange={(e) => { setAmount(e.target.value); setArmed(false) }} />
        <div className="flex gap-2 mt-2">
          {quickStakes(['0.5', '1', '5', '10'], m.minBet).map((q) => (
            <button key={q.value} className="btn btn-ghost !py-1 !px-3 text-xs" disabled={!q.usable}
              aria-label={q.usable ? `Stake ${q.value} GNOT` : `${q.value} GNOT is below this market's minimum`}
              title={q.usable ? undefined : `Below the ${gnot(m.minBet)} minimum`}
              onClick={() => { setAmount(q.value); setArmed(false) }}>{q.value}</button>
          ))}
        </div>
        <div className="text-sm mt-3 min-h-5" aria-live="polite">
          {quote && <>
            <p>Returns about <b className="text-glow num">{gnot(quote.returnsU)}</b> if {o?.name} lands: a profit of <span className="num">{gnot(quote.profitU)}</span>, or <b className="num">x{quote.avgMultiplier.toFixed(2)}</b> on your stake.</p>
            {quote.heavy && (
              <p className="text-xs mt-2 rounded-lg border border-edge px-3 py-2">
                {impactText(quote, o?.name ?? '')}{' '}
                {!Number.isFinite(quote.nearPriceCapU) ? null : quote.nearPriceCapU >= m.minBet
                  ? <>Staying under <b className="num">{gnot(quote.nearPriceCapU)}</b> keeps you near the row price.</>
                  : <>Only a stake under <b className="num">{gnot(quote.nearPriceCapU)}</b> keeps this side's price; the {gnot(m.minBet)} minimum is already past it.</>}
              </p>
            )}
          </>}
        </div>
        <button className="btn btn-primary w-full mt-2" disabled={busy} aria-busy={busy} onClick={bet}>{busy ? 'Confirm in wallet...' : quote?.heavy && !armed ? `Bet anyway at x${quote.avgMultiplier.toFixed(2)}` : `Bet on ${o?.name}`}</button>
        <p className="text-xs text-mute mt-3" id="stake-help">Min stake {gnot(m.minBet)}. 2% fee on the losing side only.</p>
        {!addr && (
          <p className="text-xs text-mute mt-2">
            Betting needs a wallet. Install <a className="underline text-glow" href="https://www.adena.app/" target="_blank" rel="noreferrer">Adena</a>,
            add onyx-1, then press <b className="text-cream/80">Get Adena</b> above. You can read every market without one.
          </p>
        )}
      </>
    )
  } else if (m.phase === 'awaiting') {
    const grace = m.closeTime + VOID_GRACE
    panel = (
      <>
        <h3 className="font-display text-xl mb-1">Propose the result</h3>
        <p className="text-sm text-mute mb-3">Betting is closed. Post a bond and the winning outcome. If nobody disputes in {window_(m.challengeSecs)} you get the bond back plus a quarter of the fee.</p>
        <label className="field" htmlFor="prop-outcome">Winning outcome</label>
        <select id="prop-outcome" value={outcome} onChange={(e) => setOutcome(Number(e.target.value))}>{m.outcomes.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select>
        <label className="field mt-3" htmlFor="prop-evidence">Evidence (source or link)</label>
        <textarea id="prop-evidence" rows={3} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder={`Where does ${m.source || 'the source'} say so?`} />
        <label className="field mt-3" htmlFor="prop-bond">Bond (GNOT, min {PROPOSE_BOND / 1e6})</label>
        <input id="prop-bond" type="number" inputMode="decimal" min="1" step="1" value={bond} onChange={(e) => setBond(e.target.value)} />
        <button className="btn btn-primary w-full mt-4" disabled={busy} onClick={() => { if (needEvidence()) return; if (bondU < PROPOSE_BOND) return toast('err', 'Bond is at least 1 GNOT.'); act(() => propose(addr!, m.id, outcome, evidence.trim(), bondU), 'Result proposed. The challenge clock is running.') }}>Propose with bond</button>
        {nowS >= grace && <button className="btn btn-ghost w-full mt-3" disabled={busy} onClick={() => act(() => voidExpired(addr!, m.id), 'Market voided. Stakes are refundable.')}>Nobody settled: void and refund</button>}
        {nowS < grace && <p className="text-xs text-mute mt-3">If nobody proposes within 7 days of the close, the market voids and everyone is refunded.</p>}
      </>
    )
  } else if ((m.phase === 'proposed' || m.phase === 'disputed') && m.claims.length > 0) {
    const last = m.claims[m.claims.length - 1]
    const round = m.claims.length
    panel = (
      <>
        <h3 className="font-display text-xl mb-1">{round === 1 ? 'Challenge window' : `Round ${round} of ${m.maxClaims}`}</h3>
        <p className="text-sm mb-1">{round === 1 ? 'Proposed' : 'Latest claim'}: <b className="text-glow">{m.outcomes[last.outcome].name}</b> by {shortAddr(last.by)} <span className="text-mute">(bond {gnot(last.bond)})</span></p>
        <p className="text-xs text-mute mb-3">Closes in {countdown(last.endsAt)}. Counter with exactly {gnot(m.nextBond)} (double). If nobody counters, this claim stands and wins every losing bond.{round + 1 >= m.maxClaims ? ' This is the last round: after it the barkeep rules.' : ''}</p>
        <label className="field" htmlFor="cnt-outcome">Your outcome</label>
        <select id="cnt-outcome" value={outcome} onChange={(e) => setOutcome(Number(e.target.value))}>{m.outcomes.map((x, i) => (i === last.outcome ? null : <option key={i} value={i}>{x.name}</option>))}</select>
        <label className="field mt-3" htmlFor="cnt-evidence">Evidence</label>
        <textarea id="cnt-evidence" rows={3} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Why is that claim wrong?" />
        <button className="btn btn-danger w-full mt-4" disabled={busy || outcome === last.outcome || addr === last.by} onClick={() => { if (needEvidence()) return; act(() => dispute(addr!, m.id, outcome, evidence.trim(), m.nextBond), 'Counter-claim filed. The window restarts.') }}>Counter with {gnot(m.nextBond)} bond</button>
        {addr === last.by && <p className="text-xs text-mute mt-2">You hold the latest claim. Someone else has to counter it.</p>}
      </>
    )
  } else if (m.phase === 'finalizable') {
    const last = m.claims[m.claims.length - 1]
    panel = (
      <>
        <h3 className="font-display text-xl mb-1">Ready to settle</h3>
        <p className="text-sm text-mute mb-3">Nobody countered. Anyone can finalize and pay out the bonds and fees. The result is <b className="text-glow">{m.outcomes[last.outcome].name}</b>.</p>
        <button className="btn btn-primary w-full" disabled={busy} onClick={() => act(() => finalize(addr!, m.id), 'Finalized. Winners can claim.')}>Finalize result</button>
      </>
    )
  } else if (m.phase === 'court' && m.claims.length > 0) {
    const stuck = nowS >= m.claims[m.claims.length - 1].at + COURT_GRACE
    panel = (
      <>
        <h3 className="font-display text-xl mb-1">In court</h3>
        <p className="text-sm text-mute mb-3">{m.claims.length} claims are on the table: {m.claims.map((c) => `${m.outcomes[c.outcome].name} (${gnot(c.bond)})`).join(', ')}. The barkeep rules. Claims on the ruled outcome win the other bonds.</p>
        {isAdmin && (
          <>
            <label className="field" htmlFor="rule-outcome">Ruling</label>
            <select id="rule-outcome" value={outcome} onChange={(e) => setOutcome(Number(e.target.value))}>{m.outcomes.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select>
            <label className="sr-only" htmlFor="rule-note">Reasoning</label>
            <textarea id="rule-note" className="mt-2" rows={2} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Reasoning (stored on-chain)" />
            <div className="flex gap-2 mt-3">
              <button className="btn btn-primary flex-1" disabled={busy} onClick={() => { if (needEvidence()) return; act(() => rule(addr!, m.id, outcome, evidence.trim()), 'Ruling recorded.') }}>Rule</button>
              <button className="btn btn-ghost" disabled={busy} onClick={() => { if (needEvidence()) return; act(() => ruleVoid(addr!, m.id, evidence.trim()), 'Market voided, bonds returned.') }}>Void</button>
            </div>
          </>
        )}
        {stuck && <button className="btn btn-ghost w-full mt-3" disabled={busy} onClick={() => act(() => voidExpired(addr!, m.id), 'Voided: the court did not rule in time.')}>Court is silent: void and refund</button>}
        {!isAdmin && !stuck && <p className="text-xs text-mute">If the court does not rule within 14 days, anyone can void the market and everything is refunded.</p>}
      </>
    )
  } else {
    panel = (
      <>
        <h3 className="font-display text-xl mb-1">{m.phase === 'void' ? 'Void, stakes refundable' : `Settled: ${m.outcomes[m.winningOutcome]?.name}`}</h3>
        {m.resolutionNote && <p className="text-sm text-mute mb-3">{m.resolutionNote}</p>}
      </>
    )
  }

  const canClaim = (m.claimable ?? 0) > 0 && !m.claimed

  return (
    <div className="pt-8">
      <a href="#/" className="text-mute text-sm hover:text-glow">&larr; all markets</a>
      <div className="flex flex-wrap items-center gap-3 mt-3"><Pill phase={m.phase} /><span className="text-xs text-mute">#{m.id} · {m.category}</span></div>
      <h1 className="font-display text-3xl sm:text-4xl mt-2 leading-tight">{m.question}</h1>
      <div className="flex items-center gap-3 mt-2">
        <button className="text-xs text-mute hover:text-glow underline" onClick={() => {
          const url = `https://daarrkkyy1261-svg.github.io/tankard/m/${m.id}/`
          navigator.clipboard?.writeText(url).then(() => toast('ok', 'Link copied. It unfurls with this market\'s odds.'), () => toast('err', url))
        }}>Share this market</button>
      </div>
      <p className="text-sm text-mute mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5"><Avatar addr={m.creator} size={16} /> opened by <a className="underline" href={`#/profile/${m.creator}`}>{shortAddr(m.creator)}</a></span>
        <span>resolves on {m.source || 'agreed sources'}</span>
        <span>closes {new Date(m.closeTime * 1000).toLocaleString()}</span>
        <a className="underline" href={marketUrl(m.id)} target="_blank" rel="noreferrer">gnoweb</a>
      </p>

      <div className="grid lg:grid-cols-[1fr_340px] gap-6 mt-6 items-start">
        <div className="grid gap-6">
          <div className="card p-5">
            <div className="flex justify-between mb-2"><h2 className="font-display text-lg">Odds over time</h2><span className="text-xs text-mute num">{gnot(m.totalPool)} · {m.bettors} {m.bettors === 1 ? 'bettor' : 'bettors'}</span></div>
            <OddsChart history={m.history} names={m.outcomes.map((x) => x.name)} />
          </div>
          <div className="card p-5 grid gap-3" aria-label="Current odds by outcome">
            {m.outcomes.map((x, i) => (
              <div key={i}>
                <div className="flex justify-between items-baseline">
                  <span className="font-display text-lg"><i className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ background: outcomeColor(i) }} />{x.name}{m.phase === 'resolved' && i === m.winningOutcome && <span className="text-good text-sm ml-2">winner</span>}</span>
                  <span className="num text-sm"><b>{(x.probBps / 100).toFixed(1)}%</b> <span className="text-mute">· {x.multiplier} · {gnot(x.pool)}{x.myStake ? ` · you ${gnot(x.myStake)}` : ''}</span></span>
                </div>
                <div className="bar-track h-2 mt-1" role="img" aria-label={`${x.name} at ${(x.probBps / 100).toFixed(1)} percent`}><div style={{ width: `${x.probBps / 100}%`, background: outcomeColor(i), height: '100%' }} /></div>
              </div>
            ))}
          </div>
          <div className="card p-5">
            <h2 className="font-display text-lg mb-3">How this market settles</h2>
            <Timeline m={m} />
            <div className="mt-4 grid gap-2">
              {m.claims.map((c, i) => (
                <p key={i} className="text-sm"><b>{i === 0 ? 'Proposal' : `Counter ${i}`}:</b> {m.outcomes[c.outcome].name} by <a className="underline" href={`#/profile/${c.by}`}>{shortAddr(c.by)}</a> <span className="text-mute">(bond {gnot(c.bond)})</span>. {c.note}</p>
              ))}
              {m.ruling && <p className="text-sm text-glow">Court: {m.ruling}</p>}
            </div>
          </div>
        </div>
        <aside className="lg:sticky lg:top-20 grid gap-4">
          <div className="card p-5">{panel}</div>
          {(canClaim || m.claimed || myTotal > 0) && (
            <div className="card p-5">
              {canClaim && <button className="btn btn-primary w-full" disabled={busy} onClick={() => act(() => claim(addr!, m.id), `${gnot(m.claimable ?? 0)} claimed. Cheers!`)}>{m.phase === 'void' ? 'Claim refund' : 'Claim winnings'} ({gnot(m.claimable ?? 0)})</button>}
              {m.claimed && <p className="text-good text-sm">Claimed.</p>}
              {myTotal > 0 && !canClaim && !m.claimed && <p className="text-sm text-mute">Your stake: {gnot(myTotal)}</p>}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
