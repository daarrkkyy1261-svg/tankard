# Tankard architecture

Tankard is a parimutuel prediction market on Gno.land: bettors stake GNOT on
the outcome of real-world questions, the losing pool pays the winning pool
pro-rata, and the house keeps a 2% fee. No order book, no house exposure,
always solvent by construction.

## Layout

```
pm/      pure package: market state machine, payout math, odds formatting.
         No chain imports, fully unit-testable.
realm/   the realm: accounts, escrow, admin ops, leaderboard, Render + JSON
         views. Depends on pm/ and chain/* only.
web/     Vite + React + TypeScript + Tailwind app (static, GitHub Pages).
         Reads the realm over ABCI queries, writes through Adena.
         Auto-adds/switches Adena to onyx-1.
```

## Money flow

```mermaid
sequenceDiagram
    participant B as Bettor
    participant R as tankard realm
    participant P as pm.Market
    participant A as Admin (barkeep)
    B->>R: Bet(mid, outcome) + ugnot
    R->>R: escrow OriginSend, record position
    R->>P: Stake(outcome, amount)
    A->>R: Resolve(mid, winner, note) after closeTime
    R->>P: Resolve -> fee 2% of losing pool to treasury
    B->>R: Claim(mid)
    R->>P: Payout(stake) = stake + distributable * stake / winningPool
    R->>B: transfer payout
    A->>R: WithdrawTreasury() -> fees to admin
```

## On-chain state

```mermaid
classDiagram
    class Market {
        +uint64 ID
        +string Question
        +Outcome[] Outcomes
        +Status Open|Resolved|Void
        +int WinningOutcome
        +time CloseTime
        +int64 MinBet
        +TotalPool() int64
        +Payout(stake) int64
        +ImpliedProbBps(i) int64
    }
    class Realm {
        markets map
        positions (mid,addr,outcome)->stake
        claimed (mid,addr)->bool
        totalWon / totalStaked per addr
        treasuryTotal
    }
    Realm --> Market
```

## Design decisions

- **Parimutuel over CLOB**: a tavern crowd bets against each other, not the
  house. The realm can never owe more than it holds: every payout comes from
  the same market's pool, minus the fee taken at resolve time.
- **Pure package + thin realm**: all payout math lives in `pm/` with no chain
  imports, so the money logic is testable without a node. The realm only
  handles escrow, auth and persistence.
- **Claim-pull over push**: winners pull their payouts. No unbounded loops
  over bettors in one transaction.
- **Hand-rolled JSON views**: Gno has no `encoding/json`, so `views_json.gno`
  builds the exact shapes the web app consumes over `vm/qeval` (no tx, no
  gas for reads).
- **CSV args**: `maketx`/Adena `m_call` cannot pass slices, so outcomes are
  one comma-separated string, split in the realm.

## Judging criteria map

| Criterion | Where to look |
| --- | --- |
| Technical (40%) | `pm/pm.gno` payout math, `realm/tankard.gno` escrow/auth, 17 unit tests (`gno test ./...` in `pm/` and `realm/`), live deployment with 6 markets, real resolve/claim tx |
| Appeal (20%) | `web/` live app: tavern theme, live odds bars, portfolio, leaderboard, one-tap bet/claim via Adena |
| Creativity (20%) | Parimutuel tavern: barkeep-run markets, leaderboard of the sharpest regulars, theme-consistent copy end to end |
| Docs + demo (20%) | [README](../README.md), this doc, [submission notes](submission.md), 67s narrated demo video showing the full lifecycle on-chain |
