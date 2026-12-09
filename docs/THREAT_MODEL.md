# Tankard: threat model and known limits

Honest list of what the Tavern Court protects against, and what it does not.

## What the design protects

- **Stuck funds.** No proposal within 7 days of close: the market voids and stakes are refundable. A court case the barkeep leaves unruled for 14 days: void, every bond returned. Anyone can trigger both (`VoidExpired`).
- **Payout overflow.** Payouts round down, so the total paid never exceeds the pot. The test suite asserts the realm balance covers every claim.
- **Double claims.** A per-address, per-market claim flag; a second `Claim` panics.
- **Wrong-phase calls.** Every state change checks the phase and the clock; tests cover each rejection.
- **A proposer inventing a result.** A proposal needs a bond and sits in a challenge window. Anyone else can counter with exactly double the bond, and the losing bonds pay the winners.
- **A whale pricing out challengers.** The first bond is capped at 10 GNOT (`MaxProposeBond`). A counter must be exactly double the last bond, so the ladder is bounded: 1, 2, 4 or 10, 20, 40 GNOT.
- **Self-dealing by the barkeep.** The admin cannot `Bet`, `Propose` or `Dispute`, so the court never holds a position in a market it may rule.
- **A claimant countering themselves.** `Dispute` rejects the address that holds the latest claim.
- **Stranded pot.** A winning outcome with zero stake would lock the pot, so the market voids instead.
- **JSON/markdown injection.** User text is escaped in every JSON view; notes are length-capped.

## Known limits

1. **The court is still one address.** Disputed markets are ruled by the realm admin (the barkeep). Mitigations: rulings and reasons are stored on-chain, the bond ladder makes disputes cheap to escalate, bonds are returned if the barkeep is silent for 14 days, and a void is always available. A mainnet version would replace the barkeep with a juror set drawn from bettors, or a DAO vote.
2. **Bonds are not slashable for a wrong ruling.** A claimant who loses only loses the bond to the other side; there is no extra penalty for filing a bad claim. That keeps the game cheap to enter, at the cost of some spam tolerance.
3. **Question quality is social.** Ambiguous questions are handled by voids, not by the realm. The creator names a source; the proposer and the counter argue from it.
4. **Front-running a claim.** The claim and its outcome are visible in the mempool. Someone holding a large losing position could counter at the last moment with double the bond. The bond ladder makes that expensive, and the court can still rule against them, but it is not free to prevent.
5. **Testnet scope.** onyx-1 is a testnet that may be reset at any time. Nothing here has been audited, and the numbers in the live markets are demo money.
