import { describe, expect, it } from 'vitest'
import { mockRequested } from './mock'

describe('mock preview gate', () => {
  it('ignores ?mock=1 when the build did not opt in', () => {
    expect(mockRequested('?mock=1', false)).toBe(false)
    expect(mockRequested('?mock=1&addr=g1abc', false)).toBe(false)
  })

  it('honours ?mock=1 in a preview build', () => {
    expect(mockRequested('?mock=1', true)).toBe(true)
    expect(mockRequested('?offline&mock=1', true)).toBe(true)
  })

  it('stays off without the query switch', () => {
    expect(mockRequested('', true)).toBe(false)
    expect(mockRequested('?addr=g1abc', true)).toBe(false)
  })
})
