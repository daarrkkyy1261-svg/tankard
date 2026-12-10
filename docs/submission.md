# DoraHacks Build Submission - Tankard

## Organizer answers
- Deployment link: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
- Realm path: gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
- New or existing: New project, built inside Gnome Tavern (Dec 8-10, 2026): the pm parimutuel package, the realm, the test suite, the web app, the trading agent, the onyx-1 deployment and the live markets were all built during the program, and the deployment has been running and settling markets since.
- Payout wallet: the builder's own wallet, entered at submission time
- How heard: DoraHacks hackathon listing / Gno.land community
- Country: India
- Contact: daarrkkyy1261@gmail.com
- KYC: Yes
- Looking for teammates: No

## Build page
Title: Tankard: prediction markets settled in public
Tagline: Open a market, bet GNOT, propose the result with a bond, counter it with double. Three rounds, then the Tavern Court rules. One Gno.land realm, no backend, no custody.

Links:
- Live app: https://daarrkkyy1261-svg.github.io/tankard/
- Repo: https://github.com/daarrkkyy1261-svg/tankard
- Realm on gnoweb: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
- Demo video: https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.4-demo/tankard_demo_v4.mp4

Demo video: https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.4-demo/tankard_demo_v4.mp4

Description (editor-friendly, short paragraphs, no tables):

Prediction markets break in one place: who decides the answer. Tankard answers with an escalating bond game that lives entirely inside one Gno.land realm.

How it works. Anyone opens a market with a 1 GNOT creator bond. Bettors put GNOT into parimutuel pools, so odds are each outcome's share of the pot and move with every bet. After the close, anyone proposes the winning outcome with an evidence note and a bond of 1 to 10 GNOT. A challenge window lets anyone else counter with exactly double that bond and a different outcome, and every counter restarts the window. Three claims maximum, then the market goes to the barkeep's court: claims on the ruled outcome split every losing bond pro rata, and the first one earns the solver cut. If nobody counters, the last claim stands and wins the losing bonds. If nobody proposes within 7 days, or the court stays silent for 14, the market voids and every bond and stake is refunded. Funds cannot get stuck.

Two guardrails make the court a game rather than a formality. The first bond is capped at 10 GNOT, so a rich proposer cannot price out challengers, and the barkeep cannot bet, propose or counter, so it never holds a position in a market it may rule.

Proof on-chain. Market 4 on tankardv3 ran the full escalation with real transactions: a 1 GNOT proposal, a 2 GNOT counter, a 4 GNOT counter that sent it to court, and the ruling that paid the winning claims from the losing bonds. Market 3 shows the other ending, a counter nobody answered, finalized by a third party. Market 5 was driven entirely from the browser through the Adena wallet API, including a claim. The realm suite has 18 tests, three of them pinning the JSON views the app and the agent read, so a renamed field fails a test instead of a browser, the earlier v2 court 8, and the shared parimutuel package 10, one of them a 343-combination payout grid and one a differential test that checks the realm's integer payout against the float formula over 180 pool and stake pairs, so the rounding is bounded rather than assumed. The agent's decision layer has 39, the snapshot writer 13, and the web helpers 22. One realm test is a fuzz: 60 seeded random rounds of betting, proposing, disputing, finalizing and claiming, with the books balanced after every one.

What is in the box. A pure pm package, the tankardv3 realm with a markdown Render for gnoweb and JSON views, and a React web app that reads the chain directly through RPC and writes through Adena. No backend. The web app has a market page with the odds chart, payout preview, the claim chain and the settlement timeline, a create-market wizard, a court docket, profiles with claim buttons, a leaderboard, and a page for the trading agent.

An agent trades here too, and it is not a script that places a bet in a video. It keeps a belief file per market with a probability, a paragraph of reasoning and its sources, and it refuses to trade on a belief with no source. It sizes with quarter Kelly against the market's own multiplier, capped by bankroll share, pool share, a per-bet ceiling, a daily spend cap, a bond budget, and per-market and total exposure caps, so one run cannot walk past them. It proposes results when its evidence carries a verdict, disputes a claim that contradicts it when the bond fits the budget, claims everything claimable, and logs every decision, taken or skipped, with the reason. Since v2 it also discounts thin evidence, and it prices the transaction it has to sign: a bet that would not earn back the 0.5 GNOT it costs to place is skipped and the arithmetic is logged with the decision. A kill switch file stops it. Its page shows the strategy constants read straight out of the code, its belief against the price, and its last 40 decisions.

Staying up. The deployment is watched, not just launched: a health check verifies that gnoweb renders the realm, that the JSON views answer, that enough markets are open and funded, that both wallets sit above their reserves, and that the site and share image answer, and an operator view prints the board by phase, the money on the table and the agent's last decisions. Six markets stay open past the end of judging. A runbook covers low balances, a lagging node, and a testnet reset.

Check the books. The realm holds other people's money, so the balance it sits on is reconciled against everything it owes: open pots, creator and claim bonds, unclaimed winnings and the treasury. On December 10 that was 36,650,000 ugnot held against 36,650,000 owed, a difference of zero, and the check runs on every health pass rather than once before submission. The app has a receipts page that shows those live numbers, the test counts, the fuzz rounds and an end-to-end run that signs real transactions through a whole market lifecycle on a real node and reads every result back from the chain.

Why Gno. The whole market is plain Go that anyone can read, every state change is a normal function call, and gnoweb renders it with no frontend at all.
