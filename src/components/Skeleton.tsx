import type { CSSProperties } from 'react'

/**
 * Content-shaped loading placeholders (#1204). Sections that know the shape of
 * what they will show use these instead of a spinner, so nothing jumps when
 * the data arrives. All are `aria-hidden`: pair them with a status message.
 */
export function pulse(delay = '0s'): CSSProperties {
  return {
    background: 'var(--ink-06)',
    animation: `hb-pulse 1.4s ease-in-out ${delay} infinite`,
    borderRadius: 6,
  }
}

/** Placeholder matching a `StatBlock` (label line over a large value). */
export function StatBlockSkeleton({ delay = '0s' }: { delay?: string }) {
  return (
    <div
      aria-hidden="true"
      data-testid="stat-skeleton"
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <div style={{ height: 12, width: '45%', ...pulse(delay) }} />
      <div style={{ height: 32, width: '70%', ...pulse(delay) }} />
    </div>
  )
}

/** Card-shaped placeholder matching `ProjectCard`'s layout. */
export function ProjectCardSkeleton() {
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
