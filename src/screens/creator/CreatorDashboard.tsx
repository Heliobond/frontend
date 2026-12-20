'use client'

import { useLocale, useTranslations } from 'next-intl'
import { StatBlock, ScoreGauge, Badge, Card, Sparkline } from '@/components'
import {
  cardTitleLg as cardTitle,
  subtleBlock,
  cardInner,
  scoreColumn,
  sectionHeaderTop,
  sectionHeaderBottom,
} from '@/theme'
import {
  CREATOR_DASHBOARD,
  type CreatorDashboard as CreatorDashboardModel,
  type OracleUpdate,
} from '@/data/creator'
import { formatMoney, formatNumber } from '@/lib/format'
import { getExplorerUrl } from '@/config/network'

/**
 * CreatorDashboard — the creator's calm read on their project. Funding received,
 * the two live oracle scores, tiny score-history sparklines, an honest "what the
 * oracle evaluates" panel so the path to a better score is never mysterious, and
 * a feed of recent oracle updates that each link to the Stellar explorer.
 */
export interface CreatorDashboardProps {
  data?: CreatorDashboardModel
  isSample?: boolean
}

export function CreatorDashboard({ data, isSample }: CreatorDashboardProps) {
  const locale = useLocale()
  const t = useTranslations('Creator')
  const isBundledSample = isSample ?? (!data || data === CREATOR_DASHBOARD)
  const resolvedData = data ?? CREATOR_DASHBOARD
  const fundedPct =
    resolvedData.fundingGoal > 0
      ? Math.round((resolvedData.fundingReceived / resolvedData.fundingGoal) * 100)
      : 0
  const fundingCaption = t('dashGoalDeployed', {
    pct: fundedPct,
    goal: formatNumber(resolvedData.fundingGoal, { appLocale: locale }),
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {isBundledSample && (
        <Card
          role="status"
          data-testid="creator-dashboard-sample-notice"
          style={{
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            background: 'var(--ink-04)',
          }}
        >
          <Badge tone="solar">{t('dashSampleBadge')}</Badge>
          <p
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-small)',
              lineHeight: 1.5,
              color: 'var(--ink-60)',
              margin: 0,
            }}
          >
            {t('dashSampleNotice')}
          </p>
        </Card>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: 'var(--type-h4)',
            margin: 0,
            color: 'var(--ink)',
            letterSpacing: '-0.01em',
          }}
        >
          {resolvedData.projectName}
        </h3>
        {isBundledSample && <Badge tone="solar">{t('dashSampleBadge')}</Badge>}
        <span
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-small)',
            color: 'var(--ink-60)',
          }}
        >
          {resolvedData.location}
        </span>
      </div>

      {/* Top row — funding + the two scores */}
      <div
        style={{
          display: 'grid',
          gap: 24,
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
          alignItems: 'stretch',
        }}
      >
        <Card>
          <StatBlock
            label={t('dashFunding')}
            value={formatMoney(resolvedData.fundingReceived, { includeSymbol: true })}
            size="lg"
          />
          <div style={{ marginTop: 16 }}>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.max(0, fundedPct))}
              aria-valuetext={fundingCaption}
              aria-label={t('dashFunding')}
              style={{
                height: 8,
                borderRadius: 'var(--radius-pill)',
                background: 'var(--ink-06)',
                border: '1px solid var(--ink-12)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, Math.max(0, fundedPct))}%`,
                  height: '100%',
                  background: 'var(--solar)',
                  /* The fill's leading edge is drawn in ink so the boundary is
                     legible without perceiving the solar hue at all — the bar
                     still reads in greyscale, under a colour-vision deficiency,
                     or with forced colours on. Solar therefore decorates the
                     value; it never carries it alone. */
                  borderInlineEnd:
                    fundedPct > 0 && fundedPct < 100 ? '2px solid var(--ink)' : undefined,
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <div
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-caption)',
                color: 'var(--ink-60)',
                marginTop: 8,
              }}
            >
              {fundingCaption}
            </div>
          </div>
        </Card>

        <Card style={cardInner}>
          <div style={sectionHeaderTop}>
            <h4 style={cardTitle}>{t('dashOracleScores')}</h4>
            <span
              style={{
                fontFamily: 'var(--font-data)',
                fontSize: 'var(--type-eyebrow)',
                color: 'var(--ink-40)',
              }}
            >
              {t('dashVerified', { ago: resolvedData.verifiedAgo })}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 20, justifyContent: 'center', flexWrap: 'wrap' }}>
            <div style={scoreColumn}>
              <ScoreGauge
                value={resolvedData.creditScore}
                label={t('dashCreditLabel')}
                size={96}
                stroke={8}
              />
              <Sparkline points={resolvedData.creditHistory} aria-label={t('dashCreditTrend')} />
            </div>
            <div style={scoreColumn}>
              <ScoreGauge
                value={resolvedData.greenScore}
                label={t('dashGreenLabel')}
                size={96}
                stroke={8}
              />
              <Sparkline points={resolvedData.greenHistory} aria-label={t('dashGreenTrend')} />
            </div>
          </div>
        </Card>
      </div>

      {/* Bottom row — what the oracle evaluates + recent updates */}
      <div
        style={{
          display: 'grid',
          gap: 24,
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
          alignItems: 'start',
        }}
      >
        <Card>
          <h4 style={cardTitle}>{t('dashOracleEvalTitle')}</h4>
          <p style={subtleBlock}>{t('dashOracleEvalSub')}</p>
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            {resolvedData.oracleFactors.map((f) => (
              <li key={f.factor} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <Badge tone={f.metric === 'green' ? 'growth' : 'neutral'}>
                  {f.metric === 'green' ? t('dashMetricGreen') : t('dashMetricCredit')}
                </Badge>
                <div>
                  <div
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--type-small)',
                      fontWeight: 600,
                      color: 'var(--ink)',
                    }}
                  >
                    {f.factor}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--type-caption)',
                      color: 'var(--ink-60)',
                      lineHeight: 1.45,
                      marginTop: 2,
                    }}
                  >
                    {f.detail}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card style={cardInner}>
          <div style={sectionHeaderBottom}>
            <h4 style={cardTitle}>{t('dashUpdatesTitle')}</h4>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--ink-40)' }}>
              {t('dashUpdatesLink')}
            </span>
          </div>
          {resolvedData.recentUpdates.map((u, i) => (
            <UpdateRow key={u.tx} update={u} first={i === 0} />
          ))}
        </Card>
      </div>
    </div>
  )
}

interface UpdateRowProps {
  update: OracleUpdate
  first: boolean
}

function UpdateRow({ update, first }: UpdateRowProps) {
  const t = useTranslations('Creator')
  const up = update.to >= update.from
  const metricKey = update.metric === 'green' ? 'dashMetricGreenLabel' : 'dashMetricCreditLabel'
  const metricLabel = t(metricKey)
  const explorerUrl = getExplorerUrl(update.tx)
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        padding: '12px 0',
        borderTop: first ? 'none' : '1px solid var(--ink-12)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div
          style={{
            fontFamily: 'var(--font-data)',
            fontSize: 'var(--type-small)',
            color: 'var(--ink)',
            fontFeatureSettings: '"tnum" 1',
          }}
        >
          {metricLabel} {update.from}{' '}
          <span aria-hidden="true" style={{ color: 'var(--ink-40)' }}>
            →
          </span>{' '}
          {update.to}{' '}
          <span style={{ color: up ? 'var(--growth)' : 'var(--ember)', fontWeight: 600 }}>
            {up ? '↑' : '↓'}
          </span>
        </div>
        <div
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-eyebrow)',
            color: 'var(--ink-60)',
          }}
        >
          {update.date}
        </div>
      </div>
      {explorerUrl ? (
        <a
          href={explorerUrl}
          target="_blank"
          rel="noreferrer"
          style={{
            fontFamily: 'var(--font-data)',
            fontSize: 'var(--type-eyebrow)',
            color: 'var(--ink-40)',
            whiteSpace: 'nowrap',
            textDecoration: 'none',
          }}
        >
          {update.tx} ↗
        </a>
      ) : (
        <span
          style={{
            fontFamily: 'var(--font-data)',
            fontSize: 'var(--type-eyebrow)',
            color: 'var(--ink-40)',
            whiteSpace: 'nowrap',
          }}
        >
          {update.tx}
        </span>
      )}
    </div>
  )
}
