// Security headers and Content-Security-Policy (#601). The app signs financial
// transactions in the browser, so an injected script could swap the XDR before it
// reaches the wallet. `proxy.ts` sets the CSP per request with a nonce; the static
// headers below are applied to every route from next.config.ts.

import { EXPLORER_BASE_URL, HORIZON_URL, SOROBAN_RPC_URL } from '../config/network'

export type CspMode = 'report-only' | 'enforce'

/** Production enforces CSP by default; report-only is an explicit rollout opt-out. */
export function resolveCspMode(
  value = process.env.CSP_MODE,
  nodeEnv = process.env.NODE_ENV,
): CspMode {
  if (value === 'report-only') return 'report-only'
  if (value === 'enforce') return 'enforce'
  return nodeEnv === 'production' ? 'enforce' : 'report-only'
}

export function cspHeaderName(mode: CspMode): string {
  return mode === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only'
}

// WalletConnect relay, verify and explorer endpoints used by wallet-kit sessions.
const WALLETCONNECT_CONNECT = [
  'https://*.walletconnect.com',
  'https://*.walletconnect.org',
  'wss://*.walletconnect.com',
  'wss://*.walletconnect.org',
]
const WALLETCONNECT_FRAMES = [
  'https://verify.walletconnect.com',
  'https://verify.walletconnect.org',
]

/** Reduce a configured URL to its origin; drops unparsable or empty values. */
function originOf(url: string | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

export interface CspOptions {
  nonce: string
  isDev?: boolean
  horizonUrl?: string
  rpcUrl?: string
  apiUrl?: string
  /** Error/telemetry sink (#609). */
  reportUrl?: string
  /** Where the browser posts CSP violation reports. */
  cspReportUri?: string
  authUrl?: string
  wsUrl?: string
}

export function buildCsp(options: CspOptions): string {
  const {
    nonce,
    isDev = false,
    horizonUrl = HORIZON_URL,
    rpcUrl = SOROBAN_RPC_URL,
    apiUrl = process.env.NEXT_PUBLIC_API_URL,
    reportUrl = process.env.NEXT_PUBLIC_ERROR_REPORT_URL,
    cspReportUri = process.env.NEXT_PUBLIC_CSP_REPORT_URI,
    authUrl = process.env.NEXT_PUBLIC_AUTH_URL,
    wsUrl = process.env.NEXT_PUBLIC_WS_URL,
  } = options

  const connect = new Set<string>(["'self'", ...WALLETCONNECT_CONNECT])
  for (const url of [horizonUrl, rpcUrl, apiUrl, reportUrl, authUrl, wsUrl]) {
    const origin = originOf(url)
    if (origin) connect.add(origin)
  }
  if (isDev) {
    connect.add('ws:')
    connect.add('http://localhost:*')
  }

  const directives: Array<[string, string[]]> = [
    ['default-src', ["'self'"]],
    [
      'script-src',
      ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(isDev ? ["'unsafe-eval'"] : [])],
    ],
    // React inline `style=` attributes are used throughout, so styles keep
    // 'unsafe-inline'; scripts are what carries the XSS risk.
    ['style-src', ["'self'", "'unsafe-inline'"]],
    [
      'img-src',
      [
        "'self'",
        'data:',
        'blob:',
        ...[apiUrl, EXPLORER_BASE_URL].flatMap((url) => {
          const origin = originOf(url)
          return origin ? [origin] : []
        }),
      ],
    ],
    ['font-src', ["'self'", 'data:']],
    ['connect-src', [...connect]],
    ['frame-src', WALLETCONNECT_FRAMES],
    ['worker-src', ["'self'", 'blob:']],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
  ]
  if (!isDev) directives.push(['upgrade-insecure-requests', []])
  if (cspReportUri) directives.push(['report-uri', [cspReportUri]])

  return directives.map(([name, values]) => [name, ...values].join(' ')).join('; ')
}

export interface ApiCspOptions {
  /** Where the browser posts CSP violation reports. */
  cspReportUri?: string
}

/**
 * Strict Content-Security-Policy for API routes (#1199). API responses never
 * execute inline scripts, so they get a locked-down policy via next.config.ts
 * without requiring a per-request nonce or conflicting with src/proxy.ts.
 */
export function buildApiCsp(options: ApiCspOptions = {}): string {
  const { cspReportUri = process.env.NEXT_PUBLIC_CSP_REPORT_URI } = options
  const directives: Array<[string, string[]]> = [
    ['default-src', ["'none'"]],
    ['script-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
    ['form-action', ["'none'"]],
  ]
  if (cspReportUri) directives.push(['report-uri', [cspReportUri]])
  return directives.map(([name, values]) => [name, ...values].join(' ')).join('; ')
}

/** Random per-request nonce (base64, Edge/Node compatible). */
export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export interface HeaderEntry {
  key: string
  value: string
}

/** Headers that don't depend on the request. Applied to all routes. */
export const STATIC_SECURITY_HEADERS: HeaderEntry[] = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // frame-ancestors in the CSP is the modern control; this covers older browsers.
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Permissions-Policy',
    value:
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()',
  },
]
