# The end-to-end run

`scripts/e2e_local.py` proves the deployed realm works as money, not just as
code. Unit tests call realm functions in-process; this script starts a real Gno
node, signs real transactions with real keys, and then reads every number back
from the chain.

## What it does

1. Makes four keys in a throwaway keybase and starts `gnodev` (the standard Gno
   development node) on that keybase, loading the repo's packages at their real
   import paths, including `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3`.
   gnodev premines every key in its keybase, so the wallets start funded.
2. Opens two markets, each with the 1 GNOT creator bond.
3. Bets on both sides of both markets.
4. Waits for betting to close, then proposes a result on each market and posts a
   counter-claim on the first one, which has to be exactly double the bond.
5. Waits out the realm's real 300-second challenge window, then finalizes both.
6. Claims from the winning bettor on each market, and checks that the loser's
   claim and a second claim are both refused.
7. Reads the books: treasury fee, market count, bettor count, the paid flag, and
   the gnoweb `Render` output.

Every assertion is an ABCI query or a transaction result, so a regression in the
realm's money math fails this run even if the unit tests still pass.

## Running it

```
export GNOROOT=$HOME/gnome-tavern/gno PATH="$PATH:$HOME/.gno/bin"
./scripts/e2e_local.py            # about 6 minutes
./scripts/e2e_local.py --verbose  # plus every transaction's full output
./scripts/e2e_local.py --keep     # leave the node up for poking around
./scripts/e2e_local.py --realm v4 --smoke   # v4 features only, about 5 seconds
```

`--realm v4` drives the v4 realm instead of v3, and `--smoke` stops after the
feature checks rather than waiting out the 300-second challenge window. The v4
smoke run is 18 checks: it opens a market, bets on both sides, comments from two
wallets, then reads the market view back for the `notes` array (author, trimmed
text, timestamp) and reads the rendered page for the chart, where the
`data:image/svg+xml` URI has to decode to a document with one line per outcome. It
also checks that an over-long comment and a comment on a market that does not
exist are both refused and leave nothing behind. That run is what proves the two
things v4 adds are real on a chain and not only in the unit tests.

Exit code 0 means every check passed. The script prints a PASS/FAIL line per
check and a summary, and cleans up its temporary node home unless `--keep` is
set.

## Where bonds are paid

A claim's bond comes back inside `Finalize`, not inside `Claim`: `settleClaims`
pays every claim on the winning outcome `bond + share of the losing bonds`, and
`Claim` then pays the parimutuel payout. So a winning claimant is paid twice, in
two transactions. The script measures the winning bettor's balance from before
finalize through the claim for exactly that reason.

## What it does not cover

- The barkeep-only paths (`Rule`, `RuleVoid`, `WithdrawTreasury`). The admin
  address is fixed in the realm to the onyx-1 deployer key, and a local node has
  no way to sign for that address. Those paths are covered by unit tests in
  `realm3/court_test.gno`, and by the live deployment.
- The 7-day `VoidExpired` grace period, which would mean waiting a week. Also
  covered by unit tests.
- Gas on onyx-1. A local node prices storage the same way, but the real fees in
  the runbook come from real testnet transactions.

## Notes on running it yourself

- Blocks have to keep coming for time to pass, so the node runs with
  `-empty-blocks=true -empty-blocks-interval 1`. Without that, chain time only
  moves when a transaction arrives and the challenge window never ends.
- All waits are measured against block time, not the host clock, and the script
  prints the drift between the two.
