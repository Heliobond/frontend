'use client'

import { useTranslations } from 'next-intl'
import type { TransactionStatus } from '../wallet/transactions'

export type StatusBadgeStatus = TransactionStatus

/** Badge colours per status, kept in one place so every card stays in step (#1213). */
export const STATUS_BADGE_TONES: Record<StatusBadgeStatus, { bg: string; color: string }> = {
  confirmed: { bg: 'rgba(34, 197, 94, 0.15)', color: 'var(--growth)' },
  pending: { bg: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' },
  timeout_pending: { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' },
  failed: { bg: 'rgba(239, 68, 68, 0.15)', color: 'var(--ember)' },
}

export interface StatusBadgeProps {
  status: StatusBadgeStatus
  /** Overrides the translated status label. */
  label?: string
}

/** Shared status pill for transaction and bond cards. */
export function StatusBadge({ status, label }: StatusBadgeProps) {
  const t = useTranslations('Components.TransactionsDrawer')
  const tone = STATUS_BADGE_TONES[status] ?? STATUS_BADGE_TONES.confirmed
  return (
    <span
      data-status={status}
      style={{
        padding: '2px 8px',
        borderRadius: 'var(--radius-pill)',
        background: tone.bg,
        color: tone.color,
        fontFamily: 'var(--font-data)',
        fontSize: 'var(--type-caption)',
        fontWeight: 600,
      }}
    >
      {label ??
        (status === 'pending'
          ? t('statusPending')
          : status === 'timeout_pending'
            ? t('statusStillPending')
            : status === 'failed'
              ? t('statusFailed')
              : t('statusConfirmed'))}
    </span>
  )
}
