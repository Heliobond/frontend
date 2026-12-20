'use client'

import type { ReactNode, Ref } from 'react'
import Link from 'next/link'

export type EmptyStateIllustration = 'watchlist' | 'alerts' | 'transactions'

export interface EmptyStateProps {
  illustration: EmptyStateIllustration
  title: string
  description: string
  /** Primary call to action, rendered as a link. */
  action?: { label: string; href: string; onClick?: () => void }
  /** Lets a screen move focus to the heading when the list empties. */
  headingRef?: Ref<HTMLHeadingElement>
  /** Smaller padding for drawers and modals. */
  compact?: boolean
  children?: ReactNode
}

function Illustration({ kind }: { kind: EmptyStateIllustration }) {
  return (
    <svg
      width="96"
      height="96"
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-illustration={kind}
    >
      <circle cx="48" cy="48" r="44" fill="var(--solar-24, rgba(255, 200, 0, 0.24))" />
      {kind === 'watchlist' && (
        <path
          d="M48 24l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z"
          stroke="var(--ink)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      )}
      {kind === 'alerts' && (
        <>
          <path
            d="M34 60V44a14 14 0 0128 0v16l4 6H30z"
            stroke="var(--ink)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M43 70a5 5 0 0010 0" stroke="var(--ink)" strokeWidth="3" />
        </>
      )}
      {kind === 'transactions' && (
        <>
          <rect x="28" y="26" width="40" height="46" rx="4" stroke="var(--ink)" strokeWidth="3" />
          <path d="M36 40h24M36 50h24M36 60h14" stroke="var(--ink)" strokeWidth="3" />
        </>
      )}
    </svg>
  )
}

/** Shared empty state: illustration, headline, supporting line and a CTA (#1203). */
export function EmptyState({
  illustration,
  title,
  description,
  action,
  headingRef,
  compact = false,
  children,
}: EmptyStateProps) {
  return (
    <div
      data-testid={`empty-state-${illustration}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: 12,
        padding: compact ? '32px 16px' : '64px 24px',
        ...(compact
          ? {}
          : {
              background: 'var(--surface)',
              border: '1px solid var(--ink-12)',
              borderRadius: 'var(--radius-modal)',
              boxShadow: 'var(--shadow-sm)',
              margin: '20px 0',
            }),
      }}
    >
      <Illustration kind={illustration} />
      <h2
        ref={headingRef}
        tabIndex={-1}
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: compact ? 'var(--type-body-lg)' : 'var(--type-h4)',
          color: 'var(--ink)',
          margin: 0,
          outline: 'none',
        }}
      >
        {title}
      </h2>
      <p
        style={{
          fontFamily: 'var(--font-body)',
          fontSize: compact ? 'var(--type-small)' : 'var(--type-data)',
          color: 'var(--ink-60)',
          maxWidth: 400,
          margin: 0,
        }}
      >
        {description}
      </p>
      {action && (
        <Link
          href={action.href}
          onClick={action.onClick}
          style={{
            marginTop: 8,
            display: 'inline-flex',
            alignItems: 'center',
            height: 44,
            padding: '0 22px',
            borderRadius: 'var(--radius-pill)',
            background: 'var(--button-primary-bg)',
            color: 'var(--button-primary-fg)',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-small)',
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          {action.label}
        </Link>
      )}
      {children}
    </div>
  )
}
