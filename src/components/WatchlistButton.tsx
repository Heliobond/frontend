'use client'

import { type MouseEvent } from 'react'
import { useTranslations } from 'next-intl'
import { IconButton, type IconButtonSize } from './IconButton'
import { StarIcon, StarFilledIcon } from './icons'
import { useToast } from './Toast'
import { useWatchlist } from '../watchlist/WatchlistProvider'

/**
 * Star toggle that adds/removes a bond from the watchlist (issue #407). Safe to
 * drop inside a clickable card — it stops propagation so the card's own click
 * doesn't also fire. Shows a transient toast on each change.
 */
export interface WatchlistButtonProps {
  /** Unique numerical identifier of the bond to toggle in the watchlist. */
  bondId: number
  /** Name of the bond displayed in feedback toast notifications. */
  bondName: string
  /** Size variant of the icon button ('sm', 'md', 'lg'). Defaults to 'sm'. */
  size?: IconButtonSize
  /** Optional callback invoked after the watchlist state changes. */
  onToggle?: (saved: boolean) => void
}

export function WatchlistButton({ bondId, bondName, size = 'sm', onToggle }: WatchlistButtonProps) {
  const t = useTranslations('Watchlist')
  const { has, toggle } = useWatchlist()
  const { toast } = useToast()
  const saved = has(bondId)

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    e.preventDefault()
    const nowSaved = toggle(bondId)
    toast({
      tone: nowSaved ? 'success' : 'neutral',
      title: nowSaved ? t('added') : t('removed'),
      message: bondName,
    })
    onToggle?.(nowSaved)
  }

  return (
    <IconButton
      variant="outline"
      size={size}
      label={saved ? t('removeLabel', { name: bondName }) : t('saveLabel', { name: bondName })}
      aria-pressed={saved}
      onClick={onClick}
      style={{
        background: 'var(--surface)',
        color: saved ? 'var(--solar)' : 'var(--ink-60)',
      }}
    >
      {saved ? <StarFilledIcon /> : <StarIcon />}
    </IconButton>
  )
}
