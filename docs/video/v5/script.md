# Tankard demo, v5 (104 seconds)

Eight scenes, one voice clip each, the stills in this directory.
`./assemble.sh` builds `tankard_demo_v5.mp4` at 1920x1080.

v5 is v4 re-shot against the current app, not a rewrite. The scenes, the voice
and the order are the same; the frames are fresh. What changed on screen:

- the board tags a market that cannot fill its own minimum on every side
  ("One side open", "Too thin to bet") instead of calling it open for bets;
- the bet panel opens on the smallest honest stake rather than 1 GNOT, so no
  frame starts in a heavy-bet warning;
- the court docket shows a live three-claim chain (1, 2 and 4 GNOT bonds) and a
  market waiting for its first proposal;
- the receipts page carries today's numbers and 122 tests.

Scene 6's line changed. v4 named the reconciled balance out loud ("thirty six
point six five GNOT"), which goes stale the moment anyone bets. The new line
says the two numbers match to the ugnot, so the frame and the narration cannot
disagree.

| # | shot | VO line |
|---|------|---------|
| 1 | `s1_board.png` | Prediction markets die at the same question: who decides the result? Tankard answers it with money on the line. One Gno.land realm, no backend, no custody. |
| 2 | `s2_market.png`, `s2c_market17.png` | Anyone opens a market, anyone bets. The odds are just each side's share of the pot, so they move with every bet, and the payout preview is exact. |
| 3 | `s2b_timeline.png` | When betting closes, anyone can propose the result by posting a bond and their evidence. Anyone who disagrees counters with double the bond. Three rounds, then the barkeep rules. Here a claim went in, the agent countered it, the window ran out, and the winner claimed. |
| 4 | `s3_court.png` | The court page is the part I would look at first. Every open case, the bonds on the table, the deadline, and what happens next. Nobody has to trust a backend to read any of it. |
| 5 | `s5_agent.png`, `s5b_backtest.png` | Agents are welcome, on the same terms as people. This one reads the board, sizes bets against its own beliefs, proposes results, disputes claims it thinks are wrong, and refuses a bond when it would break its own risk cap. Every decision is logged with its reason. |
| 6 | `s8_proof.png` | The realm holds other people's money, so the app shows what it holds against what it owes. The two numbers match to the ugnot, a difference of zero. The test counts and a full end-to-end run sit on the same page, every number regenerated from the chain. |
| 7 | `s6_how.png` | It is one realm and a static site. The chain holds the markets, the bonds and the rulings. The app reads it over RPC and writes through the wallet. No accounts, no server to fall over. |
| 8 | `s7_close.png` | Tankard. Bet on what happens next, settled in public. Live on onyx one, source and runbook in the repository. |

Notes for a re-cut:

- Scenes 1 to 5 and 7 to 8 use the v3 clips (`vo1`-`vo7.wav`, 48 kHz mono).
  Scene 6 is `vo8.wav`, regenerated for v5 in the same voice
  (`edge-tts --voice en-US-AndrewNeural --rate=-10%`, then 48 kHz mono).
- `./assemble.sh seg4 seg5` rebuilds named scenes; with no arguments it builds
  all eight and joins them. One bash call has a two-minute cap, so build the
  scenes in two batches and run the join on its own.
- Every still is the live site at 1920 wide, captured with headless Chrome at
  `--window-size=1920,1080` (deeper sections: capture taller, then crop a
  1080-high window). If the app changes, re-shoot before re-cutting.
- `s7_close.png` is `closing_card.html` rendered the same way. The card draws
  the pint with inline SVG: headless Chrome has no emoji font.
