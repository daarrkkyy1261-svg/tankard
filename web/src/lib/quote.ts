// What a bet actually returns.
//
// Tankard is parimutuel: a bet is added to its own side of the pool, and when
// the market settles the winning side shares the losing side pro rata. So the
// multiplier printed on a row is the price for the *next* ugnot, not the price
// for your stake. A stake that is large next to the pool buys its own side up
// and earns far less than the row says. This module computes what the realm's
// own payout math would pay, and how far the row price is from the truth.
//
// The integer math mirrors pm.Payout: fee = losing*200/10000 taken from the
// losing side, distributable = losing - fee, payout = stake + distributable*stake/winPool.

export interface QuoteInput {
  stakeU: number
  chosenPool: number
  otherPool: number
  multiplier: number // the row price, e.g. 2.96
}

export interface Quote {
  returnsU: number
  profitU: number
  avgMultiplier: number // what your stake actually gets
  rowMultiplier: number
  priceShare: number // avgMultiplier / rowMultiplier, 1 means the row price held
  beforeBps: number // the chosen side's implied chance before this bet
  afterBps: number // and after it
  heavy: boolean // the stake moves the price against the bettor by more than 10%
  nearPriceCapU: number // largest stake that keeps 95% of the row price
}

const FEE_BPS = 200

export function quoteBet({ stakeU, chosenPool, otherPool, multiplier }: QuoteInput): Quote | null {
  if (!Number.isFinite(stakeU) || stakeU <= 0 || chosenPool < 0 || otherPool < 0) return null
  const winPool = chosenPool + stakeU
  const distributable = otherPool - Math.floor((otherPool * FEE_BPS) / 10000)
  const returnsU = stakeU + Math.floor((distributable * stakeU) / winPool)
  const totalBefore = chosenPool + otherPool
  const totalAfter = totalBefore + stakeU
  const row = multiplier > 0 ? multiplier : 1
  const avg = returnsU / stakeU
  return {
    returnsU,
    profitU: returnsU - stakeU,
    avgMultiplier: avg,
    rowMultiplier: row,
    priceShare: avg / row,
    beforeBps: totalBefore > 0 ? Math.round((chosenPool * 10000) / totalBefore) : 0,
    afterBps: totalAfter > 0 ? Math.round((winPool * 10000) / totalAfter) : 0,
    heavy: avg < row * 0.9,
    nearPriceCapU: capForPrice(chosenPool, otherPool, row, 0.95),
  }
}

/** Largest stake whose average multiplier stays within `keep` of the row price. */
export function capForPrice(chosenPool: number, otherPool: number, row: number, keep = 0.95): number {
  const target = row * keep
  // A price this close to 1 keeps 95% of itself at any stake: there is nothing
  // to warn about, so the cap is unbounded.
  if (target <= 1) return Number.POSITIVE_INFINITY
  // avg = 1 + distributable/(chosenPool+stake) falls monotonically in stake, so
  // binary search the largest stake that still clears the target.
  let lo = 0
  let hi = Math.max(1, Math.floor(otherPool * 100))
  // Smooth average for the search: the integer payout floors to whole ugnot, so
  // at a one-ugnot stake it reports 2 no matter what the price is.
  const avgAt = (stake: number) => {
    const distributable = otherPool - Math.floor((otherPool * FEE_BPS) / 10000)
    return 1 + distributable / (chosenPool + stake)
  }
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2)
    if (avgAt(mid) >= target) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** One sentence a bettor can check against the row price. */
export function impactText(q: Quote, name: string): string {
  const pct = (bps: number) => `${(bps / 100).toFixed(0)}%`
  return `This stake is large next to the ${name} side: it moves ${name} from ${pct(q.beforeBps)} to ${pct(q.afterBps)} of the pot, so you would get x${q.avgMultiplier.toFixed(2)} rather than the x${q.rowMultiplier.toFixed(2)} row price.`
}

/** Which outcomes can take the market's minimum stake without giving up more
 *  than 10% of their row price. Empty means this market should not offer a bet
 *  panel at all: its own minimum cannot be filled at anything like the price it
 *  prints. */
export function bettableOutcomes(
  outcomes: { pool: number; multiplier: string }[],
  totalPool: number,
  minBetU: number,
  keep = 0.95,
): number[] {
  const ok: number[] = []
  outcomes.forEach((o, i) => {
    const row = parseFloat(String(o.multiplier).replace(/^x/, '')) || 1
    if (capForPrice(o.pool, Math.max(0, totalPool - o.pool), row, keep) >= minBetU) ok.push(i)
  })
  return ok
}

/** The board card's honest label for a market that is still taking bets.
 *  Null means the card can use the ordinary phase pill. Otherwise the market
 *  is tagged plainly: "One side open" when some sides cannot take the minimum
 *  stake, "Too thin to bet" when none can, which is the same test that hides
 *  the bet panel on the market page. */
export function boardTag(
  outcomes: { pool: number; multiplier: string }[],
  totalPool: number,
  minBetU: number,
  isBetting: boolean,
): string | null {
  if (!isBetting || outcomes.length === 0) return null
  const n = bettableOutcomes(outcomes, totalPool, minBetU).length
  if (n === outcomes.length) return null
  return n === 0 ? 'Too thin to bet' : 'One side open'
}

/** The stake the panel opens with on one side of a market: the market minimum,
 *  or the largest stake that still keeps the row price when that is smaller than
 *  the minimum. Landing on the panel already in a heavy-bet warning is a bad
 *  first impression, so the opening stake is the smallest honest one. */
export function defaultStakeU(chosenPool: number, otherPool: number, row: number, minBetU: number): number {
  const cap = capForPrice(chosenPool, otherPool, row, 0.95)
  if (!Number.isFinite(cap) || cap >= minBetU) return minBetU
  return Math.max(1, Math.floor(cap))
}

/** A ugnot amount as the string the stake field shows: 100000 to "0.1". */
export function stakeInput(u: number): string {
  if (!Number.isFinite(u) || u <= 0) return ''
  return (u / 1e6).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')
}

/** The quick-stake buttons this market can accept: one below the minimum would
 *  set a stake the panel then refuses, so it is not offered. */
export function quickStakes(buttons: string[], minBetU: number): { value: string; usable: boolean }[] {
  return buttons.map((value) => ({ value, usable: Math.round(parseFloat(value) * 1e6) >= minBetU }))
}
