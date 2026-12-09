# DoraHacks Build Submission - Tankard

## Organizer answers
- Deployment link: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
- Realm path: gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
- New or existing: New project, started and finished inside Gnome Tavern (Dec 8-9, 2026): the pm parimutuel package, the realm, the test suite, the web app, the onyx-1 deployment and the seeded live markets were all built during the program.
- Payout wallet: BLANK. HOLD: parent said do not submit deployer address; needs Aswin's own wallet, do not submit until parent confirms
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
- Demo video: https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.3-demo/tankard_demo_v3.mp4

Demo video: https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.3-demo/tankard_demo_v3.mp4

Description (editor-friendly, short paragraphs, no tables):

Prediction markets break in one place: who decides the answer. Tankard answers with an escalating bond game that lives entirely inside one Gno.land realm.

How it works. Anyone opens a market with a 1 GNOT creator bond. Bettors put GNOT into parimutuel pools, so odds are each outcome's share of the pot and move with every bet. After the close, anyone proposes the winning outcome with an evidence note and a bond of 1 to 10 GNOT. A challenge window lets anyone else counter with exactly double that bond and a different outcome, and every counter restarts the window. Three claims maximum, then the market goes to the barkeep's court: claims on the ruled outcome split every losing bond pro rata, and the first one earns the solver cut. If nobody counters, the last claim stands and wins the losing bonds. If nobody proposes within 7 days, or the court stays silent for 14, the market voids and every bond and stake is refunded. Funds cannot get stuck.

Two guardrails make the court a game rather than a formality. The first bond is capped at 10 GNOT, so a rich proposer cannot price out challengers, and the barkeep cannot bet, propose or counter, so it never holds a position in a market it may rule.

Proof on-chain. Market 4 on tankardv3 ran the full escalation with real transactions: a 1 GNOT proposal, a 2 GNOT counter, a 4 GNOT counter that sent it to court, and the ruling that paid the winning claims from the losing bonds. Market 3 shows the other ending, a counter nobody answered, finalized by a third party. Market 5 was driven entirely from the browser through the Adena wallet API, including a claim. The realm suite has 13 tests, the earlier v2 court 8, and the shared parimutuel package 9, one of them a 343-combination payout grid.

What is in the box. A pure pm package, the tankardv3 realm with a markdown Render for gnoweb and JSON views, and a React web app that reads the chain directly through RPC and writes through Adena. No backend. The web app has a market page with the odds chart, payout preview, the claim chain and the settlement timeline, a create-market wizard, a court page, profiles and a leaderboard.

Why Gno. The whole market is plain Go that anyone can read, every state change is a normal function call, and gnoweb renders it with no frontend at all.
