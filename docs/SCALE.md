# How the read paths scale

Tankard's app reads the whole board in one call (`BoardJSON`), and gnoweb
renders it in one call (`Render`). That is the right shape while the board is
small and a liability if it stops being true, so the realm measures it rather
than assuming it.

`realm3/scale_test.gno` builds 200 markets with money on both sides, measures
both read paths, grows the board to 500, and measures again.

| Markets | `BoardJSON` | gnoweb `Render` |
|---|---|---|
| 200 | 109,437 bytes | 41,930 bytes |
| 500 | 273,537 bytes | 104,630 bytes |
| growth for 2.5x the markets | x2.50 | x2.50 |

Both are exactly linear, which is what the shape of the code says they should
be: one market's JSON plus one markdown row, no cross-market work. At 500
markets, 30 times the board today, one read is still a quarter of a megabyte,
which is a page load rather than a problem.

The test fails if either read grows faster than linear, or if the board passes
8 MB. That catches the failure mode that matters, a change that re-reads every
market once per market, before a user meets it.

Two honest limits. The byte counts come from the current market shape (two
outcomes, a handful of positions, one price snapshot per bet), so a board of
markets with six outcomes and long price histories would be larger per market,
still linearly. And this measures size, not the node's gas budget: a `qeval`
has a gas ceiling, so the number to watch as the board grows is the node's, not
this file's. `scripts/audit.py` records the live read time against onyx-1.
