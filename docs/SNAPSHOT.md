# The snapshot, and why the app has a fallback

Tankard reads the chain live. Every number on the site is a `qeval` against
`tankardv3` on onyx-1, and nothing is cached in a database, because there is no
database. That is the point of the design, and it has one weakness: when the
chain does not answer, a visitor gets an error and the record of what was on the
board is gone. On a testnet that is a live risk, since a reset wipes the realm.

So there is one static file. `web/public/snapshot.json` is a capture of the two
views the app falls back on, written by `scripts/snapshot.py`:

```json
{
  "capturedAt": 1796877831,
  "height": 1749880,
  "realm": "gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3",
  "board": { "count": 17, "markets": [ ... ], "treasury": ... },
  "activity": [ ... 60 events ... ],
  "details": { "1": { ...MarketJSON for market 1... }, "17": { ... } }
}
```

## When the app uses it

- A live read throws (RPC unreachable, realm gone after a reset, a network that
  blocks the node). The board, a market page and the activity feed then render
  from the capture instead of an error.
- `?offline=1` asks for it directly, which is how it gets tested and how a demo
  can run with no network.

Every path that serves it sets a flag, and the app shows a banner: which block,
when it was taken, how old it is, and that bets and claims need the chain. A
market page served from the capture also has its bet button inert, because a
stale price cannot be bet against. Nothing pretends to be live.

## Why this is not a backend

The file is static, served by the same GitHub Pages host as the app. No process
runs, no wallet is touched, and a judge can read the whole mechanism in one
script. It is a photograph, not a service: it holds the realm's own recent
activity window (about 60 events at capture), not an index of everything that
ever happened. A real indexer would be a different piece of software with a
different failure mode, and it would put a server between the visitor and the
chain, which is the thing this app is arguing against.

## Keeping it honest

- The writer refuses to capture an empty board unless `--force` is passed, so a
  capture taken after a reset cannot overwrite a good one.
- `scripts/test_snapshot.py` refuses the same shapes at test time: no markets, a
  count that disagrees with the markets, another realm, a missing height, a
  timestamp in the future, and a market with no detail capture. It also checks
  the file committed in the repo.

The board view is light on purpose: it carries no price history and no per-bettor
stake, so the writer also captures `MarketJSON` for every market (`details`,
keyed by id). Without that, a market page served from the fallback would render
without its odds chart.
- `scripts/snapshot.py --check` reports the age of the file on disk. Anything
  older than a week is history, not a fallback.

## Refreshing it

```sh
./scripts/snapshot.py            # capture the live board and activity
./scripts/snapshot.py --check    # how old is the file, and does it still validate
```

Refresh it after the board changes in a way worth preserving (a settlement, a new
market), then rebuild the site so `web/dist/snapshot.json` matches. The file is
committed, so the fallback exists even on a fresh clone.
