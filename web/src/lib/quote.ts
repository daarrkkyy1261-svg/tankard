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
  if (target <= 1) return 0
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
