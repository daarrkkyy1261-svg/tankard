import { useEffect, useState } from 'react'
import { gnot } from '../lib/gno'

// Every figure on this page is written by scripts/proof.py from the live chain
// and from the repo's own files. Nothing here is typed by hand, so it cannot
// drift from what the realm and the tests actually do.

type Proof = {
  generated_at: string
  chain: {
    realm: string
    balance_ugnot: number
    expected_ugnot: number
    difference_ugnot: number
    treasury_ugnot: number
    markets: number
    open_markets: number
    holders: number
    unclaimed_ugnot: number
    bonds_ugnot: number
  }
  tests: { suite: string; functions: number }[]
  fuzz_rounds: number
  e2e_checks: number
}

const REPO = 'https://github.com/daarrkkyy1261-svg/tankard/blob/main'

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs uppercase tracking-wide text-mute">{label}</div>
      <div className="font-display text-2xl mt-1 text-glow">{value}</div>
      {note && <div className="text-xs text-mute mt-1">{note}</div>}
    </div>
  )
}

export default function ProofPage() {
  const [data, setData] = useState<Proof | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    fetch('proof.json')
      .then((r) => { if (!r.ok) throw new Error(`Could not load the receipts (${r.status}).`); return r.json() })
      .then(setData)
      .catch((e) => setErr(e?.message ?? 'Could not load the receipts.'))
  }, [])

  if (err) return <div className="card p-6 mt-8 text-sm" role="alert">{err}</div>
  if (!data) return <div className="mt-10 text-mute" aria-live="polite">Counting the till...</div>

  const c = data.chain
  const totalTests = data.tests.reduce((n, t) => n + t.functions, 0)

  return (
    <div className="mt-8">
      <h1 className="font-display text-3xl">The receipts</h1>
      <p className="text-cream/80 mt-2 max-w-2xl leading-relaxed">
        Tankard holds other people's money, so the claims on this site should be checkable rather than
        believable. Every number below is generated from the live chain or counted from the repository by{' '}
        <code className="text-cream/90">scripts/proof.py</code>, which refuses to publish if the realm's
        books do not balance.
      </p>

      <h2 className="font-display text-xl mt-8 mb-3">The realm's books</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Held by the realm" value={gnot(c.balance_ugnot)} note="its actual bank balance" />
        <Stat label="Owed by the realm" value={gnot(c.expected_ugnot)} note="pots, bonds, unclaimed winnings, treasury" />
        <Stat label="Difference" value={gnot(c.difference_ugnot)} note="zero means the books balance" />
        <Stat label="Markets" value={String(c.markets)} note={`${c.open_markets} open, ${c.holders} wallets with positions`} />
      </div>

      <div className="card p-5 mt-3 text-sm text-cream/80 leading-relaxed">
        Of that money, <strong className="text-cream">{gnot(c.unclaimed_ugnot)}</strong> is unclaimed
        winnings on settled markets and <strong className="text-cream">{gnot(c.bonds_ugnot)}</strong> is
        bonds on markets still running. None of it belongs to the house. Payouts are pull-based: settling a
        market records the result and each winner takes their own share, which is why settled money stays in
        the realm until somebody claims it. The full working, market by market, is in{' '}
        <a className="underline text-glow" href={`${REPO}/docs/RECONCILIATION.md`} target="_blank" rel="noreferrer">
          docs/RECONCILIATION.md
        </a>.
      </div>

      <h2 className="font-display text-xl mt-8 mb-3">What is tested</h2>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <tbody>
            {data.tests.map((t) => (
              <tr key={t.suite} className="border-b border-edge last:border-0">
                <td className="p-3 text-cream/85">{t.suite}</td>
                <td className="p-3 text-right font-display text-glow">{t.functions}</td>
              </tr>
            ))}
            <tr>
              <td className="p-3 text-mute">test functions in total</td>
              <td className="p-3 text-right font-display">{totalTests}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 className="font-display text-xl mt-8 mb-3">Beyond unit tests</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Stat label="Fuzz rounds on the claim accounting" value={String(data.fuzz_rounds)}
              note="seeded, so a failure replays exactly" />
        <Stat label="Checks in the end-to-end run" value={String(data.e2e_checks)}
              note="signed transactions on a real node" />
      </div>
      <div className="card p-5 mt-3 text-sm text-cream/80 leading-relaxed">
        The fuzz test plays randomised rounds of betting, proposing, disputing, finalizing and claiming, and
        balances the books after every one. The end-to-end run boots a Gno node, signs real transactions
        through the whole lifecycle, and reads every result back from the chain, so it checks the money rather
        than the code path. Both are written up:{' '}
        <a className="underline text-glow" href={`${REPO}/docs/E2E.md`} target="_blank" rel="noreferrer">end-to-end</a>{' '}
        and{' '}
        <a className="underline text-glow" href={`${REPO}/realm3/fuzz_test.gno`} target="_blank" rel="noreferrer">the fuzz</a>.
      </div>

      <p className="text-xs text-mute mt-8">
        Generated {data.generated_at} from realm {c.realm.slice(0, 10)}... on onyx-1. Run{' '}
        <code>./scripts/proof.py</code> to regenerate; <code>./scripts/reconcile.py</code> prints the same
        balance check on its own.
      </p>
    </div>
  )
}
