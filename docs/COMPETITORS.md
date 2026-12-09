# What the other entries ship

Read on Dec 10, 2026 from the public gallery for this hackathon
(hackfeed.fun, which mirrors the DoraHacks gallery and links each project's
repo). Twelve projects had a public repo at that point, none of them Tankard,
because our entry is still held.

## The field

| # | Project | What it is |
|---|---|---|
| 1 | Ward | Hierarchical object-capability vaults, token-bucket rate limiters, cross-realm firewall for agents and DAO treasuries |
| 2 | TavernPay | GNOT invoices that AI agents pay, escrow releases on delivery or refunds on dispute |
| 3 | TavernEscrow | Milestone bounty and dispute escrow realm, plus an interactive workbench |
| 4 | RealmCheck | Deterministic auditor that reads a realm's source before you trust it |
| 5 | Quest Board | Post work, claim it, record the proof |
| 6 | Invoice Escrow on Gno | Open, pay exactly, withdraw once |
| 7 | HeirRealm | Inactivity-triggered release of funds |
| 8 | GnomeSaver | Set-and-forget savings vault |
| 9 | ClearRing | Multilateral obligation clearing house, zero-liquidity cycle netting, native gnoweb SVG graphs |
| 10 | Arisan | Rotating savings circle |
| 11 | Tavern Board | Quest and bounty board |
| 12 | Tavern Board (Papan Tugas) | Task board with escrowed GNOT rewards |

Three things stand out. Six of the twelve are the same product shape (escrow,
invoices, quests or bounty boards) with different framing. Two of the twelve
share one GitHub account and one description template. And the whole field is
realm-plus-README: none of them shows a deployed product with users, money in
it, or a reason to come back tomorrow.

## What we ship that none of them do

- A live market with real money in it: 17 markets, 36.65 GNOT held, 5 addresses
  with positions, all of it reconciled against the chain on every health check.
- A settlement mechanism with a game in it. A result is proposed with a bond,
  countered with double the bond, and either finalized when nobody answers or
  ruled by the barkeep. Funds cannot get stuck: an unsettled market voids and
  refunds.
- A real app: board, market pages with odds history, a court docket, profiles,
  leaderboard, an agent page with a backtest, share previews per market, and a
  judge path through it.
- An agent that trades, proposes, disputes and claims on its own, with evidence
  files, a paper backtest and a decision log.
- Evidence a judge can check without trusting us: a seeded fuzz of the claim
  accounting, an end-to-end run on a real node with signed transactions, and a
  reconciliation of the realm's balance against everything it owes.

## What they ship that we do not

One thing: **on-chain visual rendering**. ClearRing advertises native SVG graphs
inside its gnoweb page, so a judge who opens the realm sees a picture rather
than a wall of markdown. Our gnoweb page is a styled markdown board with links
and numbers, no chart.

That is a realm code change, so it needs a v4 deployment, which means a new
realm path and migrating live markets. It is not worth doing inside the judging
window: the deployer holds 1.5 GNOT of headroom above its floor, a realm
deployment costs more than that, and a half-migrated board is a far worse
outcome than a text board. It is recorded in PLAN.md as a post-judging item,
with the alternative of drawing the odds in the app (already done, with a real
chart) rather than in the realm.

Nothing else in the gallery changes our priorities. Ward's capability work is
genuinely deep but it is a different product; RealmCheck is a tool, not a
market.

## What that means for the remaining work

Our advantage is depth and proof, not another mechanism. A judge scoring
technical quality will not find a missing feature here; what they can miss is
the evidence, because it lives in markdown files in the repo. So the next work
is to put the proof where a judge actually looks: inside the app, on one page,
with the live numbers rather than claims.
