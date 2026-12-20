import { describe, it, expect } from '@/test/bun'
import type { Project } from '../data'
import { latestYield, parseProjectSort, sortProjects } from './projectSort'

function project(id: number, fundedAmount: number, fundingGoal: number, yields: number[]): Project {
  return {
    id,
    name: `P${id}`,
    location: 'Somewhere',
    type: 'Solar',
    funded: `$${fundedAmount}`,
    fundedAmount,
    fundingGoal,
    priceHistory: yields.map((y, i) => ({ date: `2026-01-0${i + 1}`, price: 100, yield: y })),
  }
}

// Catalog order is newest first.
const a = project(1, 900, 1000, [5, 6.2]) // 90% funded, 100 left
const b = project(2, 1000, 1000, [7.5]) // fully funded
const c = project(3, 200, 1000, []) // 20% funded, no yield data
const d = project(4, 500, 1000, [6.8]) // 50% funded, 500 left
const catalog = [a, b, c, d]
const ids = (list: Project[]) => list.map((p) => p.id)

describe('parseProjectSort (#1208)', () => {
  it('accepts known sorts and falls back to newest', () => {
    expect(parseProjectSort('yield')).toBe('yield')
    expect(parseProjectSort('closing')).toBe('closing')
    expect(parseProjectSort('funded')).toBe('funded')
    expect(parseProjectSort(null)).toBe('newest')
    expect(parseProjectSort('hottest')).toBe('newest')
  })
})

describe('sortProjects (#1208)', () => {
  it('keeps catalog order for newest', () => {
    expect(ids(sortProjects(catalog, 'newest'))).toEqual([1, 2, 3, 4])
  })

  it('sorts by latest yield, projects without yield last', () => {
    expect(latestYield(a)).toBe(6.2)
    expect(ids(sortProjects(catalog, 'yield'))).toEqual([2, 4, 1, 3])
  })

  it('puts the smallest amount left to raise first and fully funded last', () => {
    expect(ids(sortProjects(catalog, 'closing'))).toEqual([1, 4, 3, 2])
  })

  it('sorts by share of goal raised', () => {
    expect(ids(sortProjects(catalog, 'funded'))).toEqual([2, 1, 4, 3])
  })

  it('does not mutate the input', () => {
    const copy = [...catalog]
    sortProjects(catalog, 'yield')
    expect(catalog).toEqual(copy)
  })
})
