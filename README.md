# Tankard

**Prediction markets that settle in public.** Anyone opens a market, anyone bets GNOT, anyone proposes the result with a bond, and anyone can counter that claim with double the bond. Three rounds, then the barkeep rules. If nobody settles, everyone is refunded. One Gno.land realm, no backend, no custody.

Built for the **Gnome Tavern Hackathon** (DoraHacks, Nov-Dec 2026). Live on the onyx-1 testnet.

![The board](docs/screenshots/home_v3.png)

**Two minutes, if that is all you have.** Open the [app](https://daarrkkyy1261-svg.github.io/tankard/)
and you are on a board of live markets with real money in them, no wallet needed
to look. Click any market: the odds chart, the payout preview and the settlement
trail are all chain state. Click **Court** to see the bonded cases. Then open the
[realm on gnoweb](https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3)
to confirm none of it is a backend. If you want to bet, the app walks you through
Adena and the faucet on the [how it works](https://daarrkkyy1261-svg.github.io/tankard/#/how) page.

## The idea: the Tavern Court

Most small prediction markets fail at the same place: who decides the outcome. Tankard answers with an escalating bond game, all in one realm:

1. **Open.** Anyone creates a market (question, outcomes, source, close time) with a 1 GNOT creator bond.
2. **Bet.** Parimutuel pools: odds are each outcome's share of the pot and move with every bet. A 2% fee applies to the losing pool only.

   A row price is the price for the next small bet, not for a large stake: a big stake buys its own side up. The bet panel therefore shows what the realm would actually pay for the stake typed in, the average multiplier that stake earns, and how far it moves the price, and a stake that moves the price more than 10% against the bettor needs a second press to send. On market 6 (Yes 0.2 GNOT, No 0.1 GNOT) a 5 GNOT bet on No returns 5.19 GNOT, x1.04, where the row reads x2.96. Where no stake at or above a market's own minimum keeps 95% of its row price, the panel is not shown at all: the market says its pot is too thin and takes no bets, rather than printing a price nobody can fill. That is true of every open market today, which is a fact about pool depth, not about the app.
3. **Propose.** After close, anyone posts the winning outcome, a short evidence note and a bond between 1 and 10 GNOT. The cap matters: without it a rich proposer could post a bond nobody can match.
4. **Counter.** A window (5 minutes to 7 days, chosen by the creator) lets anyone else counter with **exactly double the last bond** and a different outcome. Each counter restarts the window. Three claims maximum (`maxClaims`), then the market goes to court.
5. **Settle.** If nobody counters before the window ends, anyone finalizes: the last claim stands, its claimant gets every losing bond pro rata plus a quarter of the fee. If the counter goes unanswered, the counter wins the same way. In court, the barkeep rules one outcome, claims on it split the losing bonds, and a ruling that matches no claim sends the bonds to the treasury.
6. **Liveness.** No proposal within 7 days of close voids the market and forfeits the creator bond. A court case left unruled for 14 days voids it and returns every bond. Funds can never be stuck.

Two guardrails make the court game rather than a formality: the first bond is capped at 10 GNOT, so a whale cannot price out challengers, and the barkeep cannot bet, propose or counter, so it never holds a position in a market it may rule. Every bond, note and ruling is stored on-chain.

Fee split on the 2% losing-pool fee: creator 1/4, solver 1/4, house 1/2.

## Why Tankard

Three things go wrong in a small prediction market, and each one is a design choice here.

**Somebody has to decide the answer, and that somebody is usually the operator.** Tankard makes settlement a game with money behind it. Anyone can propose the result and post a bond, anyone can counter with exactly double, each counter restarts the window, and after three claims the market goes to court. The first bond is capped at 10 GNOT so a rich proposer cannot buy the outcome by posting something nobody can match, and the barkeep cannot bet, propose or counter, so it never holds a position in a market it may rule. Settlement is not a promise about the operator's character; it is a rule the operator cannot get around.

**Funds get stuck.** Every payout is pull-based, so nothing is pushed to an address that may not exist. A market with no proposal 7 days after close voids and refunds every stake; a court case unruled for 14 days voids and returns every bond. The failure mode is a refund, not a locked pot.

**Nobody can check the books.** This one is why the app has a receipts page. The realm holds other people's money, so `scripts/reconcile.py` adds up everything it owes (open pots, creator and claim bonds, unclaimed winnings, the treasury) and compares it with the balance it actually sits on. On Dec 10, 2026: 36,650,000 ugnot held, 36,650,000 owed, difference zero. That check runs on every health pass, not once before submission, and `proof.py` refuses to publish the receipts page if the books do not balance. The end-to-end script signs real transactions through a whole market on a local node and reads every number back from the chain, so the claim is checkable rather than rhetorical.

What is deliberately not here: no token, no AMM curve (parimutuel is honest about a thin pool, where a curve would quote a price nobody could fill), no admin pause that can freeze a user's funds, and no backend that could quietly become the real system. One realm, and gnoweb renders it with no frontend at all.

## Proof it works on-chain

Everything below is real chain state on onyx-1 that you can read yourself on the
market page or on gnoweb.

- **Market 4**, the full escalation: a 1 GNOT proposal, a 2 GNOT counter, a
  4 GNOT counter that put the market in court, and the barkeep's ruling that
  paid the winning claims out of the losing bonds.
- **Market 3**, the quiet ending: a counter nobody answered, finalized by a
  third party.
- **Market 13**, a bonded argument between two wallets: one proposed "No" with
  1 GNOT, the other countered "Yes" with 2 GNOT, the window ran out, the market
  settled and the winner claimed 0.476 GNOT. Every bond and both evidence notes
  are on the market page.
- **Markets 15 and 16**, opened by the operator to show the docket working: one
  is in a challenge round, the other went to court and was ruled.
- **Markets 8 to 12** are the evergreen board: real questions, close dates in
  2027, seeded on both sides so the odds are never a flat 50/50 on arrival.

![A settled market, with its settlement trail](docs/screenshots/market_v3.png)

The unit suite covers all of it: 18 tests in `realm3/`, 8 in `realm2/`, 10 in the
shared `pm` package (one a 343-combination grid over stakes and winning outcomes,
one a differential test that checks the integer payout against the float formula
over 180 pool and stake pairs and bounds the rounding), 39 in the trading agent's
decision layer, 13 in the snapshot writer, 37 in the web helpers. 125 in total, and
the receipts page counts them by running them.

Three of the realm tests guard the API rather than the money. The views are built
by hand with a string builder, so `views_test.gno` parses every one of them with a
small JSON reader and pins the keys the app and the agent read, with the value
type each has to keep. A renamed field or a number that becomes a string fails
there instead of in a browser.

When the chain is down there is still a board to look at: `scripts/snapshot.py`
captures the live views into a static file, and the app falls back to it with a
banner naming the block and the age, betting disabled. It is a photograph, not a
server, and docs/SNAPSHOT.md says exactly what it does and does not do.

One of the realm tests is a fuzz: `TestClaimAccountingFuzz` plays 60 randomised
rounds with stakes from the 1000 ugnot minimum to millions, on both sides, and
balances the books after every one. A winner is never paid less than their
stake, the realm never pays out more than the pot, what it keeps is exactly the
house half of the fee plus rounding dust, a loser's claim is refused without
moving a coin, and a second claim aborts instead of paying twice. The generator
is seeded (20261218) so any failure replays exactly.

Every suite also runs from a clean toolchain with one command: `./scripts/ci.sh`
fetches the released Gno v1.8.1 binaries and a matching GNOROOT into a cache,
then runs the four Gno packages, the Python suites, the secret audit and the web
lint, tests and build, with no dependence on a local Gno install. The equivalent
GitHub Actions workflow is in [docs/CI.md](docs/CI.md).

A judge can check the claims rather than take them: the app's **receipts page**
(`#/proof`) shows the realm's live balance against everything it owes, plus the
test counts, the fuzz rounds and the end-to-end check count. Every number on it
is written by `scripts/proof.py` from the chain and the repo, and the script
refuses to publish if the books do not balance.

The realm's books are reconciled against the chain on every health check:
`scripts/reconcile.py` adds up what the realm owes (treasury, open pots and bonds,
unclaimed winnings) and compares it with the balance it actually sits on. On
Dec 10, 2026 that was 36,650,000 ugnot against 36,650,000 owed, a difference of
zero. Written up in [docs/RECONCILIATION.md](docs/RECONCILIATION.md).

Beyond unit tests, `scripts/e2e_local.py` runs the whole thing on a real chain:
it boots a local Gno node with `gnodev`, signs real transactions with real keys,
and walks a market from the creator bond through bets on both sides, a proposal,
a counter-claim, finalize and claims. Every number is read back from the chain
with an ABCI query, so it checks the money, not just the code path: the winner is
paid more than their stake and less than the pot, the loser's claim is refused
with no coins moved, a second claim aborts, and the treasury keeps a fee. About
six minutes, five of which are the realm's real 300-second challenge window. See
[docs/E2E.md](docs/E2E.md).

## Architecture

```
gno.land/p/.../tankard/pm   pure package: market types, parimutuel math, validation (10 tests: a 343-case grid, and a differential test against the float formula)
gno.land/r/.../tankardv3    realm: markets, bets, escalating claims, court rulings, stats, views (18 tests)
gno.land/r/.../tankardv2    the two-claim court, kept live as the previous version (8 tests)
gno.land/r/.../tankard      v1 realm (admin-resolved), kept live as "classic"
web/                        Vite + React + TypeScript app (Adena wallet), 8 vitest tests
scripts/                    agent bot, keeper, health check, operator view, share cards, deploy, local-chain e2e
```

- **Realm API:** `CreateMarket`, `Bet`, `Propose`, `Dispute`, `Finalize`, `Rule`, `RuleVoid`, `VoidExpired`, `Claim`, `WithdrawTreasury`.
- **Views:** `claims[]`, `maxClaims`, `nextBond`, `ruling` and the phase name (`betting`, `awaiting`, `proposed`, `disputed`, `finalizable`, `court`, `resolved`, `void`).
- **Views:** `BoardJSON`, `MarketJSON`, `ProfileJSON`, `LeaderboardJSON`, `ActivityJSON`, plus a markdown `Render` (board, `market/<id>`, `court`, `leaders`) for gnoweb.
- **Web app:** reads through `vm/qeval` RPC queries and writes through Adena. No backend. Routes: board (search, categories, activity feed), market page (odds chart, payout preview, settlement timeline), create wizard, court docket, profiles with open positions and claim buttons, leaderboard, how it works. Routes are code-split, reads are cached for a few seconds and retried once when a lagging node answers empty.
- **Design choices:** parimutuel pools (no matching engine), pull-based payouts, round-down math so payouts never exceed the pot, CSV outcome args because maketx/Adena cannot pass slices, and liveness rules so funds cannot stick.

![How it works, written for someone who has never held a wallet](docs/screenshots/how_v3.png)

The trading agent has its own page at `#/agent`: the strategy constants read
straight out of `agent_core.py`, its belief against the market price for every
market it has an evidence file for, a paper replay at final odds, and its last
40 decisions. `scripts/publish_agent.py` regenerates it from the same code the
bot runs, so the page cannot drift from the bot.

![The agent's own page: strategy, edge, decisions](docs/screenshots/agent_v3.png)

Deeper notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Honest limits and attack surface: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

Measured, not asserted: a first visit downloads about 82 kB gzip and every route
is a separate chunk; the rendered DOM of five routes has no unlabelled inputs, no
images without alt text and no duplicate ids. The numbers, the method and the
honest limits are in [docs/AUDIT.md](docs/AUDIT.md), and `python3 scripts/audit.py`
reproduces them.

![The board on a phone](docs/screenshots/board_phone_v3.png)

## Live deployment (onyx-1 testnet)

- Realm (v3, escalating Tavern Court, what the app serves): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3`
- Realm (v2, two-claim court): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2`
- Realm (v1, classic): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard`
- Package: `gno.land/p/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard/pm`
- gnoweb: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
- Web app: https://daarrkkyy1261-svg.github.io/tankard/
- Repo: https://github.com/daarrkkyy1261-svg/tankard
- Demo video (104s): https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.5-demo/tankard_demo_v5.mp4

## Staying up during judging

The most common way a hackathon entry dies is not a bug, it is a dead dependency:
an empty board, a drained test wallet, an RPC that nobody watched. Tankard is
built so a judge who arrives on any day of judging sees a working product.

- **The board cannot empty.** Markets 8 to 12 are evergreen: real questions
  (Gno mainnet launch, testnet resets, build counts) with close dates in 2027,
  seeded on both sides. A keeper script (`scripts/keeper.py`) plans and creates
  more from `docs/evergreen-markets.json`, and refuses to run if a wallet would
  drop below its reserve floor.
- **Wallets are above their floors.** `scripts/health.py` checks ten things a
  visitor would hit, including key balances against floors (12 GNOT for the
  deployer, 1.5 GNOT for the agent), and exits non-zero when something needs a
  human. `scripts/ops.py` prints the operator's one-screen view: board by phase,
  money on the table, wallet floors, the agent's last decisions, and the kill
  switch state.
- **Nothing gets stuck.** A market with no proposal 7 days after close voids and
  refunds every stake. A court case unruled for 14 days voids and returns every
  bond. A claim nobody counters finalizes and pays out without the operator.
- **What is outside our control, honestly:** onyx-1 is a testnet. Its operators
  can reset it, and a reset would take the realm, the balances and the markets
  with it. We asked in the organizers' Q&A thread whether a reset is planned
  before judging and have not had an answer. If a reset happens, `scripts/redeploy.sh`
  redeploys the realm and `scripts/keeper.py` reseeds the board, and the app
  falls back to the previous realm version automatically. [docs/RUNBOOK.md](docs/RUNBOOK.md)
  has the step-by-step for each failure mode.

## Security and keys

No key material lives in this repository or its history: no mnemonics, no private keys, no tokens, no `.env` files. The scripts that talk to onyx-1 read a password from a file outside the tree, and the local `gnokey` keys sit in the user's home directory. `./scripts/check-secrets.sh` re-checks the working tree and every commit for secret-shaped content and exits non-zero if it finds any.

The realm holds user funds, so the money paths are tested as invariants, not just happy paths: `pm/invariant_test.gno` walks a grid of stake combinations and every winning outcome and asserts that the payouts the realm promises plus the fee it keeps never exceed the pot, and that a winning stake always comes back whole.

## Running locally

```sh
# gno toolchain v1.8.1 (gno, gnokey, gnodev)
export GNOROOT=/path/to/gno

# unit tests (pm math + realm lifecycle)
cd pm && gno test . && cd ../realm2 && gno test .
# web helper tests
cd ../web && npm test

# local node with the realm loaded, gnoweb on :8888
cd .. && gnodev local
```

The full lifecycle is covered by realm tests: create, three bettors, resolution, exact parimutuel payouts, double-claim protection, void refunds, bet validation, and the render/JSON views.

## Betting from the CLI

```sh
gnokey maketx call -pkgpath gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2 \
  -func Bet -args 1 -args 0 -send 1000000ugnot \
  -gas-fee 1000000ugnot -gas-wanted 20000000 \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -broadcast <your-key>
```

**What a bet costs.** A bet sends its stake plus a gas fee (the bot budgets
0.5 GNOT per call, and the CLI example below sets a 1 GNOT fee ceiling), so a
0.25 GNOT bet moves about 0.75 GNOT of balance. Proposals and disputes also
carry a bond (1 GNOT for a proposal, double the last bond for every counter),
which the winner takes when the market settles. Nothing is charged on a win
beyond the 2% fee on the losing pool.

## Agents can trade here

The realm is the API. An agent reads with `vm/qeval` and writes with
`gnokey maketx call`, so it needs no SDK and no permission from anyone: the same
`Bet`, `Propose`, `Dispute` and `Claim` calls a person uses.

- `docs/agent-api.md` documents every view and every call, with the bonds.
- `scripts/agent_bot.py` is a working agent: Python 3 and `gnokey` only, a
  throwaway key in the local keybase. It reads evidence files (a belief, a
  rationale and sources per market), trades only where its belief beats the
  market price, sizes with capped quarter Kelly, proposes results, disputes
  claims it believes are wrong, claims what it is owed, and logs every decision
  with its reasoning and transaction hash. `python3 scripts/agent_bot.py run
  --dry-run` shows the whole decision table without touching the chain.
- The app marks known agent addresses on the leaderboard from a list in this
  repo, not from on-chain state. The realm cannot tell a person from a program,
  and it does not try.
- It has run the whole life of a market, not just bets: it proposed the result on
  market 14 with its evidence note on chain and claimed 0.297 GNOT; on market 13
  another wallet proposed "No", the agent counter-proposed "Yes" with a 2 GNOT
  bond, the window expired and it claimed 0.476 GNOT. It also refused a counter
  it wanted because the bond would have broken its own risk cap, and logged the
  refusal with its reason. `docs/agent-log/decisions.jsonl` is that log.

## Roadmap

- Community-created markets with a stake bond (anyone can be a barkeep)
- AMM-style dynamic odds curves as an alternative to pure parimutuel
- Comments on markets, and an indexer so the activity feed survives a long
  history without re-reading the whole realm on every page load

## License

MIT, copyright daarrkkyy1261-svg. See [LICENSE](LICENSE).

## Credits

Built on the work of others, used under their licenses: React and React DOM
(MIT), Tailwind CSS (MIT) and Vite (MIT). The Gno.land toolchain
(gnolang/gno, GPL-3.0) is used to build and deploy the realm and is not
redistributed here.
