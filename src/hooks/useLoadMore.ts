import { useCallback, useState } from 'react'

export interface LoadMoreState {
  /** How many items are currently revealed. */
  visibleCount: number
  /** Reveal the next page of items. */
  showMore: () => void
  /** Collapse back to the first page (e.g. after a filter change). */
  reset: () => void
}

/**
 * Client-side "Load more" pagination shared by list views (#1291). Starts with
 * one page visible and grows by `pageSize` on each `showMore()`.
 */
export function useLoadMore(pageSize: number): LoadMoreState {
  const [visibleCount, setVisibleCount] = useState(pageSize)
  const showMore = useCallback(() => setVisibleCount((n) => n + pageSize), [pageSize])
  const reset = useCallback(() => setVisibleCount(pageSize), [pageSize])
  return { visibleCount, showMore, reset }
}
