'use client'

import { useRef, useState } from 'react'
import { getVirtualRange } from '../lib/virtualRange'
import { useRef } from 'react'
import { useVisibleNow } from '../hooks/useVisibleNow'
import { useLocale, useTranslations } from 'next-intl'
import { AddressChip } from './AddressChip'
import { EmptyState } from './EmptyState'
import { StatusBadge } from './StatusBadge'
import { useTransactions, type TransactionItem } from '../wallet/TransactionsProvider'
import { getExplorerTxUrl } from '../config/network'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { formatRelativeTime } from '../lib/format'
import { useLoadMore } from '../hooks/useLoadMore'

const DIALOG_LAYER = 1000

/** Rows rendered per page; "Load more" reveals the next page (#1207). */
export const TRANSACTIONS_PAGE_SIZE = 20

/** Estimated row height (px) used by the virtual list; includes the 16 px gap. */
const ROW_HEIGHT_EST = 128

export interface TransactionsDrawerProps {
  open: boolean
  onClose: () => void
}

export function TransactionsDrawer({ open, onClose }: TransactionsDrawerProps) {
  const t = useTranslations('Components.TransactionsDrawer')
  const { transactions, pendingCount, clearCompleted } = useTransactions()

  const panel = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(600)
  const { visibleCount, showMore } = useLoadMore(TRANSACTIONS_PAGE_SIZE)
  useFocusTrap(open, panel, undefined, onClose, DIALOG_LAYER)
  if (!open) return null

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    setScrollTop(el.scrollTop)
    setViewportHeight(el.clientHeight)
  }

  const virtualRange =
    transactions.length > 0
      ? getVirtualRange(transactions.length, scrollTop, viewportHeight, ROW_HEIGHT_EST, 3)
      : null
  const visible = virtualRange ? transactions.slice(virtualRange.start, virtualRange.end) : []

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: DIALOG_LAYER,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(2px)',
        }}
      />

      {/* Drawer Panel */}
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('title')}
        tabIndex={-1}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 420,
          height: '100%',
          background: 'var(--surface)',
          borderLeft: '1px solid var(--ink-12)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-4px 0 24px rgba(0, 0, 0, 0.2)',
          zIndex: 1,
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid var(--ink-12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: 'var(--type-h3)',
                margin: 0,
                color: 'var(--ink)',
              }}
            >
              {t('title')}
            </h2>
            <span
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-caption)',
                color: 'var(--ink-60)',
              }}
            >
              {pendingCount > 0 ? t('pendingCount', { count: pendingCount }) : t('sessionHistory')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeActivityPanel')}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: 24,
              cursor: 'pointer',
              color: 'var(--ink-60)',
            }}
          >
            &times;
          </button>
        </div>

        {/* Content List */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {transactions.length === 0 ? (
            <EmptyState
              compact
              illustration="transactions"
              title={t('empty')}
              description={t('emptySub')}
              action={{ label: t('emptyCta'), href: '/deposit', onClick: onClose }}
            />
          ) : virtualRange ? (
            <>
              {virtualRange.topPadding > 0 && (
                <div style={{ height: virtualRange.topPadding, flexShrink: 0 }} />
              )}
              {visible.map((tx) => (
                <TransactionRow key={tx.hash} item={tx} />
              ))}
              {virtualRange.bottomPadding > 0 && (
                <div style={{ height: virtualRange.bottomPadding, flexShrink: 0 }} />
              {remaining > 0 && (
                <button
                  type="button"
                  onClick={showMore}
                  style={{
                    alignSelf: 'center',
                    height: 40,
                    padding: '0 20px',
                    borderRadius: 'var(--radius-pill)',
                    border: '1px solid var(--ink-12)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--type-small)',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {t('loadMore', { count: Math.min(remaining, TRANSACTIONS_PAGE_SIZE) })}
                </button>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        {transactions.length > 0 && (
          <div
            style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--ink-12)',
              display: 'flex',
              justifyContent: 'flex-end',
            }}
          >
            <button
              type="button"
              onClick={clearCompleted}
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-caption)',
                fontWeight: 600,
                color: 'var(--ink-60)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {t('clearCompleted')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function TransactionRow({ item }: { item: TransactionItem }) {
  const t = useTranslations('Components.TransactionsDrawer')
  const locale = useLocale()
  const now = useVisibleNow('seconds')
  const timeAgo = formatRelativeTime(item.submittedAt, locale, now)

  return (
    <div
      style={{
        padding: 16,
        borderRadius: 'var(--radius-card)',
        border: '1px solid var(--ink-12)',
        background: 'var(--ink-03)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: 'var(--type-small)',
            fontWeight: 600,
            textTransform: 'capitalize',
            color: 'var(--ink)',
          }}
        >
          {item.kind === 'deposit'
            ? t('kindDeposit')
            : item.kind === 'withdraw'
              ? t('kindWithdraw')
              : item.kind === 'claim'
                ? t('kindClaim')
                : item.kind === 'claim_yield'
                  ? t('kindClaimYield')
                  : item.kind.replace('_', ' ')}
          {item.amount ? ` • ${item.amount} USDC` : ''}
        </span>
        <StatusBadge status={item.status} />
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 'var(--type-caption)',
          color: 'var(--ink-60)',
          fontFamily: 'var(--font-body)',
        }}
      >
        <span>{t('submitted', { timeAgo })}</span>
        {item.fee !== undefined && (
          <span>{t('estimatedMaximumFee', { fee: item.fee.toFixed(7) })}</span>
        )}
      </div>

      {item.inclusionFee !== undefined && (
        <span>{t('inclusionFee', { fee: item.inclusionFee.toFixed(7) })}</span>
      )}
      {item.resourceFee !== undefined && (
        <span>{t('resourceFee', { fee: item.resourceFee.toFixed(7) })}</span>
      )}
      <div style={{ marginTop: 4 }}>
        <AddressChip
          value={item.hash}
          explorerUrl={
            item.hash.startsWith('demo') ? undefined : getExplorerTxUrl(item.hash, item.network)
          }
          label={t('transactionHash')}
        />
      </div>

      {item.error && (
        <span
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            color: 'var(--ember)',
          }}
        >
          {item.error}
        </span>
      )}
    </div>
  )
}
