import { describe, expect, it } from 'vitest'
import { bettableOutcomes, boardTag, capForPrice, defaultStakeU, impactText, quickStakes, quoteBet, stakeInput } from './quote'

// Market 6 on onyx-1 when this was reported: Yes 0.2 GNOT, No 0.1 GNOT, so the
// No row reads 33% and x2.96.
const market6 = { chosenPool: 100_000, otherPool: 200_000, multiplier: 2.96 }

describe('bet quote', () => {
  it('matches the realm payout for a 5 GNOT bet on the thin side', () => {
    const q = quoteBet({ ...market6, stakeU: 5_000_000 })!
    // pm.Payout: 5,000,000 + (196,000 * 5,000,000) / 5,100,000 = 5,192,156
    expect(q.returnsU).toBe(5_192_156)
    expect(q.profitU).toBe(192_156)
    expect(q.avgMultiplier).toBeCloseTo(1.0384, 4)
  })

  it('shows the row price only for a stake small next to the pool', () => {
    const q = quoteBet({ ...market6, stakeU: 1_000 })!
    expect(q.avgMultiplier).toBeGreaterThan(2.9)
    expect(q.heavy).toBe(false)
  })

  it('flags a stake that moves the price against the bettor', () => {
    const q = quoteBet({ ...market6, stakeU: 5_000_000 })!
    expect(q.heavy).toBe(true)
    expect(q.priceShare).toBeLessThan(0.4)
    expect(q.afterBps).toBe(9623) // No goes from 33% to 96%
  })

  it('reports the price before and after the bet', () => {
    const q = quoteBet({ ...market6, stakeU: 100_000 })!
    expect(q.beforeBps).toBe(3333)
    expect(q.afterBps).toBe(5000)
  })

  it('returns null for a stake of nothing', () => {
    expect(quoteBet({ ...market6, stakeU: 0 })).toBeNull()
    expect(quoteBet({ ...market6, stakeU: NaN })).toBeNull()
  })

  it('finds the largest stake that keeps 95% of the row price', () => {
    const cap = capForPrice(100_000, 200_000, 2.96, 0.95)
    const atCap = quoteBet({ ...market6, stakeU: cap })!
    const overCap = quoteBet({ ...market6, stakeU: cap + 20_000 })!
    // The cap is a hint computed on the smooth curve, so allow one ugnot of
    // integer-rounding slack at the boundary.
    expect(atCap.avgMultiplier).toBeGreaterThanOrEqual(2.96 * 0.95 * 0.999)
    expect(overCap.avgMultiplier).toBeLessThan(2.96 * 0.95)
    expect(cap).toBeGreaterThan(5_000)
    expect(cap).toBeLessThan(12_000)
  })

  it('says it in a sentence with the two multipliers and the shift', () => {
    const q = quoteBet({ ...market6, stakeU: 5_000_000 })!
    const t = impactText(q, 'No')
    expect(t).toContain('33%')
    expect(t).toContain('96%')
    expect(t).toContain('x1.04')
    expect(t).toContain('x2.96')
  })
})

describe('when a market can take its own minimum stake', () => {
  const m6 = [{ pool: 200_000, multiplier: 'x1.49' }, { pool: 100_000, multiplier: 'x2.96' }]

  it('says no for market 6, where no allowed stake keeps 95% of the row price', () => {
    expect(bettableOutcomes(m6, 300_000, 100_000)).toEqual([])
  })

  it('says yes once the pools are deep enough for the minimum', () => {
    const deep = [{ pool: 2_000_000, multiplier: 'x1.49' }, { pool: 1_500_000, multiplier: 'x1.96' }]
    expect(bettableOutcomes(deep, 3_500_000, 100_000)).toEqual([0, 1])
  })

  it('names only the side that is deep enough', () => {
    const lopsided = [{ pool: 2_000_000, multiplier: 'x1.05' }, { pool: 100_000, multiplier: 'x20' }]
    expect(bettableOutcomes(lopsided, 2_100_000, 100_000)).toEqual([0])
    // The deep side is a heavy favourite, so its price barely moves: unbounded.
    expect(capForPrice(2_000_000, 100_000, 1.049)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('the board card label for a market taking bets', () => {
  const deep = [{ pool: 2_000_000, multiplier: 'x1.49' }, { pool: 1_500_000, multiplier: 'x1.96' }]
  const lopsided = [{ pool: 350_000, multiplier: 'x1.28' }, { pool: 100_000, multiplier: 'x4.43' }]
  const m6 = [{ pool: 200_000, multiplier: 'x1.49' }, { pool: 100_000, multiplier: 'x2.96' }]

  it('leaves a market whose sides both work on the ordinary pill', () => {
    expect(boardTag(deep, 3_500_000, 100_000, true)).toBeNull()
  })

  it('tags a market where only one side can take the minimum', () => {
    expect(boardTag(lopsided, 450_000, 100_000, true)).toBe('One side open')
  })

  it('tags a market too thin to take its own minimum at all', () => {
    expect(boardTag(m6, 300_000, 100_000, true)).toBe('Too thin to bet')
  })

  it('says nothing on a market that is no longer taking bets', () => {
    expect(boardTag(m6, 300_000, 100_000, false)).toBeNull()
  })
})

describe('the stake the panel opens with', () => {
  it('opens at the market minimum when the side is deep enough for it', () => {
    // Market 6's Yes side after the Dec 10 top-up: 0.35 GNOT, row x1.28.
    expect(defaultStakeU(350_000, 100_000, 1.28, 100_000)).toBe(100_000)
    expect(defaultStakeU(2_000_000, 100_000, 1.049, 100_000)).toBe(100_000) // unbounded cap
  })

  it('opens at the price-preserving cap when the minimum is already past it', () => {
    // Market 6's No side: 0.1 GNOT against 0.35, row x4.43, cap about 0.0069.
    const u = defaultStakeU(100_000, 350_000, 4.43, 100_000)
    expect(u).toBeLessThan(100_000)
    expect(u).toBeGreaterThan(6_000)
    expect(stakeInput(u)).toBe('0.006903')
  })

  it('never opens at a stake below one ugnot', () => {
    expect(defaultStakeU(10, 10_000_000, 50, 100_000)).toBeGreaterThanOrEqual(1)
  })

  it('prints stakes the way the field wants them', () => {
    expect(stakeInput(100_000)).toBe('0.1')
    expect(stakeInput(1_000)).toBe('0.001')
    expect(stakeInput(1_000_000)).toBe('1')
    expect(stakeInput(0)).toBe('')
  })

  it('does not offer a quick stake the panel would refuse', () => {
    const small = quickStakes(['0.5', '1', '5', '10'], 100_000)
    expect(small.every((q) => q.usable)).toBe(true)
    const big = quickStakes(['0.5', '1', '5', '10'], 1_000_000)
    expect(big.find((q) => q.value === '0.5')?.usable).toBe(false)
    expect(big.find((q) => q.value === '1')?.usable).toBe(true)
  })
})
