import { describe, it, expect } from '@/test/bun'
import {
  formatDate,
  formatLongDateTime,
  formatMonthYear,
  formatRelativeTime,
  toIsoDate,
  formatDateTime,
  formatTime,
  formatSharePrice,
  formatNumber,
  formatMoney,
  formatRelativeAge,
  formatSignedChange,
  formatBasisPoints,
} from './format'

describe('formatSharePrice', () => {
  it('formats to 4 decimals', () => {
    expect(formatSharePrice(1.0058)).toBe('1.0058')
  })

  it('rounds to 4 decimals consistently', () => {
    expect(formatSharePrice(1.00585)).toBe('1.0059')
    expect(formatSharePrice(1.00584)).toBe('1.0058')
  })

  it('pads shorter values with trailing zeros', () => {
    expect(formatSharePrice(1.5)).toBe('1.5000')
    expect(formatSharePrice(1)).toBe('1.0000')
  })
})

describe('locale-aware date formatting (#461)', () => {
  // Constructed in local time so the calendar day is 2024-12-31 everywhere.
  const timestamp = new Date(2024, 11, 31, 13, 30, 45)

  it('renders de-DE as 31.12.2024', () => {
    expect(formatDate(timestamp, 'de-DE')).toBe('31.12.2024')
  })

  it('renders en-US as 12/31/2024', () => {
    expect(formatDate(timestamp, 'en-US')).toBe('12/31/2024')
  })

  it('falls back to the safe default locale when none is passed', () => {
    expect(formatDate(timestamp)).toBe('12/31/2024')
  })

  it('accepts numbers and ISO strings like the call sites', () => {
    expect(formatDate(timestamp.getTime(), 'de-DE')).toBe('31.12.2024')
    expect(formatDate('2024-12-31T13:30:45', 'en-US')).toBe('12/31/2024')
  })

  it('formats time and date-time with the active locale', () => {
    expect(formatTime(timestamp, 'de-DE')).toBe('13:30:45')
    expect(formatDateTime(timestamp, 'de-DE')).toBe('31.12.2024, 13:30:45')
  })
})

describe('locale-aware number separators (#903)', () => {
  const amount = 1234567.89

  it('formats the same amount with different separators per locale', () => {
    const en = formatNumber(amount, { appLocale: 'en' })
    const fr = formatNumber(amount, { appLocale: 'fr' })
    const ar = formatNumber(amount, { appLocale: 'ar' })
    const pt = formatNumber(amount, { appLocale: 'pt' })

    expect(en).toBe('1,234,567.89')
    expect(fr).toBe('1\u202f234\u202f567,89')
    expect(pt).toBe('1.234.567,89')

    expect(new Set([en, fr, ar, pt]).size).toBe(4)
    expect(en).not.toBe(fr)
    expect(en).not.toBe(pt)
    expect(fr).not.toBe(pt)
  })

  it('formats money with locale-specific grouping and symbol placement', () => {
    const en = formatMoney(amount, { includeSymbol: true, appLocale: 'en', fractionDigits: 2 })
    const fr = formatMoney(amount, { includeSymbol: true, appLocale: 'fr', fractionDigits: 2 })
    const ar = formatMoney(amount, { includeSymbol: true, appLocale: 'ar', fractionDigits: 2 })
    const pt = formatMoney(amount, { includeSymbol: true, appLocale: 'pt', fractionDigits: 2 })

    expect(en).toContain('$')
    expect(new Set([en, fr, ar, pt]).size).toBe(4)
  })

  it('falls back to en-US when no locale is supplied', () => {
    expect(formatNumber(amount)).toBe('1,234,567.89')
  })
})

describe('formatRelativeAge (#1005)', () => {
  const now = 1700000000000

  it('returns empty string for invalid, zero, or missing timestamps', () => {
    expect(formatRelativeAge(undefined, now)).toBe('')
    expect(formatRelativeAge(null, now)).toBe('')
    expect(formatRelativeAge(0, now)).toBe('')
    expect(formatRelativeAge(-1000, now)).toBe('')
    expect(formatRelativeAge(NaN, now)).toBe('')
  })

  it('formats relative ages into compact strings', () => {
    expect(formatRelativeAge(now - 30 * 1000, now)).toBe('1m')
    expect(formatRelativeAge(now - 45 * 60 * 1000, now)).toBe('45m')
    expect(formatRelativeAge(now - 2 * 60 * 60 * 1000, now)).toBe('2h')
    expect(formatRelativeAge(now - 5 * 24 * 60 * 60 * 1000, now)).toBe('5d')
    expect(formatRelativeAge(now - 60 * 24 * 60 * 60 * 1000, now)).toBe('2mo')
    expect(formatRelativeAge(now - 400 * 24 * 60 * 60 * 1000, now)).toBe('1y')
  })

  it('handles unix timestamps in seconds as well as milliseconds', () => {
    const nowSec = 1700000000
    expect(formatRelativeAge(nowSec - 7200, nowSec * 1000)).toBe('2h')
  })
})

describe('formatSignedChange (#1070)', () => {
  it('keeps fractional moves instead of rounding them to zero', () => {
    expect(formatSignedChange(99.1, 99.35)).toBe('+0.25')
    expect(formatSignedChange(99.35, 99.1)).toBe('−0.25')
  })

  it('shows an unchanged price as a non-negative zero move', () => {
    expect(formatSignedChange(100, 100)).toBe('+0.00')
  })

  it('accepts a different precision', () => {
    expect(formatSignedChange(1, 1.5, 1)).toBe('+0.5')
  })
})

describe('centralised date helpers (#1294)', () => {
  it('formatMonthYear renders month and year in UTC', () => {
    expect(formatMonthYear(Date.UTC(2024, 11, 31, 23, 30), 'en-US')).toBe('Dec 2024')
    expect(formatMonthYear(Date.UTC(2025, 0, 1, 0, 30), 'en-US')).toBe('Jan 2025')
  })

  it('formatLongDateTime renders a long date with 24-hour time in the given zone', () => {
    const date = new Date(Date.UTC(2026, 7, 29, 0, 10))
    expect(formatLongDateTime(date, 'en', 'UTC')).toBe('August 29, 2026 at 00:10')
    expect(formatLongDateTime(date, 'fr', 'UTC')).toBe('29 août 2026 à 00:10')
  })

  it('formatRelativeTime picks seconds, minutes or hours', () => {
    const now = 10_000_000
    expect(formatRelativeTime(now, 'en', now)).toBe('1 sec. ago')
    expect(formatRelativeTime(now - 5 * 60_000, 'en', now)).toBe('5 min. ago')
    expect(formatRelativeTime(now - 3 * 3_600_000, 'en', now)).toBe('3 hr. ago')
  })

  it('toIsoDate returns the UTC calendar date', () => {
    expect(toIsoDate(Date.UTC(2024, 11, 31, 23, 59))).toBe('2024-12-31')
    expect(toIsoDate(new Date('2025-01-01T00:00:00Z'))).toBe('2025-01-01')
  })
})

describe('formatBasisPoints (#1171)', () => {
  it('converts basis points to a two-decimal percentage', () => {
    expect(formatBasisPoints(750)).toBe('7.50 %')
    expect(formatBasisPoints(1)).toBe('0.01 %')
    expect(formatBasisPoints(1234)).toBe('12.34 %')
    expect(formatBasisPoints(0)).toBe('0.00 %')
  })

  it('returns null for a missing or non-finite value', () => {
    expect(formatBasisPoints(undefined)).toBeNull()
    expect(formatBasisPoints(null)).toBeNull()
    expect(formatBasisPoints(Number.NaN)).toBeNull()
    expect(formatBasisPoints(Number.POSITIVE_INFINITY)).toBeNull()
  })
})
