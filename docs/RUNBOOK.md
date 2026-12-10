# Runbook

What keeps Tankard alive, what to do when a piece of it stops, and what is
honestly outside our control.

## What runs, and where

| piece | where | who keeps it alive |
| --- | --- | --- |
| `tankardv3` realm | onyx-1 testnet, `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3` | the chain, as long as onyx-1 exists |
| web app | GitHub Pages, https://daarrkkyy1261-svg.github.io/tankard/ | the repo, on every push to `gh-pages` |
| board liveness | five evergreen markets closing in 2027 | `scripts/keeper.py`, run from the agent wakes and by hand |
| health | `scripts/health.py` | ten checks a judge would hit; exit code 1 means a human is needed |
| ops | `scripts/ops.py` | the operator's one-screen view: board by phase, money on the table, wallet floors, the agent's last decisions, kill switch state (`--json` for a dashboard) |
| the agent | `scripts/agent_bot.py`, key `agentbot` | same |

## Money

| key | role | floor it must never go below |
| --- | --- | --- |
| `deployer` | deploys realms, creates markets | 12 GNOT |
| `agentbot` | trades and seeds markets | 1.5 GNOT |
| `bettor1` to `bettor4` | test wallets, seed budget of last resort | none |

A transaction costs about 0.3 to 0.5 GNOT: the gas fee we set (`TANKARD_GAS_FEE`,
300000 ugnot by default) plus storage. Market creation also locks a 1 GNOT
creator bond. That bond comes back when the market settles for real, and when
the court voids it; if nobody ever proposes a result and the market voids by
expiry, the bond goes to the treasury instead, as a nudge to settle what you
open.

When a balance approaches its floor, `keeper.py` refuses to act and says why.
Top up from another key we own rather than from a faucet:

```
cat ~/.tankard_keybase_pw | gnokey maketx send -insecure-password-stdin \
  -to <agent address> -send 5000000ugnot -gas-fee 300000ugnot -gas-wanted 2000000 \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -broadcast bettor3
```

The faucet at faucet.gno.land answers, but we have never confirmed it serves
onyx-1 GNOT, so nothing here depends on it.

## When something is wrong

**A market closed and nobody proposed a result.** Nothing is lost. Anyone can
call `Propose` with a 1 GNOT bond; if nobody does within seven days of close,
anyone can call `VoidExpired` and every stake is refundable. The bot can propose
with `python3 scripts/agent_bot.py propose --market N --outcome K --evidence "..."`.

**Winners have not claimed.** Claiming is per-address and never expires. A
market can sit resolved with unclaimed money forever without hurting anyone
else; `python3 scripts/agent_bot.py claim` sweeps our own positions.

**Reads fail or look empty.** onyx-1 is load balanced and individual nodes lag.
Retry a few times before believing an empty answer; `scripts/agent_bot.py`
already retries three times. If every node fails, the app shows the failure and
the gnoweb link instead of a blank board.

**The realm stops rendering on gnoweb.** Check `vm/qpkgmeta_json` for its
status: a freshly deployed realm is `inert` until the organizers enable it, and
enablement is their call, not something we can force. `tankardv1` and
`tankardv2` stay deployed as fallbacks.

**The testnet resets.** Realm state is gone. This is the one failure no amount
of funding prevents. Recovery is one command (see the redeploy section below),
then a fresh seed, then updating the two links in `docs/submission.md`.

**GitHub Pages is stale or broken.** The site is static; rebuild with
`cd web && npm run build`, then push `web/dist` to the `gh-pages` branch. If a
scheduled workflow ever gets disabled, that is GitHub pausing cron on inactive
repos: any commit re-enables it.

**Share previews go stale.** Every market has a share page at `/m/<id>/` with
its own Open Graph card and image, so a pasted link previews the question and
the odds. Those pages are static, which means they show the odds from the last
time they were generated. Regenerate them before every deploy and after any
market is created or settles:

```sh
python3 scripts/share-cards.py     # rewrites web/public/m/ and web/public/share/
python3 scripts/snapshot.py        # refreshes the offline fallback (web/public/snapshot.json)
cd web && npm run build            # picks the fresh pages up into dist
```

`scripts/health.py` now fails if a market has no share page, or if the pages are
more than three days old, so a stale preview shows up as a red check rather than
as a wrong number in someone's timeline.

## Before judging (Dec 18)

The court page is only as good as what is on the docket. Two or three days
before judging, open two short-lived markets about something checkable, let them
close, and put one into a challenge round and one into court so a judge sees the
mechanism live rather than described:

1. `python3 scripts/agent_bot.py board` to see the current phases.
2. Create a market with a close time a few minutes out (creator bond 1 GNOT from
   the deployer key), and bet on both sides from the bettor keys so the odds
   chart has a line.
3. After close, propose from one key and counter from another with double the
   bond. Leave one case in court for the barkeep to rule during judging.
4. `python3 scripts/ops.py` to confirm the docket and the wallet floors.
5. `python3 scripts/share-cards.py`, `python3 scripts/snapshot.py` and `python3 scripts/proof.py`, then rebuild
   and redeploy, so the newest markets have live preview cards and the receipts
   page shows current numbers. Then `python3 scripts/health.py` and look for
   every line green.

Bonds come back when the case settles, so the cost is gas plus the creator bond
while the market is open. Do not start this below the deployer floor.

If `health.py` says the realm's books do not balance, run
`./scripts/reconcile.py` on its own: it prints what the realm holds per market
against what it owes. A difference under one ugnot per settled market is the
parimutuel split's rounding dust. Anything larger means a claim or a bond did not
pay out, and that is a v4 fix, not a restart.

If you want to rehearse the whole lifecycle without touching testnet money or the
deployer key, run `./scripts/e2e_local.py`: it boots a local node, signs real
transactions, and walks two markets through bets, a proposal, a counter-claim,
finalize and claims in about six minutes. Details in `docs/E2E.md`.

## Redeploy from scratch

```
export GNOROOT=$HOME/gnome-tavern/gno PATH="$PATH:$HOME/.gno/bin"
cd ~/gnome-tavern/tankard
# 1. publish the package and the realm, in that order, and note the heights
gnokey maketx addpkg -pkgdir pm ...
gnokey maketx addpkg -pkgdir realm3 ...
# 2. ask the organizers to enable the realm path, then confirm with
gnokey query vm/qpkgmeta_json ... | grep status
# 3. recreate the evergreen markets and seed them
python3 scripts/keeper.py run
# 4. point the app at the new path in web/src/lib/gno.ts, rebuild, redeploy
python3 scripts/health.py
```

`scripts/redeploy.sh` automates steps 1, 3 and 4; the enablement in step 2 is
outside our control.

## What is guaranteed and what is not

Guaranteed by us, in code:
- the board has at least five markets open past Dec 21, 2026, seeded with real money;
- no script spends a key below its floor, and a refusal is logged instead of a failed transaction;
- a closed market can always be settled by anyone, and if nobody settles it, every stake is refundable after seven days;
- the health check fails loudly when any of the above stops being true.

Outside our control, stated plainly:
- the onyx-1 testnet can reset, stall, or change its rules; a reset wipes realm state;
- the organizers decide when a new realm path is enabled;
- GitHub can delay or disable scheduled workflows on an inactive repo;
- the agent wakes that run the keeper only run while this task exists; after that the keeper is manual, which is why the evergreen markets close in 2027 rather than next week.
