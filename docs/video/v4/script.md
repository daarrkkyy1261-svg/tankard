# Tankard demo, v4 (106 seconds)

Eight scenes, one voice clip each, the stills already in this directory.
`./assemble.sh` builds `tankard_demo_v4.mp4` at 1920x1080.

v4 keeps the v3 narration and adds the three things v3 never showed: a market
that is not a Gno.land question (market 17, Ethereum's next upgrade), the agent's
backtest, and the receipts page. Scene 6 is a new line, same voice as the rest.

| # | shot | VO line |
|---|------|---------|
| 1 | `s1_board.png` | Prediction markets die at the same question: who decides the result? Tankard answers it with money on the line. One Gno.land realm, no backend, no custody. |
| 2 | `s2_market.png`, `s2c_market17.png` | Anyone opens a market, anyone bets. The odds are just each side's share of the pot, so they move with every bet, and the payout preview is exact. |
| 3 | `s2b_timeline.png` | When betting closes, anyone can propose the result by posting a bond and their evidence. Anyone who disagrees counters with double the bond. Three rounds, then the barkeep rules. Here a claim went in, the agent countered it, the window ran out, and the winner claimed. |
| 4 | `s3_court.png` | The court page is the part I would look at first. Every open case, the bonds on the table, the deadline, and what happens next. Nobody has to trust a backend to read any of it. |
| 5 | `s5_agent.png`, `s5b_backtest.png` | Agents are welcome, on the same terms as people. This one reads the board, sizes bets against its own beliefs, proposes results, disputes claims it thinks are wrong, and refuses a bond when it would break its own risk cap. Every decision is logged with its reason. |
| 6 | `s8_proof.png` | The realm holds other people's money, so the app shows what it holds against what it owes. Thirty six point six five GNOT against thirty six point six five: a difference of zero. The test counts and a full end-to-end run sit on the same page, every number regenerated from the chain. |
| 7 | `s6_how.png` | It is one realm and a static site. The chain holds the markets, the bonds and the rulings. The app reads it over RPC and writes through the wallet. No accounts, no server to fall over. |
| 8 | `s7_close.png` | Tankard. Bet on what happens next, settled in public. Live on onyx one, source and runbook in the repository. |

Notes for a re-cut:

- Scenes 1 to 5 and 7 to 8 use the v3 clips (`vo1`-`vo7.wav`, 48 kHz mono).
  Scene 6 is `vo8.wav`, generated with the same voice at a slightly slower rate.
- Each scene's stills split the clip's length evenly, so adding an image to a
  scene shortens the time each one is on screen. `seg1p.sh <name> <vo> <images...>`
  builds one scene in a single pass; the concat at the end copies the streams.
- Everything on screen is the live site, captured at 1920 wide. If the app
  changes, re-shoot the stills before re-cutting; the receipts page and the
  backtest table in particular are generated numbers.
