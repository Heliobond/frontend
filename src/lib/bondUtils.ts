/*
 * Bond utilities -- addresses multiple bond-related issues:
 *  - #364 filter persistence via URL + localStorage
 *  - #363 case-insensitive search
 *  - #359 stable sort with tie-breaker
 *  - #361 bond comparison view data helper
 *  - #367 projected return from an investment amount + annual yield
 *  - #portfolio-risk show portfolio risk score based on bond ratings mix
 *  - #historical-pricing display historical pricing for bonds to show trends
 */

export interface Bond {
  id: string | number
  name: string
  yield: number
  term: number
  rating: string
}

const YIELD_FILTER_KEY = 'bond_yield_filter'
const YIELD_DEFAULT: [number, number] = [0, 15]

export type SortDirection = 'asc' | 'desc'

const SORT_ORDER_KEY = 'bond_sort_order'
const SORT_DEFAULT: SortDirection = 'asc'

export function isValidYieldRange(min: number, max: number): boolean {
  return Number.isFinite(min) && Number.isFinite(max) && min >= 0 && min <= max
}

export function getPersistedYieldRange(): [number, number] {
  if (typeof window === 'undefined') return YIELD_DEFAULT

  try {
    const url = new URL(window.location.href)
    const fromUrl =
      url.searchParams.get('yieldRange') ||
      url.searchParams.get('yield') ||
      url.searchParams.get('range')
    if (fromUrl) {
      const parts = fromUrl.split('-')
      if (parts.length === 2) {
        const min = Number(parts[0])
        const max = Number(parts[1])
        if (isValidYieldRange(min, max)) return [min, max]
      }
    }
    const minParam = url.searchParams.get('minYield')
    const maxParam = url.searchParams.get('maxYield')
    if (minParam !== null && maxParam !== null) {
      const min = Number(minParam)
      const max = Number(maxParam)
      if (isValidYieldRange(min, max)) return [min, max]
    }
  } catch {}

  try {
    const stored = localStorage.getItem(YIELD_FILTER_KEY)
    if (stored) {
      const parsed = JSON.parse(stored)
      if (Array.isArray(parsed) && parsed.length === 2) {
        const [min, max] = parsed.map(Number)
        if (isValidYieldRange(min, max)) return [min, max]
      }
    }
  } catch {}

  return YIELD_DEFAULT
}

export function persistYieldRange(range: [number, number]): void {
  if (typeof window === 'undefined') return
  if (!isValidYieldRange(range[0], range[1])) return
  try {
    localStorage.setItem(YIELD_FILTER_KEY, JSON.stringify(range))
  } catch {}
  try {
    const url = new URL(window.location.href)
    url.searchParams.set('yieldRange', `${range[0]}-${range[1]}`)
    window.history.replaceState(window.history.state, '', url.toString())
  } catch {}
}

interface BrowserStoreHooks {
  /** Re-reads the persisted value into the store's snapshot. */
  refresh: () => void
  /** Attaches the shared storage / navigation / visibility listeners. */
  attach: () => void
  /** Removes the listeners `attach` added. */
  detach: () => void
}

/**
 * Registers `listener` on a store whose browser listeners are shared by every
 * consumer. The shared listeners are attached when the first consumer
 * subscribes and removed only when the last one unsubscribes (#1040), so an
 * unmounting consumer cannot cut off the others from external updates.
 *
 * The snapshot is refreshed on the first subscription so a later mount, after
 * every consumer has gone, reads current state. Each subscription is wrapped
 * so the same function can subscribe twice, and a repeated unsubscribe is a
 * no-op.
 */
function subscribeToBrowserStore(
  listeners: Set<() => void>,
  hooks: BrowserStoreHooks,
  listener: () => void,
): () => void {
  const entry = () => listener()
  if (listeners.size === 0) {
    hooks.refresh()
    hooks.attach()
  }
  listeners.add(entry)
  return () => {
    if (!listeners.delete(entry)) return
    if (listeners.size === 0) hooks.detach()
  }
}

let yieldRangeSnapshot: [number, number] = YIELD_DEFAULT
const yieldRangeListeners = new Set<() => void>()

/**
 * Subscribes to the saved yield range, including changes made in another tab
 * and changes to the `?yieldRange` query parameter.
 *
 * Exposed as an external store so `useBondFilters` can read it through
 * `useSyncExternalStore` instead of copying storage into state from an effect
 * (#598). The snapshot is cached and only recomputed on write or on a relevant
 * external change, which keeps it referentially stable between renders.
 */
export function subscribeYieldRange(listener: () => void): () => void {
  return subscribeToBrowserStore(yieldRangeListeners, yieldRangeHooks, listener)
}

const yieldRangeHooks: BrowserStoreHooks = {
  refresh: () => {
    yieldRangeSnapshot = getPersistedYieldRange()
  },
  attach: () => {
    if (typeof window === 'undefined') return
    window.addEventListener('storage', onYieldRangeStorage)
    window.addEventListener('popstate', republishYieldRange)
    window.addEventListener('pageshow', republishYieldRange)
    document.addEventListener('visibilitychange', onYieldRangeVisible)
  },
  detach: () => {
    if (typeof window === 'undefined') return
    window.removeEventListener('storage', onYieldRangeStorage)
    window.removeEventListener('popstate', republishYieldRange)
    window.removeEventListener('pageshow', republishYieldRange)
    document.removeEventListener('visibilitychange', onYieldRangeVisible)
  },
}

function republishYieldRange(): void {
  yieldRangeSnapshot = getPersistedYieldRange()
  yieldRangeListeners.forEach((listener) => listener())
}

function onYieldRangeStorage(event: StorageEvent): void {
  if (event.key && event.key !== YIELD_FILTER_KEY) return
  republishYieldRange()
}

/** Another tab may have written the range while this one was in the background. */
function onYieldRangeVisible(): void {
  if (document.visibilityState === 'visible') republishYieldRange()
}

export function getYieldRange(): [number, number] {
  return yieldRangeSnapshot
}

/** The default on the server, so the first client render matches the server HTML. */
export function getServerYieldRange(): [number, number] {
  return YIELD_DEFAULT
}

/**
 * Saves a new range and notifies subscribers. An invalid range (negative,
 * reversed or non-finite) is rejected at this boundary, before the in-memory
 * snapshot or storage change, so subscribers can never see a range that a
 * reload would not restore (#1041).
 */
export function setYieldRange(range: [number, number]): void {
  if (!Array.isArray(range) || range.length !== 2 || !isValidYieldRange(range[0], range[1])) return
  yieldRangeSnapshot = range
  persistYieldRange(range)
  yieldRangeListeners.forEach((listener) => listener())
}

export function getPersistedSortOrder(): SortDirection {
  if (typeof window === 'undefined') return SORT_DEFAULT
  // The URL is the authoritative, shareable source. Read it before touching
  // localStorage so a storage failure cannot hide a value already in the URL.
  try {
    const url = new URL(window.location.href)
    const fromUrl =
      url.searchParams.get('sortOrder') ||
      url.searchParams.get('sortDir') ||
      url.searchParams.get('sort') ||
      url.searchParams.get('direction')
    if (fromUrl === 'asc' || fromUrl === 'desc') return fromUrl
  } catch {}
  try {
    const stored = localStorage.getItem(SORT_ORDER_KEY)
    if (stored === 'asc' || stored === 'desc') return stored
  } catch {}
  return SORT_DEFAULT
}

export function persistSortOrder(direction: SortDirection): void {
  if (typeof window === 'undefined') return
  // Storage and URL persistence are independent: a blocked/full localStorage
  // must not stop the URL from being updated (and vice versa). `set` on the
  // existing URL's search params preserves every unrelated query parameter.
  try {
    localStorage.setItem(SORT_ORDER_KEY, direction)
  } catch {}
  try {
    const url = new URL(window.location.href)
    url.searchParams.set('sortOrder', direction)
    window.history.replaceState(window.history.state, '', url.toString())
  } catch {}
}

export const getPersistedSortDirection = getPersistedSortOrder
export const persistSortDirection = persistSortOrder

let sortOrderSnapshot: SortDirection = SORT_DEFAULT
const sortOrderListeners = new Set<() => void>()

/**
 * Subscribes to the saved bond sort order, including changes made in another tab
 * and changes to the `?sortOrder` query parameter. Same external-store shape as
 * the yield range so `useBondFilters` never copies storage into state (#598).
 */
export function subscribeSortOrder(listener: () => void): () => void {
  return subscribeToBrowserStore(sortOrderListeners, sortOrderHooks, listener)
}

const sortOrderHooks: BrowserStoreHooks = {
  refresh: () => {
    sortOrderSnapshot = getPersistedSortOrder()
  },
  attach: () => {
    if (typeof window === 'undefined') return
    window.addEventListener('storage', onSortOrderStorage)
    window.addEventListener('popstate', republishSortOrder)
    window.addEventListener('pageshow', republishSortOrder)
    document.addEventListener('visibilitychange', onSortOrderVisible)
  },
  detach: () => {
    if (typeof window === 'undefined') return
    window.removeEventListener('storage', onSortOrderStorage)
    window.removeEventListener('popstate', republishSortOrder)
    window.removeEventListener('pageshow', republishSortOrder)
    document.removeEventListener('visibilitychange', onSortOrderVisible)
  },
}

function republishSortOrder(): void {
  sortOrderSnapshot = getPersistedSortOrder()
  sortOrderListeners.forEach((listener) => listener())
}

function onSortOrderStorage(event: StorageEvent): void {
  if (event.key && event.key !== SORT_ORDER_KEY) return
  republishSortOrder()
}

function onSortOrderVisible(): void {
  if (document.visibilityState === 'visible') republishSortOrder()
}

export function getSortOrder(): SortDirection {
  return sortOrderSnapshot
}

/** The default on the server, so the first client render matches the server HTML. */
export function getServerSortOrder(): SortDirection {
  return SORT_DEFAULT
}

/** Saves a new sort order and notifies subscribers. */
export function setSortOrder(direction: SortDirection): void {
  sortOrderSnapshot = direction
  persistSortOrder(direction)
  sortOrderListeners.forEach((listener) => listener())
}

export function filterBondsByYield(bonds: Bond[], range: [number, number]): Bond[] {
  const [min, max] = range
  return bonds.filter((b) => b.yield >= min && b.yield <= max)
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

// #363, #1146 -- case- and accent-insensitive search across name and optional location
export function searchBondsByName<T extends { name: string; location?: string }>(
  items: T[],
  query: string,
): T[] {
  const q = normalizeSearchText(query.trim())
  if (!q) return items
  return items.filter(
    (item) =>
      normalizeSearchText(item.name).includes(q) ||
      (typeof item.location === 'string' && normalizeSearchText(item.location).includes(q)),
  )
}

// #359 -- stable sort with tie-breaker (name, then id)
export function sortBondsByYield(bonds: Bond[], direction: 'asc' | 'desc' = 'asc'): Bond[] {
  const dir = direction === 'asc' ? 1 : -1
  return [...bonds].sort((a, b) => {
    if (a.yield !== b.yield) return (a.yield - b.yield) * dir
    const nameCmp = a.name.localeCompare(b.name)
    if (nameCmp !== 0) return nameCmp
    return String(a.id).localeCompare(String(b.id))
  })
}

// #367 -- projected return on an investment amount at a given annual yield (%),
// simple (non-compounding) interest over the given number of years.
export function projectedReturn(amount: number, annualYieldPct: number, years = 1): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0
  return amount * (annualYieldPct / 100) * years
}
