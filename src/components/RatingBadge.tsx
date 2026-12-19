'use client'

import { useTranslations } from 'next-intl'
import type { RiskRating } from '../data'

/** Green, amber and red tones for low, medium and high risk (#1206). */
export const RATING_TONES: Record<RiskRating, { bg: string; color: string; border: string }> = {
  low: { bg: 'rgba(34, 197, 94, 0.15)', color: '#166534', border: 'rgba(34, 197, 94, 0.45)' },
  medium: { bg: 'rgba(234, 179, 8, 0.18)', color: '#854d0e', border: 'rgba(234, 179, 8, 0.5)' },
  high: { bg: 'rgba(239, 68, 68, 0.15)', color: '#991b1b', border: 'rgba(239, 68, 68, 0.45)' },
}

export function isRiskRating(value: unknown): value is RiskRating {
  return value === 'low' || value === 'medium' || value === 'high'
}

export interface RatingBadgeProps {
  rating: RiskRating
}

/** Colour-coded risk pill. The text always names the level, so colour is never the only cue. */
export function RatingBadge({ rating }: RatingBadgeProps) {
  const t = useTranslations('Components.RatingBadge')
  const tone = RATING_TONES[rating]
  const label = rating === 'low' ? t('low') : rating === 'medium' ? t('medium') : t('high')
  return (
    <span
      data-testid="rating-badge"
      data-rating={rating}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        height: 22,
        padding: '0 8px',
        borderRadius: 'var(--radius-pill)',
        background: tone.bg,
        color: tone.color,
        border: `1px solid ${tone.border}`,
        fontFamily: 'var(--font-body)',
        fontSize: 'var(--type-caption)',
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </span>
  )
}
