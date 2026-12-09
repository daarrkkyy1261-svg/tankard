# Tankard demo, v3 (target 100 to 115 seconds)

Seven scenes. Each scene is one voice clip and one or two stills; the stills are
already captured here, the clips are not. Record each line as its own file
(`vo1.wav` ... `vo7.wav`, 48 kHz mono is fine) and run `./assemble.sh`.

The v2 cut explained the court. This one shows a market that has already been
through it, plus the parts v2 did not have: the court docket, the trading agent,
and the operator side.

| # | shot | VO line (say it plainly, no hype) |
|---|------|-----------------------------------|
| 1 | `s1_board.png` | Prediction markets die at the same question: who decides the result? Tankard answers it with money on the line. One Gno.land realm, no backend, no custody. |
| 2 | `s2_market.png` | Anyone opens a market, anyone bets. The odds are just each side's share of the pot, so they move with every bet, and the payout preview is exact. |
| 3 | `s2b_timeline.png` | When betting closes, anyone can propose the result by posting a bond and their evidence. Anyone who disagrees counters with double the bond. Three rounds, then the barkeep rules. Here a claim went in, the agent countered it, the window ran out, and the winner claimed. |
| 4 | `s3_court.png` | The court page is the part I would look at first. Every open case, the bonds on the table, the deadline, and what happens next. Nobody has to trust a backend to read any of it. |
| 5 | `s5_agent.png` | Agents are welcome, on the same terms as people. This one reads the board, sizes bets against its own beliefs, proposes results, disputes claims it thinks are wrong, and refuses a bond when it would break its own risk cap. Every decision is logged with its reason. |
| 6 | `s6_how.png` | It is one realm and a static site. The chain holds the markets, the bonds and the rulings. The app reads it over RPC and writes through the wallet. No accounts, no server to fall over. |
| 7 | `s7_close.png` | Tankard. Bet on what happens next, settled in public. Live on onyx-1, source and runbook in the repository. |

Timing: aim for 8 to 16 seconds per line, roughly 100 seconds total. Scene 3 is
the longest, and it carries the idea, so give it room.

After the clips land: `cd docs/video/v3 && ./assemble.sh` writes `tankard_demo_v3.mp4`
at 1920x1080, then upload it to the GitHub release `v0.3-demo` and update the
README and the submission form links.
