'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { readWatchlist, writeWatchlist, WATCHLIST_STORAGE_KEY } from '../lib/watchlist'
import { useRemoteSync } from '../session/useRemoteSync'

interface WatchlistContextValue {
  /** Saved bond ids, most-recently-added last. */
  ids: number[]
  /** How many bonds are on the watchlist. */
  count: number
  has: (id: number) => boolean
  add: (id: number) => void
  remove: (id: number) => void
  /** Add the bond if absent, remove it if present. Returns the new saved state. */
  toggle: (id: number) => boolean
  clear: () => void
}

const WatchlistContext = createContext<WatchlistContextValue | null>(null)

/**
 * Reads watchlist state and actions from the nearest `WatchlistProvider`.
 *
 * @returns The current watchlist and actions to add, remove, or clear items.
 * @throws If called outside a `WatchlistProvider`.
 */
export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext)
  if (!ctx) throw new Error('useWatchlist must be used within <WatchlistProvider>')
  return ctx
}

/**
 * Holds the bond watchlist (issue #407) and mirrors it to localStorage. Starts
 * empty on the server and first client render to avoid a hydration mismatch,
 * then hydrates from storage on mount. Reacts to `storage` events so a change
 * in one tab shows up in the others.
 */
export function WatchlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<number[]>([])
  const idsRef = useRef<number[]>(ids)

  useEffect(() => {
    idsRef.current = ids
  }, [ids])

  useEffect(() => {
    const initial = readWatchlist()
    if (initial.length > 0) {
      idsRef.current = initial
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIds(initial)
    }

    const syncOtherTabs = (event: StorageEvent) => {
      if (event.key !== null && event.key !== WATCHLIST_STORAGE_KEY) return
      const next = readWatchlist()
      idsRef.current = next
      setIds(next)
    }
    window.addEventListener('storage', syncOtherTabs)
    return () => window.removeEventListener('storage', syncOtherTabs)
  }, [])

  const commit = useCallback((next: number[]) => {
    idsRef.current = next
    setIds(next)
    writeWatchlist(next)
  }, [])

  // Sync across devices once the wallet session is signed in (#603).
  useRemoteSync<number[]>({
    resource: 'watchlist',
    value: ids,
    apply: commit,
    merge: (local, remote) => [...new Set([...(Array.isArray(remote) ? remote : []), ...local])],
  })

  const has = useCallback((id: number) => idsRef.current.includes(id), [])

  const add = useCallback(
    (id: number) => {
      const current = idsRef.current
      if (current.includes(id)) return
      commit([...current, id])
    },
    [commit],
  )

  const remove = useCallback(
    (id: number) => {
      const current = idsRef.current
      if (!current.includes(id)) return
      commit(current.filter((x: number) => x !== id))
    },
    [commit],
  )

  const toggle = useCallback(
    (id: number) => {
      const current = idsRef.current
      if (current.includes(id)) {
        commit(current.filter((x: number) => x !== id))
        return false
      }
      commit([...current, id])
      return true
    },
    [commit],
  )

  const clear = useCallback(() => commit([]), [commit])

  const value = useMemo<WatchlistContextValue>(
    () => ({
      ids,
      count: ids.length,
      has,
      add,
      remove,
      toggle,
      clear,
    }),
    [ids, has, add, remove, toggle, clear],
  )

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>
}
