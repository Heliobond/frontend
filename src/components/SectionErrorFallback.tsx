'use client'

import { useTranslations } from 'next-intl'

export interface SectionErrorFallbackProps {
  /** Short name of the failed section, e.g. "Performance chart". */
  title: string
  onRetry?: () => void
}

/**
 * Fallback for a single page section that failed to render. Keeps the rest of
 * the page mounted and offers a retry for just this section (#1215).
 */
export function SectionErrorFallback({ title, onRetry }: SectionErrorFallbackProps) {
  const t = useTranslations('Components.SectionError')
  return (
    <div
      role="alert"
      style={{
        padding: 22,
        marginBottom: 28,
        borderRadius: 'var(--radius-card)',
        border: '1px solid var(--ink-12)',
        background: 'var(--surface)',
        fontFamily: 'var(--font-body)',
        fontSize: 'var(--type-small)',
        color: 'var(--ink-60)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <span>{t('message', { section: title })}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          style={{
            background: 'transparent',
            border: '1px solid var(--ink-12)',
            borderRadius: 'var(--radius-pill)',
            padding: '4px 12px',
            cursor: 'pointer',
            color: 'var(--ink)',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            fontWeight: 600,
          }}
        >
          {t('retry')}
        </button>
      )}
    </div>
  )
}
