'use client'

import { useTranslations } from 'next-intl'
import type { RiskRating } from '../data'

/**
 * Green, amber and red tones for low, medium and high risk (#1206). Values are
 * design tokens from `styles/tokens/colors.css` so the badge follows the theme
 * (#1292).
 */
export const RATING_TONES: Record<RiskRating, { bg: string; color: string; border: string }> = {
  low: {
    bg: 'var(--rating-low-bg)',
    color: 'var(--rating-low-fg)',
    border: 'var(--rating-low-border)',
  },
  medium: {
    bg: 'var(--rating-medium-bg)',
    color: 'var(--rating-medium-fg)',
    border: 'var(--rating-medium-border)',
  },
  high: {
    bg: 'var(--rating-high-bg)',
    color: 'var(--rating-high-fg)',
    border: 'var(--rating-high-border)',
  },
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
