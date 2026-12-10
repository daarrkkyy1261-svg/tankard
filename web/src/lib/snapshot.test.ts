import { describe, expect, it } from 'vitest'
import { bannerText, frozen, isUsable, pickMarket } from './snapshot'

const snap: any = {
  capturedAt: 1796877831,
  height: 1749880,
  realm: 'gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3',
  board: { count: 2, markets: [{ id: 1, acceptingBets: true, phase: 'betting' }, { id: 17, acceptingBets: true, phase: 'betting' }] },
  activity: [{ kind: 'bet', market: 17 }],
}

describe('snapshot fallback', () => {
  it('accepts a capture with markets, a height and a time', () => {
    expect(isUsable(snap)).toBe(true)
  })

  it('refuses a capture with no markets, so a reset cannot be shown as a board', () => {
    expect(isUsable({ ...snap, board: { count: 0, markets: [] } })).toBe(false)
    expect(isUsable({ ...snap, board: null })).toBe(false)
    expect(isUsable(null)).toBe(false)
  })

  it('says which block, which time and that it is not live', () => {
    const t = bannerText(snap, 1796877831 * 1000 + 3600 * 1000)
    expect(t).toContain('1749880')
    expect(t).toContain('2026-12-10')
    expect(t).toContain('1 hour old')
    expect(t).toContain('not answering')
    expect(t).toContain('bets and claims need the chain')
  })

  it('finds a market by id and returns null for one it does not hold', () => {
    expect(pickMarket(snap, 17)).toEqual({ id: 17, acceptingBets: true, phase: 'betting' })
    expect(pickMarket(snap, 99)).toBeNull()
  })

  it('freezes betting on a snapshot, because a stale market cannot take a bet', () => {
    const f = frozen(snap)
    expect(f.board.markets.every((m: any) => m.acceptingBets === false)).toBe(true)
    expect(f.board.markets.every((m: any) => m.phase === 'awaiting')).toBe(true)
    expect(snap.board.markets[0].acceptingBets).toBe(true) // input untouched
    expect(snap.board.markets[0].phase).toBe('betting')
  })

  it('prefers the detailed capture for a market page, so the chart is there', () => {
    const s: any = { ...snap, details: { '17': { id: 17, acceptingBets: true, phase: 'betting', history: [{ t: 1, p: [1, 2] }] } } }
    const hit = pickMarket(frozen(s), 17)
    expect(hit.history).toHaveLength(1)
    expect(hit.acceptingBets).toBe(false)
    expect(hit.phase).toBe('awaiting')
  })

  it('leaves a market that had already closed in its own phase', () => {
    const s: any = { ...snap, board: { count: 1, markets: [{ id: 3, acceptingBets: false, phase: 'court' }] } }
    expect(frozen(s).board.markets[0].phase).toBe('court')
  })
})
