# Measured, not asserted: performance and accessibility

These numbers come from `scripts/audit.py`, which is in the repository and can be
re-run by anyone:

```sh
cd web && npm run build && cd ..
python3 scripts/audit.py          # human readable
python3 scripts/audit.py --json   # the same numbers, for a script
```

Measured on 09 December 2026, 22:14 UTC against the deployed site and the production build.

## Performance

A first visit to the board downloads the HTML, the stylesheet and the main
chunk: **82.4 kB gzip**. Every other route is a separate chunk that only
loads when it is opened, which is why the market page, the court, the agent page
and the create wizard are small files of their own.

| Asset | Raw | Gzip |
|---|---|---|
| `index-BmFC0BIH.js` | 243.3 kB | 76.3 kB |
| `index-CJ3SSnmY.css` | 22.1 kB | 5.4 kB |
| `MarketPage-C2H0MYko.js` | 15.2 kB | 4.8 kB |
| `AgentPage-BBWZggee.js` | 8.4 kB | 2.6 kB |
| `Create-U9wd5lDk.js` | 6.2 kB | 2.3 kB |
| `HowItWorks-BALxE8My.js` | 6.4 kB | 2.2 kB |
| `Court-Dgdg_9cZ.js` | 4.3 kB | 1.8 kB |
| `ProfilePage-BrRQTjj-.js` | 3.2 kB | 1.4 kB |
| `Leaders-DL3FfHpc.js` | 1.8 kB | 0.9 kB |

Whole build: **97.5 kB gzip** across 9 chunks, of which a visitor loads
about 82.4 kB to see the board. There is no backend, no font download (the
display face falls back to a system serif), no analytics and no third-party
script: the app reads the chain directly over JSON-RPC.

Honest limit: this measures bytes, not a Lighthouse score. The numbers that
matter for interaction (first contentful paint, long tasks) depend on the RPC
round trip, which on onyx-1 varies by node; the app shows skeletons and retries a
lagging answer once rather than blocking the page on it.

## Accessibility

The audit renders each route in a real browser, then reads the DOM it produced.
It counts the failures that are cheap to detect and embarrassing to ship: an
image with no `alt`, an input with neither a label nor an `aria-label`, a button
or link with no accessible name, a duplicate `id`, a page with no `lang`.

| Route | DOM nodes | Inputs | Buttons | Images w/o alt | Duplicate ids | Naming issues |
|---|---|---|---|---|---|---|
| `#/` | 331 | 1 | 8 | 0 | 0 | 0 |
| `#/market/17` | 170 | 1 | 11 | 0 | 0 | 0 |
| `#/court` | 120 | 0 | 3 | 0 | 0 | 0 |
| `#/agent` | 340 | 0 | 3 | 0 | 0 | 0 |
| `#/how` | 111 | 0 | 3 | 0 | 0 | 0 |

Zero findings on every route, and the checks a script cannot make were done by
hand while building: a skip link, focus-visible rings on every control,
`aria-pressed` on the category filters, `aria-live` regions for the payout
preview, toasts and errors, a labelled radio group for the bet outcomes, and
chart summaries in `aria-label` so the odds are not only a picture.

Honest limit: automated checks catch structural failures, not confusing ones. A
screen reader user would still find the settlement chain hard to follow on the
market page, because it is a visual timeline; the same information is repeated as
text in the "how this market settles" strip for that reason.

## The chain read

The app is only as fast as its slowest read, and every page starts with one
`qeval` for the board. Measured on Dec 10, 2026 from a machine in Asia against
the onyx-1 RPC, twelve calls, 200 ms apart:

```
chain: one board read over 12 calls: p50 360 ms, p95 568 ms, 15 kB payload, 0 failed
```

That is the whole round trip to a public testnet node, not the realm's own work:
the same read inside the VM is microseconds. It is the number a visitor feels,
and it is why the app shows a skeleton instead of a blank page and retries once
when a lagging node answers empty.

Run it yourself with `python3 scripts/audit.py --no-dom` (the DOM half needs
Chrome, this half does not).
