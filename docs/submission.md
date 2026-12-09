# DoraHacks Build Submission - Tankard

## Organizer answers
- Deployment link: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2
- Realm path: gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2
- New or existing: New project, started and finished inside Gnome Tavern (Dec 8-9, 2026): the pm parimutuel package, the realm, the test suite, the web app, the onyx-1 deployment and the seeded live markets were all built during the program.
- Payout wallet: BLANK. HOLD: parent said do not submit deployer address; needs Aswin's own wallet, do not submit until parent confirms
- How heard: DoraHacks hackathon listing / Gno.land community
- Country: India
- Contact: daarrkkyy1261@gmail.com
- KYC: Yes
- Looking for teammates: No

## Build page
Title: Tankard: prediction markets settled in public
Tagline: Open a market, bet GNOT, propose the result with a bond, dispute it in the Tavern Court. One Gno.land realm, no backend, no custody.

Links:
- Live app: https://daarrkkyy1261-svg.github.io/tankard/
- Repo: https://github.com/daarrkkyy1261-svg/tankard
- Realm on gnoweb: https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv2
- Demo video: https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.2-demo/tankard_demo_v2.mp4

Demo video: https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.2-demo/tankard_demo_v2.mp4

Description (editor-friendly, short paragraphs, no tables):

Prediction markets break in one place: who decides the answer. Tankard answers with a bonded, disputable resolution game that lives entirely inside one Gno.land realm.

How it works. Anyone opens a market with a 1 GNOT creator bond. Bettors put GNOT into parimutuel pools, so odds are each outcome's share of the pot and move with every bet. After the close, anyone proposes the winning outcome with an evidence note and a bond. A challenge window lets anyone dispute with an equal or larger bond. Undisputed results finalize and pay the solver a quarter of the fee. Disputed ones go to the barkeep's court, and the loser's bond pays the winner. If nobody proposes within 7 days, or the court is silent for 14, the market voids and everyone is refunded. Funds cannot get stuck.

Proof on-chain. We ran every path with real onyx-1 transactions: an undisputed settlement, a dispute with a ruling, and a dispute ended by a void with full refunds. The realm has 8 tests and the shared parimutuel package 17.

What is in the box. A pure pm package, the tankardv2 realm with a markdown Render for gnoweb and JSON views, and a React web app that reads the chain directly through RPC and writes through Adena. No backend. The web app has a market page with odds chart, payout preview and settlement timeline, a create-market wizard, a court page, profiles and a leaderboard.

Why Gno. The whole market is plain Go that anyone can read, every state change is a normal function call, and gnoweb renders it with no frontend at all.
