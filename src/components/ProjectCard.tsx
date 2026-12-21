import { useState, type CSSProperties, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import PropTypes from 'prop-types'
import { ScoreGauge } from './ScoreGauge'
import { PinIcon } from './icons'
import { formatBasisPoints, formatMoney, getLocaleCode } from '../lib/format'
import { RatingBadge, isRiskRating } from './RatingBadge'
import type { RiskRating } from '../data'

/**
 * Heliobond ProjectCard — a project in the living atlas. Photo, name, location,
 * the two sun-arc scores, funding received from the vault, and a verified
 * timestamp. Honest about the pooled model — it links to the project, it is
 * not a checkout.
 */
export interface ProjectCardProps {
  /** The project name / title displayed on the card header. */
  name: string
  /** The geographic location of the project (e.g. "Nevada, USA"). */
  location: string
  /** Optional URL or path to the project background hero image. */
  image?: string
  /** Solar credit score rating (0-100); `undefined` shows as unavailable. */
  credit?: number
  /** Environmental/green rating (0-100); `undefined` shows as unavailable. */
  green?: number
  /** Optional status shown on either gauge until a score is assigned. */
  unratedScoreLabel?: string
  /** Human-readable string representing total funded amount (e.g. "$1.2M"). */
  funded?: string
  /** Label for the funding display section (e.g. "Total Funded"). */
  fundedLabel?: string
  /** Time elapsed since last verification (e.g. "2d ago"). */
  verifiedAgo?: string
  /** Explicit label for the verification badge; defaults to `verifiedAgo`. */
  verifiedLabel?: string
  /** Callback fired when the user clicks or selects the project card. */
  onOpen?: () => void
  /** Optional inline CSS style overrides for the card container. */
  style?: CSSProperties
  /** Target funding goal in USD for calculating the progress bar percentage. */
  fundingGoal?: number
  /** Amount already raised in USD for calculating the progress bar percentage. */
  fundedAmount?: number
  /** Optional control pinned to the top-right of the hero (e.g. watchlist star). */
  action?: ReactNode
  /** Risk rating; a colour-coded badge is shown only when defined (#1206). */
  riskRating?: RiskRating
  /**
   * Coupon rate as stored by the contract, in basis points (`750` = 7.50 %).
   * Shown as a percentage with two decimals; omitted when undefined (#1171).
   */
  couponRateBps?: number
  /** Label for the coupon rate row; defaults to "Coupon". */
  couponLabel?: string
}

export function ProjectCard({
  name,
  location,
  image,
  credit,
  green,
  unratedScoreLabel,
  funded,
  fundedLabel = '',
  verifiedAgo,
  verifiedLabel,
  onOpen,
  style,
  fundingGoal,
  fundedAmount,
  action,
  riskRating,
  couponRateBps,
  couponLabel = 'Coupon',
}: ProjectCardProps) {
  const t = useTranslations('Common')
  const locale = useLocale()
  const [hover, setHover] = useState(false)
  const couponRate = formatBasisPoints(couponRateBps)
  const resolvedVerifiedLabel = verifiedLabel ?? verifiedAgo
  const showProgress =
    typeof fundedAmount === 'number' && typeof fundingGoal === 'number' && fundingGoal > 0
  const fundedPct = showProgress ? Math.min(100, Math.round((fundedAmount / fundingGoal) * 100)) : 0

  const progressLabel = showProgress
    ? t('fundingProgress', {
        percent: new Intl.NumberFormat(getLocaleCode(locale), { style: 'percent' }).format(
          fundedPct / 100,
        ),
        goal: formatMoney(fundingGoal, { appLocale: locale }),
      })
    : undefined

  return (
    <article
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        background: 'var(--surface)',
        border: '1px solid var(--ink-12)',
        borderRadius: 'var(--radius-card)',
        boxShadow: hover ? 'var(--shadow-md)' : 'var(--shadow-sm)',
        overflow: 'hidden',
        cursor: onOpen ? 'pointer' : 'default',
        transform: hover && onOpen ? 'translateY(-2px)' : 'none',
        transition:
          'box-shadow var(--dur-modal) var(--ease-out), transform var(--dur-modal) var(--ease-out)',
        minWidth: 0,
        ...style,
      }}
    >
      {onOpen && (
        <button
          type="button"
          aria-label={name}
          onClick={onOpen}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            border: 0,
            borderRadius: 'inherit',
            background: 'transparent',
            cursor: 'pointer',
            outlineOffset: -4,
          }}
        />
      )}
      <div
        style={{
          height: 168,
          background: image
            ? undefined
            : 'radial-gradient(120% 120% at 70% 10%, var(--solar-24), var(--ink-06))',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {image && (
          <img
            src={image}
            alt=""
            loading="lazy"
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        )}
        {action && (
          <div style={{ position: 'absolute', top: 12, insetInlineEnd: 12, zIndex: 2 }}>
            {action}
          </div>
        )}
        <span
          style={{
            position: 'absolute',
            insetInlineStart: 12,
            bottom: 12,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            height: 26,
            padding: '0 10px',
            borderRadius: 'var(--radius-pill)',
            background: 'var(--surface)',
            border: '1px solid var(--ink-12)',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            fontWeight: 'var(--font-weight-semibold)',
            color: 'var(--ink)',
          }}
        >
          <PinIcon /> {location}
        </span>
      </div>

      <div style={{ padding: 20 }}>
        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 'var(--font-weight-semibold)',
            fontSize: 'var(--type-h4)',
            lineHeight: 1.2,
            margin: '0 0 14px',
            letterSpacing: '-0.01em',
            whiteSpace: 'normal',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word',
          }}
        >
          {name}
        </h3>

        {isRiskRating(riskRating) && (
          <div style={{ margin: '-6px 0 14px' }}>
            <RatingBadge rating={riskRating} />
          </div>
        )}

        <div style={{ display: 'flex', gap: 18, marginBottom: 16 }}>
          <ScoreGauge
            value={credit}
            unratedLabel={unratedScoreLabel}
            label={t('creditScore')}
            size={84}
            stroke={7}
          />
          <ScoreGauge
            value={green}
            unratedLabel={unratedScoreLabel}
            label={t('greenScore')}
            size={84}
            stroke={7}
          />
        </div>

        {couponRate && (
          <div
            data-testid="bond-card-coupon"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              marginBottom: 14,
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-caption)',
              color: 'var(--ink-60)',
            }}
          >
            <span>{couponLabel}</span>
            <span
              style={{
                fontFamily: 'var(--font-data)',
                fontWeight: 'var(--font-weight-semibold)',
                color: 'var(--ink)',
              }}
            >
              {couponRate}
            </span>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            paddingTop: 14,
            borderTop: '1px solid var(--ink-12)',
          }}
        >
          <div>
            <div
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-eyebrow)',
                color: 'var(--ink-60)',
                marginBottom: 2,
              }}
            >
              {fundedLabel}
            </div>
            <div
              style={{
                fontFamily: 'var(--font-data)',
                fontWeight: 'var(--font-weight-semibold)',
                fontSize: 'var(--type-body-lg)',
                color: 'var(--ink)',
              }}
            >
              {funded}
            </div>
            {showProgress && (
              <div style={{ marginTop: 10 }}>
                <div
                  role="progressbar"
                  aria-valuenow={fundedPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={progressLabel}
                  style={{
                    height: 6,
                    borderRadius: 'var(--radius-pill)',
                    background: 'var(--progress-track)',
                    border: '1px solid var(--ink-12)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${fundedPct}%`,
                      height: '100%',
                      background: 'var(--progress-fill)',
                    }}
                  />
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-data)',
                    fontSize: 'var(--type-fine)',
                    color: 'var(--ink-40)',
                    marginTop: 4,
                  }}
                >
                  {progressLabel}
                </div>
              </div>
            )}
          </div>
          {resolvedVerifiedLabel && (
            <span
              style={{
                fontFamily: 'var(--font-data)',
                fontSize: 11.5,
                color: 'var(--ink-40)',
                whiteSpace: 'nowrap',
              }}
            >
              {resolvedVerifiedLabel} ↑
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

ProjectCard.propTypes = {
  name: PropTypes.string.isRequired,
  location: PropTypes.string.isRequired,
  image: PropTypes.string,
  credit: PropTypes.number,
  green: PropTypes.number,
  unratedScoreLabel: PropTypes.string,
  funded: PropTypes.string,
  fundedLabel: PropTypes.string,
  verifiedAgo: PropTypes.string,
  verifiedLabel: PropTypes.string,
  onOpen: PropTypes.func,
  style: PropTypes.object,
  fundingGoal: PropTypes.number,
  fundedAmount: PropTypes.number,
  action: PropTypes.node,
  riskRating: PropTypes.oneOf(['low', 'medium', 'high']),
  couponRateBps: PropTypes.number,
  couponLabel: PropTypes.string,
}

/** Alias for ProjectCard (#309) */
export const BondCard = ProjectCard
export type BondCardProps = ProjectCardProps
