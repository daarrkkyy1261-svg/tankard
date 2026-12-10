# Gnome Tavern entry — ready to file

Written Dec 10, 2026. Every claim below is backed by the repo or the live site; the
numbers are from the health pass at 11:00 IST the same day.

## Fields

- **Project name:** Tankard
- **Tagline:** Prediction markets that settle themselves in public, in one Gno.land realm.
- **Track:** Default Track
- **Tags:** Crypto / Web3, DeFi, Gno.land, AI
- **Repo (required):** https://github.com/daarrkkyy1261-svg/tankard
- **Demo video (required):** https://daarrkkyy1261-svg.github.io/tankard/tankard_demo_v5.mp4 (104s; the same cut as the release asset https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.5-demo/tankard_demo_v5.mp4). DoraHacks only accepts a YouTube, Vimeo, Loom or direct-file video link, not a github.com release URL, so the filed entry links the copy hosted on the project site.
- **Live app:** https://daarrkkyy1261-svg.github.io/tankard/
- **Realm on gnoweb:** https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3
- **Built during the program:** yes. The parimutuel package, the realm, the tests, the web app, the trading agent, the onyx-1 deployment and every market were built between Dec 9 and Dec 10, 2026, which is what the repository history shows.

## Description

Prediction markets break in one place: who decides the answer. Tankard answers it with an escalating bond game that lives inside one Gno.land realm, and nothing else. No backend, no oracle, no custody.

**How a market runs.** Anyone opens one with a creator bond. Bettors put GNOT into parimutuel pools, so the odds are just each side's share of the pot and move with every bet. After betting closes, anyone can propose the winning outcome with an evidence note and a bond of 1 to 10 GNOT. A challenge window lets anyone counter with exactly double that bond and a different outcome, and every counter restarts the clock. Three claims maximum, then the market goes to the barkeep's court: claims on the ruled outcome split every losing bond pro rata, and the first one earns the solver cut. If nobody counters, the last claim stands and takes the losing bonds. If nobody proposes within 7 days, or the court stays silent for 14, the market voids and every stake and bond goes back. Money cannot get stuck.

**Two guardrails make that a game rather than a formality.** The first bond is capped at 10 GNOT so a rich proposer cannot price out challengers, and the barkeep cannot bet, propose or counter, so it never holds a position in a market it may rule.

**The odds are honest about what a bet actually pays.** A parimutuel row price is the price for the next small bet, not for your stake: a large stake buys its own side up and earns less than the number on the row. So the panel computes the realm's own payout math for the stake you typed, shows what it would really return, warns when the stake moves the price against you, and says plainly when a market is too thin to fill its own minimum. Those markets say so instead of offering a bet.

**An agent trades here, and it is not a script that places one bet for a video.** Each market has a belief file with a probability, a paragraph of reasoning and its sources; a belief without a source is refused by the loader. It sizes with quarter Kelly against the market's own multiplier, then caps the stake by bankroll share, pool share, a per-bet ceiling, a daily spend cap, a bond budget and exposure caps, so a single run cannot walk past them. It proposes results when its evidence carries a verdict, disputes claims it believes are wrong when the bond fits the budget, claims what is claimable, and logs every decision, taken or skipped, with the reason. It prices the transaction it has to sign: a bet that would not earn back the fee it costs is skipped, and the arithmetic goes in the log. Its page shows the strategy constants read out of the code, its belief against the price, and its last 40 decisions.

**The wallets are ours, and we say so.** Every wallet holding a position today is the project's own test wallet: the bettors, the agent and the barkeep are all run by the project, and the leaderboard is a test bench rather than evidence of adoption. This is a working product on the Gno.land testnet, not a claim of users.

**What is in the box.** A pure `pm` package for parimutuel math, the `tankardv3` realm with a markdown render for gnoweb and JSON views for clients, and a React app that reads the chain over RPC and writes through the Adena wallet. The app has a board, a market page with the odds chart, exact payout preview, claim chain and settlement timeline, a create-market wizard, a court docket, profiles with claim buttons, a leaderboard, a receipts page and the agent's page. When the node does not answer, the app says so and offers a retry rather than showing an empty board, and it can fall back to a captured snapshot that names the block and the age, with betting closed.

**The tests are the argument.** 125 unit tests: 18 in the realm, 8 in the earlier two-claim court, 10 in the parimutuel package (one a 343-combination payout grid, one a differential test that checks the integer payout against the float formula over 180 pool and stake pairs), 39 in the agent's decision layer, 13 in the snapshot writer and 37 in the web helpers. Three of the realm tests pin the JSON views the app and the agent read, so a renamed field fails a test instead of a browser. One is a fuzz: 60 seeded random rounds of betting, proposing, disputing, finalizing and claiming, with the books balanced after every round. A separate end-to-end run signs real transactions through a whole market lifecycle on a real node and reads every result back from the chain: 43 checks.

**The books are checked, not asserted.** The realm holds other people's money, so the balance it sits on is reconciled against everything it owes: open pots, creator and claim bonds, unclaimed winnings and the treasury. On Dec 10 that was 24,290,000 ugnot held against 24,290,000 owed, a difference of zero. It runs on every health pass, and the app has a receipts page that shows the live numbers, the test counts, the fuzz rounds and the end-to-end run.

**It is built to stay up through judging.** A health check runs on every pass: it verifies that gnoweb renders the realm, that the JSON views answer, that enough markets are open and funded through judging, that both operating wallets sit above their reserves, and that the site and share images answer. Six markets stay open past the end of judging, all closing in 2027, and a runbook covers low balances, a lagging node and a testnet reset. The testnet itself can be reset by the people who run it; that is theirs to do, and this entry does not promise against it.

**Why Gno.** The market is plain Go anyone can read, every state change is an ordinary function call, and gnoweb renders the whole thing with no frontend at all. The app is an optional, nicer view of state that is already public.

## Notes for filing

- At filing time, re-run `scripts/proof.py` and refresh the reconciled balance sentence above so the number in the description matches the chain on the day it is submitted. If it cannot be refreshed, drop the number and keep "a difference of zero".

## Filed

- Build page: https://dorahacks.io/build/53934 (Under Review)
- Submitted Dec 10, 2026 ~11:54 IST to https://dorahacks.io/hackathon/gnome-tavern/build
- Prize wallet left blank at submission, per the user's hold. Editable until judging.
- KYC answer: yes. Looking for teammates: no. How-did-you-hear: left blank (no grounded answer).
- Contact for prize verification: @aswinwebdev. Backup contact on the Build: Discord daarkkyyy.
