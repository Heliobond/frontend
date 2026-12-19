'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Badge, ProjectCard, WatchlistButton } from '../components'
import { ProjectCardSkeleton } from '../components/Skeleton'
import { type Project } from '../data'
import { getProject } from '../lib/api'
import { getBondStatus, isBondAvailable } from '../lib/watchlist'
import { useWatchlist } from '../watchlist/WatchlistProvider'

/**
 * Watchlist -- bonds a person is tracking without investing (issue #407). Same
 * card grid as Explore, ordered by when each was saved, with a per-card
 * availability marker and an in-app note when saved bonds are open for funding.
 */
export interface WatchlistProps {
  onOpen: (project: Project) => void
}

interface WatchlistItem {
  id: number
  project: Project | null
  status: 'loaded' | 'missing' | 'error'
}

/** Cap on simultaneous registry/API lookups so a large saved list cannot burst the service (#976). */
export const MAX_CONCURRENT_PROJECT_LOOKUPS = 5

/**
 * Apply an async worker to every item with at most `limit` in flight, writing
 * each result back to its original index so the saved order is preserved even
 * when lookups settle out of order or fail (#976).
 */
export function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0

  async function run(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await worker(items[index])
    }
  }

  const workerCount = Math.min(Math.max(1, limit), items.length)
  return Promise.all(Array.from({ length: workerCount }, run)).then(() => results)
}

export function Watchlist({ onOpen }: WatchlistProps) {
  const t = useTranslations('Watchlist')
  const { ids, remove } = useWatchlist()
  const [items, setItems] = useState<WatchlistItem[]>([])
  const [loading, setLoading] = useState(ids.length > 0)
  const [retryCount, setRetryCount] = useState(0)
  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const emptyStateRef = useRef<HTMLHeadingElement | null>(null)
  const pendingFocusRef = useRef<number | 'empty' | null>(null)

  useEffect(() => {
    let active = true

    async function loadWatchlist() {
      if (ids.length === 0) {
        if (active) {
          setItems([])
          setLoading(false)
        }
        return
      }

      setLoading(true)
      try {
        const resolved = await mapWithConcurrency(
          ids,
          MAX_CONCURRENT_PROJECT_LOOKUPS,
          async (id) => {
            try {
              const res = await getProject(id)
              return {
                id,
                project: res?.project ?? null,
                status: res ? ('loaded' as const) : ('missing' as const),
              }
            } catch {
              return { id, project: null, status: 'error' as const }
            }
          },
        )
        if (active) setItems(resolved)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadWatchlist()

    return () => {
      active = false
    }
  }, [ids, retryCount])

  const saved = useMemo(
    () =>
      items
        .filter((item): item is WatchlistItem & { project: Project } => item.project !== null)
        .map((item) => item.project),
    [items],
  )

  const unavailable = useMemo(() => items.filter((item) => item.status === 'missing'), [items])
  const failed = useMemo(() => items.filter((item) => item.status === 'error'), [items])

  const handleRemoved = (removedId: number) => {
    const savedIds = saved.map((p) => p.id)
    const index = savedIds.indexOf(removedId)
    if (index !== -1) {
      const next = savedIds[index + 1] ?? savedIds[index - 1] ?? null
      pendingFocusRef.current = next ?? 'empty'
    } else {
      pendingFocusRef.current = 'empty'
    }
    setItems((prev) => prev.filter((item) => item.id !== removedId))
  }

  useEffect(() => {
    const target = pendingFocusRef.current
    if (target === null) return

    if (target === 'empty') {
      if (ids.length === 0 && !loading) {
        emptyStateRef.current?.focus()
        pendingFocusRef.current = null
        return
      }
      if (ids.length === 0) return
      headingRef.current?.focus()
      pendingFocusRef.current = null
      return
    }

    const container = document.querySelector<HTMLElement>(`[data-watchlist-action="${target}"]`)
    const focusable =
      container?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ) ?? container
    if (focusable) {
      focusable.focus()
      pendingFocusRef.current = null
    }
  }, [ids, items, loading])

  const availableCount = saved.filter(isBondAvailable).length

  return (
    <main id="main-content" style={{ maxWidth: 1320, margin: '0 auto', padding: '48px 32px 80px' }}>
      <div style={{ marginBottom: 28 }}>
        <h1
          ref={headingRef}
          tabIndex={-1}
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: 'clamp(2rem,3.6vw,3rem)',
            letterSpacing: '-0.02em',
            margin: '0 0 8px',
            color: 'var(--ink)',
            outline: 'none',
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

      {!loading && availableCount > 0 && (
        <div
          role="status"
          style={{
            marginBottom: 20,
            padding: '10px 14px',
            borderRadius: 'var(--radius-input)',
            background: 'var(--ink-06)',
            border: '1px solid var(--ink-12)',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            color: 'var(--ink-60)',
          }}
        >
          {t('availableBanner', { count: availableCount })}
        </div>
      )}

      {loading ? (
        <>
          <p
            role="status"
            style={{
              position: 'absolute',
              width: 1,
              height: 1,
              overflow: 'hidden',
              clip: 'rect(0,0,0,0)',
              whiteSpace: 'nowrap',
              margin: 0,
            }}
          >
            {t('loading')}
          </p>
          <div className="hb-projects-grid" data-testid="watchlist-skeleton">
            {Array.from({ length: Math.min(Math.max(ids.length, 1), 6) }, (_, i) => (
              <ProjectCardSkeleton key={i} />
            ))}
          </div>
        </>
      ) : items.length === 0 ? (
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
            ref={emptyStateRef}
            tabIndex={-1}
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 'var(--type-h4)',
              color: 'var(--ink)',
              margin: '0 0 8px',
              outline: 'none',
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
            {t('emptySub')}
          </p>
        </div>
      ) : (
        <div className="hb-projects-grid">
          {saved.map((p) => {
            const open = getBondStatus(p) === 'open'
            return (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  minWidth: 0,
                  overflowWrap: 'break-word',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--type-small)',
                    color: 'var(--ink-60)',
                  }}
                >
                  <Badge tone={open ? 'growth' : 'neutral'}>
                    {open ? t('statusOpen') : t('statusUpcoming')}
                  </Badge>
                  {!open && <span>{t('notYetAvailable')}</span>}
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <ProjectCard
                    name={p.name}
                    location={p.location}
                    credit={p.credit}
                    green={p.green}
                    funded={p.funded}
                    fundedLabel={t('cardFundedFromPool')}
                    onOpen={() => onOpen(p)}
                    fundingGoal={p.fundingGoal}
                    fundedAmount={p.fundedAmount}
                    action={
                      <div data-watchlist-action={p.id} style={{ display: 'inline-flex' }}>
                        <WatchlistButton
                          bondId={p.id}
                          bondName={p.name}
                          onToggle={(nowSaved) => {
                            if (!nowSaved) handleRemoved(p.id)
                          }}
                        />
                      </div>
                    }
                  />
                </div>
              </div>
            )
          })}
          {unavailable.map(({ id }) => (
            <div
              key={`unresolved-${id}`}
              data-testid={`watchlist-unresolved-${id}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderRadius: 'var(--radius-card)',
                background: 'var(--surface)',
                border: '1px solid var(--ink-12)',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                color: 'var(--ink-60)',
                gap: 12,
                minWidth: 0,
                gridColumn: '1 / -1',
              }}
            >
              <span>{t('noLongerAvailable', { id })}</span>
              <button
                type="button"
                onClick={() => remove(id)}
                aria-label={t('removeUnavailable', { id })}
                style={{
                  background: 'none',
                  border: '1px solid var(--ink-12)',
                  borderRadius: 'var(--radius-pill)',
                  padding: '6px 14px',
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-caption)',
                  fontWeight: 600,
                  color: 'var(--ember)',
                  cursor: 'pointer',
                  transition: 'background var(--dur-press) var(--ease-out)',
                }}
              >
                {t('remove')}
              </button>
            </div>
          ))}
          {failed.map(({ id }) => (
            <div
              key={`failed-${id}`}
              data-testid={`watchlist-failed-${id}`}
              role="status"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderRadius: 'var(--radius-card)',
                background: 'var(--surface)',
                border: '1px solid var(--ink-12)',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                color: 'var(--ink-60)',
                gap: 12,
                minWidth: 0,
                gridColumn: '1 / -1',
              }}
            >
              <span>{t('fetchFailed', { id })}</span>
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                aria-label={t('retryFetch', { id })}
                style={{
                  background: 'none',
                  border: '1px solid var(--ink-12)',
                  borderRadius: 'var(--radius-pill)',
                  padding: '6px 14px',
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-caption)',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                {t('retry')}
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
