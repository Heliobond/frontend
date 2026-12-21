/*
 * Rounds a number to a fixed number of decimals using decimal (not binary
 * floating-point) precision, so 1.005 rounds to 1.01 rather than the 1.00 that
 * `Math.round(1.005 * 100) / 100` or `(1.005).toFixed(2)` produce because
 * 1.005 has no exact binary representation (#369).
 */
export function roundToDecimals(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals)
  return Math.round((value + Number.EPSILON) * factor) / factor
}

/** Rounds to whole cents — the shared precision for on-screen USDC pmounts (#369). */
export function roundToCents(value: number): number {
  return roundToDecimals(value, 2)
}

/**
 * Formats a number to a fixed number of decimals, rounding once with
 * {@link roundToDecimals} first so every caller displays the same rounded
 * value instead of re-rounding raw floating-point results independently (#369).
 * Pass `appLocale` to use locale-aware decimal and grouping separators (#1184).
 */
export function formatDecimal(value: number, decimals: number, appLocale?: string): string {
  const rounded = roundToDecimals(value, decimals)
  if (appLocale) {
    return new Intl.NumberFormat(getLocaleCode(appLocale), {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(rounded)
  }
  return rounded.toFixed(decimals)
}

/** Decimal places shown for bond prices (% of par), on the detail screen and its chart alike. */
export const PRICE_DECIMALS = 2

/** Basis points in one percentage point (100 bps = 1 %). */
export const BASIS_POINTS_PER_PERCENT = 100

/**
 * Formats a rate stored on-chain in basis points as a percentage with two
 * decimals, e.g. `750` → `"7.50 %"` (#1171). Returns `null` for a missing or
 * non-finite value so callers can hide the figure rather than show `NaN %`.
 */
export function formatBasisPoints(bps: number | null | undefined): string | null {
  if (typeof bps !== 'number' || !Number.isFinite(bps)) return null
  return `${formatDecimal(bps / BASIS_POINTS_PER_PERCENT, 2)} %`
}

/** Signed change between two observations at the shared price precision, e.g. `+0.25` or `−0.25`. */
export function formatSignedChange(first: number, last: number, decimals = PRICE_DECIMALS): string {
  const diff = last - first
  return `${diff >= 0 ? '+' : '−'}${formatDecimal(Math.abs(diff), decimals)}`
}

/**
 * Formats the vault share price with the shared precision used everywhere
 * the figure appears (deposit preview, admin stat cell, data source) so the
 * same value reads identically across screens (#394).
 */
export function formatSharePrice(value: number): string {
  return formatDecimal(value, 4)
}

/**
 * Maps application locales to their corresponding JavaScript locale codes
 * for proper number and currency formatting (#462).
 */
export function getLocaleCode(appLocale?: string): string {
  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    es: 'es-ES',
    ar: 'ar-SA',
    pt: 'pt-BR',
  }
  return localeMap[appLocale ?? 'en'] ?? 'en-US'
}

/**
 * Maps application locales to their default currency codes for proper
 * symbol formatting in Intl.NumberFormat (#462).
 */
export function getCurrencyCode(_appLocale?: string): string {
  // The app displays USD prices regardless of locale,
  // but uses locale-appropriate number formatting and symbols
  void _appLocale
  return 'USD'
}

/**
 * Formats a number as a localized currency/money string using the app's
 * locale configuration. Uses Intl.NumberFormat for proper currency symbol
 * placement according to locale conventions (#462).
 */
export function formatMoney(
  amount: number,
  options?: {
    includeSymbol?: boolean
    symbol?: string
    locale?: string
    appLocale?: string // The app's current locale (en, fr, es, ar, pt)
    fractionDigits?: number
  },
): string {
  const localeCode = getLocaleCode(options?.appLocale)
  const digits = options?.fractionDigits ?? 0

  // If using Intl.NumberFormat with currency
  if (options?.includeSymbol && !options?.symbol) {
    try {
      const formatted = new Intl.NumberFormat(localeCode, {
        style: 'currency',
        currency: getCurrencyCode(options?.appLocale),
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(amount)
      return formatted
    } catch {
      // Fallback if Intl.NumberFormat fails
      const formatted = amount.toLocaleString(localeCode, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
      return `$${formatted}`
    }
  }

  // For backward compatibility with existing code that passes explicit symbol
  const formatted = amount.toLocaleString(options?.locale ?? localeCode, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  if (options?.includeSymbol) {
    const symbol = options?.symbol ?? '$'
    return `${symbol}${formatted}`
  }
  return formatted
}

/**
 * Formats a plain number with locale-aware grouping and decimal separators
 * via Intl.NumberFormat (#903). Pass the active app locale so the output
 * matches the user's chosen language rather than the browser default.
 */
export function formatNumber(
  value: number,
  options?: {
    appLocale?: string
    minimumFractionDigits?: number
    maximumFractionDigits?: number
  },
): string {
  return new Intl.NumberFormat(getLocaleCode(options?.appLocale), {
    minimumFractionDigits: options?.minimumFractionDigits,
    maximumFractionDigits: options?.maximumFractionDigits,
  }).format(value)
}

/** Locale used by the date helpers when no active locale is supplied. */
export const FALLBACK_LOCALE = 'en-US'

type DateInput = Date | number | string

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value)
}

/**
 * Formats a date using the active app locale (e.g. `31.12.2024` for `de-DE`
 * instead of the runtime default). Pass the locale from next-intl's
 * `useLocale()`; falls back to {@link FALLBACK_LOCALE} when none is given (#461).
 */
export function formatDate(value: DateInput, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? FALLBACK_LOCALE, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(toDate(value))
}

/** Formats a wall-clock time using the active app locale (#461). */
export function formatTime(value: DateInput, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? FALLBACK_LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(toDate(value))
}

/** Formats a date and time together using the active app locale (#461). */
export function formatDateTime(value: DateInput, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? FALLBACK_LOCALE, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(toDate(value))
}

/**
 * Formats a timestamp into a compact relative age string using locale-aware
 * Intl.RelativeTimeFormat (#1183). Accepts timestamps in milliseconds (or seconds if
 * < 1e10). Returns empty string if invalid.
 * Formats a month and year, e.g. `Dec 2024` for `en-US` (#1294). Defaults to
 * UTC so an observation stamped at midnight UTC lands in the same month for
 * every viewer.
 */
export function formatMonthYear(value: DateInput, locale?: string, timeZone = 'UTC'): string {
  return new Intl.DateTimeFormat(locale ?? FALLBACK_LOCALE, {
    year: 'numeric',
    month: 'short',
    timeZone,
  }).format(toDate(value))
}

/**
 * Formats a long-form date with a 24-hour time, e.g. `August 29, 2026 at 00:10`
 * for `en` (#1294). Pass `timeZone` to pin the output to one zone (the
 * password-reset email uses `UTC`); omitted, the runtime zone is used.
 */
export function formatLongDateTime(value: DateInput, locale?: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale ?? FALLBACK_LOCALE, {
    ...(timeZone ? { timeZone } : {}),
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(toDate(value))
}

/**
 * Formats the time elapsed since `timestamp` (ms) as localized relative text,
 * e.g. `5 min. ago` for `en` (#1294). Uses seconds below a minute (never 0),
 * minutes below an hour, and hours after that.
 */
export function formatRelativeTime(
  timestamp: number,
  locale?: string,
  now: number = Date.now(),
): string {
  const seconds = Math.floor((now - timestamp) / 1000)
  const formatter = new Intl.RelativeTimeFormat(locale ?? FALLBACK_LOCALE, {
    numeric: 'always',
    style: 'short',
  })
  if (seconds < 60) return formatter.format(-Math.max(1, seconds), 'second')
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return formatter.format(-minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  return formatter.format(-hours, 'hour')
}

/** Calendar date in UTC as an ISO `YYYY-MM-DD` string, e.g. for chart keys (#1294). */
export function toIsoDate(value: DateInput): string {
  return toDate(value).toISOString().slice(0, 10)
}

/**
 * Formats a timestamp into a compact relative age string (e.g. "1m", "2h", "5d", "3mo", "1y").
 * Accepts timestamps in milliseconds (or seconds if < 1e10). Returns empty string if invalid.
 */
export function formatRelativeAge(
  timestamp?: number | null,
  now: number = Date.now(),
  locale?: string,
): string {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
    return ''
  }
  const ms = timestamp < 10_000_000_000 ? timestamp * 1000 : timestamp
  const diffMs = Math.max(0, now - ms)
  const seconds = Math.floor(diffMs / 1000)
  const rtf = new Intl.RelativeTimeFormat(locale ?? FALLBACK_LOCALE, { numeric: 'always', style: 'short' })
  if (seconds < 60) return rtf.format(-Math.max(1, seconds), 'second')
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return rtf.format(-minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return rtf.format(-hours, 'hour')
  const days = Math.floor(hours / 24)
  if (days < 30) return rtf.format(-days, 'day')
  const months = Math.floor(days / 30)
  if (months < 12) return rtf.format(-months, 'month')
  const years = Math.floor(days / 365)
  return rtf.format(-years, 'year')
}

const ARABIC_INDIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
}

function normalizeLocalizedDigits(val: string): string {
  return val.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_DIGITS[ch] ?? ch).replace(/٫/g, '.')
}

/**
 * Returns true when an amount input contains ambiguous or unsupported decimal
 * separators and must not be silently reinterpreted.
 */
export function isAmbiguousAmountInput(val: string): boolean {
  const normalized = normalizeLocalizedDigits(val).replace(/[\s\u00A0\u202F]/g, '')
  const separators = normalized.match(/[.,]/g) ?? []
  if (separators.length <= 1) return false
  return new Set(separators).size > 1 || separators.length > 1
}

/**
 * Sanitizes input strings by removing unsupported characters while preserving
 * the numeric meaning of localized decimal input (comma or Arabic decimal
 * separator) and Arabic-Indic digits.
 */
export function sanitizeAmount(val: string): string {
  const normalized = normalizeLocalizedDigits(val)
    .replace(/[\s\u00A0\u202F]/g, '')
    .replace(/[^0-9.,]/g, '')

  const hasDot = normalized.includes('.')
  const hasComma = normalized.includes(',')

  if (hasDot && hasComma) {
    // Ambiguous mixed separators: preserve characters, do not reinterpret.
    return normalized
  }

  if (hasComma) {
    const parts = normalized.split(',')
    if (parts.length > 2) {
      // Ambiguous repeated separator: preserve characters, do not reinterpret.
      return normalized
    }
    const whole = parts[0].replace(/^0+(?=\d)/, '')
    return parts.length === 2 ? `${whole}.${parts[1]}` : whole
  }

  const parts = normalized.split('.')
  if (parts.length > 2) {
    // Ambiguous repeated separator: preserve characters, do not reinterpret.
    return normalized
  }
  const whole = parts[0].replace(/^0+(?=\d)/, '')
  return parts.length === 2 ? `${whole}.${parts[1]}` : whole
}

/**
 * Parses an investment amount string into a rounded numeric float (2 decimal places).
 * Consolidates parsing logic across forms (#417).
 */
export function parseAmount(value: string): number {
  if (isAmbiguousAmountInput(value)) return 0
  const cleaned = sanitizeAmount(value)
  if (/[.,]/.test(cleaned) && isAmbiguousAmountInput(cleaned)) return 0
  const num = parseFloat(cleaned)
  return isNaN(num) ? 0 : roundToCents(num)
}

/** Data shape for the landing pool counters. */
export interface PoolData {
  totalAssets: number
  projectsFunded: number
  projectedRate: number
}

/**
 * Formats the landing pool counters from the source data.
 * This drives the live counters from the flat `selectPoolSummary()` selector
 * (the `HB_DATA.pool` branch) rather than hardcoded strings, preventing drift
 * from the data source.
 */
export function formatPoolCounters(pool: PoolData): {
  totalAssets: string
  projectsFunded: string
  projectedRate: string
} {
  return {
    totalAssets: formatMoney(pool.totalAssets, { includeSymbol: true }),
    projectsFunded: String(pool.projectsFunded),
    projectedRate: formatDecimal(pool.projectedRate, 1),
  }
}

/**
 * Shorten `text` to at most `maxLen` characters, ending with an ellipsis when
 * cut. Shared by the card components so truncation behaves the same everywhere
 * (#1213). Counts code points, so an emoji is never split in half.
 */
export function truncateText(text: string, maxLen: number): string {
  if (!text || maxLen <= 0) return ''
  const chars = Array.from(text)
  if (chars.length <= maxLen) return text
  if (maxLen === 1) return '…'
  return (
    chars
      .slice(0, maxLen - 1)
      .join('')
      .trimEnd() + '…'
  )
}

/** Keep the first `lead` and last `tail` characters, e.g. `GABC…WXYZ`. */
export function truncateMiddle(text: string, lead: number, tail: number): string {
  if (!text || text.length <= lead + tail + 1) return text
  return `${text.slice(0, lead)}…${text.slice(-tail)}`
}
