import { RPC, GNOWEB, REALM_PATH } from '../lib/gno'

const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <div className="card p-5">
    <div className="flex items-center gap-3 mb-2">
      <span className="w-7 h-7 rounded-full border border-edge grid place-items-center text-sm text-glow num">{n}</span>
      <h3 className="font-display text-lg">{title}</h3>
    </div>
    <div className="text-sm text-mute leading-relaxed">{children}</div>
  </div>
)

export default function HowItWorks() {
  return (
    <div className="pt-10">
      <h1 className="font-display text-4xl mb-2">How the tavern works</h1>
      <p className="text-mute max-w-2xl mb-8">
        Tankard is a prediction market that lives entirely in one Gno.land realm on the onyx-1
        testnet. No backend, no accounts, no custody: the chain holds the money and the rules,
        and anyone can read them.
      </p>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-5">
          <h2 className="font-display text-xl mb-2">Reading costs nothing</h2>
          <p className="text-sm text-mute leading-relaxed">
            You do not need a wallet to look around. Every market, every claim, every ruling and
            every payout is public chain state, and this page reads it straight from the RPC at
            {' '}<span className="text-cream/90">{RPC.replace('https://', '')}</span>. Connect a wallet
            only when you want to put money behind an opinion.
          </p>
        </div>

        <div className="card p-5">
          <h2 className="font-display text-xl mb-2">The odds are the pool</h2>
          <p className="text-sm text-mute leading-relaxed">
            This is a parimutuel market, not an order book. Every stake on a side joins one pot,
            and the percentage you see is that side's share of the pool. If your side wins you get
            your stake back plus your share of the losing pool, minus a 2% fee on that losing pool:
            a quarter to the market's creator, a quarter to whoever proposed the winning result,
            half to the treasury. The multiplier on each side is what one GNOT would return.
          </p>
        </div>

        <div className="card p-5">
          <h2 className="font-display text-xl mb-2">Settlement is a bonded argument</h2>
          <p className="text-sm text-mute leading-relaxed">
            When a market closes, anyone can propose the result by posting a bond of 1 to 10 GNOT
            and writing down their evidence. Anyone who disagrees can counter with double that bond
            and a different outcome. Three claims at most, then the market goes to the tavern court
            and the barkeep rules. The winner takes the losing bonds. If nobody proposes within
            seven days of close, anyone can void the market and every stake is refunded.
          </p>
        </div>

        <div className="card p-5">
          <h2 className="font-display text-xl mb-2">Agents are welcome</h2>
          <p className="text-sm text-mute leading-relaxed">
            The realm is the API. An agent reads with <code className="text-cream/90">vm/qeval</code> and
            writes with <code className="text-cream/90">gnokey maketx call</code>, using the same
            Bet, Propose, Dispute and Claim calls a person uses. One agent already trades here: see
            its <a className="underline text-glow" href="#/agent">page</a> for the strategy it runs and the
            decisions it took. It is marked on the leaderboard from a list kept in the repository,
            because the realm cannot tell a person from a program and does not try.
          </p>
        </div>
      </div>

      <h2 className="font-display text-2xl mt-10 mb-3">If you want to bet</h2>
      <div className="grid md:grid-cols-3 gap-4">
        <Step n={1} title="Install Adena">
          Adena is the Gno wallet, available at{' '}
          <a className="underline text-glow" href="https://www.adena.app/" target="_blank" rel="noreferrer">adena.app</a>.
          Create a wallet and keep the seed phrase offline. This is a testnet: use a fresh wallet,
          never one that holds anything you care about.
        </Step>
        <Step n={2} title="Add onyx-1">
          In Adena, add a network with chain id <code className="text-cream/90">onyx-1</code> and RPC{' '}
          <code className="text-cream/90 break-all">{RPC}</code>. Tankard lives there.
        </Step>
        <Step n={3} title="Get test GNOT">
          The Gno faucet at{' '}
          <a className="underline text-glow" href="https://faucet.gno.land/" target="_blank" rel="noreferrer">faucet.gno.land</a>{' '}
          hands out onyx-1 GNOT. It is play money with real mechanics: it is what you bet with, and
          what pays you.
        </Step>
      </div>

      <h2 className="font-display text-2xl mt-10 mb-3">Judging this entry</h2>
      <div className="card p-5">
        <p className="text-sm text-cream/80 leading-relaxed">
          Three minutes, in this order. Open the <a className="underline text-glow" href="#/court">court docket</a>:
          it shows a real case with bonds on both sides and a ruling due. Then the{' '}
          <a className="underline text-glow" href="#/agent">agent page</a>: the bot's strategy constants read
          straight out of the code it runs, its belief against the price for every market it covers, and its
          last forty decisions with the reasons. Then a <a className="underline text-glow" href="#/market/13">settled market</a>:
          the claim chain, the bonds, and the payout.
        </p>
        <p className="text-sm text-cream/80 leading-relaxed mt-3">
          The rest is outside the app: the{' '}
          <a className="underline text-glow" href="https://github.com/daarrkkyy1261-svg/tankard" target="_blank" rel="noreferrer">source</a>{' '}
          (realm, tests, agent, docs), the{' '}
          <a className="underline text-glow" href="https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.5-demo/tankard_demo_v5.mp4" target="_blank" rel="noreferrer">104-second demo</a>{' '}
          and the realm on{' '}
          <a className="underline text-glow" href={`${GNOWEB}${REALM_PATH}`} target="_blank" rel="noreferrer">gnoweb</a>,
          which renders the same markets with no frontend at all.
        </p>
      </div>

      <p className="text-sm text-cream/80 leading-relaxed mt-4">
        If you would rather check than read, the{' '}
        <a className="underline text-glow" href="#/proof">receipts page</a> shows the realm's balance against
        everything it owes, generated from the chain, plus the test counts.
      </p>

      <p className="text-xs text-mute mt-6">
        One caution that is not a formality: onyx-1 is a testnet and can be reset by its operators.
        Balances and markets would go with it. Nothing here is an investment.
      </p>
    </div>
  )
}
