import { describe, it, expect } from '@/test/bun'
import { truncateMiddle, truncateText } from './format'

describe('truncateText (#1213)', () => {
  it('returns short text unchanged', () => {
    expect(truncateText('Solar Park', 20)).toBe('Solar Park')
  })

  it('cuts long text and ends with an ellipsis within maxLen', () => {
    const out = truncateText('Solar Park Alpha Extension', 10)
    expect(out).toBe('Solar Par…')
    expect(Array.from(out).length).toBeLessThanOrEqual(10)
  })

  it('does not leave a trailing space before the ellipsis', () => {
    expect(truncateText('Solar Park Alpha', 7)).toBe('Solar…')
  })

  it('never splits an emoji', () => {
    expect(truncateText('☀️☀️☀️☀️', 3)).not.toContain('\uFFFD')
  })

  it('handles empty input and non-positive lengths', () => {
    expect(truncateText('', 5)).toBe('')
    expect(truncateText('abc', 0)).toBe('')
    expect(truncateText('abc', 1)).toBe('…')
  })
})

describe('truncateMiddle', () => {
  it('keeps the head and tail of long values', () => {
    expect(truncateMiddle('GABCDEFGHIJKLMNOP', 4, 4)).toBe('GABC…MNOP')
  })

  it('leaves values that would not get shorter', () => {
    expect(truncateMiddle('GABCDEFGH', 4, 4)).toBe('GABCDEFGH')
  })
})
