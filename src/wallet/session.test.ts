/**
 * The persisted session store backing `WalletProvider` (#595, #598).
 *
 * It replaces localStorage reads inside effects, so the invariants that matter
 * are: a stable snapshot for `useSyncExternalStore`, notification on every
 * write, and tolerance for storage being unavailable.
 */
import { describe, it, expect, beforeEach, vi } from '@/test/bun'
import {
  ADDRESS_KEY,
  DEMO_WALLET_ID,
  NETWORK_KEY,
  WALLET_KEY,
  clearSession,
  getServerSession,
  getSession,
  readSession,
  saveNetwork,
  saveSession,
  subscribeSession,
} from './session'
import { RECURRING_STORAGE_KEY } from '../lib/recurringInvestments'
import { WATCHLIST_STORAGE_KEY } from '../lib/watchlist'
import { YIELD_ALERTS_STORAGE_KEY } from '../lib/yieldAlerts'
import { PENDING_CLAIMS_STORAGE_KEY } from './pendingClaims'

const ADDRESS = 'GBQHWXVZ2K4M6N8P3R5T7W9YA2C4E6G8J3L5Q7S9U2X4Z6B8D1F3H59XQ'

describe('wallet session store', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('reports an empty session when nothing is stored', () => {
    expect(readSession()).toEqual({ address: '', walletId: null, network: null })
  })

  it('round-trips an address and wallet id', () => {
    saveSession(ADDRESS, 'freighter')
    expect(sessionStorage.getItem(ADDRESS_KEY)).toBe(ADDRESS)
    expect(sessionStorage.getItem(WALLET_KEY)).toBe('freighter')
    expect(localStorage.getItem(ADDRESS_KEY)).toBeNull()
    expect(localStorage.getItem(WALLET_KEY)).toBeNull()
    expect(readSession()).toEqual({ address: ADDRESS, walletId: 'freighter', network: null })
  })

  it('removes previously persisted public keys from localStorage', () => {
    localStorage.setItem(ADDRESS_KEY, ADDRESS)
    localStorage.setItem(WALLET_KEY, 'freighter')
    localStorage.setItem('hb_wallet_pk', ADDRESS)

    expect(readSession()).toEqual({ address: '', walletId: null, network: null })
    expect(localStorage.getItem(ADDRESS_KEY)).toBeNull()
    expect(localStorage.getItem(WALLET_KEY)).toBeNull()
    expect(localStorage.getItem('hb_wallet_pk')).toBeNull()
  })

  it('round-trips the demo wallet id', () => {
    saveSession(ADDRESS, DEMO_WALLET_ID)
    expect(readSession().walletId).toBe(DEMO_WALLET_ID)
  })

  it('clears both address and wallet on disconnect', () => {
    saveSession(ADDRESS, 'freighter')
    clearSession()
    expect(sessionStorage.getItem(ADDRESS_KEY)).toBeNull()
    expect(sessionStorage.getItem(WALLET_KEY)).toBeNull()
    expect(readSession().address).toBe('')
  })

  it('keeps the network across a disconnect', () => {
    saveNetwork('TESTNET')
    clearSession()
    expect(readSession().network).toBe('TESTNET')
  })

  it('clears wallet data while preserving user preferences', () => {
    const walletDataKeys = [
      PENDING_CLAIMS_STORAGE_KEY,
      RECURRING_STORAGE_KEY,
      YIELD_ALERTS_STORAGE_KEY,
      WATCHLIST_STORAGE_KEY,
    ]
    for (const key of walletDataKeys) localStorage.setItem(key, 'wallet data')
    localStorage.setItem('hb-theme', 'dark')
    localStorage.setItem('hb-telemetry-consent', 'granted')

    clearSession()

    for (const key of walletDataKeys) expect(localStorage.getItem(key)).toBeNull()
    expect(localStorage.getItem('hb-theme')).toBe('dark')
    expect(localStorage.getItem('hb-telemetry-consent')).toBe('granted')
  })

  it.each(['PUBLIC', 'TESTNET'] as const)('accepts the %s network', (network) => {
    saveNetwork(network)
    expect(localStorage.getItem(NETWORK_KEY)).toBe(network)
  })

  it('ignores a corrupted network value', () => {
    localStorage.setItem(NETWORK_KEY, 'mainnet')
    expect(readSession().network).toBeNull()
  })

  it('notifies subscribers when a session is saved', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeSession(listener)
    saveSession(ADDRESS, 'freighter')
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    saveSession(ADDRESS, 'other')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('notifies subscribers when a session is cleared', () => {
    saveSession(ADDRESS, 'freighter')
    const listener = vi.fn()
    const unsubscribe = subscribeSession(listener)
    clearSession()
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('keeps the snapshot referentially stable between writes', () => {
    const unsubscribe = subscribeSession(() => {})
    const first = getSession()
    expect(getSession()).toBe(first)
    unsubscribe()
  })

  it('returns a fresh snapshot after a write', () => {
    const unsubscribe = subscribeSession(() => {})
    const before = getSession()
    saveSession(ADDRESS, 'freighter')
    expect(getSession()).not.toBe(before)
    unsubscribe()
  })

  it('refreshes the cached network before notifying about a cross-tab write', () => {
    const listener = vi.fn(() => getSession().network)
    const unsubscribe = subscribeSession(listener)
    try {
      localStorage.setItem(NETWORK_KEY, 'TESTNET')
      window.dispatchEvent(new StorageEvent('storage', { key: 'hb-theme' }))
      expect(listener).not.toHaveBeenCalled()
      window.dispatchEvent(new StorageEvent('storage', { key: NETWORK_KEY, newValue: 'TESTNET' }))
      expect(listener).toHaveReturnedWith('TESTNET')
    } finally {
      unsubscribe()
    }
  })

  it('has no session on the server, so hydration matches', () => {
    expect(getServerSession()).toEqual({ address: '', walletId: null, network: null })
  })

  it('stops when a tab is torn down', () => {
    const unsubscribe = subscribeSession(() => {})
    unsubscribe()
    expect(sessionStorage.getItem(ADDRESS_KEY)).toBeNull()
  })

  it('survives storage that throws on write', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => saveSession(ADDRESS, 'freighter')).not.toThrow()
    setItem.mockRestore()
    clearSession()
  })

  it('survives storage that throws on read', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(readSession()).toEqual({ address: '', walletId: null, network: null })
    getItem.mockRestore()
  })
})

describe('in-memory fallback when storage throws', () => {
  it('keeps the complete demo session when only the address can be written', () => {
    const write = Storage.prototype.setItem
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (key === WALLET_KEY) throw new Error('blocked')
      return write.call(this, key, value)
    })
    try {
      saveSession(ADDRESS, DEMO_WALLET_ID)
      expect(sessionStorage.getItem(ADDRESS_KEY)).toBeNull()
      expect(sessionStorage.getItem(WALLET_KEY)).toBeNull()
      expect(getSession()).toMatchObject({ address: ADDRESS, walletId: DEMO_WALLET_ID })
    } finally {
      setItem.mockRestore()
      clearSession()
    }
  })

  it('does not restore a stale persistent session when demo save and clear fail', () => {
    saveSession(ADDRESS, 'freighter')
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    try {
      saveSession('GDEMO', DEMO_WALLET_ID)
      expect(getSession()).toMatchObject({ address: 'GDEMO', walletId: DEMO_WALLET_ID })
      clearSession()
      expect(sessionStorage.getItem(ADDRESS_KEY)).toBe(ADDRESS)
      expect(getSession()).toMatchObject({ address: '', walletId: null })
    } finally {
      setItem.mockRestore()
      removeItem.mockRestore()
      clearSession()
    }
  })

  it('keeps the demo session for this visit and clears it on disconnect', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    try {
      saveSession('GDEMO', DEMO_WALLET_ID)
      expect(getSession().address).toBe('GDEMO')
      expect(getSession().walletId).toBe(DEMO_WALLET_ID)
    } finally {
      spy.mockRestore()
    }
    clearSession()
    expect(readSession().address).toBe('')
  })
})
