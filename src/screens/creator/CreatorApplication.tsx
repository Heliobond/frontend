'use client'

import { useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Button, Tag, Card, CheckBoldIcon, FormField, FormInput } from '@/components'
import { cardTitle, subtle } from '@/theme'
import {
  PROJECT_TYPES,
  WHITELIST_CRITERIA,
  INITIAL_APPLICATION_DRAFT,
  type ApplicationDraft,
  type ApplicationStage,
  type ProjectType,
} from '@/data/creator'

const CREATOR_APPLICATION_LIMITS = {
  orgName: 2000,
  location: 5000,
  links: 10000,
} as const

/**
 * CreatorApplication — the whitelist door for project creators. Plain criteria
 * up front, a labelled form (never placeholder-as-label), an honest review
 * window, and a named-stage tracker so applicants always know where they stand.
 */
function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.length > 0 &&
      !/^\.+$/.test(parsed.hostname)
    )
  } catch {
    return false
  }
}

export interface CreatorApplicationProps {
  /** Where the tracker starts. */
  stage?: ApplicationStage
  /** Called with the form values on submit; falls back to local state. */
  onSubmit?: (values: ApplicationFormValues) => void
  /** Rejection reason, shown when stage is 'rejected'. */
  rejectionReason?: string
  /**
   * Draft owned by the creator workspace. When supplied the form is controlled,
   * so its fields survive leaving the Apply tab. Standalone use keeps a local
   * draft.
   */
  draft?: ApplicationDraft
  onDraftChange?: (draft: ApplicationDraft) => void
}

export interface ApplicationFormValues {
  orgName: string
  projectType: ProjectType
  location: string
  links: string
}

export function CreatorApplication({
  stage = 'submitted',
  onSubmit,
  rejectionReason,
  draft,
  onDraftChange,
}: CreatorApplicationProps) {
  const t = useTranslations('Creator')
  const [localDraft, setLocalDraft] = useState<ApplicationDraft>(INITIAL_APPLICATION_DRAFT)
  const draftValue = draft ?? localDraft
  const patchDraft = (patch: Partial<ApplicationDraft>) => {
    if (onDraftChange) onDraftChange({ ...draftValue, ...patch })
    else setLocalDraft((prev) => ({ ...prev, ...patch }))
  }
  const { orgName, projectType, location, links } = draftValue
  const [submitted, setSubmitted] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)

  // Once submitted locally, advance the tracker to "in review".
  const activeStage: ApplicationStage = submitted ? 'in_review' : stage

  const canSubmit = orgName.trim().length > 0 && location.trim().length > 0

  function handleSubmit() {
    const trimmedLinks = links.trim()
    const hasValidLink = trimmedLinks.length === 0 || isValidHttpUrl(trimmedLinks)
    if (!canSubmit || !hasValidLink) {
      setLinkError(trimmedLinks.length > 0 && !hasValidLink ? 'Enter a valid URL.' : null)
      return
    }
    setLinkError(null)
    const values: ApplicationFormValues = { orgName, projectType, location, links }
    if (onSubmit) onSubmit(values)
    setSubmitted(true)
  }

  return (
    <div className="hb-application-grid">
      {/* Left — criteria + tracker */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <Card>
          <h3 style={cardTitle}>{t('lookForTitle')}</h3>
          <p style={{ ...subtle, margin: '0 0 16px' }}>{t('lookForSub')}</p>
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {WHITELIST_CRITERIA.map((_, i) => (
              <li key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <CheckMark />
                <span
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--type-small)',
                    lineHeight: 1.5,
                    color: 'var(--ink)',
                  }}
                >
                  {t(`criteria${i}` as Parameters<typeof t>[0])}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h3 style={cardTitle}>{t('standTitle')}</h3>
          <Stepper
            activeStage={activeStage}
            rejectionReason={activeStage === 'rejected' ? rejectionReason : undefined}
          />
        </Card>
      </div>

      {/* Right — the form */}
      <Card>
        <h3 style={cardTitle}>{t('applyTitle')}</h3>
        <p style={{ ...subtle, margin: '0 0 20px' }}>{t('applySub')}</p>

        <FormField label={t('fieldOrg')} htmlFor="hb-org">
          <FormInput
            id="hb-org"
            type="text"
            value={orgName}
            onChange={(e) => patchDraft({ orgName: e.target.value })}
            maxLength={CREATOR_APPLICATION_LIMITS.orgName}
          />
        </FormField>

        <div style={{ marginBottom: 'var(--form-gap)' }}>
          <Label htmlFor="">{t('fieldProjectType')}</Label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {PROJECT_TYPES.map((t) => (
              <Tag
                key={t}
                selected={projectType === t}
                onClick={() => patchDraft({ projectType: t })}
              >
                {t}
              </Tag>
            ))}
          </div>
        </div>

        <FormField label={t('fieldLocation')} htmlFor="hb-loc">
          <FormInput
            id="hb-loc"
            type="text"
            value={location}
            onChange={(e) => patchDraft({ location: e.target.value })}
            maxLength={CREATOR_APPLICATION_LIMITS.location}
          />
        </FormField>

        <FormField label={t('fieldLinks')} htmlFor="hb-links">
          <FormInput
            id="hb-links"
            type="url"
            inputMode="url"
            value={links}
            onChange={(e) => {
              patchDraft({ links: e.target.value })
              if (linkError) setLinkError(null)
            }}
            maxLength={CREATOR_APPLICATION_LIMITS.links}
            aria-invalid={linkError != null}
            aria-describedby={linkError ? 'hb-links-error' : undefined}
          />
          {linkError && (
            <p
              id="hb-links-error"
              role="alert"
              style={{
                margin: 0,
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-caption)',
                color: 'var(--ember)',
              }}
            >
              {linkError}
            </p>
          )}
        </FormField>

        <div style={{ marginTop: 8 }}>
          <Button
            variant="primary"
            size="lg"
            onClick={handleSubmit}
            disabled={!canSubmit || submitted}
            reason={submitted ? t('submitAppReasonDone') : t('submitAppReason')}
            style={{ width: '100%' }}
          >
            {submitted ? t('submitAppDone') : t('submitApp')}
          </Button>
          {submitted && (
            <p style={{ ...subtle, margin: '12px 0 0', textAlign: 'center' }}>
              {t.rich('submitAppThanks', {
                b: (c: ReactNode) => (
                  <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{c}</span>
                ),
              })}
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}

function Stepper({
  activeStage,
  rejectionReason,
}: {
  activeStage: ApplicationStage
  rejectionReason?: string
}) {
  const t = useTranslations('Creator')
  const order: ApplicationStage[] = ['submitted', 'in_review', 'approved']
  const activeIndex = order.indexOf(activeStage === 'rejected' ? 'approved' : activeStage)

  // We use the ordered ids but get labels/hints from the catalog
  const stepMeta = order.map((id) => {
    const pascalId = id
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('')
    const labelKey = `step${pascalId}Label`
    const hintKey = `step${pascalId}Hint`
    return {
      id,
      label: t(labelKey as Parameters<typeof t>[0]),
      hint: t(hintKey as Parameters<typeof t>[0]),
    }
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <ol
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          alignItems: 'flex-start',
        }}
      >
        {stepMeta.map((step, i) => {
          const done = i <= activeIndex
          const last = i === stepMeta.length - 1
          return (
            <li
              key={step.id}
              style={{
                flex: last ? '0 0 auto' : 1,
                display: 'flex',
                alignItems: 'flex-start',
                minWidth: 0,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <Dot done={done} isRejected={activeStage === 'rejected' && last} />
                <div style={{ minWidth: 0, paddingInlineEnd: 8 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--type-small)',
                      fontWeight: 600,
                      color: done ? 'var(--ink)' : 'var(--ink-40)',
                    }}
                  >
                    {step.label}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--type-eyebrow)',
                      color: 'var(--ink-60)',
                      lineHeight: 1.45,
                      marginTop: 2,
                    }}
                  >
                    {step.hint}
                  </div>
                </div>
              </div>
              {!last && (
                <div
                  aria-hidden="true"
                  style={{
                    flex: 1,
                    height: 2,
                    marginTop: 9,
                    minWidth: 16,
                    background: i < activeIndex ? 'var(--solar)' : 'var(--ink-12)',
                    borderRadius: 1,
                  }}
                />
              )}
            </li>
          )
        })}
      </ol>
      {activeStage === 'rejected' && rejectionReason && (
        <div
          style={{
            marginTop: 8,
            padding: 12,
            background: 'var(--ember-12)',
            border: '1px solid var(--ember-24)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-small)',
              fontWeight: 600,
              color: 'var(--ember)',
              marginBottom: 4,
            }}
          >
            {t('rejectionReason')}:
          </div>
          <div
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--type-small)',
              color: 'var(--ink)',
              lineHeight: 1.5,
            }}
          >
            {rejectionReason}
          </div>
        </div>
      )}
    </div>
  )
}

/** Solar dot for completed stages, ember for rejected, always paired with the ink label above. */
function Dot({ done, isRejected }: { done: boolean; isRejected?: boolean }) {
  const bgColor = isRejected ? 'var(--ember)' : done ? 'var(--solar)' : 'transparent'
  const borderColor = isRejected ? 'var(--ember)' : done ? 'var(--solar)' : 'var(--ink-12)'

  return (
    <span
      aria-hidden="true"
      style={{
        width: 20,
        height: 20,
        borderRadius: '50%',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: bgColor,
        border: `1px solid ${borderColor}`,
        flexShrink: 0,
      }}
    >
      {(done || isRejected) && <CheckBoldIcon size={12} style={{ color: 'var(--ink)' }} />}
    </span>
  )
}

function CheckMark() {
  return (
    <span
      aria-hidden="true"
      style={{
        marginTop: 1,
        width: 18,
        height: 18,
        borderRadius: '50%',
        background: 'var(--ink-06)',
        border: '1px solid var(--ink-12)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <CheckBoldIcon size={11} style={{ color: 'var(--ink)' }} />
    </span>
  )
}

function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label
      htmlFor={htmlFor || undefined}
      style={{
        display: 'block',
        fontFamily: 'var(--font-body)',
        fontSize: 'var(--type-caption)',
        fontWeight: 600,
        color: 'var(--ink)',
        marginBottom: 8,
      }}
    >
      {children}
    </label>
  )
}
