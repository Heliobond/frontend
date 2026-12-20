'use client'

import { Suspense, useCallback, useRef, useState, type KeyboardEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Tag } from '@/components'
import { CreatorApplication } from '@/screens/creator/CreatorApplication'
import { ProjectBuilder, type PublishState } from '@/screens/creator/ProjectBuilder'
import { CreatorDashboard } from '@/screens/creator/CreatorDashboard'
import {
  INITIAL_APPLICATION_DRAFT,
  INITIAL_PROJECT_DRAFT,
  type ApplicationDraft,
  type ProjectDraft,
} from '@/data/creator'

type CreatorTab = 'apply' | 'build' | 'dashboard'

const VALID_TABS = new Set<CreatorTab>(['apply', 'build', 'dashboard'])

function toTab(value: string | null): CreatorTab {
  if (value && VALID_TABS.has(value as CreatorTab)) return value as CreatorTab
  return 'apply'
}

/**
 * Inner component — holds useSearchParams so the Suspense boundary in the
 * default export can provide a fallback during static prerendering, satisfying
 * Next.js's requirement without deopting the whole route.
 */
function CreatorPageInner() {
  const t = useTranslations('Creator')
  const router = useRouter()
  const searchParams = useSearchParams()

  const tab = toTab(searchParams.get('tab'))

  // Drafts belong to the workspace, not to the tab panel that happens to be
  // mounted. The application and the project keep separate state so work in
  // one form can never overwrite the other.
  const [projectDraft, setProjectDraft] = useState<ProjectDraft>(INITIAL_PROJECT_DRAFT)
  const [projectPublishState, setProjectPublishState] = useState<PublishState>({ status: 'idle' })
  const [applicationDraft, setApplicationDraft] =
    useState<ApplicationDraft>(INITIAL_APPLICATION_DRAFT)

  /**
   * Write the new tab into ?tab= using replace so tab switches don't push
   * entries onto the history stack — back/forward navigates between pages,
   * not between tabs on the same page.
   */
  const setTab = useCallback(
    (next: CreatorTab) => {
      const params = new URLSearchParams(searchParams.toString())
      params.set('tab', next)
      router.replace(`/creator?${params.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const TABS: { id: CreatorTab; label: string }[] = [
    { id: 'apply', label: t('tabApply') },
    { id: 'build', label: t('tabBuild') },
    { id: 'dashboard', label: t('tabDashboard') },
  ]

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % TABS.length
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1
    }
    if (nextIndex === null) return
    event.preventDefault()
    const nextTab = TABS[nextIndex]
    tabRefs.current[nextIndex]?.focus()
    setTab(nextTab.id)
  }

  return (
    <main id="main-content" style={{ maxWidth: 1080, margin: '0 auto', padding: '48px 32px 80px' }}>
      <div style={{ marginBottom: 24 }}>
        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: 'clamp(2rem,3.4vw,2.6rem)',
            letterSpacing: '-0.02em',
            margin: '0 0 10px',
            color: 'var(--ink)',
          }}
        >
          {t('title')}
        </h1>
        <p
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-body-lg)',
            lineHeight: 1.5,
            color: 'var(--ink-60)',
            margin: 0,
            maxWidth: 640,
          }}
        >
          {t('description')}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={t('tabsLabel')}
        style={{ display: 'flex', gap: 8, marginBottom: 32, flexWrap: 'wrap' }}
      >
        {TABS.map((tb, index) => {
          const isSelected = tab === tb.id
          return (
            <Tag
              key={tb.id}
              ref={(el) => {
                tabRefs.current[index] = el
              }}
              id={`creator-tab-${tb.id}`}
              selected={isSelected}
              onClick={() => setTab(tb.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              role="tab"
              aria-selected={isSelected}
              aria-controls={`creator-panel-${tb.id}`}
              tabIndex={isSelected ? 0 : -1}
              aria-pressed={undefined}
            >
              {tb.label}
            </Tag>
          )
        })}
      </div>

      <div
        role="tabpanel"
        id={`creator-panel-${tab}`}
        aria-labelledby={`creator-tab-${tab}`}
        tabIndex={0}
      >
        {tab === 'apply' && (
          <CreatorApplication
            stage="submitted"
            draft={applicationDraft}
            onDraftChange={setApplicationDraft}
            onSubmit={() => {
              // Self-contained demo handler — a real build would POST to the registry API.
            }}
          />
        )}
        {tab === 'build' && (
          <ProjectBuilder
            draft={projectDraft}
            onDraftChange={setProjectDraft}
            publishState={projectPublishState}
            onPublishStateChange={setProjectPublishState}
            onApply={() => setTab('apply')}
          />
        )}
        {tab === 'dashboard' && <CreatorDashboard />}
      </div>
    </main>
  )
}

/**
 * Creator page — wraps the inner component in Suspense so Next.js can
 * statically prerender the shell while useSearchParams resolves on the client.
 * The fallback is a minimal height reservation to avoid layout shift.
 */
export default function CreatorPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: 'calc(100dvh - 140px)' }} />}>
      <CreatorPageInner />
    </Suspense>
  )
}
