# Tankard

**Prediction markets that settle in public.** Anyone opens a market, anyone bets GNOT, anyone proposes the result with a bond, anyone can dispute it. If nobody settles, everyone is refunded. One Gno.land realm, no backend, no custody.

Built for the **Gnome Tavern Hackathon** (DoraHacks, Nov-Dec 2026). Live on the onyx-1 testnet.

![Home](docs/screenshots/home_v2.png)

## The idea: the Tavern Court

Most small prediction markets fail at the same place: who decides the outcome. Tankard v2 answers with a bonded, disputable resolution game, all in one realm:

1. **Open.** Anyone creates a market (question, outcomes, source, close time) with a 1 GNOT creator bond.
2. **Bet.** Parimutuel pools: odds are each outcome's share of the pot and move with every bet. A 2% fee applies to the losing pool only.
3. **Propose.** After close, anyone posts the winning outcome, a short evidence note and a bond of at least 1 GNOT.
4. **Challenge.** A window (5 minutes to 7 days, chosen by the creator) lets anyone dispute with a bond at least as large.
5. **Settle.** Undisputed: anyone finalizes, the proposer gets the bond back and a quarter of the fee. Disputed: the barkeep rules and the loser's bond pays the winner.
6. **Liveness.** No proposal within 7 days of close voids the market and forfeits the creator bond. A dispute left unruled for 14 days voids it and returns the bonds. Funds can never be stuck.

Fee split on the 2% losing-pool fee: creator 1/4, solver 1/4, house 1/2.

## Proof it works on-chain

Markets 5, 6 and 7 on `tankardv2` were run through every path with real transactions on onyx-1: an undisputed settlement (market 5), a dispute with a ruling and a bond payout (market 6), and a dispute ended by a void with full refunds (market 7). The unit suite (8 tests in `realm2/court_test.gno`, plus 17 in the shared `pm` package) covers the same paths.

![Market page](docs/screenshots/market_v2.png)

## Architecture

```
gno.land/p/.../tankard/pm   pure package: market types, parimutuel math, validation (17 tests)
gno.land/r/.../tankardv2    realm: markets, bets, proposals, disputes, rulings, stats, views (8 tests)
gno.land/r/.../tankard      v1 realm (admin-resolved), kept live as "classic"
web/                        Vite + React + TypeScript app (Adena wallet), 4 vitest tests
```

- **Realm API:** `CreateMarket`, `Bet`, `Propose`, `Dispute`, `Finalize`, `Rule`, `RuleVoid`, `VoidExpired`, `Claim`, `WithdrawTreasury`.
- **Views:** `BoardJSON`, `MarketJSON`, `ProfileJSON`, `LeaderboardJSON`, `ActivityJSON`, plus a markdown `Render` (board, `market/<id>`, `court`, `leaders`) for gnoweb.
- **Web app:** reads through `vm/qeval` RPC queries and writes through Adena. No backend. Routes: board, market page (odds chart, payout preview, settlement timeline), create wizard, court, profiles, leaderboard.
- **Design choices:** parimutuel pools (no matching engine), pull-based payouts, round-down math so payouts never exceed the pot, CSV outcome args because maketx/Adena cannot pass slices, and liveness rules so funds cannot stick.

Deeper notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Honest limits and attack surface: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

![Market on a phone](docs/screenshots/market_phone_v2.png)

## Live deployment (onyx-1 testnet)

- Realm (v2, Tavern Court): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2`
- Realm (v1, classic): `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard`
- Package: `gno.land/p/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard/pm`
- gnoweb: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2
- Web app: https://daarrkkyy1261-svg.github.io/tankard/
- Repo: https://github.com/daarrkkyy1261-svg/tankard
- Demo video (v2, 100s): https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.2-demo/tankard_demo_v2.mp4
- Demo video (v1 classic): https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.1-demo/tankard_demo.mp4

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

## Roadmap

- Community-created markets with a stake bond (anyone can be a barkeep)
- AMM-style dynamic odds curves as an alternative to pure parimutuel
- Market categories, comments and a feed of big bets in the web app

## License

MIT
