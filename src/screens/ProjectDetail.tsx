import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  AddressChip,
  Badge,
  Button,
  PRIMARY_CTA_SIZE,
  DemoDataBadge,
  PinIcon,
  ScoreGauge,
  ShieldAlertIcon,
  ShieldCheckIcon,
  WatchlistButton,
  YieldAlertButton,
  InfoTooltip,
} from '../components'
import { Sparkline as SparklineUnmemoized } from '../components/Sparkline'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { SectionErrorFallback } from '../components/SectionErrorFallback'
const Sparkline = memo(SparklineUnmemoized)
import { formatScore } from '../lib/score'
import { renderSanitizedProjectDescription } from '../lib/sanitizeHtml'
import { getEffectiveYield } from '../lib/yieldAlerts'
import { formatDecimal, formatMoney, formatSignedChange, PRICE_DECIMALS } from '../lib/format'
import { parseErrorCode } from '../lib/errorMessages'
import { translateContractError } from '../lib/contractErrors'
import { getExplorerUrl, isTransactionHash } from '../config/network'
import { shortAddress } from '../wallet/WalletProvider'

import { type Project } from '../data'
import {
  type MissingDetailSection,
  type ProjectDetail as ProjectDetailData,
  type ScorePoint,
} from '../data/projectDetails'
import { type MetadataVerificationStatus } from '../wallet/registry'
import { type ProjectSource } from '../lib/api'

/**
 * ProjectDetail — the full story of one project the pool funds. Hero, the
 * creator's verification, two large sun-arc scores with their on-chain history,
 * the funding timeline, and an honest pooled-model CTA. You invest in the POOL,
 * which funds this project — this surface is a window, not a checkout.
 */
export interface ProjectDetailProps {
  project: Project
  detail: ProjectDetailData
  verifiedMetadata?: MetadataVerificationStatus
  source?: ProjectSource
  onInvest: () => Promise<string>
  onBack?: () => void
  children?: React.ReactNode
}

export const ProjectDetail = memo(function ProjectDetail({
  project,
  detail,
  verifiedMetadata = 'unverified',
  source,
  onInvest,
  onBack,
  children,
}: ProjectDetailProps) {
  const t = useTranslations('ProjectDetail')
  const tTransactions = useTranslations('Components.TransactionsDrawer')
  const tc = useTranslations('Common')
  const tPrice = useTranslations('PriceHistory')
  const tErr = useTranslations('ContractErrors')
  const tErrors = useTranslations('Errors')
  const locale = useLocale()
  const isRtl = locale === 'ar'
  const [investmentUrl, setInvestmentUrl] = useState<string | null>(null)
  const [isInvesting, setIsInvesting] = useState(false)
  const [investError, setInvestError] = useState<string | null>(null)
  const isInvestingRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const handleInvest = async () => {
    if (isInvestingRef.current) return
    isInvestingRef.current = true
    setIsInvesting(true)
    setInvestError(null)

    try {
      const url = await onInvest()
      if (mountedRef.current) {
        setInvestmentUrl(url)
      }
    } catch (err) {
      if (mountedRef.current) {
        setInvestError(translateContractError(err, tErr) ?? tErrors(parseErrorCode(err) as never))
      }
    } finally {
      isInvestingRef.current = false
      if (mountedRef.current) {
        setIsInvesting(false)
      }
    }
  }

  const sectionTitle: CSSProperties = {
    fontFamily: 'var(--font-display)',
    fontWeight: 700,
    fontSize: 'var(--type-title)',
    margin: '0 0 16px',
    color: 'var(--ink)',
  }
  const cardStyle: CSSProperties = {
    background: 'var(--surface)',
    border: '1px solid var(--ink-12)',
    borderRadius: 'var(--radius-card)',
    boxShadow: 'var(--shadow-sm)',
    padding: '20px',
  }
  // Flat selectors — destructure the nested detail ONCE here instead of
  // drilling five levels (`detail.scoreHistory.credit.map`, `detail.creator.*`)
  // at every use site. Backend-only projects have no fixture sections, so the
  // fallbacks keep the page renderable even if a caller passes a partial detail.
  const missingSections = detail.missingSections ?? []
  const isMissing = (section: MissingDetailSection): boolean => missingSections.includes(section)
  const {
    name: creatorName,
    since: creatorSince,
    verified: creatorVerified,
  } = detail.creator ?? {
    name: '',
    since: '',
  }
  const { credit: creditPoints, green: greenPoints } = detail.scoreHistory ?? {
    credit: [],
    green: [],
  }
  const storyMissing = isMissing('story')
  const sanitizedStoryHtml = useMemo(
    () => (storyMissing ? '' : renderSanitizedProjectDescription(detail.story)),
    [detail.story, storyMissing],
  )
  return (
    <main id="main-content" style={{ maxWidth: 860, margin: '0 auto', padding: '40px 24px 96px' }}>
      <DemoDataBadge source={source} style={{ marginBottom: 16 }} />
      {missingSections.length > 0 && (
        <div role="status" style={{ ...cardStyle, marginBottom: 16 }}>
          {t('missingInfoNotice')}
        </div>
      )}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          style={{
            appearance: 'none',
            background: 'none',
            border: 'none',
            padding: '4px 0',
            margin: '0 0 20px',
            cursor: 'pointer',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-small)',
            fontWeight: 600,
            color: 'var(--ink-60)',
          }}
        >
          <span
            aria-hidden="true"
            style={{ display: 'inline-block', transform: isRtl ? 'scaleX(-1)' : undefined }}
          >
            {t('backAriaHidden')}
          </span>{' '}
          {t('backLabel')}
        </button>
      )}

      {/* Hero band */}
      <section
        style={{
          position: 'relative',
          minHeight: 280,
          borderRadius: 'var(--radius-card)',
          background: detail.heroGradient,
          border: '1px solid var(--ink-12)',
          boxShadow: 'var(--shadow-sm)',
          overflow: 'hidden',
          marginBottom: 28,
          padding: '16px 16px 56px 24px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Creator verification + watchlist toggle, top area */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {!isMissing('creator') && creatorVerified && (
              <Badge tone="growth" icon={<ShieldCheckIcon />}>
                {creatorSince ? t('verifiedSince', { since: creatorSince }) : t('verifiedCreator')}
              </Badge>
            )}
            {verifiedMetadata === 'verified' && (
              <Badge tone="growth" icon={<ShieldCheckIcon />}>
                {t('verifiedMetadata')}
              </Badge>
            )}
            {verifiedMetadata === 'mismatch' && (
              <Badge tone="ember" role="status" icon={<ShieldAlertIcon />}>
                {t('metadataMismatch')}
              </Badge>
            )}
            {verifiedMetadata === 'unverified' && (
              <Badge tone="neutral">{t('unverifiedMetadata')}</Badge>
            )}
          </div>
          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'center',
              flexWrap: 'wrap',
              marginInlineStart: 'auto',
            }}
          >
            <YieldAlertButton
              bondId={project.id}
              bondName={project.name}
              currentYield={getEffectiveYield(project)}
              size="md"
            />
            <WatchlistButton bondId={project.id} bondName={project.name} size="md" />
          </div>
        </div>

        {/* Project name, display font */}
        <h1
          style={{
            margin: 0,
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: 'clamp(1.8rem, 4vw, 2.6rem)',
            letterSpacing: '-0.02em',
            lineHeight: 1.1,
            color: 'var(--ink)',
            maxWidth: 560,
            paddingInlineEnd: 8,
          }}
        >
          {project.name}
        </h1>

        {/* Location pin chip, bottom-left */}
        <span
          style={{
            position: 'absolute',
            insetInlineStart: 16,
            bottom: 16,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            height: 28,
            padding: '0 12px',
            borderRadius: 'var(--radius-pill)',
            background: 'var(--surface)',
            border: '1px solid var(--ink-12)',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            fontWeight: 600,
            color: 'var(--ink)',
          }}
        >
          <PinIcon /> {project.location}
        </span>
      </section>

      {/* Creator line + story, or an explicit missing-information state */}
      <div style={{ marginBottom: 32 }}>
        <div
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-small)',
            color: 'var(--ink-60)',
            marginBottom: 10,
          }}
        >
          {isMissing('creator') ? (
            t('creatorUnavailable')
          ) : (
            <>
              {t('builtBy')} <b style={{ color: 'var(--ink)' }}>{creatorName}</b>
            </>
          )}
        </div>
        {storyMissing ? (
          <p
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-body-lg)',
              lineHeight: 1.6,
              color: 'var(--ink-60)',
              margin: 0,
              maxWidth: 640,
            }}
          >
            {t('storyUnavailable')}
          </p>
        ) : (
          <div
            className="hb-project-description"
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-body-lg)',
              lineHeight: 1.6,
              color: 'var(--ink-60)',
              margin: 0,
              maxWidth: 640,
            }}
            dangerouslySetInnerHTML={{ __html: sanitizedStoryHtml }}
          />
        )}
      </div>

      {/* Two large sun-arc scores with history */}
      <section style={{ marginBottom: 40 }}>
        <h2 style={sectionTitle}>{t('scoresTitle')}</h2>
        <div className="hb-detail-scores" style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
          <ScoreColumn
            value={project.credit}
            label={t('creditLabel')}
            history={creditPoints}
            sparkLabel={t('creditHistory')}
            onChainNote={isMissing('scoreHistory') ? '' : t('onChainNote')}
            live={source === 'registry'}
          />
          <ScoreColumn
            value={project.green}
            label={t('greenLabel')}
            history={greenPoints}
            sparkLabel={t('greenHistory')}
            onChainNote={isMissing('scoreHistory') ? '' : t('onChainNote')}
            live={source === 'registry'}
          />
        </div>
        {isMissing('scoreHistory') && (
          <p
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-caption)',
              color: 'var(--ink-60)',
              margin: '12px 0 0',
            }}
          >
            {t('scoreHistoryUnavailable')}
          </p>
        )}
      </section>

      {/* Bond pricing history */}
      <section style={{ marginBottom: 40 }}>
        <h2 style={sectionTitle}>{t('pricingTitle')}</h2>
        <div style={cardStyle}>
          {isMissing('priceHistory') ? (
            <p
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-data)',
                color: 'var(--ink-60)',
                margin: 0,
              }}
            >
              {t('priceHistoryUnavailable')}
            </p>
          ) : (
            <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
              <div
                style={{
                  flex: '1 1 240px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Sparkline
                  points={detail.priceHistory.map((p) => p.price)}
                  aria-label={t('priceHistory')}
                />
                <span
                  style={{
                    fontFamily: 'var(--font-data)',
                    fontSize: 'var(--type-data)',
                    fontWeight: 600,
                    color: 'var(--ink)',
                  }}
                >
                  {detail.priceHistory.length > 0
                    ? `${formatDecimal(
                        detail.priceHistory[detail.priceHistory.length - 1].price,
                        PRICE_DECIMALS,
                      )}${tPrice('priceUnit')}`
                    : '—'}
                </span>
                {detail.priceHistory.length > 1 && (
                  <span
                    style={{
                      fontFamily: 'var(--font-data)',
                      fontSize: 'var(--type-fine)',
                      color: 'var(--ink-40)',
                    }}
                  >
                    {formatSignedChange(
                      detail.priceHistory[0].price,
                      detail.priceHistory[detail.priceHistory.length - 1].price,
                    )}
                  </span>
                )}
                <span
                  style={{
                    fontFamily: 'var(--font-data)',
                    fontSize: 'var(--type-fine)',
                    color: 'var(--ink-40)',
                  }}
                >
                  {t('priceLabel')}
                </span>
              </div>
              <div
                style={{
                  flex: '1 1 240px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Sparkline
                  points={detail.priceHistory.map((p) => p.yield)}
                  aria-label={t('yieldHistory')}
                />
                <span
                  style={{
                    fontFamily: 'var(--font-data)',
                    fontSize: 'var(--type-data)',
                    fontWeight: 600,
                    color: 'var(--ink)',
                  }}
                >
                  {detail.priceHistory.length > 0
                    ? `${formatDecimal(detail.priceHistory[detail.priceHistory.length - 1].yield, 2)}%`
                    : '—'}
                </span>
                {detail.priceHistory.length > 1 && (
                  <span
                    style={{
                      fontFamily: 'var(--font-data)',
                      fontSize: 'var(--type-fine)',
                      color: 'var(--ink-40)',
                    }}
                  >
                    {detail.priceHistory[detail.priceHistory.length - 1].yield >=
                    detail.priceHistory[0].yield
                      ? '+'
                      : '-'}
                    {formatDecimal(
                      Math.abs(
                        detail.priceHistory[detail.priceHistory.length - 1].yield -
                          detail.priceHistory[0].yield,
                      ),
                      2,
                    )}
                    %
                  </span>
                )}
                <span
                  style={{
                    fontFamily: 'var(--font-data)',
                    fontSize: 'var(--type-fine)',
                    color: 'var(--ink-40)',
                  }}
                >
                  {t('yieldLabel')}
                </span>
                <InfoTooltip label={t('yieldHelpLabel')} content={t('yieldHelp')} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Funding timeline */}
      <section style={{ marginBottom: 40 }}>
        <h2 style={sectionTitle}>{t('fundingTitle')}</h2>
        {isMissing('fundingTimeline') ||
        (detail.fundingGoal <= 0 && detail.fundingTimeline.length === 0) ? (
          <div style={cardStyle}>
            <p
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-data)',
                color: 'var(--ink-60)',
                margin: 0,
              }}
            >
              {t('fundingUnavailable')}
            </p>
          </div>
        ) : (
          <>
            {detail.fundingGoal > 0 && (
              <div style={{ ...cardStyle, paddingBottom: 16 }}>
                {(() => {
                  const goal = detail.fundingGoal
                  const raised = detail.fundedAmount
                  const pct = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0
                  return (
                    <>
                      <div
                        style={{
                          height: 8,
                          borderRadius: 'var(--radius-pill)',
                          background: 'var(--ink-06)',
                          border: '1px solid var(--ink-12)',
                          overflow: 'hidden',
                          marginBottom: 10,
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: 'var(--solar)',
                          }}
                        />
                      </div>
                      <div
                        style={{
                          fontFamily: 'var(--font-body)',
                          fontSize: 'var(--type-small)',
                          color: 'var(--ink-60)',
                          marginBottom: 14,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: 'var(--font-data)',
                            color: 'var(--ink)',
                            fontWeight: 600,
                          }}
                        >
                          {pct}%
                        </span>{' '}
                        {t('fundingGoalLabel', {
                          raised: formatMoney(raised),
                          goal: formatMoney(goal),
                        })}
                      </div>
                    </>
                  )
                })()}
              </div>
            )}
            <div style={{ ...cardStyle, paddingTop: 0 }}>
              {detail.fundingTimeline.map((event, i) => (
                <div
                  key={event.hash}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 16,
                    padding: '14px 0',
                    borderTop: i ? '1px solid var(--ink-12)' : 'none',
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: 'var(--font-body)',
                        fontSize: 'var(--type-data)',
                        fontWeight: 600,
                        color: 'var(--ink)',
                      }}
                    >
                      {event.label}
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--font-body)',
                        fontSize: 'var(--type-caption)',
                        color: 'var(--ink-60)',
                        marginTop: 2,
                      }}
                    >
                      {event.date}
                    </div>
                  </div>
                  <div style={{ textAlign: 'end', whiteSpace: 'nowrap' }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-data)',
                        fontWeight: 600,
                        fontSize: 'var(--type-data)',
                        color: 'var(--ink)',
                        fontFeatureSettings: '"tnum" 1',
                      }}
                    >
                      {event.amount}
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--font-data)',
                        fontSize: 'var(--type-eyebrow)',
                        color: 'var(--ink-40)',
                        marginTop: 2,
                      }}
                    >
                      {(() => {
                        const explorerUrl = getExplorerUrl(event.hash)
                        if (!explorerUrl) {
                          return isTransactionHash(event.hash) ? (
                            <AddressChip
                              value={event.hash}
                              lead={4}
                              tail={4}
                              label={tTransactions('transactionHash')}
                            />
                          ) : (
                            <span title={event.hash}>{shortAddress(event.hash, 4, 4)}</span>
                          )
                        }
                        return (
                          <a
                            href={explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={event.hash}
                            style={{ color: 'inherit', textDecoration: 'none' }}
                          >
                            {shortAddress(event.hash, 4, 4)} ↗
                          </a>
                        )
                      })()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* This project's contribution + how it's calculated */}
      <section style={{ marginBottom: 40 }}>
        <h2 style={sectionTitle}>{t('contributionTitle')}</h2>
        <div style={cardStyle}>
          <p
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-data)',
              lineHeight: 1.6,
              color: 'var(--ink-60)',
              margin: '0 0 14px',
            }}
          >
            {t.rich('contributionBody', {
              b: (c) => <b style={{ color: 'var(--ink)' }}>{c}</b>,
              credit: formatScore(project.credit),
              green: formatScore(project.green),
            })}
          </p>
          <details style={{ borderTop: '1px solid var(--ink-12)', paddingTop: 14 }}>
            <summary
              style={{
                cursor: 'pointer',
                listStyle: 'none',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                fontWeight: 600,
                color: 'var(--ink)',
              }}
            >
              {t('calcSummary')}
            </summary>
            <p
              style={{
                fontFamily: 'var(--font-data)',
                fontSize: 'var(--type-caption)',
                lineHeight: 1.6,
                color: 'var(--ink-60)',
                background: 'var(--ink-06)',
                borderRadius: 'var(--radius-input)',
                padding: '12px 14px',
                margin: '12px 0 0',
              }}
            >
              {t('calcFormula')}
            </p>
          </details>
        </div>
      </section>

      {/* Primary CTA — honest pooled framing */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {investError && (
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-input)',
              background: 'rgba(179,54,27,0.07)',
              border: '1px solid rgba(179,54,27,0.18)',
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-small)',
              color: 'var(--ember)',
            }}
          >
            {investError}
          </div>
        )}
        <Button
          variant="primary"
          size={PRIMARY_CTA_SIZE}
          loading={isInvesting}
          disabled={isInvesting}
          aria-busy={isInvesting}
          onClick={handleInvest}
          style={{ width: '100%' }}
        >
          {t('investCta')}
        </Button>
        {investmentUrl && (
          <a
            href={investmentUrl}
            style={{
              display: 'block',
              textAlign: 'center',
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-small)',
              fontWeight: 600,
              color: 'var(--brand)',
              textDecoration: 'none',
            }}
          >
            View investment <span className="hb-rtl-arrow">→</span>
          </a>
        )}
        <p
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            color: 'var(--ink-60)',
            textAlign: 'center',
            margin: 0,
          }}
        >
          {t('investNote')}
        </p>
        {investmentUrl && (
          <div role="status">
            <a
              href={investmentUrl}
              style={{
                display: 'block',
                padding: '14px 20px',
                borderRadius: 'var(--radius-card)',
                background: 'var(--growth)',
                color: 'var(--surface)',
                textAlign: 'center',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-data)',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              {tc('viewInvestment')}
            </a>
          </div>
        )}
        {onBack && (
          <div style={{ textAlign: 'center' }}>
            <button
              type="button"
              onClick={onBack}
              style={{
                appearance: 'none',
                background: 'none',
                border: 'none',
                padding: '6px 0',
                cursor: 'pointer',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                fontWeight: 600,
                color: 'var(--ink-60)',
              }}
            >
              <span
                aria-hidden="true"
                style={{ display: 'inline-block', transform: isRtl ? 'scaleX(-1)' : undefined }}
              >
                {t('backAriaHidden')}
              </span>{' '}
              {t('backLabel')}
            </button>
          </div>
        )}
      </section>

      {/* Price history chart: a chart failure must not take the page down (#1215) */}
      <ErrorBoundary
        section="project-price-history"
        fallback={(reset) => (
          <SectionErrorFallback title={t('sectionPriceHistory')} onRetry={reset} />
        )}
      >
        {children}
      </ErrorBoundary>
    </main>
  )
})

const ScoreColumn = memo(function ScoreColumn({
  value,
  label,
  history,
  sparkLabel,
  onChainNote,
  live,
}: {
  value?: number
  label: string
  history: ScorePoint[]
  sparkLabel: string
  onChainNote: string
  live: boolean
}) {
  const t = useTranslations('ProjectDetail')
  const locale = useLocale()
  const values = useMemo(() => history.map((point) => point.value), [history])
  const month = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  const observationDate = (point?: ScorePoint) =>
    point?.observedAt != null
      ? month.format(point.observedAt)
      : ((!live ? point?.date : undefined) ?? t('scoreDateUnknown'))
  const latest = t('lastScoreObservation', { date: observationDate(history.at(-1)) })

  return (
    <div
      style={{
        flex: '1 1 240px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 14,
        background: 'var(--surface)',
        border: '1px solid var(--ink-12)',
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-sm)',
        padding: '24px 20px',
      }}
    >
      <ScoreGauge
        value={value}
        label={label}
        ariaValueLabel={t('scoreGaugeAria', { label, value: formatScore(value), max: 100 })}
        size={140}
        stroke={11}
      />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <Sparkline points={values} aria-label={sparkLabel} />
        <span
          style={{
            fontFamily: 'var(--font-data)',
            fontSize: 'var(--type-fine)',
            color: 'var(--ink-40)',
            textAlign: 'center',
            overflowWrap: 'anywhere',
          }}
        >
          {onChainNote}
        </span>
        {history.length > 0 ? (
          <details style={scoreObservationStyle}>
            <summary style={{ cursor: 'pointer' }}>{latest}</summary>
            <ul style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
              {history.map((point) => (
                <li key={point.hash}>
                  {observationDate(point)} · {point.value}
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <span style={scoreObservationStyle}>{latest}</span>
        )}
      </div>
    </div>
  )
})

const scoreObservationStyle: CSSProperties = {
  fontFamily: 'var(--font-data)',
  fontSize: 'var(--type-fine)',
  color: 'var(--ink-60)',
}
