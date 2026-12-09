# Tankard v2 demo script (about 90 seconds)
1 (s1_home, ~12s): Prediction markets break in one place: who decides the answer. Tankard is a prediction market on Gno.land that settles in public. Anyone opens a market, anyone bets GNOT, and anyone can propose the result with a bond.
2 (s2_market5 + s2b, ~13s): Here is a market that settled cleanly. After the close, a solver proposed Yes with evidence and a one GNOT bond. Nobody disputed during the challenge window, so anyone could finalize it. The bond came back, and the solver earned a quarter of the fee.
3 (s3_market6 + s3b, ~17s): This one was contested. A second player disputed with a counter-bond, claiming the harbormaster log was backdated. The case goes to the court. The barkeep ruled No, with the reasoning stored on-chain, and the losing bond paid the winner.
4 (s4_market7, ~11s): And when the truth cannot be known, the court voids it. Every stake and bond is refunded. If nobody ever proposes, or the court stays silent for two weeks, anyone can void the market. Funds can never get stuck.
5 (s5_gnoweb, ~11s): It is all one Gno realm. Every market, proposal, dispute and ruling is plain Go you can read, and gnoweb renders it with no frontend at all. Eight realm tests and seventeen package tests cover every path.
6 (s6_leaders + s7_create, ~11s): A web app on top reads the chain directly, with no backend. Profiles and a leaderboard track the sharpest forecasters, and anyone can open a market with a short wizard.
7 (closing, ~6s): Tankard. Bet on what happens next, settled in public. Live on Gno.land onyx-1.
