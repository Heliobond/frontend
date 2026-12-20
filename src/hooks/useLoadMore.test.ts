import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from '@/test/bun'
import { useLoadMore } from './useLoadMore'

describe('useLoadMore', () => {
  it('starts with one page visible', () => {
    const { result } = renderHook(() => useLoadMore(12))
    expect(result.current.visibleCount).toBe(12)
  })

  it('reveals one more page per showMore call', () => {
    const { result } = renderHook(() => useLoadMore(20))
    act(() => result.current.showMore())
    expect(result.current.visibleCount).toBe(40)
    act(() => result.current.showMore())
    expect(result.current.visibleCount).toBe(60)
  })

  it('reset collapses back to the first page', () => {
    const { result } = renderHook(() => useLoadMore(5))
    act(() => result.current.showMore())
    act(() => result.current.showMore())
    act(() => result.current.reset())
    expect(result.current.visibleCount).toBe(5)
  })
})
