'use client'

import { type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Badge } from './Badge'
import { shouldShowDemoBadge, type ProjectSource } from '../lib/api'

/**
 * DemoDataBadge — shows a "Demo data" indicator when the app is running in demo mode,
 * or when the displayed item's source is explicitly 'demo'.
 * Renders nothing when not in demo mode or when data comes from live source.
 */
export function DemoDataBadge({
  children,
  source,
  show,
  ...props
}: {
  children?: ReactNode
  source?: ProjectSource
  show?: boolean
} & Record<string, unknown>) {
  const t = useTranslations('Common')
  const isDemo =
    show !== undefined
      ? show
      : source !== undefined
        ? source === 'demo'
        : shouldShowDemoBadge(source)
  if (!isDemo) return null
  return (
    <Badge tone="testnet" {...props}>
      {children ?? t('demoData')}
    </Badge>
  )
}
