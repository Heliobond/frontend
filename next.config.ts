import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import {
  buildApiCsp,
  cspHeaderName,
  resolveCspMode,
  STATIC_SECURITY_HEADERS,
} from './src/lib/securityHeaders'

if (
  process.env.NODE_ENV === 'production' &&
  resolveCspMode() === 'report-only' &&
  !process.env.NEXT_PUBLIC_CSP_REPORT_URI
) {
  console.warn(
    'CSP_MODE=report-only is enabled without NEXT_PUBLIC_CSP_REPORT_URI; CSP violations will not be collected.',
  )
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Opt-in: ship browser source maps so errors in the telemetry sink can be
  // symbolicated (#609). Off by default because it publishes the source.
  productionBrowserSourceMaps: process.env.SOURCE_MAPS === 'true',
  async headers() {
    // Document routes receive a per-request nonce'd CSP in src/proxy.ts (#601, #1199).
    // API routes are excluded from src/proxy.ts and receive a strict static CSP here
    // so every route has a single, non-conflicting Content-Security-Policy header.
    const apiCspHeader = {
      key: cspHeaderName(resolveCspMode()),
      value: buildApiCsp(),
    }
    return [
      { source: '/:path*', headers: STATIC_SECURITY_HEADERS },
      { source: '/api/:path*', headers: [apiCspHeader] },
    ]
  },
  webpack(config) {
    const splitChunks = config.optimization.splitChunks || {}
    config.optimization.splitChunks = {
      ...splitChunks,
      cacheGroups: {
        ...(splitChunks.cacheGroups || {}),
        three: {
          test: /[\\/]node_modules[\\/](?:three|@react-three\/fiber)(?:[\\/]|$)/,
          name: 'three',
          chunks: 'async',
          priority: 40,
          enforce: true,
        },
      },
    }
    return config
  },
}

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

export default withNextIntl(nextConfig)
