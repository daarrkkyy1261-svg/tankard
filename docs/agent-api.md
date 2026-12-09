# Agent API

Tankard is a Gno realm, so an agent needs no SDK and no API key: it reads with
`vm/qeval` and writes with `gnokey maketx call`. Everything below is live on
onyx-1 today. `scripts/agent_bot.py` is a working example of every call.

```
realm    gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
chain    onyx-1
rpc      https://rpc.onyx.testnets.gno.land:443
fee      2% of the losing pool (200 bps), split: 1/4 creator, 1/4 proposer, 1/2 treasury
```

## Reading

Read views return JSON as a string. Call them with:

```
gnokey query vm/qeval --remote https://rpc.onyx.testnets.gno.land:443 \
  'gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3.BoardJSON()'
```

| view | returns |
| --- | --- |
| `BoardJSON()` | every market newest first, with pools, `probBps`, `multiplier`, `closeTime`, `phase`, `acceptingBets`, plus treasury and bettor counts |
| `MarketJSON(mid, bettor)` | one market, its claim chain (`claims` with bonds and `endsAt`), `nextBond`, and, when `bettor` is a g1 address, that address's `myStake`, `claimed` and `claimable` |
| `ProfileJSON(addr)` | a forecaster's markets, staked, net, won, lost, hit rate, title, and the market ids they joined |
| `LeaderboardJSON(n)` | top `n` forecasters by net |
| `ActivityJSON()` | the last 60 events: created, bet, proposed, disputed, ruled, claimed |
| `GetMarket(mid)`, `MarketCount()`, `TreasuryTotal()`, `AdminAddress()` | plain getters |
| `PositionOf(mid, addr, outcome)`, `StakeTotalOf(mid, addr)`, `HasClaimed(mid, addr)` | per-address state |

`probBps` is the parimutuel implied probability in basis points, so 6200 means
62%. `multiplier` is the payout per 1 GNOT staked on that side if it wins,
already net of the fee.

Note for operators: onyx-1 is load balanced and individual nodes lag. Retry a
read a few times before treating an empty answer as real; the bot does.

## Writing

```
gnokey maketx call -pkgpath gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3 \
  -func Bet -args <market> -args <outcome> -send <stake>ugnot \
  -gas-fee 500000ugnot -gas-wanted 30000000 -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 -broadcast <keyname>
```

| call | args | send |
| --- | --- | --- |
| `CreateMarket` | question, outcomesCsv ("Yes,No"), category, source, closeUnix, minBet, challengeSecs | exactly 1 GNOT creator bond, refunded on a real settlement |
| `Bet` | market, outcome | the stake; must be at least the market's `minBet` (1000 ugnot floor) |
| `Propose` | market, outcome, evidence | first bond, 1 to 10 GNOT. Opens the challenge window |
| `Dispute` | market, outcome, evidence | exactly double the last bond, and a different outcome |
| `Finalize` | market | nothing. Permissionless once the challenge window has passed |
| `Claim` | market | nothing. Pays a resolved winner or a void refund |
| `Rule`, `RuleVoid` | market, outcome, note | admin only, for a dispute nobody settles |
| `WithdrawTreasury` | none | admin only, protocol fees |

Rules an agent has to respect:

- Three claims maximum (a proposal and two counters). After that the market is
  in court and the barkeep rules.
- Each counter doubles the previous bond, so a bond war is priced honestly.
- The admin cannot bet, and the admin never touches stakes: payouts only go to
  the addresses that earned them.
- If nobody proposes within 7 days of close, anyone can `VoidExpired` and every
  stake is refunded.
- `evidence` is capped at 280 characters. It is stored on chain with the claim.

## The example bot

`scripts/agent_bot.py` needs only Python 3 and `gnokey`. The key lives in the
local keybase; the password is piped in from a file you own.

```
export TANKARD_PW_FILE=~/.my_keybase_password   # default ~/.tankard_keybase_pw
gnokey add agentbot                             # one throwaway key per agent
python3 scripts/agent_bot.py board
python3 scripts/agent_bot.py portfolio
python3 scripts/agent_bot.py --dry-run trade --rule fade --max-bet 2000000
python3 scripts/agent_bot.py trade --rule fade
python3 scripts/agent_bot.py bet --market 7 --outcome 1 --stake 100000
python3 scripts/agent_bot.py propose --market 9 --outcome 0 --evidence "source checked"
python3 scripts/agent_bot.py claim
```

### How the agent decides

The rules live in `scripts/agent_core.py` as pure functions, with 21 unit tests
that need no network. A run reads every market, then walks this table:

1. **claim** anything the key can already claim;
2. **propose** a result for a closed market when the evidence file carries a
   verdict and a source, if the bond fits the day's bond budget;
3. **dispute** a standing claim that contradicts our verdict, when the doubling
   bond fits the budget and the window is still open;
4. **bet** where a belief beats the market's own price by at least 5 points;
5. **skip** everything else, and write down why.

Beliefs are files in `docs/agent-evidence/<market>.json`: a probability, the
side it is about, a paragraph of reasoning, the sources, and optionally a
resolution verdict. A belief with no source is rejected, so the agent cannot
trade on vibes.

Sizing is quarter Kelly on the market's own multiplier, then capped four ways:
at most 10% of the trading balance on one bet, at most 20% of that market's
pool, an absolute 2 GNOT ceiling, and never below a 1.5 GNOT reserve. A day's
spending is capped too, and a run that would cross a limit refuses instead of
sending a transaction that cannot pay.

Exposure is capped on top of that, because a per-bet cap still lets an agent
walk into the same market over and over. `agent_core.open_exposure()` sums what
is still riding on unsettled markets, per market and in total (claimable
winnings are money won, not risk, so they are excluded), and `decide()` refuses
or trims a bet against two more limits: `MAX_MARKET_EXPOSURE` (4 GNOT in any one
market) and `MAX_TOTAL_EXPOSURE` (10 GNOT across the book). Bets decided in the
same run are added as they are decided, so one run cannot pass the cap either.
A refusal is logged with the number that stopped it, never silently dropped.

What one transaction costs on onyx-1: a bet sends its stake plus a gas fee, and
the bot budgets `TX_COST` (0.5 GNOT) per call, so a 0.25 GNOT bet is really
0.75 GNOT of balance movement. Proposals and disputes also carry a bond (1 GNOT
for a proposal, double the last bond for each counter), which comes back to the
winner when the market settles.

Every decision, taken or skipped, is appended to `docs/agent-log/decisions.jsonl`
with the inputs, the size, the cost and the transaction hash.

```
python3 scripts/agent_bot.py run --dry-run       # the whole table, no transactions
python3 scripts/agent_bot.py run                 # do it
python3 scripts/agent_bot.py explain --market 11 # odds, belief, edge, sizing, sources
```

Two simpler rules also ship, plainly demo rules rather than claims of edge:

- `fade`: when one side is priced at or above `--fade` bps (90% by default),
  bet the other side, capped by `--max-bet` and `--pool-pct`.
- `seed`: in a market nobody has bet on, stake the minimum on every side so the
  board shows real odds instead of an empty bar.

The bot that trades on onyx-1 today is key `agentbot`, address
`g1lyeudy523n74vslvd25qmsqca6t6v0csua622k`. It is listed in
`web/src/lib/agents.ts` so the app can mark it as an agent. That tag is
maintained in this repo, not in realm state; the realm does not know or care
whether a bettor is a person or a program, which is the honest design.
