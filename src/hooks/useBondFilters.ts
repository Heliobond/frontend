'use client'
import { useSyncExternalStore } from 'react'
import {
  getServerSortOrder,
  getServerYieldRange,
  getSortOrder,
  getYieldRange,
  setSortOrder as persistSort,
  setYieldRange as persistRange,
  subscribeSortOrder,
  subscribeYieldRange,
} from '@/lib/bondUtils'

/**
 * Reads and updates persisted bond filter preferences via external stores.
 *
 * @returns Current yield/sort filters and setters for updating them.
 */
export function useBondFilters() {
  const yieldRange = useSyncExternalStore(subscribeYieldRange, getYieldRange, getServerYieldRange)
  const sortOrder = useSyncExternalStore(subscribeSortOrder, getSortOrder, getServerSortOrder)
  return {
    yieldRange,
    setYieldRange: persistRange,
    sortOrder,
    setSortOrder: persistSort,
    sortDirection: sortOrder,
    setSortDirection: persistSort,
  }
}

export default useBondFilters
