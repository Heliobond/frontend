import { describe, it, expect } from '@/test/bun'
import { withTimeout } from './timeout'

describe('withTimeout (#1295)', () => {
  it('resolves with the wrapped value when it settles in time', async () => {
    await expect(withTimeout(Promise.resolve(42), 50, 'too slow')).resolves.toBe(42)
  })

  it('passes through the wrapped rejection', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 50, 'too slow')).rejects.toThrow(
      'boom',
    )
  })

  it('rejects with the given message when the promise hangs', async () => {
    const hanging = new Promise<never>(() => {})
    await expect(withTimeout(hanging, 10, 'too slow')).rejects.toThrow('too slow')
  })
})
