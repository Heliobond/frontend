'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { useSearchParams, useRouter } from 'next/navigation'
import { ProjectCard, Tag, WatchlistButton, DemoDataBadge } from '../components'
import { ProjectCardSkeleton } from '../components/Skeleton'
import { type Project, type ProjectType } from '../data'
import { selectProjects } from '../state/selectors'
import { getProjectsPaginated, type ProjectSource } from '../lib/api'
import { searchBondsByName } from '../lib/bondUtils'
import { formatRelativeAge } from '../lib/format'
import { useLoadMore } from '../hooks/useLoadMore'
import { parseProjectSort, sortProjects, type ProjectSort } from '../lib/projectSort'

/**
 * Explore — a living atlas, not a shop. Grid of all registered projects with
 * filters by type; sort defaults to recency, never "hottest" (no FOMO). Other
 * orders are opt-in and kept in the URL (`?sort=yield`).
 */
export interface ExploreProps {
  onOpen: (project: Project) => void
  initialProjects?: Project[]
  initialTotal?: number
  initialSource?: ProjectSource
}

const TYPES: (ProjectType | 'All')[] = ['All', 'Solar', 'Wind', 'Hydro']

function parseProjectTypeFilter(value: string | null): ProjectType | 'All' {
  return value && ['Solar', 'Wind', 'Hydro'].includes(value) ? (value as ProjectType) : 'All'
}

/**
 * Projects rendered per page. Twelve fills the widest grid with whole rows at
 * every breakpoint (the grid runs 1–4 columns), so a page boundary never leaves
 * a ragged half-row.
 */
const PAGE_SIZE = 12

export function Explore({ onOpen, initialProjects, initialTotal, initialSource }: ExploreProps) {
  const t = useTranslations('Explore')
  const router = useRouter()
  const searchParams = useSearchParams()
  const [projects, setProjects] = useState<Project[]>(initialProjects ?? [])
  const [total, setTotal] = useState<number>(initialTotal ?? initialProjects?.length ?? 0)
  const [hasMore, setHasMore] = useState<boolean>(
    initialTotal !== undefined && initialProjects !== undefined
      ? initialProjects.length < initialTotal
      : false,
  )
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(initialProjects === undefined)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState(false)
  const [apiError, setApiError] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  // The URL is the source of truth so back/forward and shared links update
  // the selected chip and visible project set together.
  const filter = parseProjectTypeFilter(searchParams.get('type'))
  const sort = parseProjectSort(searchParams.get('sort'))
  const [searchTerm, setSearchTerm] = useState('')
  const { visibleCount, showMore, reset: resetVisible } = useLoadMore(PAGE_SIZE)

  useEffect(() => {
    const focusSearchOnSlash = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return
      }

      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]'))
      ) {
        return
      }

      event.preventDefault()
      searchInputRef.current?.focus()
    }

    document.addEventListener('keydown', focusSearchOnSlash)
    return () => document.removeEventListener('keydown', focusSearchOnSlash)
  }, [])

  useEffect(() => {
    if (initialProjects !== undefined) return
    getProjectsPaginated(1, 50)
      .then((res) => {
        if (!isCurrent()) return
        setProjects(res.projects)
        setTotal(res.total)
        setHasMore(res.hasMore)
        setPage(res.page ?? 1)
        setDataSource(res.source)
        setApiError(false)
        setLoadMoreError(false)
      })
      .catch(() => {
        if (!isCurrent()) return
        const fallback = selectProjects()
        setProjects(fallback.slice(0, 50))
        setTotal(fallback.length)
        setHasMore(50 < fallback.length)
        setPage(1)
        setDataSource('demo')
        setApiError(true)
      })
      .finally(() => {
        if (!isCurrent()) return
        setLoading(false)
        setRetryingLive(false)
      })
  }, [])

  useEffect(() => {
    if (initialProjects !== undefined) return
    let current = true
    void loadInitialCatalog(() => current)
    return () => {
      current = false
    }
  }, [initialProjects, loadInitialCatalog])

  const setFilterAndUrl = (next: ProjectType | 'All') => {
    resetVisible()
    setLoadMoreError(false)
    const params = new URLSearchParams(searchParams?.toString() ?? '')
    if (next === 'All') {
      params.delete('type')
    } else {
      params.set('type', next)
    }
    const queryStr = params.toString()
    router.replace(queryStr ? `/explore?${queryStr}` : '/explore', { scroll: false })
  }

  const setSortAndUrl = (next: ProjectSort) => {
    resetVisible()
    const params = new URLSearchParams(searchParams?.toString() ?? '')
    if (next === 'newest') {
      params.delete('sort')
    } else {
      params.set('sort', next)
    }
    const queryStr = params.toString()
    router.replace(queryStr ? `/explore?${queryStr}` : '/explore', { scroll: false })
  }

  const query = searchTerm.trim().toLowerCase()
  const isDefaultView = filter === 'All' && !query
  const filteredByType = filter === 'All' ? projects : projects.filter((p) => p.type === filter)
  const shown = sortProjects(searchBondsByName(filteredByType, searchTerm), sort)
  const paged = shown.slice(0, visibleCount)
  const totalCount = isDefaultView ? Math.max(total, projects.length) : shown.length
  const remaining = isDefaultView
    ? Math.max(0, totalCount - visibleCount)
    : hasMore
      ? shown.length > visibleCount
        ? shown.length - visibleCount
        : Math.min(PAGE_SIZE, Math.max(0, total - projects.length))
      : Math.max(0, shown.length - visibleCount)
  const nextChunk = Math.min(PAGE_SIZE, remaining > 0 ? remaining : PAGE_SIZE)

  useEffect(() => {
    resetVisible()
  }, [filter, searchTerm, sort, resetVisible])

  const handleLoadMore = async () => {
    const shouldFetch =
      (loadMoreError ||
        visibleCount + PAGE_SIZE > projects.length ||
        (!isDefaultView && visibleCount >= shown.length)) &&
      hasMore
    if (shouldFetch && !loadingMore) {
      setLoadingMore(true)
      setLoadMoreError(false)
      try {
        const nextPage = page + 1
        const res = await getProjectsPaginated(nextPage, 50)
        setProjects((prev) => {
          const seen = new Set(prev.map((p) => p.id))
          const fresh = res.projects.filter((p) => !seen.has(p.id))
          return [...prev, ...fresh]
        })
        setPage(nextPage)
        setHasMore(res.hasMore)
        setTotal(res.total)
        showMore()
      } catch {
        setLoadMoreError(true)
      } finally {
        setLoadingMore(false)
      }
    } else {
      showMore()
    }
  }

  return (
    <main id="main-content" style={{ maxWidth: 1320, margin: '0 auto', padding: '48px 32px 80px' }}>
      <DemoDataBadge source={dataSource} style={{ marginBottom: 16 }} />
      <style>{`
        .hb-projects-grid > * {
          min-width: 0;
        }
        .hb-projects-grid * {
          min-width: 0;
          white-space: normal !important;
          overflow-wrap: break-word !important;
          word-break: break-word !important;
          max-width: 100%;
        }
      `}</style>
      <div style={{ marginBottom: 28 }}>
        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: 'clamp(2rem,3.6vw,3rem)',
            letterSpacing: '-0.02em',
            margin: '0 0 8px',
            color: 'var(--ink)',
          }}
        >
          {t('title')}
        </h1>
        <p
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-body)',
            color: 'var(--ink-60)',
            margin: 0,
            maxWidth: 560,
          }}
        >
          {t('sub')}
        </p>
      </div>

      {apiError && (
        <div
          role="status"
          style={{
            marginBottom: 16,
            padding: '9px 14px',
            borderRadius: 'var(--radius-input)',
            background: 'var(--ink-06)',
            border: '1px solid var(--ink-12)',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            color: 'var(--ink-60)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <span>{t('demoFallback')}</span>
          <button
            type="button"
            onClick={() => {
              setRetryingLive(true)
              void loadInitialCatalog()
            }}
            disabled={retryingLive}
            style={{
              height: 32,
              padding: '0 14px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid var(--ink)',
              background: 'var(--surface)',
              color: 'var(--ink)',
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-caption)',
              fontWeight: 600,
              cursor: retryingLive ? 'wait' : 'pointer',
              opacity: retryingLive ? 0.7 : 1,
            }}
          >
            {retryingLive ? t('retryingLiveCatalog') : t('retryLiveCatalog')}
          </button>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            ref={searchInputRef}
            type="search"
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value)
              setLoadMoreError(false)
            }}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchLabel')}
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-small)',
              color: 'var(--ink)',
              background: 'var(--surface)',
              border: '1px solid var(--ink-12)',
              borderRadius: 'var(--radius-input)',
              padding: '8px 12px',
              minWidth: 200,
            }}
          />
          {TYPES.map((ty) => (
            <Tag key={ty} selected={filter === ty} onClick={() => setFilterAndUrl(ty)}>
              {ty === 'All'
                ? t('filterAll')
                : ty === 'Solar'
                  ? t('filterSolar')
                  : ty === 'Wind'
                    ? t('filterWind')
                    : t('filterHydro')}
            </Tag>
          ))}
        </div>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-small)',
            color: 'var(--ink-60)',
          }}
        >
          {t('sortLabel')}
          <select
            value={sort}
            onChange={(e) => setSortAndUrl(parseProjectSort(e.target.value))}
            style={{
              height: 36,
              padding: '0 10px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid var(--ink-12)',
              background: 'var(--surface)',
              color: 'var(--ink)',
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-small)',
            }}
          >
            <option value="newest">{t('sortNewest')}</option>
            <option value="yield">{t('sortYield')}</option>
            <option value="closing">{t('sortClosing')}</option>
            <option value="funded">{t('sortFunded')}</option>
          </select>
        </label>
        {!loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
            <span
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                color: 'var(--ink-60)',
              }}
            >
              {t('countSorted', { count: totalCount })}
            </span>
            {!isDefaultView && hasMore && (
              <span
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-caption)',
                  color: 'var(--ink-40)',
                }}
              >
                {t('filterLoadedNotice', { loaded: projects.length })}
              </span>
            )}
          </div>
        )}
      </div>

      {!loading && shown.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: '80px 24px',
            background: 'var(--surface)',
            border: '1px solid var(--ink-12)',
            borderRadius: 'var(--radius-modal)',
            boxShadow: 'var(--shadow-sm)',
            margin: '20px 0',
          }}
        >
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 'var(--type-h4)',
              color: 'var(--ink)',
              margin: '0 0 8px',
            }}
          >
            {t('emptyTitle')}
          </h2>
          <p
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-data)',
              color: 'var(--ink-60)',
              maxWidth: 400,
              margin: 0,
            }}
          >
            {t('emptySub', {
              filter:
                filter === 'All'
                  ? t('filterAll')
                  : filter === 'Solar'
                    ? t('filterSolar')
                    : filter === 'Wind'
                      ? t('filterWind')
                      : t('filterHydro'),
            })}
          </p>
          {hasMore && (
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              aria-busy={loadingMore}
              style={{
                marginTop: 20,
                height: 44,
                padding: '0 24px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--ink)',
                background: 'var(--surface)',
                color: 'var(--ink)',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                fontWeight: 600,
                cursor: loadingMore ? 'wait' : 'pointer',
                opacity: loadingMore ? 0.7 : 1,
              }}
            >
              {t('searchMore')}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="hb-projects-grid">
            {loading
              ? Array.from({ length: 6 }, (_, i) => <ProjectCardSkeleton key={i} />)
              : paged.map((p) => {
                  const verifiedAge =
                    typeof p.lastVerifiedAt === 'number' ? formatRelativeAge(p.lastVerifiedAt) : ''
                  const verifiedLabel = verifiedAge
                    ? t('cardVerifiedAgo', { ago: verifiedAge })
                    : undefined
                  return (
                    <ProjectCard
                      key={p.id}
                      name={p.name}
                      location={p.location}
                      credit={p.credit}
                      green={p.green}
                      funded={p.funded}
                      fundedLabel={t('cardFundedFromPool')}
                      verifiedLabel={verifiedLabel}
                      onOpen={() => onOpen(p)}
                      fundingGoal={p.fundingGoal}
                      fundedAmount={p.fundedAmount}
                      riskRating={p.riskRating}
                      couponRateBps={p.couponRateBps}
                      action={<WatchlistButton bondId={p.id} bondName={p.name} />}
                    />
                  )
                })}
          </div>
          {!loading && shown.length > 0 && (
            <div
              style={{
                marginTop: 36,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div
                role="status"
                aria-live="polite"
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-small)',
                  color: 'var(--ink-60)',
                }}
              >
                {t('showingCount', {
                  shown: Math.min(paged.length, totalCount),
                  total: totalCount,
                })}
              </div>
              {loadMoreError ? (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <p
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--type-small)',
                      color: 'var(--ink-60)',
                      margin: 0,
                    }}
                  >
                    Failed to load more projects
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    style={{
                      height: 44,
                      padding: '0 24px',
                      borderRadius: 'var(--radius-pill)',
                      border: '1px solid var(--ink)',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--type-small)',
                      fontWeight: 600,
                      cursor: loadingMore ? 'wait' : 'pointer',
                      transition: 'background var(--dur-press) var(--ease-out)',
                      opacity: loadingMore ? 0.7 : 1,
                    }}
                  >
                    Retry
                  </button>
                </div>
              ) : remaining > 0 ? (
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  style={{
                    height: 44,
                    padding: '0 24px',
                    borderRadius: 'var(--radius-pill)',
                    border: '1px solid var(--ink)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--type-small)',
                    fontWeight: 600,
                    cursor: loadingMore ? 'wait' : 'pointer',
                    transition: 'background var(--dur-press) var(--ease-out)',
                    opacity: loadingMore ? 0.7 : 1,
                  }}
                >
                  {t('loadMore', { count: nextChunk })}
                </button>
              ) : null}
            </div>
          )}
        </>
      )}
    </main>
  )
}

/**
 * ProjectCardSkeleton — pixel-for-pixel placeholder for ProjectCard.
 *
 * Mirrors the real card's DOM structure so the layout doesn't shift when
 * live data replaces the skeleton:
 *   • 168 px hero with a location-badge pill ghost in the bottom-left
 *   • 20 px display-weight title line (h3 equivalent)
 *   • Two 84 px circular score-gauge ghosts (matching ScoreGauge size)
 *   • Footer row: funded block on the left, verified chip on the right,
 *     separated by a 1 px top border — identical to the real card footer
 *
 * aria-hidden — all content is presentational; screen readers skip it.
 * Animation delays are staggered by 100 ms per row so the shimmer
 * cascades top-to-bottom rather than flashing all at once.
 */
