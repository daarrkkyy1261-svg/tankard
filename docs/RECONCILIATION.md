# The realm's books balance

A prediction market holds other people's money, so there is one question a judge
should be able to ask it and get a straight answer: does the realm hold exactly
what it says it owes?

`scripts/reconcile.py` answers it against the live realm on onyx-1, reading every
term from the realm's own views:

```
realm balance  =  treasury
               + open markets (pot + creator bond + claim bonds)
               + unclaimed payouts on settled markets
               + unclaimed refunds on void markets
               + rounding dust
```

## The live result

Read from `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3`
on Dec 10, 2026:

```
realm g1rl47znyl084tzhdthjjmmszel2pmeufjm0277d
  balance on chain          36,650,000 ugnot
  treasury bookkeeping          76,000
  markets               17  holders 5
    #1   open      pool  4,000,000  bonds          0  unclaimed          0  held  5,000,000
    #2   resolved  pool  5,000,000  bonds          0  unclaimed  4,960,000  held  4,960,000
    #3   resolved  pool  3,000,000  bonds          0  unclaimed  2,960,000  held  2,960,000
    #4   resolved  pool  5,000,000  bonds          0  unclaimed  4,960,000  held  4,960,000
    #5   resolved  pool  2,000,000  bonds          0  unclaimed          0  held          0
    #6   open      pool    300,000  bonds          0  unclaimed          0  held  1,300,000
    #7   open      pool    250,000  bonds          0  unclaimed          0  held  1,250,000
    #8   open      pool    240,000  bonds          0  unclaimed          0  held  1,240,000
    #9   open      pool    240,000  bonds          0  unclaimed          0  held  1,240,000
    #10  open      pool    288,000  bonds          0  unclaimed          0  held  1,288,000
    #11  open      pool    288,000  bonds          0  unclaimed          0  held  1,288,000
    #12  open      pool    288,000  bonds          0  unclaimed          0  held  1,288,000
    #13  resolved  pool    480,000  bonds          0  unclaimed          0  held          0
    #14  resolved  pool    300,000  bonds          0  unclaimed          0  held          0
    #15  resolved  pool    650,000  bonds          0  unclaimed          0  held          0
    #16  open      pool    300,000  bonds  7,000,000  unclaimed          0  held  8,300,000
    #17  open      pool    500,000  bonds          0  unclaimed          0  held  1,500,000
  expected holdings         36,650,000 ugnot
  difference                         0 ugnot
```

The difference is zero, not "close enough": the realm's account holds 36.65 GNOT
and the sum of what it owes comes to 36.65 GNOT.

## Why most of that money is not the house's

Of the 36.65 GNOT, 12.88 GNOT is unclaimed winnings on markets 2, 3 and 4. That
is by design. Payouts are pull-based: settling a market does not push coins to
every winner, it records the result and each winner takes their own share with
`Claim`. Coins that nobody claims stay in the realm forever, which is the safe
failure direction, and the app shows the amount as claimable for whoever holds
the wallet.

The same is true of the 8.3 GNOT in market 16: that is a live court case, 300,000
ugnot of stakes plus three bonds of 1, 2 and 4 GNOT, and it is paid out when the
market is ruled.

Bonds are worth stating precisely because they are easy to misread. A claim's
bond is returned inside `Finalize`, together with a share of the losing bonds,
not inside `Claim`. So a winning claimant is paid twice, in two transactions: the
bond when the market settles, and the parimutuel payout when they claim. A single
transaction of 0.476 GNOT on market 13 is the second payment, not the whole
story.

## How it is checked, and how often

`scripts/health.py` runs the reconciliation on every check and fails if the books
do not balance, so it is verified on every operating wake rather than once at
submission time. Run it yourself with:

```
./scripts/reconcile.py          # human readable
./scripts/reconcile.py --json   # for scripts
```

## What this does not prove

The reconciliation reads the realm's own views. A realm that lied consistently
would lie consistently here too, so this is a statement about accounting, not
about whether a ruling was correct. The other two layers cover that: the fuzz
test in `realm3/fuzz_test.gno` checks the same conservation inside the VM across
60 randomised rounds, and `scripts/e2e_local.py` proves the same money movements
end to end on a real node with signed transactions.
