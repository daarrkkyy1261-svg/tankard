# Moving to v4: what it adds, what it costs, and what it does not move

Realm v4 (`realm4/`, `gno.land/r/g17.../tankardv4`) is a new realm beside v3, not
an upgrade of it. Nothing here has been deployed. This is the plan, the honest
limits, and the numbers, so the decision to spend is a decision and not a surprise.

## What v4 adds

1. **The odds chart inside gnoweb.** `realm4/svg.gno` builds the market's price
   history as an SVG document and emits it as a markdown image with a base64 data
   URI. gnoweb's image validator allows exactly that and nothing else outside
   http, so the realm's own page draws a real chart with no frontend, no indexer
   and no JavaScript. Two lines (gold for the first outcome, blue for the second),
   a frame, the 50% reference, axis labels, and the outcome names escaped into the
   document because whoever opens a market chooses those names.
2. **Comments on every market.** `realm4/comments.gno`: `Comment(market, text)`
   stores a note with its author and timestamp. Limits are constants, not admin
   settings: 280 bytes after trimming, 200 notes per market, 20 per wallet per
   market so one account cannot fill a market's list. A comment moves no money and
   cannot change a pool or a phase. Notes appear on the market page under "Table
   talk", in `MarketJSON` as a `notes` array, and in a `NotesJSON(market)` view.
3. **Escaping hardened where it matters.** `jsonStr` now escapes `<`, `>` and `&`
   as well as quotes and control characters, and the SVG text escaper is separate
   and tested. Comments and outcome names are the only text in the realm that a
   stranger controls, so both are covered by tests that try to inject markup.

## What it costs

Measured, not guessed. `vm/qstorage` on a local chain reports realm4 at 107,206
bytes of realm storage, and onyx-1 prices storage at 100 ugnot per byte (v3
carries 322,213 bytes and a 32,221,300 ugnot deposit today).

| item | when | cost |
|---|---|---|
| the `addpkg` transaction | at deploy | gas only, up to a 2.0 GNOT ceiling; submit takes no storage deposit |
| realm4's storage deposit | when the organizers enable the path | 10.72 GNOT, charged to the creator |
| reseeding the board | after the enable | 1.0 GNOT creator bond per market |
| deployer balance on Dec 10, 2026 | | 13.565 GNOT |
| deployer floor (the line we do not cross) | | 12.0 GNOT |

Three things follow from that split.

The deploy itself is cheap. Under the inert submission policy the `addpkg`
transaction only parks the package and pays gas; the storage deposit is charged
at enable, because enable is the first moment the realm state exists to price.
So 13.565 minus gas minus 10.72 leaves about 1.85 GNOT, which is 10.15 GNOT
below the floor. The money still has to be there before the enable, not before
the deploy.

The ceiling matters. The `-max-deposit` value recorded at submit caps what the
enable may take, and an enable whose priced deposit is larger is refused
outright, leaving the package inert at that path with no way to raise the
ceiling without deploying again. v4's measured footprint needs 10,720,600
ugnot, so `scripts/deploy_v4.sh` defaults the ceiling to 20 GNOT and refuses to
run below the measured figure. (`-deposit` is not a gnokey flag; the earlier
script used it and would have failed at the first real deploy.)

The deposit is a lock, not a fee. It comes back if the realm's storage shrinks,
but a live market board keeps its state, so treat it as spent for planning.

The cheapest shape that would work: about 11 GNOT into the deployer before
asking for the enable (10.72 of it is the enable deposit, the rest keeps the key
above its floor through gas), then the deploy, then 7 GNOT to reseed the seven
evergreen questions. `scripts/migrate_v4.py --open-only` and `--limit 7` exist
for that, and both print the cost before sending anything. The faucet needs a
human for the captcha, so that top-up is the one step an agent cannot do.

## What does not move

**Bets, bonds and claims cannot be migrated.** A pool's stakes live in v3's own
state, and only v3 can pay them out. There is no function in either realm that
moves a position, and writing one would mean trusting a migration to get other
people's money right in a single transaction. So:

- v3 stays deployed, unchanged, with every market, bond and claim exactly where
  it is. Nothing is lost and nothing is frozen: the 7-day and 14-day liveness
  rules still return money that would otherwise be stuck.
- The app points at v4 and marks any v3 market that still holds user money with a
  banner and a link, so a person who bet on v3 can still claim on v3.
- The 17 questions are re-opened on v4 by the operator, who pays the creator bond
  for each. The questions, categories, sources, close times, minimum bets and
  challenge windows carry over because they are arguments to `CreateMarket`. The
  money, the history and the settlement trail do not.

That is a reseed, not a migration, and the docs and the app should call it that.

## When someone says go

```sh
./scripts/deploy_v4.sh --dry-run     # prints the cost and the command, sends nothing
./scripts/deploy_v4.sh --yes         # deploy (needs the balance above)
python3 scripts/migrate_v4.py --open-only --limit 7 --apply
# then, by hand:
#   1. ask the organizers to enable the new realm path (a realm 404s until they do)
#   2. point web/src/lib/gno.ts at v4, npm run build, push gh-pages
#   3. python3 scripts/health.py && python3 scripts/proof.py
#   4. update the links in README.md and docs/submission.md
```

## What is already proven locally

- `realm4` suite: 23 tests, all passing (18 inherited from v3, 2 on comments, 3 on
  the chart and its escaping).
- `python3 scripts/e2e_local.py --realm v4 --smoke` boots a real node, creates a
  market, bets on both sides, comments from two wallets, and reads the results
  back over RPC: 18 checks, including that the page carries an SVG data URI that
  decodes to a document with one line per outcome, that a comment is attributed
  and trimmed, and that an over-long comment and a comment on a missing market are
  both refused without leaving anything behind.
