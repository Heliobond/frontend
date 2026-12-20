'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { useSearchParams, useRouter } from 'next/navigation'
import { ProjectCard, Tag, WatchlistButton, DemoDataBadge } from '../components'
import { type Project, type ProjectType } from '../data'
import { selectProjects } from '../state/selectors'
import { getProjectsPaginated } from '../lib/api'
import { searchBondsByName } from '../lib/bondUtils'
import { formatRelativeAge } from '../lib/format'

/**
 * Explore — a living atlas, not a shop. Grid of all registered projects with
 * filters by type; sort defaults to recency, never "hottest" (no FOMO).
 */
export interface ExploreProps {
  onOpen: (project: Project) => void
  initialProjects?: Project[]
  initialTotal?: number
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

export function Explore({ onOpen, initialProjects, initialTotal }: ExploreProps) {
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
  const [loadMoreErrorKey, setLoadMoreErrorKey] = useState<string | null>(null)
  const [apiError, setApiError] = useState(false)
  const [viewMode, setViewMode] = useState<'more' | 'pages'>('more')
  const [requestedPage, setRequestedPage] = useState<number | null>(null)
  // The URL is the source of truth so back/forward and shared links update
  // the selected chip and visible project set together.
  const filter = parseProjectTypeFilter(searchParams.get('type'))
  const [searchTerm, setSearchTerm] = useState('')
  const queryKey = `${filter}:${searchTerm}`
  const loadMoreError = loadMoreErrorKey === queryKey
  const [pageSelection, setPageSelection] = useState<{
    filter: ProjectType | 'All'
    searchTerm: string
    page: number
  }>({ filter: 'All', searchTerm: '', page: 1 })
  const currentPage =
    pageSelection.filter === filter && pageSelection.searchTerm === searchTerm
      ? pageSelection.page
      : 1

  useEffect(() => {
    if (initialProjects !== undefined) return
    getProjectsPaginated(1, 50)
      .then((res) => {
        setProjects(res.projects)
        setTotal(res.total)
        setHasMore(res.hasMore)
        setPage(res.page ?? 1)
      })
      .catch(() => {
        const fallback = selectProjects()
        setProjects(fallback.slice(0, 50))
        setTotal(fallback.length)
        setHasMore(50 < fallback.length)
        setApiError(true)
      })
      .finally(() => setLoading(false))
  }, [initialProjects])

  const setFilterAndUrl = (next: ProjectType | 'All') => {
    setVisibleCount(PAGE_SIZE)
    setLoadMoreErrorKey(null)
    const params = new URLSearchParams(searchParams?.toString() ?? '')
    if (next === 'All') {
      params.delete('type')
    } else {
      params.set('type', next)
    }
    const queryStr = params.toString()
    router.replace(queryStr ? `/explore?${queryStr}` : '/explore', { scroll: false })
  }

  const query = searchTerm.trim().toLowerCase()
  const isDefaultView = filter === 'All' && !query
  const filteredByType = filter === 'All' ? projects : projects.filter((p) => p.type === filter)
  const shown = searchBondsByName(filteredByType, searchTerm)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const paged =
    viewMode === 'pages'
      ? shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
      : shown.slice(0, visibleCount)
  const totalCount = isDefaultView ? Math.max(total, projects.length) : shown.length
  const paginationTotal = isDefaultView ? totalCount : shown.length
  const pageCount = Math.max(1, Math.ceil(paginationTotal / PAGE_SIZE))
  const pageNumbers: (number | 'ellipsis')[] =
    pageCount <= 7
      ? Array.from({ length: pageCount }, (_, index) => index + 1)
      : currentPage <= 4
        ? [1, 2, 3, 4, 5, 'ellipsis', pageCount]
        : currentPage >= pageCount - 3
          ? [1, 'ellipsis', pageCount - 4, pageCount - 3, pageCount - 2, pageCount - 1, pageCount]
          : [1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', pageCount]
  const remaining = isDefaultView
    ? Math.max(0, totalCount - visibleCount)
    : hasMore
      ? shown.length > visibleCount
        ? shown.length - visibleCount
        : Math.min(PAGE_SIZE, Math.max(0, total - projects.length))
      : Math.max(0, shown.length - visibleCount)
  const nextChunk = Math.min(PAGE_SIZE, remaining > 0 ? remaining : PAGE_SIZE)

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [filter, searchTerm])

  const handleLoadMore = async () => {
    const shouldFetch =
      (loadMoreError ||
        visibleCount + PAGE_SIZE > projects.length ||
        (!isDefaultView && visibleCount >= shown.length)) &&
      hasMore
    if (shouldFetch && !loadingMore) {
      setLoadingMore(true)
      setLoadMoreErrorKey(null)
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
        setVisibleCount((v) => v + PAGE_SIZE)
      } catch {
        setLoadMoreErrorKey(queryKey)
      } finally {
        setLoadingMore(false)
      }
    } else {
      setVisibleCount((v) => v + PAGE_SIZE)
    }
  }

  const handleGoToPage = async (targetPage: number) => {
    if (targetPage < 1 || targetPage > pageCount || targetPage === currentPage || loadingMore)
      return

    setRequestedPage(targetPage)
    setLoadMoreErrorKey(null)
    const requiredCount = targetPage * PAGE_SIZE
    let loadedProjects = projects
    let nextApiPage = page
    let moreAvailable = hasMore

    if (requiredCount > loadedProjects.length && moreAvailable) {
      setLoadingMore(true)
      try {
        while (requiredCount > loadedProjects.length && moreAvailable) {
          const res = await getProjectsPaginated(nextApiPage + 1, 50)
          const seen = new Set(loadedProjects.map((project) => project.id))
          loadedProjects = [
            ...loadedProjects,
            ...res.projects.filter((project) => !seen.has(project.id)),
          ]
          nextApiPage = res.page ?? nextApiPage + 1
          moreAvailable = res.hasMore
          setProjects(loadedProjects)
          setPage(nextApiPage)
          setHasMore(moreAvailable)
          setTotal(res.total)
        }
      } catch {
        setLoadMoreErrorKey(queryKey)
        return
      } finally {
        setLoadingMore(false)
      }
    }

    setPageSelection({ filter, searchTerm, page: targetPage })
    setRequestedPage(null)
  }

  return (
    <main id="main-content" style={{ maxWidth: 1320, margin: '0 auto', padding: '48px 32px 80px' }}>
      <DemoDataBadge style={{ marginBottom: 16 }} />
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
          }}
        >
          Showing cached data — live API unavailable.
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
            type="search"
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value)
              setLoadMoreErrorKey(null)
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
              {ty === 'All' ? t('filterAll') : ty}
            </Tag>
          ))}
          <div
            role="group"
            aria-label={t('viewModeLabel')}
            style={{
              display: 'inline-flex',
              gap: 4,
              padding: 3,
              border: '1px solid var(--ink-12)',
              borderRadius: 'var(--radius-pill)',
            }}
          >
            {(['more', 'pages'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                disabled={loadingMore}
                onClick={() => {
                  setViewMode(mode)
                  setVisibleCount(PAGE_SIZE)
                  setPageSelection({ filter, searchTerm, page: 1 })
                  setRequestedPage(null)
                  setLoadMoreErrorKey(null)
                }}
                style={{
                  border: 0,
                  borderRadius: 'var(--radius-pill)',
                  padding: '6px 10px',
                  background: viewMode === mode ? 'var(--ink)' : 'transparent',
                  color: viewMode === mode ? 'var(--surface)' : 'var(--ink-60)',
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-caption)',
                  fontWeight: 600,
                  cursor: loadingMore ? 'wait' : 'pointer',
                }}
              >
                {t(mode === 'more' ? 'loadMoreMode' : 'paginationMode')}
              </button>
            ))}
          </div>
        </div>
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
            {t('emptySub', { filter: filter === 'All' ? t('filterAll') : filter })}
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
                {viewMode === 'pages'
                  ? t('showingRange', {
                      start: (currentPage - 1) * PAGE_SIZE + 1,
                      end: (currentPage - 1) * PAGE_SIZE + paged.length,
                      total: totalCount,
                    })
                  : t('showingCount', {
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
                    onClick={() =>
                      viewMode === 'pages'
                        ? handleGoToPage(requestedPage ?? currentPage + 1)
                        : handleLoadMore()
                    }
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
              ) : viewMode === 'pages' ? (
                pageCount > 1 && (
                  <nav
                    aria-label={t('paginationLabel')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      flexWrap: 'wrap',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleGoToPage(currentPage - 1)}
                      disabled={currentPage === 1 || loadingMore}
                      style={paginationButtonStyle(currentPage === 1 || loadingMore)}
                    >
                      {t('previousPage')}
                    </button>
                    {pageNumbers.map((number, index) =>
                      number === 'ellipsis' ? (
                        <span
                          key={`ellipsis-${index}`}
                          aria-hidden="true"
                          style={{ padding: '0 4px', color: 'var(--ink-60)' }}
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={number}
                          type="button"
                          onClick={() => handleGoToPage(number)}
                          disabled={loadingMore || currentPage === number}
                          aria-current={currentPage === number ? 'page' : undefined}
                          aria-label={t('pageNumber', { page: number })}
                          style={paginationButtonStyle(
                            loadingMore || currentPage === number,
                            currentPage === number,
                          )}
                        >
                          {number}
                        </button>
                      ),
                    )}
                    <button
                      type="button"
                      onClick={() => handleGoToPage(currentPage + 1)}
                      disabled={currentPage >= pageCount || loadingMore}
                      style={paginationButtonStyle(currentPage >= pageCount || loadingMore)}
                    >
                      {t('nextPage')}
                    </button>
                  </nav>
                )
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

function paginationButtonStyle(disabled: boolean, selected = false): CSSProperties {
  return {
    minWidth: 40,
    height: 40,
    padding: '0 10px',
    borderRadius: 'var(--radius-input)',
    border: `1px solid ${selected ? 'var(--ink)' : 'var(--ink-12)'}`,
    background: selected ? 'var(--ink)' : 'var(--surface)',
    color: selected ? 'var(--surface)' : 'var(--ink)',
    fontFamily: 'var(--font-body)',
    fontSize: 'var(--type-small)',
    fontWeight: selected ? 700 : 500,
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled && !selected ? 0.55 : 1,
  }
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
function ProjectCardSkeleton() {
  const pulse = (delay = '0s'): CSSProperties => ({
    background: 'var(--ink-06)',
    animation: `hb-pulse 1.4s ease-in-out ${delay} infinite`,
    borderRadius: 6,
  })

  return (
    <div
      aria-hidden="true"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--ink-12)',
        borderRadius: 'var(--radius-card)',
        overflow: 'hidden',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      {/* ── Hero (168 px — matches ProjectCard image area) ─────────────── */}
      <div
        style={{
          height: 168,
          position: 'relative',
          ...pulse(),
          borderRadius: 0,
        }}
      >
        {/* Location badge ghost — bottom-left pill, same as real card */}
        <div
          style={{
            position: 'absolute',
            insetInlineStart: 12,
            bottom: 12,
            height: 26,
            width: 90,
            borderRadius: 'var(--radius-pill)',
            background: 'var(--surface)',
            opacity: 0.6,
          }}
        />
      </div>

      <div style={{ padding: 20 }}>
        {/* ── Title (h3 — font-display 20 px, matches real card) ──────── */}
        <div
          style={{
            height: 22,
            width: '68%',
            marginBottom: 14,
            ...pulse('0.05s'),
          }}
        />

        {/* ── Score gauges (two 84 px circles — matches ScoreGauge size) ─ */}
        <div style={{ display: 'flex', gap: 18, marginBottom: 16 }}>
          {[0, 1].map((i) => (
            <div
              key={i}
              style={{
                width: 84,
                height: 84,
                borderRadius: '50%',
                ...pulse(`${0.1 + i * 0.1}s`),
              }}
            />
          ))}
        </div>

        {/* ── Footer row (funded + verified — matches real card footer) ── */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            paddingTop: 14,
            borderTop: '1px solid var(--ink-12)',
          }}
        >
          {/* Funded block: label line + value line */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ height: 11, width: 80, ...pulse('0.2s') }} />
            <div style={{ height: 18, width: 64, ...pulse('0.25s') }} />
          </div>
          {/* Verified chip */}
          <div style={{ height: 11, width: 56, ...pulse('0.3s') }} />
        </div>
      </div>
    </div>
  )
}
