import { useEffect, useState } from 'react'
import { gnot, shortAddr } from '../lib/gno'
import { ErrorBox, Skeleton } from './ui'

type Row = {
  market: number; question: string; phase: string; outcome: string; belief: number; implied: number
  edge: number; would_bet: boolean; settled: boolean; correct: boolean | null
  paper_gnot_per_gnot: number | null; rationale: string; sources: string[]
}
type Decision = { action: string; market: number; amount: number | null; reason: string; executed: boolean; ts: string; tx?: string }
type Summary = {
  generated_at: number; address: string; realm: string
  strategy: { name: string; value: string; why: string }[]
  actions: Record<string, number>
  replay: Row[]
  replay_summary: { markets: number; settled: number; correct: number; would_bet: number }
  decisions: Decision[]
}

type Bet = { market: number; outcome: string; at: number; why: string; stake: number; payout: number; net: number; won: boolean }
type Rule = { bets: number; won: number; staked: number; returned: number; net: number; gas: number; net_after_gas: number; break_even_gas?: number | null; wilson_low?: number; detail: Bet[] }
type Backtest = { generated_at: number; unit: number; favourite: number; markets: number[]; rules: Record<string, Rule> }

const RULE_NAMES: Record<string, string> = {
  edge: 'Its own rule: belief vs price',
  edge_v2: 'The same rule with v2 sizing',
  fade: 'Fade the favourite',
  follow: 'Follow the favourite',
  coin: 'Control: Yes at the start',
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`
// Compact and unambiguous on a phone: "10 Dec, 01:48".
const when = (iso: string) => {
  const d = new Date(iso)
  const day = d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })
  const t = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${day}, ${t}`
}

export default function AgentPage() {
  const [d, setD] = useState<Summary | null>(null)
  const [bt, setBt] = useState<Backtest | null>(null)
  const [err, setErr] = useState('')
  const load = () => {
    setErr('')
    Promise.all([
      fetch('agent/summary.json').then((r) => { if (!r.ok) throw new Error(`Could not load the agent data (${r.status}).`); return r.json() }),
      fetch('agent/backtest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([sum, back]) => { setD(sum); setBt(back) })
      .catch((e) => setErr(String(e?.message ?? e)))
  }
  useEffect(load, [])
  if (err) return <div className="mt-10"><ErrorBox message={err} retry={load} /></div>
  if (!d) return <div className="grid gap-4 mt-10"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>

  const s = d.replay_summary
  return (
    <div className="pt-10">
      <h1 className="font-display text-4xl">The tavern agent</h1>
      <p className="text-cream/70 max-w-2xl mt-2">
        The realm cannot tell a person from a program, and it does not try: an agent uses the same
        <code className="mx-1 text-cream/90">Bet</code>, <code className="mx-1 text-cream/90">Propose</code>,
        <code className="mx-1 text-cream/90">Dispute</code> and <code className="mx-1 text-cream/90">Claim</code> calls
        anyone else does. This one trades from <span className="num">{shortAddr(d.address)}</span>, writes down a belief
        and sources before it acts, and logs every decision with its reason.
      </p>

      <h2 className="font-display text-2xl mt-8 mb-3">How it decides</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        {d.strategy.map((x) => (
          <div key={x.name} className="card p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-lg">{x.name}</span>
              <span className="text-glow text-sm num">{x.value}</span>
            </div>
            <p className="text-xs text-mute mt-1">{x.why}</p>
          </div>
        ))}
      </div>

      <h2 className="font-display text-2xl mt-8 mb-1">What it made of the markets</h2>
      <p className="text-sm text-mute mb-3">
        Each row is a market the agent wrote a belief about: its probability, the market price at the
        last read, and the gap between them. {s.would_bet} of {s.markets} clear the 5 point edge rule.
        {s.settled > 0 && ` Of the ${s.settled} that have settled, ${s.correct} went its way.`}
      </p>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-mute border-b border-edge">
              <th className="px-4 py-2 font-normal">Market</th>
              <th className="px-3 py-2 font-normal">Its call</th>
              <th className="px-3 py-2 font-normal text-right">Belief</th>
              <th className="px-3 py-2 font-normal text-right">Price</th>
              <th className="px-3 py-2 font-normal text-right">Edge</th>
              <th className="px-3 py-2 font-normal">Rule</th>
              <th className="px-3 py-2 font-normal text-right whitespace-nowrap">Paper, per GNOT</th>
            </tr>
          </thead>
          <tbody>
            {d.replay.map((r) => (
              <tr key={r.market} className="border-b border-edge/60 last:border-0">
                <td className="px-4 py-2"><a className="hover:text-glow" href={`#/market/${r.market}`}>#{r.market} {r.question}</a></td>
                <td className="px-3 py-2">{r.outcome}</td>
                <td className="px-3 py-2 text-right num">{pct(r.belief)}</td>
                <td className="px-3 py-2 text-right num text-mute">{pct(r.implied)}</td>
                <td className={`px-3 py-2 text-right num ${r.edge >= 0.05 ? 'text-good' : 'text-mute'}`}>{r.edge > 0 ? '+' : ''}{pct(r.edge)}</td>
                <td className="px-3 py-2 text-xs">{r.would_bet ? <span className="text-glow">bet</span> : <span className="text-mute">skip</span>}</td>
                <td className="px-3 py-2 text-right num text-xs whitespace-nowrap">
                  {r.paper_gnot_per_gnot === null ? <span className="text-mute">open</span>
                    : <span className={r.paper_gnot_per_gnot >= 0 ? 'text-good' : 'text-bad'}>
                      {r.paper_gnot_per_gnot >= 0 ? '+' : ''}{r.paper_gnot_per_gnot.toFixed(2)}
                    </span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-mute mt-2">
        Paper means one GNOT staked at the market's final odds and settled against the result the barkeep
        recorded. That prices the call at settlement, not at the moment the agent would have acted; the
        backtest below is the version that uses the price it would actually have paid.
      </p>

      {bt && (
        <>
          <h2 className="font-display text-2xl mt-8 mb-1">Backtest on the markets' own price path</h2>
          <p className="text-cream/70 max-w-2xl mb-3 text-sm">
            Every market stores a snapshot of both pools each time the price moves, so a rule can be
            priced at the moment it would have fired instead of only at settlement. Five rules, one
            bet a market, {gnot(bt.unit)} a bet, over the {bt.markets.length} settled markets that have a
            price path. A bet that lost pays nothing. The v2 row is the same rule with the agent's
            newer sizing: thin evidence is pulled toward the price, and the bet is sized to the
            smallest stake that earns back the transaction it costs to place, or skipped.
          </p>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-mute">
                <tr className="border-b border-edge">
                  <th className="text-left font-normal px-3 py-2">Rule</th>
                  <th className="text-right font-normal px-3 py-2">Bets</th>
                  <th className="text-right font-normal px-3 py-2">Won</th>
                  <th className="text-right font-normal px-3 py-2">Net</th>
                  <th className="text-right font-normal px-3 py-2">After gas</th>
                  <th className="text-right font-normal px-3 py-2">Break-even gas</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(bt.rules).map(([k, r]) => (
                  <tr key={k} className="border-b border-edge/60 last:border-0">
                    <td className="px-3 py-2">{RULE_NAMES[k] ?? k}</td>
                    <td className="px-3 py-2 text-right num">{r.bets}</td>
                    <td className="px-3 py-2 text-right num">{r.won}</td>
                    <td className={`px-3 py-2 text-right num ${r.net >= 0 ? 'text-good' : 'text-bad'}`}>{gnot(r.net)}</td>
                    <td className={`px-3 py-2 text-right num ${r.net_after_gas >= 0 ? 'text-good' : 'text-bad'}`}>{gnot(r.net_after_gas)}</td>
                    <td className="px-3 py-2 text-right num text-xs">
                      {r.break_even_gas === null || r.break_even_gas === undefined ? '-' : gnot(r.break_even_gas)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-mute mt-2">
            Read this as a sanity check, not proof. The sample is {bt.markets.length} markets, far too few to
            separate the rules, and the control lands where following the favourite does because Yes was
            the favourite and Yes won in most of them. Break-even gas is what a transaction would have to
            cost for the rule to come out level; a negative number means the rule lost before gas.
            Gas is counted at
            {' '}{gnot(bt.rules.edge?.gas ? Math.round(bt.rules.edge.gas / Math.max(1, bt.rules.edge.bets)) : 500_000)} a transaction,
            which is why the live agent sizes at one to two GNOT rather than at the unit stake here.
            Generated by <code>scripts/backtest.py</code>.
          </p>
        </>
      )}

      <h2 className="font-display text-2xl mt-8 mb-3">Its last decisions</h2>
      <div className="card divide-y divide-edge">
        {d.decisions.slice().reverse().map((x, i) => (
          <div key={i} className="px-4 py-3 text-sm flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-xs text-mute num shrink-0 whitespace-nowrap">{when(x.ts)}</span>
            <span className="font-display">{x.action}</span>
            <a href={`#/market/${x.market}`} className="text-mute hover:text-glow">#{x.market}</a>
            {x.amount ? <span className="num text-glow">{gnot(x.amount)}</span> : null}
            <span className={`text-xs ${x.executed ? 'text-good' : 'text-bad'}`}>{x.executed ? 'sent' : 'refused'}</span>
            <span className="text-xs text-mute w-full sm:w-auto sm:flex-1">{x.reason}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-mute mt-2">
        Generated {when(new Date(d.generated_at * 1000).toISOString())} by
        <code className="mx-1">scripts/publish_agent.py</code> from the decision log in the repository.
      </p>
    </div>
  )
}
