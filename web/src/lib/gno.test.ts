import { describe, it, expect } from 'vitest'
import { gnot, timeLeft, shortAddr } from './gno'

describe('gnot', () => {
  it('formats whole, fractional and tiny amounts', () => {
    expect(gnot(0)).toBe('0 GNOT')
    expect(gnot(3_000_000)).toBe('3 GNOT')
    expect(gnot(1_500_000)).toBe('1.5 GNOT')
    expect(gnot(1_000)).toBe('0.001 GNOT')
  })
})

describe('timeLeft', () => {
  it('says closed for past times', () => {
    expect(timeLeft(Math.floor(Date.now() / 1000) - 5)).toBe('closed')
  })
  it('shows days for far times', () => {
    expect(timeLeft(Math.floor(Date.now() / 1000) + 3 * 86400 + 60)).toMatch(/3d/)
  })
})

describe('shortAddr', () => {
  it('shortens', () => {
    expect(shortAddr('g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq').length).toBeLessThan(20)
  })
})
