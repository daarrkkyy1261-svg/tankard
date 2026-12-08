# Tankard demo video script (~75s, narrated)

Record at 1080p, dark tavern UI on screen, voiceover over the top.
Record AFTER the package is approved and markets are seeded on onyx-1.

## Shots

1. (0-8s) Web app board, several seeded markets with odds bars moving.
   VO: "Tankard is the Gno.land tavern's prediction market. Stake GNOT on what
   happens next - winners split the pot. No order book, no house odds: the
   crowd is the market."

2. (8-20s) Open a market. Point at implied probability bars, multiplier,
   source and close time.
   VO: "Every market is a question, a set of outcomes, a data source and a
   close time. These bars are the crowd's implied odds, moving with every bet."

3. (20-35s) Connect Adena, place a real bet on testnet, show the tx confirm
   and the odds bar update.
   VO: "Betting is one wallet transaction. Coins go straight into the market's
   pool on-chain, and my bet moves the odds immediately."

4. (35-50s) Show the realm on gnoweb: markdown board, then README-style code
   snippet of pm.Payout.
   VO: "The whole market is a few hundred lines of plain Go in a Gno.land
   realm. Parimutuel math, pull-based payouts, two percent house fee on the
   losing side. There is no backend - the realm is the backend."

5. (50-65s) Resolve a market as barkeep (CLI), then claim winnings from the
   portfolio page; show leaderboard update.
   VO: "After close, the barkeep settles with on-chain evidence. Winners claim
   pro-rata, dust-safe. Every claim feeds the tavern's leaderboard."

6. (65-75s) Board shot, closing card: Tankard logo, realm path, repo URL.
   VO: "Tankard. Pure Gno, pure Go, all on-chain. Pull up a stool."

## Capture checklist

- [ ] Board with 4+ seeded markets (crypto, sports, hackathon meta)
- [ ] Market detail with odds bars + a live bet through Adena
- [ ] gnoweb render pages (board + market + leaderboard)
- [ ] pm.Payout code snippet (clean, syntax highlighted)
- [ ] CLI resolve as admin + Claim in UI + leaderboard change
- [ ] Closing card with realm path + repo link
