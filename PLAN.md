# Tankard — production plan

**Gnome Tavern Hackathon (Gno.land) · deadline Dec 18, 2026 01:00 UTC (6:30 AM IST)**
Hackathon page: https://dorahacks.io/hackathon/gnome-tavern
Registered on DoraHacks as daarrkkyy1261 (u_82aad8ae91f8ca), Dec 9.

## Concept

**Tankard is the Gno.land tavern's prediction market.** Stake testnet GNOT on the
outcome of real events; when the event settles, winners split the whole pot
(parimutuel), minus a small house fee. Everything lives on-chain: markets, bets,
resolution, payouts, leaderboard. A polished tavern-themed web app makes it a
product anyone can use in seconds.

Why this wins the judging rubric:

- **Technical quality (40%)** — a real multi-file Gno system: a pure, importable
  parimutuel package plus a stateful realm with full test coverage, integer-only
  money math, access control, refunds, and events. Not a toy single-file realm.
- **User appeal (20%)** — betting on things people care about (crypto prices,
  sports, ecosystem events) is inherently social and repeatable. The web app is
  fast, themed, and works with Adena in a few clicks. Live leaderboard.
- **Creativity (20%)** — first full prediction-market platform on Gno.land
  (Kourt on mainnet is a no-loss claim-staking toy, not a market). Tavern
  framing fits the hackathon. Reusable `pm` package others can import.
- **Docs & demo (20%)** — README with architecture + screenshots, narrated demo
  video showing a full market lifecycle on the live testnet deployment.

Competition scan (Dec 9): ~356 builds, mostly single-realm toys (faucets, quest
boards, time capsules, swap primitives). One account mass-submitted 24 entries
(disqualifiable). No production-grade dApp with a real frontend seen.

## Architecture

```
p/<deployer>/tankard/pm        pure package: parimutuel math, market types, validation
r/<deployer>/tankard           realm: markets, bets, resolution, claims, fees, leaderboard, Render()
web/                           static frontend (Vite+React+TS): markets board, market page,
                               portfolio, leaderboard; Adena wallet; read-only explore
```

Deployer address: `g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq`
On-chain path: `gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard`
Network: onyx-1 testnet, RPC https://rpc.onyx.testnets.gno.land:443

### Realm mechanics (v1)

- **Markets**: admin-created. Question, 2-6 outcomes, category, close time,
  min bet, resolution source note. Public creation with anti-spam bond is v2.
- **Betting**: any address sends ugnot with `Bet(marketID, outcome)`. One bet
  per tx; multiple bets per address allowed (positions accumulate per outcome).
- **Pricing**: parimutuel. Implied probability of an outcome = its pool /
  total pool. Displayed live.
- **Resolution**: admin calls `Resolve(marketID, outcomeIndex, note)` after
  close. Resolution note carries the source (e.g. price feed, official result).
- **Payouts**: winners claim any time. Payout = stake + pro-rata share of the
  losing pool, minus 2% house fee to treasury. Integer math; dust to treasury.
- **Void**: admin can void a market (bad question, ambiguous event); everyone
  reclaims their full stake.
- **Leaderboard**: lifetime won per address, rendered on-chain and in the app.
- **Render()**: gnoweb markdown board with live markets, pools, odds, status.

## Build order (task list)

1. [x] Register on DoraHacks
2. [x] Toolchain + keys (deployer + 2 test bettors)
3. [x] This plan
4. [x] `pm` package: types + math + tests (`gno test`) — 7 tests green
5. [x] Realm: markets/bets/resolve/claim/void/leaderboard + tests — 5 tests green (Dec 9 ~1:30 AM)
6. [x] Local full lifecycle on gnodev — real txs: create, 3 bets, resolve, claim (payout math exact), render + BoardJSON verified (Dec 9 ~1:32 AM)
7. [x] Faucet: 300 GNOT to deployer on onyx-1 (Dec 9 ~1:40 AM; hCaptcha solved manually). Bettors funded later via bank send from deployer.
8. [x] Deploy to onyx-1: pm at h1719281, realm at h1719282. Package INERT (404/"package not found") until organizer approves - expected, see step 9
9. [ ] If package is inert: ask organizer (Discord #gnome-tavern-hackathon + QA page) to enable — DO THIS EARLY, known bottleneck
10. [x] Seeded 5 markets + 11 bets on onyx-1 (Dec 9 ~1:50 AM) (crypto prices, sports, hackathon result)
11. [x] Web app scaffold (Vite+React+TS+Tailwind v4), tavern design system - builds clean (Dec 9 ~1:46 AM)
12. [x] App: markets board + market detail + bet flow via Adena (code complete; live test after package approval)
13. [x] App: portfolio (my positions, claim button), leaderboard (code complete; live test after approval)
14. [x] Repo github.com/daarrkkyy1261-svg/tankard pushed (main + gh-pages); Pages enabled, building (Dec 9 ~1:54 AM)
15. [ ] End-to-end live test: full market lifecycle on testnet through the UI
16. [x] README: concept, architecture, screenshots, links, how to run (Dec 9 ~1:57 AM)
17. [x] Demo video rendered 66.9s (Dec 9 2:44 AM), hosted at GitHub release v0.1-demo: VO clips 1-6 generated, shots 1-4 + closing captured, assemble.sh ready; waiting on demo market 6 close (Dec 9 2:40 AM IST) for resolve/claim/leaderboard shots
18. [ ] Submit on DoraHacks (repo link, video, description, deployment link)
19. [ ] Final polish loop + submission re-check before deadline

## Risks / notes

- **Inert packages on onyx-1**: new packages need an organizer approver to
  enable them (QA page shows 19 realms stuck for one entrant). Mitigation:
  deploy by Dec 10-11 and request enablement immediately; keep the deployment
  link stable by not re-deploying unless necessary.
- **GitHub access**: repo goes on daarrkkyy1261-svg. No stored credential in
  this workspace; if login fails, reset via daarrkkyy1261@gmail.com (Gmail
  connected).
- **Wallet for judges**: Adena is the standard Gno wallet; the app links the
  faucet so a judge can bet in under a minute. Read-only mode works with no
  wallet.
- **Rules**: no "Gno" prefix in project name (Tankard is clean). Public repo,
  README, demo video, live deployment all required. Pseudonymous OK; KYC only
  for winners (Dec 22 deadline).
- **Prizes**: 1st $2,000 / 2nd $1,000 / 14x $500, GNOT at market price.
  Winners announced Dec 21. Retention prizes (up to 4x) reward keeping the
  project live on mainnet with real users — design for it: the pm package is
  importable and the app is built to keep running after judging.

## Timeline

- Dec 9: plan, keys, pm package + realm core + local lifecycle
- Dec 10: realm complete, tests green, faucet, deploy to onyx, request approver
- Dec 11: seed markets, verify live, start frontend
- Dec 12-13: frontend build + Adena integration
- Dec 14: GitHub Pages deploy, end-to-end live test
- Dec 15: fixes, polish, second live pass
- Dec 16: README + demo video + DoraHacks submission
- Dec 17: buffer, polish, final re-check (deadline Dec 18 6:30 AM IST)

---
Status log (updated as work proceeds):

- 2026-12-09 01:20 IST — Registered. Toolchain v1.8.1 installed. Keys created.
  Plan written. Starting pm package.

- Dec 9 1:30 AM IST — Realm tests all green (5/5): admin-only create, full lifecycle (create→3 bets→resolve→claims→leaderboard→treasury withdraw), void refunds, bet validation, render/JSON views. Fixed a real testing-semantics gotcha: `testing.SetRealm` context binds where `cross()` is evaluated — inline the SetRealm in the same frame, and pass the user into abort-assert helpers. Next: gnodev local lifecycle.

- Dec 9 1:32 AM IST - gnodev lifecycle green with real txs (events: MarketCreated, BetPlaced x3, MarketResolved fee=20000, Claimed 4980000; balance delta verified). REAL FIX: maketx/Adena call args cannot carry slices, so CreateMarket now takes a comma-separated outcomes string split inside the realm (splitCsv). Tests updated, still 5/5 green. Next: faucet funds, then onyx-1 deploy.

- Dec 9 1:41 AM IST - DEPLOYED to onyx-1: pm package (tx +YhfXHxi..., h1719281) and realm (tx tIxlh27q..., h1719282). Deployer funded 300 GNOT via faucet.gno.land (manual hCaptcha solve). Package is inert as expected; approval request drafted for QA page, pending parent OK. Next: web app scaffold while approval is pending.

- Dec 9 1:47 AM IST - Web app v1 complete and building: board with live odds bars, market detail with bet flow (Adena DoContract), portfolio with claim, leaderboard. RPC read path (abci_query base64 + gno string-literal parsing) verified against the real onyx RPC using r/sys/users. Approval request posted on QA page. Next: GitHub repo, then live e2e once the package is enabled.

- Dec 9 1:48 AM IST - README.md written (links pending), DEMO_SCRIPT.md drafted, git repo initialized locally (keys excluded) ready to push when GitHub connects. Seed markets planned: BTC price, hackathon build count, Kochi weather, gno ecosystem news; one closes Dec 10 so resolve/claim can be demoed live. Waiting on: package approval + GitHub connection.

- Dec 9 1:54 AM IST - PACKAGE APPROVED (organizers enabled it ~10 min after the QA post). 5 markets + 12 bets live on onyx-1 with real pools and moving odds. GitHub repo published as daarrkkyy1261-svg (PAT via sudo email code read from Hackathon Gmail), Pages building from gh-pages. Gas learning: onyx txs cost real fees - 2 GNOT gas-fee per call drained bettors; 0.5 GNOT works. Next: verify Pages site, e2e bet through the UI with Adena, screenshots, video, submit.

- Dec 9 2:02 AM IST - Video production underway: narration WAVs (6 clips, ~64s total) generated by main agent; board/market/before-after odds/gnoweb/code-card/closing-card shots captured; docs/video/assemble.sh stitches segments with ffmpeg keyed to VO durations. Demo market 6 (closes 2:40 AM) will supply resolve -> claim -> leaderboard shots. E2E live test done via UI read path + real on-chain bet moving odds 67/33 -> 50/50 (shot 3 pair). Adena wallet-in-browser skipped for now (no raw key export in gnokey v1.8.1; extension install unlikely in cloud browser) - CLI maketx does the same on-chain call.
- Dec 9 2:05 AM IST - CONSTRAINT (via parent): prize payout wallet must be Aswin's own wallet, NOT the deployer address. Leave that field blank; Build page stays draft; DO NOT submit the final DoraHacks entry until parent confirms the wallet. All other prep proceeds. Balances checked: deployer 240 GNOT, bettor1 1.19, bettor2 1.70 - fine for resolve+claim.

- Dec 9 2:44 AM IST - FULL LIFECYCLE ON-CHAIN: demo market 6 resolved Yes, bettor1 claimed (1.19 -> 4.57 GNOT), leaderboard live. Demo video assembled (66.9s, 6 narrated segments, full lifecycle) and hosted at github release v0.1-demo. README video link updated. BLOCKERS for final submission: (a) Telegram handle needed from user for Build contact info, (b) payout wallet from user (parent holds), (c) final DoraHacks Build create + submit held for parent confirm.
- Dec 9 2:45 AM IST - web app now auto-adds/switches Adena to onyx-1 on connect (AddNetwork + SwitchNetwork, graceful fallback); rebuilt + deployed to Pages.
- Dec 9 2:58 AM IST - polish round (parent directive while user answers pending): +5 realm tests (multi-outcome, hedged bettor, leaderboard aggregation, treasury guards, JSON view shapes) - 10 realm + 7 pm tests green; test state persists across a gno test run, so balance asserts are deltas and WithdrawTreasury runs first. Added docs/ARCHITECTURE.md (mermaid money-flow + state diagrams, design decisions, judging-criteria map). Web: fixed small-amount GNOT formatting (0.001 showed as 0.00), market detail now polls every 15s for live odds, Adena auto-adds/switches to onyx-1 on connect. All deployed.
- OPEN: resolve market 5 (sun-rise demo) after it closes Dec 10 18:00 IST - keep on-chain activity alive for judges.
- Dec 9 12:00 PM IST - Admin 'Barkeep's desk' page (#/admin, shown only to realm admin): create market with validation, resolve/void with on-chain evidence note. Backlog: mobile layout check, past-winner research, error boundary, bet-slip payout preview.
- Dec 9 12:19 PM IST - bet-slip payout preview, React error boundary. Remaining backlog: mobile layout check, past-winner research.
- Dec 9 12:50 PM IST - header nav wraps on narrow screens (static fix; no viewport resize available in cloud browser). Backlog: past-winner research.
- Dec 9 1:20 PM IST - past-winner research: no public winner write-ups for earlier Gno events found beyond Game of Realms/grants posts; judging emphasis (live realm, Render, tests, docs) already covered. Remaining ideas: on-chain event log via chain.Emit, realm redeploy v2 only if clearly worth the risk.
- Dec 9 1:36 PM IST - Board: category filter chips, totals line, 'awaiting result' state for closed-unresolved markets. Next: chain.Emit events only if v2 realm justified; final description rewrite at submission.
- Dec 9 3:07 PM IST - added vitest web helper tests (gnot, timeLeft, shortAddr; 4 green), npm test script, README test section. Useful work now largely exhausted pending user answers; next real events: market 5 resolve Dec 10 18:00 IST, final submission.

---
# PLAN v2 (Dec 9 9:10 PM IST) - from "working demo" to "wins the hackathon"

## Skeptical-judge audit of v1
Competition (464 builds, DoraHacks list read Dec 9): Questboard (escrowed bounty board), Sealed Calls (commit-reveal forecasting + Brier score, overlaps us), Tavern Deeds (Harberger-tax game), Pixel Commons, Iwora (savings circles), Lucky Gnome Raffle, WardLine (agent session keys). Several are small single-purpose realms.
Weak points of Tankard v1:
1. Admin-only resolution = "trust the barkeep". A prediction market whose truth is one wallet is a toy. This is the biggest technical-depth gap.
2. Only the admin can create markets. Not a platform, a fixed menu.
3. No history: odds have no chart, no activity feed, no sense of a living market.
4. No identity/reputation beyond a net-winnings board. Sealed Calls has Brier scores; we have nothing for forecasting skill.
5. No liveness guarantee: if the admin vanishes, funds stick.
6. UI is clean but generic: no hero story, no charts, no profile pages, no toasts/skeletons, no share cards.
7. Story is "yet another market". Needs one clear original angle.

## Original angle: "The Tavern Court" - markets that settle themselves in public
Anyone opens a market. Anyone can propose the result by posting a bond. A short challenge window lets anyone dispute with a counter-bond; undisputed answers finalize on their own, disputes go to the barkeep's court and the loser's bond pays the winner. If nobody settles, the market voids after a grace period and everyone is refunded: funds can never be stuck. Everything lives in one realm, and gnoweb renders every market with an SVG odds chart.

## v2 realm (new path, v1 stays live until v2 verified)
- R1 permissionless CreateMarket with 1 GNOT creator bond (refunded on clean settlement), creator fee 0.5% + protocol 2%.
- R2 optimistic resolution: ProposeResult(bond) -> challenge window -> Finalize; Dispute(counter-bond) -> court Rule(); bonds paid to the right side.
- R3 liveness: VoidExpired() after grace, refunds via Claim.
- R4 odds history snapshots per market + recent-activity ring; SVG chart in Render.
- R5 forecaster profiles: bets, markets won/lost, hit rate, ROI, net, titles (Regular, Sharp, Whale).
- R6 chain.Emit events for Bet/Propose/Dispute/Finalize/Claim.
- R7 deep tests: bond flows, dispute both ways, timeout void, fee splits, solvency invariant (sum payouts + bonds + fees <= balance).
## v2 web
- W1 redesign: hero + live stats, odds sparkline/area chart per market, activity ticker, category chips, skeleton loaders, toasts, empty/error states.
- W2 Create-market wizard for anyone (templates: price above X, event happens, multi-choice).
- W3 Market page: chart, trade ticket with payout preview, resolution timeline (proposed / challenge countdown / disputed / final), dispute button.
- W4 Profile page per address: record, hit rate, titles, positions.
- W5 Court page: open proposals and disputes.
- W6 OG/meta tags + share card.
## Delivery
- D1 deploy v2 realm + pm v2 on onyx-1, ask organizers to enable, seed 6+ markets from 3 wallets, run one full undisputed settlement, one dispute, one void.
- D2 re-record demo video (story: the court), update README/ARCHITECTURE, point the web app to v2 (keep v1 link as "classic").
- D3 submission copy rewrite. Entry stays held until Telegram + wallet arrive.
## Status
- [x] R1-R7 realm2 written + 8 tests green (Dec 9 9:07 PM)  - [x] W1-W5 (Dec 9 9:11 PM)  - [x] W6  - [x] D1 (Dec 9 9:24 PM: markets 5 settled undisputed, 6 disputed+ruled, 7 disputed+voided, all claimed)  - [x] D2 (v2 video 100s published, Dec 9 10:06 PM)  - [x] D3 draft
- Dec 9 9:07 PM IST - realm2 (tankardv2) DEPLOYED to onyx-1 (h1737539), inert until organizer enables. Needs approval post (parent must relay user's OK on exact words).

## Self-critique vs judging weights (Dec 9 10:37 PM)
Technical (40): weakest points found by reading court.gno: (1) the court is one address, (2) proposer bond is uncapped so a whale can price out disputes, (3) the admin may bet on markets it rules, (4) only 4 web tests. Docs/demo (20): no threat model (added docs/THREAT_MODEL.md). Appeal/creativity: the escalation game is the differentiator, so it should be real, not just a barkeep.
Plan v3 (realm3, package tankardv3, new path, needs organizer enable again, v2 stays live as fallback):
- [x] V1 escalating bonds: each counter-claim needs 2x the last bond and restarts the window; 3 claims max, then the barkeep rules. Last standing claim wins all losing bonds.
- [x] V2 cap the first bond (1 to 10 GNOT) so bonds cannot price out challengers.
- [x] V3 admin cannot bet.
- [x] V4 tests for each (escalation chain, cap, admin ban, payouts balance) + gnodev/onyx-1 run.
- [x] V5 web: escalation UI (claim chain on the market page), docs, video re-cut, Q&A enable request (exact words go to parent first).

## Hardening pass (Dec 10 12:40 AM IST)
- [x] Secret audit of the repo and its full history: no mnemonics, private keys, tokens or .env files ever committed; key material moved outside the tree; `scripts/check-secrets.sh` added and passing.
- [x] Payout invariant tests in `pm/invariant_test.gno`: 343 stake combinations x 3 winning outcomes, asserting payouts + fee never exceed the pot and that the winning side always gets its stake back.
- [ ] Remaining technical hardening: fuzz the realm's claim accounting against the bank balance, and a gas-cost note for the README.
- [ ] Appeal: a share card per market (OG tags with the question and odds) so links preview properly.
- [ ] Demo: re-cut the video around the escalation once the parent supplies new voice clips.

## Product pass (Dec 10 12:45 AM IST, user's instruction: production grade, not a demo)
Repo stays public. No public posts from the user's accounts without exact words to the parent first.

### What the field looks like (researched Dec 10)
- The hackathon gallery lists 12 entries (hackfeed.fun/h/github-dorahacks-gnome-tavern): Ward (OCap vaults for AI agents), TavernPay, TavernEscrow, RealmCheck, Quest Board x2, Invoice Escrow, HeirRealm, GnomeSaver, ClearRing, Arisan, Tavern Board. None is a prediction market. Escrow, dispute and quest boards are the crowded themes, so Tankard must not read as another escrow toy. The differentiators are parimutuel odds anyone can open, the escalating court, and an agent surface.
- Consumer benchmarks (Polymarket, Kalshi, Manifold): odds-first market cards, category filters, a portfolio with open positions and settled history, and a first-run path that never leaves a wallet-less visitor on an empty screen.

### Gap list, prioritised by judging weight
Technical (40):
- T1 [x] Loading, empty and failure states on every route, with retry and an explicit "node lagging" message instead of a blank board. The onyx-1 RPC is load balanced and some nodes lag.
- T2 [x] Per-market share pages with real OG previews: scripts/share-cards.py writes a 1200x630 card and an unfurl page per market into the build; the market page has a share button that copies it.
- T3 [x] Agent surface: docs/agent-api.md written, scripts/agent_bot.py reads the realm and has placed real bets on onyx-1 from throwaway key g1lyeudy523n74vslvd25qmsqca6t6v0csua622k (tx eRrnnKMrx24BBkU8EVjOA+TsZI5KCYMnfUO89rFGVBg= and later), agent badge live on the leaderboard. Live Propose, Dispute, Finalize and Claim all proven on onyx-1 (markets 13, 14); 23 tests in scripts/test_agent_core.py.
- T4 [x] Accessibility: focus rings, labelled bet form, keyboard-reachable claim and counter, contrast on the odds bars.
- T5 [x] Performance: split the bundle, prefetch the board, short read cache.
Appeal (20):
- A1 [x] Real market content: take the two demo markets off the default board and seed the open markets so odds are not 0% everywhere.
- A2 [x] First-run onboarding for a visitor with no wallet: what this is, how odds work, and a three-step Adena setup (install, add onyx-1, faucet).
- A3 [x] Mobile: board cards, bet sheet and market page at 390px.
Creativity (20):
- C1 [x] Make the court legible: a claim chain timeline with bonds and deadlines, and a "what happens next" line at every phase.
Docs and demo (20):
- D1 [x] Demo video v3 published (88s, seven scenes, neural narration): https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.3-demo/tankard_demo_v3.mp4 . If the parent wants the Gemini voice, drop vo1-vo7.wav into docs/video/v3 and run ./assemble.sh. v3 script, shots and assemble script are ready in docs/video/v3/ (7 lines, one wav each, assembles to 1920x1080). Waiting on the parent for vo1-vo7.wav.
- D4 [x] Court docket has live content (market 15 finalizable, market 16 in court with 7 GNOT at stake, to be ruled Dec 18): markets 15 (onyx-1 block production) and 16 (Tankard health check) opened Dec 10 with money on both sides; 15 goes through a challenge round, 16 to court. Runbook has the pre-judging recipe.
- D2 [x] README: product screenshots, architecture diagram, an agent section, and honest limits.

Order of work: T1, A1, T3, T2, A2, A3, T4, T5, C1, D1, D2. Each item ships as its own tested commit.
Honesty rule for T3: the agent badge comes from a registry file in this repo, not from on-chain state. The README says so, and the registry only lists addresses that have actually traded from the bot.

## Production program (Dec 10 12:52 AM IST, from the user)

Two tracks. Track B exists because the user's last project died when its test money ran out; the standard here is that nothing we depend on runs dry, lapses or leaves an empty board while judges are looking (Dec 18-21 and after).

### Facts the audit starts from (checked on chain, Dec 10 12:51 AM IST)
- Balances: deployer 28.67 GNOT, agent bot 3.71, bettor1 10.60, bettor2 7.83, bettor3 15.10, bettor4 7.59. Total across our keys: about 73.5 GNOT.
- Cost per transaction: roughly 0.5 to 1.3 GNOT depending on the gas fee we set, so the whole fleet has room for about 60 to 90 more transactions before anyone needs a top-up.
- Faucet: faucet.gno.land answers 200; whether it serves onyx-1 testnet GNOT is unverified, so the plan does not depend on it.
- Liveness hole found: the newest market closes Dec 16 and the oldest open one closes today. By the judging window every market is closed, so the board would be empty exactly when it matters.

### Track B: durability (highest stakes, do first)
- B1 [x] Evergreen markets: open six long-dated markets that stay open through judging and into 2027, each seeded so it has real odds.
- B2 [x] Keeper: scripts/keeper.py keeps at least five open markets with liquidity, seeding empty ones within a fixed budget. Runs from the agent wakes and from a documented cron.
- B3 [x] Money guards: hard reserves (deployer never spends below 15 GNOT, bot never below 2 GNOT), a per-run and per-day spend cap, and a refusal path with a logged reason instead of a failed transaction.
- B4 [x] Health check: scripts/health.py verifies gnoweb renders the realm, BoardJSON answers, open markets exist with liquidity, balances sit above reserve, the Pages site and the share image return 200, and the RPC responds; JSON output plus a non-zero exit on trouble.
- B5 [x] Runbook: docs/RUNBOOK.md with what runs, what to do when a balance is low, when a market needs a proposal, when a node lags, when the testnet resets, and the exact redeploy path.
- B6 [x] Graceful fallback in the app: when the realm read fails, show the reason, a retry button and the gnoweb link, never a blank board.
- B7 [~] Testnet reset drill: scripts/redeploy.sh written and dry-run tested (floor and deposit guards print correctly); a real redeploy still needs a throwaway realm path and about 12 GNOT on the deploy key. scripts/redeploy.sh reproduces the deployment (pm, realm, enable check, seed markets) in one command, tested on a throwaway realm path.
- B8 [x] Settlement liveness: realm test `TestVoidExpiredNoProposal` covers it (refund to every bettor after seven days, creator bond forfeited to the treasury), and the runbook states both endings correctly.

### Track A: the bot, made excellent
- A1 [x] Evidence files: one JSON per market with a probability estimate, the reasoning and the sources; the bot trades only where a belief exists.
- A2 [x] Edge and sizing: bet only when belief minus implied probability clears a threshold; size with fractional Kelly, capped by bankroll share, pool share and a hard maximum.
- A3 [x] Decisions proven live end to end on market 13: a second key proposed the wrong outcome (1 GNOT), the agent disputed it with 2 GNOT (tx 4DRK/PumbdYu5RWfmS0ay+4k3fB16Q8S0KbCWH6Btu8=), a third key finalised after the window (tx ZLwVsFZxPYVIWxqg5eJi08JIt4hID75YOoaJca42PjU=), and the agent claimed 0.476 GNOT (tx qi/X5Z5XT/pTKBQUIZROLIHFo6dIRmjegz599clpaA8=). Earlier, on market 14, it proposed (bond 1 GNOT) and correctly refused a 4 GNOT counter-dispute because that would exceed the daily bond budget. trade, skip (with a logged reason), propose when the evidence file carries a verdict and a source, dispute a proposal that contradicts the verdict when the bond fits the budget, claim everything claimable.
- A4 [x] Risk limits: per-bet caps, a daily spend cap, a bond budget, a documented kill switch (`docs/agent-STOP`, checked by both the bot and `ops.py`), refusal instead of a failed transaction, and now per-market and total exposure caps (`MAX_MARKET_EXPOSURE` 4 GNOT, `MAX_TOTAL_EXPOSURE` 10 GNOT) computed by `open_exposure()` from what is still riding on unsettled markets; five tests in `test_agent_core.py` cover the refusal, the trim, and two bets in one run sharing the cap.
- A5 [x] Rationale log: JSONL with every decision, its inputs, the size and the transaction hash, committed as a sample under docs/agent-log/.
- A6 [x] Tests: stdlib unittest for parsing, edge, sizing, caps, reserve guards and the decision table, wired into the repo's test script.
- A7 [x] Operator surface: `status`, `explain <market>`, `--json`, `--once` for cron, and idempotency so a rerun never double-bets the same market.
- A8 [x] Docs: agent-api.md and README updated to match what the bot actually does.
- A3 practice market: market 13 closes 19:53 UTC Dec 10 with the agent holding both sides and an evidence file whose verdict is Yes. Next run: let the agent propose, then have bettor1 dispute the opposite way to exercise the dispute path, then finalize and claim.

Order: B1, B4, B3, A1, A2, A3, A6, B2, B6, B5, A4, A5, A7, B7, B8, A8.

## Skeptical-judge pass (Dec 10 2:40 AM IST)

Reviewed every route as a judge would on a fresh browser, desktop (1440px) and phone (390px), clicking each flow: board, market, create, portfolio, leaderboard, court, how it works, agent, demo.

Fixed this pass:
- T6 [x] Phone navigation: the header collapsed to nothing usable below 720px. Now it shows the wallet chip and a labelled hamburger menu with all six destinations; focus rings and `aria-expanded` included.
- T7 [x] Board cards for markets that are past betting: they used to show "0%" and a dead bet button. They now carry a state line ("challenge window closes in 6 hours", "in court, ruling due", "settled: Yes") so the board reads like a live product at any phase.
- T8 [x] Claimable winnings were invisible until you found the market. A `ClaimNotice` now sits at the top of the board and the market page for the connected wallet, with the amount and a one-click claim.
- T9 [x] Profile hit-rate was divided by 100 twice (the realm already sends whole percent), so a 71% record rendered as 0.7%.
- T10 [x] Agent page (`#/agent`): strategy constants read from `agent_core.py`, per-market belief vs price edge table, a paper replay at final odds, and the last 40 decisions. `scripts/publish_agent.py` regenerates `web/public/agent/summary.json` from the same code the bot runs, so the page cannot drift from the bot.
- T11 [x] Court page rebuilt as a docket: per-case claim chain with bonds and deadlines, money at stake, "what happens next" per phase.
- T12 [x] Chart axis labels and legend were unreadable at phone size (10px at 390px wide); bumped to 17px with heavier strokes, verified in a fresh 390px screenshot.
- T13 [x] Human challenge windows ("2 days after a proposal") instead of raw seconds; bettor/bettors pluralisation.
- T14 [x] Route code-splitting with hover prefetch, a read cache with in-flight dedupe and one retry on transient RPC errors, cache busting after every write.
- T15 [x] Accessibility sweep: labelled radio group for bet outcomes, labels on every input, live regions for payout preview / toasts / errors, skip link, aria-pressed filters, chart aria-labels, screen-reader loading text.

- T26 [x] Scale test on the read paths: `realm3/scale_test.gno` builds 200 markets with money on both sides, measures the board, grows it to 500 and measures again. Growth is exactly linear, x2.50 for 2.5x the markets on both `BoardJSON` (109,437 to 273,537 bytes) and the gnoweb `Render` (41,930 to 104,630 bytes), so a read stays one fetchable call at 30x today's board. The test fails if either read grows faster than linear or the board passes 8 MB, which is what a future change that re-reads every market per market would do. Written up in docs/SCALE.md.
- T25 [x] End-to-end run on a real chain: `scripts/e2e_local.py` boots a `gnodev` node, makes four keys, and signs real transactions through the whole lifecycle (creator bond, bets on both sides, proposal, counter-claim at exactly double the bond, finalize, claims), asserting every number with an ABCI query. All checks green, about six minutes with the realm's real 300-second window in the middle. Two harness lessons worth keeping: chain time only moves when blocks do (run gnodev with `-empty-blocks=true` or the window never ends), and a balance delta on a claim includes the returned bond, so payout assertions have to read the call's return value. Docs in `docs/E2E.md`, linked from the README and the runbook. The realm itself needed no change, which is the answer we wanted: the money math holds outside the unit-test harness too.
- T24 [x] Realm fuzz of claim accounting against the bank balance: `realm3/fuzz_test.gno` plays 60 seeded random rounds (2 to 5 positions, stakes 1000 to 3,000,000 ugnot, both sides, both winning outcomes) and checks five invariants after each: winner paid at least their stake, payouts never exceed the pot, what the realm keeps equals the house half of the fee plus rounding dust, a loser's claim is refused with no coins moved, and a second claim aborts. Writing it exposed a harness bug worth knowing: `testing.SetRealm` inside a `revive` closure does not take effect, so the call runs as the previously set realm. `expectAbort` in `court_test.gno` had the same shape and is fixed, with a comment saying why.
- T23 [x] Skeptical-judge re-review of every route after the new work (board, market 17, court, agent, how, leaders, create, at 1440px and 390px). One real defect found and fixed: the odds chart plotted snapshots where one side of the pool was still empty, which drew a spike to 100% that never happened (market 17 showed a peak and a crash on a market whose price has only ever been 60/40). Snapshots with an empty side are now dropped, and the line ends at the live pool so a young market still shows a flat segment instead of an empty chart. No other amateur-looking issue surfaced in this pass.
- T20 [x] Backtest with strategy variants: `scripts/backtest.py` prices four rules (its own belief-vs-price rule, fade the favourite, follow the favourite, and a control) on the markets' own snapshot history, one bet a market, 1 GNOT a bet, with gas counted separately. Published on the agent page with the honest caveat that seven settled markets cannot separate the rules. The edge rule made +0.28 GNOT gross on 2 bets, following the favourite +2.91 on 7, everything negative after gas at a 1 GNOT stake, which is why the live agent sizes at 1 to 2 GNOT.
- T21 [x] Market 17 ("Will Ethereum's next protocol upgrade ship before July 1, 2027?") created from a bettor key so the deployer stays above its floor, seeded on both sides, with a sourced evidence file for the agent. The board is no longer only about Gno.land.
- T22 [x] Performance and accessibility audit with numbers: `scripts/audit.py` measures the build (82.4 kB gzip first load, 97.5 kB whole bundle) and renders five routes to check the DOM for unlabelled inputs, unnamed buttons, images without alt, duplicate ids and a missing `lang`. Zero findings. Written up in docs/AUDIT.md with the limits of both halves.
- T18 [x] Share links now really unfurl: every market has a static page at `/m/<id>/` with its own Open Graph card and a 1200x630 image, both generated from live chain state, plus `/m/` as an index. The pages had gone stale (they described odds from before the last bets), so `scripts/share-cards.py` now names the leading outcome, escapes the question, writes the index, and `scripts/health.py` fails if a market has no page or the pages are more than three days old. RUNBOOK says to regenerate before every deploy and in the pre-judging checklist.
- T19 [x] Claimable winnings are now a notification rather than a banner you might scroll past: one shared read (`useClaimable`) feeds a header badge ("1.24 GNOT ready") for the connected wallet and the board banner, polled once a minute. Verified in a mock-mode screenshot with a connected address.
- T17 [x] A visitor with no wallet now reads "betting needs a wallet, here is Adena, you can read every market without one" instead of hitting an error toast, and the payout preview rounds to 0.001 GNOT like every other amount.
- T16 [x] A judging path inside the app: the "How it works" page now ends with a three-minute route through the court docket, the agent page and a settled market, plus links to the source, the 88-second demo and gnoweb. The footer carries the demo link. Verified at 1440px and 390px.

Already in place, checked this pass: the board carries the on-chain activity feed ("Tavern chatter", `ActivityJSON`), the site has site-level OG/Twitter tags and `scripts/share-cards.py`, and the README now states what a bet costs (stake + gas fee, plus the bond on a proposal or dispute).

Competitor study (Dec 10, docs/COMPETITORS.md): twelve public entries, six of them
escrow/quest/invoice variants, two from one account, all realm-plus-README. The
only thing any of them ships that we do not is native SVG rendering inside the
gnoweb page (ClearRing). That needs a v4 realm deployment, and the enable deposit alone (10.72 GNOT)
puts the deployer below its floor, so it is deferred until the deployer is
topped up. Everything else in the field we already exceed, so
the gap is not a feature, it is visibility of the evidence.

Next most valuable, in order:
- X5 [x] A proof page in the app: one route a judge can open that shows the live numbers behind the claims (reconciled balance, markets, holders, test counts, fuzz rounds, end-to-end checks, audit numbers), generated from real sources rather than typed by hand.
- X1 [ ] Per-market preview cards: hash routes cannot carry their own OG tags, so a shared `#/market/12` link previews the site, not the market. Needs a small build-time shim (one static HTML per market with the question and current odds) regenerated by the keeper.
- X2 [ ] Comments per market. Needs a realm change (v4) and a migration plan, so it is scoped after the judging-window freeze.
- X3 [x] Snapshot fallback, so a reset does not leave a judge with an error page: `scripts/snapshot.py` captures `BoardJSON`, `ActivityJSON` and a `MarketJSON` per market with the block height and the capture time into `web/public/snapshot.json`; the app serves it only when a live read fails or `?offline=1` asks for it, always under a banner naming the block and the age, with betting closed because a captured price is not a price. 13 Python tests and 15 web tests, `docs/SNAPSHOT.md`. It is a photograph, not an indexer: history beyond the realm's own recent window is still out of scope and would need a server, which the app is arguing against.
- X4 [x] Realm fuzz of claim accounting against the bank balance (the last open item from the hardening pass).
- X6 [x] Clean-toolchain runner: `scripts/ci.sh` fetches the released Gno v1.8.1 toolchain and runs every suite; the GitHub Actions workflow is in docs/CI.md and needs a token with `workflow` scope to be committed (blocked on Aswin).
- X7 [x] Scale test on the read paths and a measured live read (docs/SCALE.md, docs/AUDIT.md).
- X8 [x] Differential payout test: `pm/differential_test.gno` checks the integer payout against the float formula over 180 pool/stake pairs and bounds the rounding at 2 ugnot either way, plus a 97-winner dust case.
- X9 [x] Strategy v2 and a corrected backtest (docs/STRATEGY.md). The backtest was pricing losing bets at the winner's rate; a losing bet now pays zero, and the corrected numbers are on the agent page. v2 discounts thin evidence and prices the transaction a bet has to pay for.
- X10 [x] Why-Tankard section in the README: the three failure modes and the design answer to each.
- X11 [x] Judge-eyes pass on the demo: v3 never showed the receipts page, market 17 or the backtest. v4 cut (107s) adds all three, same voice, and is the link in the README and the submission form.

- X14 [x] Realm v4 prepared on the local node, not deployed: SVG odds chart inside gnoweb (data-URI image, the only kind gnoweb renders), comments per market with fixed caps, `<`/`>`/`&` escaped in JSON and SVG text, 23 realm tests, `e2e_local.py --realm v4 --smoke` at 18/18 on a real local chain, `scripts/deploy_v4.sh` and `scripts/migrate_v4.py` with dry runs, and docs/V4_MIGRATION.md. Deployment is blocked on money, not on code. The cost is now measured rather than assumed: the `addpkg` transaction pays gas only (the inert policy takes no storage deposit at submit), and the organizers' enable charges the creator realm4's priced storage deposit, 10,720,600 ugnot for 107,206 bytes at 100 ugnot/byte. Against a 12 GNOT floor that leaves the deployer about 10.15 GNOT short at enable time, and reseeding 17 markets needs 17 more. The `-max-deposit` ceiling at submit must clear 10.72 GNOT or the enable is refused and the path stays inert, so `deploy_v4.sh` now passes `-max-deposit` (it was passing `-deposit`, which is not a gnokey flag and would have failed at the first real deploy) and defaults the ceiling to 20 GNOT. v3 stays untouched and claimable either way.

Next, not started:
- X1 [x] Per-market preview cards: `scripts/share-cards.py` writes `m/<id>/index.html` (full Open Graph tags, canonical, refresh into the app) and a 1200x630 card per market. Verified live on market 17, markup and image both correct.
- X13 [x] View contract tests: `realm3/views_test.gno` parses all five JSON views in five states with a small JSON reader and pins the keys and value types the app and the agent read, including the ones that only exist in some phases (realm3 15 -> 18 tests).
- X12 [x] Re-shoot the video stills once the app changes again, and keep `docs/video/v4/seg1p.sh` as the way to re-cut. Done Dec 10 11:10 IST as **v5** (`docs/video/v5/`): every still re-captured against the current app (board tags, the stake default, the live three-claim court docket, receipts at 122 tests), the closing card now draws the pint in SVG and names `tankardv3`, and scene 6's line no longer names a balance that drifts. 104s, published at https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.5-demo/tankard_demo_v5.mp4 and linked from the README, the submission draft, the site footer and How it works. `assemble.sh` takes scene names so a re-cut fits inside the two-minute command cap.
- X2 [ ] Comments per market (realm v4, after the judging freeze).
- X3 [x] Snapshot fallback (see above).

## Dec 10, 9:50 AM IST - v4 cost model corrected, deploy script bug fixed

A morning pass on the deploy path turned up two things that would have bitten at
the worst moment, both now fixed and measured rather than assumed.

1. `-deposit` is not a gnokey flag. Both `scripts/deploy_v4.sh` and
   `scripts/redeploy.sh` passed it to `gnokey maketx addpkg`, which rejects
   unknown flags, so the "one-step deploy" would have failed on its first real
   run. The flag is `-max-deposit`.
2. The cost model had the deposit in the wrong place. Under onyx-1's inert
   submission policy the `addpkg` transaction parks the package and pays gas
   only; `processStorageDeposit` is driven by realm storage diffs, which do not
   exist until the realm is enabled, so the deposit is charged to the creator at
   enable. Measured on a local chain with `vm/qstorage`: realm4 is 107,206 bytes
   of realm storage, v3 is 91,185 (322,213 now that it holds 17 markets), and
   onyx prices storage at 100 ugnot/byte (v3's own deposit reads 32,221,300
   ugnot for 322,213 bytes). So enable costs 10,720,600 ugnot, and the ceiling
   passed at submit has to clear it or the enable is refused and the path stays
   inert with no way to raise the ceiling short of deploying again.

`deploy_v4.sh` now defaults `-max-deposit` to 20 GNOT, refuses to run with a
ceiling below the measured 10.72 GNOT, and prints the split (gas now, deposit at
enable) with the floor arithmetic. Dry run: 13.565 GNOT held, 10.72 at enable,
warning 9.16 GNOT below the floor. The conclusion does not change (a top-up is
needed, and it must land before the enable), but the number and the moment do.

## Dec 10, 9:55 AM IST - v4 is not deployed before judging (decision)

Decision: v4 stays undeployed until after the judging window. v3 is the entry.

The reason is the enable queue, not the money. onyx-1 realms stay inert until an
organizer enables the path, and the Q&A thread shows that queue is stuck for
everyone: no question on the hackathon Q&A page has an answer, including another
submitter's request to enable 19 inert realms. Our v3 was enabled ten minutes
after asking on Dec 9, which was luck we cannot count on again. A v4 that is
deployed but inert would give a judge either a 404 at the realm link or an app
pointed at a dead realm, and both are worse than shipping v3, which is live,
holds real money and renders on gnoweb today.

So: realm4 stays ready on the local node (`e2e_local.py --realm v4 --smoke`
18/18), `scripts/deploy_v4.sh` is corrected and dry-runs clean, and the deploy
happens only if an enable is confirmed first or after the winners are announced.
The app keeps pointing at v3.

Market 1 ("Will the Gnome Tavern hackathon pass 600 builds before it closes?")
closed its betting on Dec 10 at 472 builds, 3 bettors, 4 GNOT in the pot. The
question resolves on the hackathon's closing count, which is Dec 18, so it is not
resolvable today: 472 against a threshold of 600 with seven days left is not an
answer. The realm lets a closed market be proposed at any time (`Propose` has no
upper bound), but `VoidExpired` becomes callable seven days after close, Dec 17 at
09:44 IST, which is about 21 hours before the hackathon closes. Plan: nobody
calls `VoidExpired`; on Dec 18 after 06:30 IST read the final build count and
propose the true outcome with the count and the page in the note, from bettor2
(the deployer is barred by `ErrAdminConflict`), bond 1 GNOT, then finalize an hour
later once the challenge window passes. If the count is still under 600 the
outcome is No, which is what the current 4 GNOT pot is mostly priced against.

## DoraHacks submission facts (Dec 10, 11:20 AM IST, read off the live forms)

Two forms, both in-page modals on https://dorahacks.io/hackathon/gnome-tavern/build.

**Build Submission** (organizer questions), four fields required: Build (select an
existing Build, or "Create new Build"), the gnoweb deployment link, the realm path,
and the new-project question. Optional: wallet address for prize payout (the form
itself says "optional at submission, required if you win"), how you heard about the
hackathon, country of residence, contact for prize verification (email **or**
Telegram), KYC capability, looking for teammates. Then a checkbox for the Terms of
Use Agreement and Participant Agreement, then Submit for Review.

**Create a new Build** (the project profile the submission points at): logo,
name, brief description, tags, team info, website, and add-a-link buttons for
GitHub Repo / Video / Website / X / LinkedIn / Other, plus a markdown description
editor. No draft: only Cancel and Create. The repo link and demo video live here,
not on the submission form.

Filing facts: contact field gets Aswin's Telegram, @aswinwebdev. The wallet field
stays blank until Aswin confirms the payout address. Nothing files until Aswin
approves the Terms checkbox himself. Entry text: `docs/entry.md`.

## Submission filed (Dec 10, 2026)

- Build: https://dorahacks.io/build/53934, submitted to Gnome Tavern and under review.
- Prize wallet deliberately blank until the user confirms it; the Build stays editable before judging.
- Demo video is now hosted at https://daarrkkyy1261-svg.github.io/tankard/tankard_demo_v5.mp4 because DoraHacks rejects github.com release links as the video.
