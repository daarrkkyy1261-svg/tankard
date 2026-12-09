# The agent's strategy, v1 and v2

The agent is not a black box. It is a table of decisions in `scripts/agent_core.py`
with no network in it, and every rule below is a pure function over plain data,
so it can be tested without a chain (`scripts/test_agent_core.py`, 39 tests).

## What it does, in order

For each market, first match wins:

1. **Claim** money it has already won.
2. **Propose** a result it has evidence for, posting its bond behind it.
3. **Dispute** a standing claim that contradicts its evidence, inside the window.
4. **Bet** where its belief beats the price.

The risk limits are enforced before a transaction is built: 10% of the balance on
one bet, 20% of a market's pool, 4 GNOT open in one market, 10 GNOT open across
the book, a 1.5 GNOT balance floor, and a daily cap. Those are not advice in a
comment; they are checked in `decide()` and the reasons are logged.

## v2: two things v1 got wrong

**1. Thin evidence was bet at face value.** A belief with one source, or one
nobody has refreshed in 48 hours, is now pulled halfway back to the market price
before it is sized (`shrunk_belief`, `evidence_weight`). Two fresh sources keep
full weight. The live evidence files all carry two or more sources, so this
changes nothing about today's positions; it changes what happens the first time
a belief is thin.

**2. Bets were placed that gas eats.** On onyx-1 a transaction costs about
0.5 GNOT. A 1 GNOT bet at a five point edge earns 0.178 GNOT in expectation, so
it loses money the moment it is signed. `expected_profit()` and `cost_gate()` make
that arithmetic explicit, every bet decision now logs `evAfterCost`, and the
gate can be switched on with `limits={"min_ev_cover": 1.0}`.

## The backtest, and what it says

`scripts/backtest.py` prices five rules against each market's own recorded price
path, so a rule is priced at the moment it would have fired rather than at
settlement. Results on the seven settled markets that have a path:

| rule | bets | won | net | after gas | break-even gas |
|---|---|---|---|---|---|
| edge (v1) | 2 | 1 | -0.85 | -1.85 | none, it lost before gas |
| edge_v2 | 2 | 1 | -0.85 | -1.85 | none |
| fade the favourite | 7 | 1 | -5.87 | -9.37 | none |
| follow the favourite | 7 | 6 | +1.78 | -1.72 | 0.25 GNOT a bet |
| control (Yes at the start) | 7 | 6 | +1.78 | -1.72 | 0.25 GNOT a bet |

Three honest readings:

- **Gas dominates.** The best rule still needs a transaction under 0.25 GNOT to
  break even, and onyx-1 charges about twice that. At these stakes, none of the
  rules is profitable on this sample.
- **Seven markets is not a sample.** The JSON carries `wilson_low`, the 95% lower
  bound on each win rate: 0.49 for the six-of-seven rules and 0.10 for the
  agent's own. "It wins 86% of the time" is not a claim anyone should make here.
- **v2 changed nothing on this sample, and that is the finding.** Both v1 bets
  cleared gas comfortably, so the gate kept them (`gate` in the JSON). It exists
  for the small-edge bets the limits would otherwise allow, and the backtest says
  plainly that it has not yet had one to stop.

A bug this exercise found: the first cut of the backtest priced every bet at the
winner's rate and then separately recorded whether the side had won, so a losing
bet showed a profit. Losing bets now pay zero. The numbers above are the
corrected ones, and the site's table was rebuilt from them.
