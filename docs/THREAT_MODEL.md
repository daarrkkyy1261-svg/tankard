# Tankard v2: threat model and known limits

Honest list of what the Tavern Court does and does not protect against.

## What the design protects
- **Stuck funds.** No proposal within 7 days of close: market voids, stakes refundable. A dispute unruled for 14 days: void, every bond returned. Anyone can trigger both (`VoidExpired`).
- **Payout overflow.** Payouts round down so total paid never exceeds the pot. Tests assert the realm balance covers every claim.
- **Double claims.** Per-address, per-market claim flag; a second `Claim` panics.
- **Wrong-phase calls.** Every state change checks the market phase and the clock; tests cover each rejection.
- **Fake settlement by the proposer.** A proposal needs a bond and sits in a challenge window. Anyone can dispute with an equal or larger bond; the loser's bond goes to the winner.
- **Self-dispute.** The proposer cannot dispute their own proposal.
- **Stranded pot.** A winning outcome with zero stake would lock the pot, so the market voids instead.
- **JSON/markdown injection.** User text is escaped in every JSON view; notes are length-capped.

## Known limits (and what a mainnet version would change)
1. **The court is one address.** Disputed markets are ruled by the realm admin (the barkeep). Mitigations here: rulings and reasons are stored on-chain, bonds are returned if the barkeep is silent for 14 days, and a void is always available. A mainnet version would replace the barkeep with escalating bonds ending in a DAO or jury vote.
2. **Bond size is not capped.** A rich proposer could post a very large bond to deter disputes, since a dispute must match it. A mainnet version would cap the bond relative to the pool.
3. **The barkeep can also bet.** Nothing stops the admin from holding a position in a market they may rule on. A mainnet version would bar the admin from betting on disputed markets, or rotate the court.
4. **Question quality is social.** Ambiguous questions are handled by voids, not by the realm. The creator names a source; the proposer and disputer argue from it.
5. **Testnet scope.** onyx-1 is a testnet. Nothing here has been audited.
