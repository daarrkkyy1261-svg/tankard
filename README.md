# Tankard

**Prediction markets that settle in public.** Anyone opens a market, anyone bets GNOT, anyone proposes the result with a bond, and anyone can counter that claim with double the bond. Three rounds, then the barkeep rules. If nobody settles, everyone is refunded. One Gno.land realm, no backend, no custody.

Built for the **Gnome Tavern Hackathon** (DoraHacks, Nov-Dec 2026). Live on the onyx-1 testnet.

![Home](docs/screenshots/home_v2.png)

## The idea: the Tavern Court

Most small prediction markets fail at the same place: who decides the outcome. Tankard answers with an escalating bond game, all in one realm:

1. **Open.** Anyone creates a market (question, outcomes, source, close time) with a 1 GNOT creator bond.
2. **Bet.** Parimutuel pools: odds are each outcome's share of the pot and move with every bet. A 2% fee applies to the losing pool only.
3. **Propose.** After close, anyone posts the winning outcome, a short evidence note and a bond between 1 and 10 GNOT. The cap matters: without it a rich proposer could post a bond nobody can match.
4. **Counter.** A window (5 minutes to 7 days, chosen by the creator) lets anyone else counter with **exactly double the last bond** and a different outcome. Each counter restarts the window. Three claims maximum (`maxClaims`), then the market goes to court.
5. **Settle.** If nobody counters before the window ends, anyone finalizes: the last claim stands, its claimant gets every losing bond pro rata plus a quarter of the fee. If the counter goes unanswered, the counter wins the same way. In court, the barkeep rules one outcome, claims on it split the losing bonds, and a ruling that matches no claim sends the bonds to the treasury.
6. **Liveness.** No proposal within 7 days of close voids the market and forfeits the creator bond. A court case left unruled for 14 days voids it and returns every bond. Funds can never be stuck.

Two guardrails make the court game rather than a formality: the first bond is capped at 10 GNOT, so a whale cannot price out challengers, and the barkeep cannot bet, propose or counter, so it never holds a position in a market it may rule. Every bond, note and ruling is stored on-chain.

Fee split on the 2% losing-pool fee: creator 1/4, solver 1/4, house 1/2.

## Proof it works on-chain

On `tankardv3`, market 4 ran the full escalation with real transactions on onyx-1: a 1 GNOT proposal, a 2 GNOT counter, a 4 GNOT counter that put the market in court, and the barkeep's ruling that paid the winning claims from the losing bonds. Market 3 shows the other ending: a counter that went unanswered, finalized by a third party. Market 1 stays open so anyone can bet.

Earlier, markets 5, 6 and 7 on `tankardv2` ran the simpler two-claim paths: an undisputed settlement, a dispute with a ruling, and a dispute ended by a void with full refunds. The unit suite (13 tests in `realm3/`, 8 in `realm2/`, plus 19 in the shared `pm` package) covers all of them.

![Market page](docs/screenshots/market_v2.png)

## Architecture

```
gno.land/p/.../tankard/pm   pure package: market types, parimutuel math, validation (19 tests)
gno.land/r/.../tankardv3    realm: markets, bets, escalating claims, court rulings, stats, views (13 tests)
gno.land/r/.../tankardv2    the two-claim court, kept live as the previous version (8 tests)
gno.land/r/.../tankard      v1 realm (admin-resolved), kept live as "classic"
web/                        Vite + React + TypeScript app (Adena wallet), 4 vitest tests
```

- **Realm API:** `CreateMarket`, `Bet`, `Propose`, `Dispute`, `Finalize`, `Rule`, `RuleVoid`, `VoidExpired`, `Claim`, `WithdrawTreasury`.
- **Views:** `claims[]`, `maxClaims`, `nextBond`, `ruling` and the phase name (`betting`, `awaiting`, `proposed`, `disputed`, `finalizable`, `court`, `resolved`, `void`).
- **Views:** `BoardJSON`, `MarketJSON`, `ProfileJSON`, `LeaderboardJSON`, `ActivityJSON`, plus a markdown `Render` (board, `market/<id>`, `court`, `leaders`) for gnoweb.
- **Web app:** reads through `vm/qeval` RPC queries and writes through Adena. No backend. Routes: board, market page (odds chart, payout preview, settlement timeline), create wizard, court, profiles, leaderboard.
- **Design choices:** parimutuel pools (no matching engine), pull-based payouts, round-down math so payouts never exceed the pot, CSV outcome args because maketx/Adena cannot pass slices, and liveness rules so funds cannot stick.

Deeper notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Honest limits and attack surface: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

![Market on a phone](docs/screenshots/market_phone_v2.png)

## Live deployment (onyx-1 testnet)

- Realm (v3, escalating Tavern Court): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3` (deployed at height 1738937; ask the organizers to enable it on gnoweb)
- Realm (v2, two-claim court): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2`
- Realm (v1, classic): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard`
- Package: `gno.land/p/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard/pm`
- gnoweb: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2
- Web app: https://daarrkkyy1261-svg.github.io/tankard/
- Repo: https://github.com/daarrkkyy1261-svg/tankard
- Demo video (v2, 100s): https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.2-demo/tankard_demo_v2.mp4
- Demo video (v1 classic): https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.1-demo/tankard_demo.mp4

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

## Roadmap

- Community-created markets with a stake bond (anyone can be a barkeep)
- AMM-style dynamic odds curves as an alternative to pure parimutuel
- Market categories, comments and a feed of big bets in the web app

## License

MIT
