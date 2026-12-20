import { afterEach, beforeEach, describe, expect, it, vi } from '@/test/bun'
import { createHmac } from 'node:crypto'

const BACKEND = 'https://backend.example.test'
const SECRET = 'portfolio-jwt-secret'
const ADDRESS = 'GABC'

function jwt(address = ADDRESS): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const header = encode({ alg: 'HS256', typ: 'JWT' })
  const payload = encode({ address, exp: Math.floor(Date.now() / 1000) + 3600 })
  const signature = createHmac('sha256', SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url')
  return `${header}.${payload}.${signature}`
}

async function invoke(address: string, token = jwt(address)) {
  vi.resetModules()
  vi.stubEnv('HELIOBOND_API_URL', BACKEND)
  vi.stubEnv('HELIOBOND_AUTH_JWT_SECRET', SECRET)
  vi.stubEnv('HELIOBOND_API_KEY', 'server-api-key')
  const route = await import('./route')
  return route.GET(
    new Request(`http://localhost:3000/api/portfolio?address=${encodeURIComponent(address)}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  )
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('/api/portfolio', () => {
  it('returns 403 when the query address differs from the JWT address', async () => {
    const response = await invoke('GOTHER', jwt(ADDRESS))

    expect(response.status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects an invalid JWT signature', async () => {
    vi.resetModules()
    vi.stubEnv('HELIOBOND_API_URL', BACKEND)
    vi.stubEnv('HELIOBOND_AUTH_JWT_SECRET', SECRET)
    const route = await import('./route')
    const response = await route.GET(
      new Request(`http://localhost:3000/api/portfolio?address=${ADDRESS}`, {
        headers: { Authorization: 'Bearer invalid.jwt.token' },
      }),
    )
    expect(response.status).toBe(401)
  })

  it('forwards the authenticated address to the backend', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ address: ADDRESS, events: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const route = await invoke(ADDRESS)
    const response = await route

    expect(response.status).toBe(200)
    expect(fetch).toHaveBeenCalledWith(
      `${BACKEND}/v1/portfolio/${ADDRESS}`,
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-API-Key': 'server-api-key' }),
      }),
    )
  })
})
