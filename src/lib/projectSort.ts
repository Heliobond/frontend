import type { Project } from '../data'

/**
 * Explore sort orders (#1208). `newest` keeps the catalog's own order, which
 * the API returns newest first, so the default view is unchanged.
 */
export const PROJECT_SORTS = ['newest', 'yield', 'closing', 'funded'] as const
export type ProjectSort = (typeof PROJECT_SORTS)[number]

export function parseProjectSort(value: string | null | undefined): ProjectSort {
  return PROJECT_SORTS.includes(value as ProjectSort) ? (value as ProjectSort) : 'newest'
}

/** Latest recorded yield to maturity, or `undefined` when there is no history. */
export function latestYield(project: Pick<Project, 'priceHistory'>): number | undefined {
  const history = project.priceHistory
  const last = history && history.length > 0 ? history[history.length - 1] : undefined
  return last && Number.isFinite(last.yield) ? last.yield : undefined
}

function fundedRatio(project: Pick<Project, 'fundedAmount' | 'fundingGoal'>): number {
  if (!(project.fundingGoal > 0) || !Number.isFinite(project.fundedAmount)) return 0
  return project.fundedAmount / project.fundingGoal
}

function remaining(project: Pick<Project, 'fundedAmount' | 'fundingGoal'>): number {
  if (!(project.fundingGoal > 0)) return Number.POSITIVE_INFINITY
  return project.fundingGoal - (Number.isFinite(project.fundedAmount) ? project.fundedAmount : 0)
}

/**
 * Returns a sorted copy; never mutates the input. Ties keep catalog order.
 * - `yield`: highest latest yield first; projects without yield data last.
 * - `closing`: smallest amount left to raise first; fully funded projects last.
 * - `funded`: highest share of the funding goal raised first.
 */
export function sortProjects<T extends Project>(projects: readonly T[], sort: ProjectSort): T[] {
  const indexed = projects.map((project, index) => ({ project, index }))
  if (sort === 'newest') return indexed.map((x) => x.project)

  const key = (p: T): number => {
    if (sort === 'yield') {
      const y = latestYield(p)
      return y === undefined ? Number.NEGATIVE_INFINITY : y
    }
    if (sort === 'closing') {
      const left = remaining(p)
      // Fully funded projects are no longer closing: send them to the end.
      return left > 0 ? -left : Number.NEGATIVE_INFINITY
    }
    return fundedRatio(p)
  }

  return indexed
    .sort((a, b) => key(b.project) - key(a.project) || a.index - b.index)
    .map((x) => x.project)
}
