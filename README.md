# Tankard

**The Gno.land tavern's prediction market.** Stake GNOT on what happens next; winners split the pot.

Tankard is a parimutuel prediction market built as a Gno.land realm: anyone can back an outcome on a real-world question, the pool odds move with every bet, and when the barkeep settles the market the winning side splits the losing side's coins, pro-rata to stake. No order books, no counterparties, no house odds-setting: the crowd is the market.

Built for the **Gnome Tavern Hackathon** (DoraHacks, Nov-Dec 2026).

## Why a prediction market on Gno.land

Prediction markets are one of the strongest real use cases for on-chain logic: pools, odds, payouts and resolution all want transparent, verifiable code. Gno.land makes that unusually legible: the whole market is a few hundred lines of plain Go that anyone can read, and every state transition is a normal function call you can trace.

## How it works

- **Markets.** The barkeep (realm admin) posts a question, a set of outcomes, a data source, a close time and a minimum stake. Example: "Will BTC close above $100k tomorrow?" with outcomes `Yes` / `No`.
- **Betting.** Anyone sends GNOT with a `Bet` call. Coins go straight into the market's pool on-chain. Implied probability of each outcome is its share of the pool, so every bet moves the odds. Bets close at the close time.
- **Resolution.** After close, the barkeep settles the market on the winning outcome with a note citing the evidence (e.g. "BTC closed at 104,213 on coinmarketcap"). A market can also be voided (oracle failure, ambiguous question), which refunds every stake in full.
- **Payouts.** The losing pool minus a 2% house fee is split across the winning side pro-rata to stake. Winners (or everyone, on a void) pull their coins with `Claim`. Pull-based claims mean no mass transfers and no unclaimed-winnings risk to the contract.
- **Leaderboard.** Every claim records net winnings; the realm keeps an on-chain leaderboard of the sharpest patrons.

## Architecture

```
gno.land/p/.../tankard/pm   pure package: market types, parimutuel math, validation
gno.land/r/.../tankard      realm: storage, admin, Bet/Resolve/Void/Claim, views
web/                        Vite + React + TypeScript + Tailwind app (Adena wallet)
```

- **`pm` package** holds the domain logic with zero chain imports: `NewMarket`, `PlaceBet`, `Resolve`, `Void`, `Payout`, implied probabilities and payout multipliers. Tested in isolation.
- **The realm** owns state (markets, positions, leaderboard, treasury) and the transaction surface: `CreateMarket`, `Bet`, `Resolve`, `Void`, `Claim`, `WithdrawTreasury`, plus read views. It renders markdown for gnoweb (`Render`) and serves JSON views (`BoardJSON`, `MarketJSON`, `PositionsJSON`, `LeaderboardJSON`) for the web app.
- **The web app** reads chain state through `vm/qeval` RPC queries against those JSON views, and writes through the Adena wallet (`/vm.m_call` messages). There is no backend: the realm is the backend.

Design choices worth noting:

- **Parimutuel, not order book.** One function call places a bet at pool odds; no matching engine, no liquidity problem, and the math is easy to audit.
- **Pull-based payouts.** Winners claim; the realm never pushes coins to a list of addresses.
- **Dust-safe math.** Payouts round down, so the total paid can never exceed the pot; the few-ugnot rounding dust stays locked in the realm. Property-style tests assert the pot always balances.
- **CSV outcome args.** `maketx call` / Adena cannot pass slices, so `CreateMarket` takes a comma-separated outcome string and the realm splits it.
- **All GNOT, all on-chain.** No tokens, no oracles to trust for the pool itself; only resolution is admin-settled, with the evidence note stored on-chain.

Deeper diagrams and the judging-criteria map live in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Screenshots

![Market board](docs/screenshots/board.png)
![Market detail with live odds](docs/screenshots/market.png)
![Leaderboard](docs/screenshots/leaderboard.png)

## Live deployment (onyx-1 testnet)

- Realm: `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard`
- Package: `gno.land/p/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard/pm`
- gnoweb: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard:
- Web app: https://daarrkkyy1261-svg.github.io/tankard/
- Repo: https://github.com/daarrkkyy1261-svg/tankard
- Demo video: https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.1-demo/tankard_demo.mp4

## Running locally

```sh
# gno toolchain v1.8.1 (gno, gnokey, gnodev)
export GNOROOT=/path/to/gno

# unit tests (pm math + realm lifecycle)
cd pm && gno test . && cd ../realm && gno test .
# web helper tests
cd ../web && npm test

# local node with the realm loaded, gnoweb on :8888
cd .. && gnodev local
```

The full lifecycle is covered by realm tests: create, three bettors, resolution, exact parimutuel payouts, double-claim protection, void refunds, bet validation, and the render/JSON views.

## Betting from the CLI

```sh
gnokey maketx call -pkgpath gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard \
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
