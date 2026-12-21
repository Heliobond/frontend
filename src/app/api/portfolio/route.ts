import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

const TIMEOUT_MS = 8000

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

function decodeSegment(value: string): string | null {
  if (!value) return null
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  try {
    return Buffer.from(padded, 'base64').toString('utf8')
  } catch {
    return null
  }
}

function verifyJwt(token: string, secret: string): { address: string | null } | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null

  const headerJson = decodeSegment(parts[0])
  const payloadJson = decodeSegment(parts[1])
  if (!headerJson || !payloadJson) return null

  try {
    const header = JSON.parse(headerJson) as { alg?: unknown }
    if (header.alg !== 'HS256') return null

    const payload = JSON.parse(payloadJson) as {
      address?: unknown
      sub?: unknown
      exp?: unknown
    }
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) return null

    const expected = createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest()
    const actual = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64')
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null

    const address =
      typeof payload.address === 'string'
        ? payload.address
        : typeof payload.sub === 'string'
          ? payload.sub
          : null
    return { address }
  } catch {
    return null
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  const apiUrl = (process.env.HELIOBOND_API_URL ?? process.env.NEXT_PUBLIC_API_URL)?.replace(
    /\/+$/,
    '',
  )
  const secret = process.env.HELIOBOND_AUTH_JWT_SECRET ?? process.env.HELIOBOND_JWT_SECRET
  if (!apiUrl) return jsonError('Backend is not configured', 503)
  if (!secret) return jsonError('Portfolio authentication is not configured', 503)

  const authorization = request.headers.get('Authorization')
  const match = authorization?.match(/^Bearer ([^\s]+)$/i)
  if (!match) return jsonError('Authentication required', 401)

  const session = verifyJwt(match[1], secret)
  if (!session) return jsonError('Invalid or expired session', 401)
  if (!session.address) return jsonError('Session address unavailable', 403)

  const address = new URL(request.url).searchParams.get('address')
  if (!address) return jsonError('Address is required', 400)
  if (address !== session.address) return jsonError('Forbidden', 403)

  const encodedAddress = encodeURIComponent(address)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(`${apiUrl}/v1/portfolio/${encodedAddress}`, {
      headers: {
        Accept: 'application/json',
        'X-API-Key': process.env.HELIOBOND_API_KEY ?? '',
      },
      signal: controller.signal,
      cache: 'no-store',
    })
    const body = await response.text()
    return new NextResponse(body, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('Content-Type') ?? 'application/json',
      },
    })
  } catch (error) {
    if (controller.signal.aborted) return jsonError(`Backend timed out after ${TIMEOUT_MS}ms`, 504)
    return jsonError(error instanceof Error ? error.message : 'Backend request failed', 502)
  } finally {
    clearTimeout(timer)
  }
}
