'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Button, TransactionsDrawer, useToast } from '../components'
import { useLocaleSwitcher } from '../i18n/LocaleProvider'
import { LOCALE_LABELS, LOCALE_NAMES, type Locale } from '../i18n/config'
import { useWallet, shortAddress } from '../wallet/WalletProvider'
import { useTransactions } from '../wallet/TransactionsProvider'
import { useTheme } from '../theme/ThemeProvider'
import { NETWORK_PASSPHRASE, networkLabel, getExplorerAccountUrl } from '../config/network'
import { useHorizonHealth } from '../hooks/useHorizonHealth'
import { networkMismatchMessage } from '../wallet/networkGuard'
import { CheckIcon, CopyIcon } from '../components/icons'

/** "Testnet", "Standalone", … — shown as a persistent pill on non-mainnet builds (#611). */
const NETWORK_NAME = networkLabel(NETWORK_PASSPHRASE)

const Mark = dynamic(() => import('../brand/Mark').then((m) => m.Mark), {
  ssr: false,
})

/**
 * TopBar — persistent nav rendered by the root layout. Analemma mark + Explore /
 * How it works / Learn / Creator, network status dot, preferences menu (theme +
 * language), Connect (or the connected wallet pill). Active state derives from the
 * route (and a scroll-spy for the landing anchors); connection from the wallet.
 */
const NAV = [
  { href: '/explore', key: 'explore' },
  { href: '/#how', key: 'how' },
  { href: '/#verify', key: 'learn' },
  { href: '/creator', key: 'creator' },
] as const

export function TopBar() {
  const pathname = usePathname()
  const router = useRouter()
  const t = useTranslations('Nav')
  useLocaleSwitcher()
  const {
    connected,
    address,
    connecting,
    syncing,
    restoring,
    isDemo,
    networkMismatch,
    walletNetworkPassphrase,
    checkWalletNetwork,
  } = useWallet()
  const { pendingCount, transactions } = useTransactions()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  const { isOnline: networkOnline } = useHorizonHealth()

  useEffect(() => {
    router.prefetch('/connect')
  }, [router])

  useEffect(() => {
    // The route is an external navigation signal; close the transient menu
    // after navigation so it cannot remain open over the next page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      // A nested popup (preferences) handles its own Escape and marks it
      // handled; only an unhandled Escape dismisses the whole panel.
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setMobileMenuOpen(false)
        mobileMenuButtonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mobileMenuOpen])

  // Theme state starts 'light' on server/first render (to avoid a hydration
  // mismatch), so the toggle icon can't be trusted until after mount — a
  // dark-mode user would briefly see the wrong icon. Gate it on `mounted`.
  const [mounted, setMounted] = useState(false)
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), [])

  // Scroll-spy for the anchor nav items (How it works / Learn). usePathname()
  // drops the hash, so observe the landing sections instead. SSR-safe.
  const [activeHash, setActiveHash] = useState('')
  useEffect(() => {
    if (pathname !== '/') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveHash('')
      return
    }
    const sections = ['how', 'verify']
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (!sections.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (top) setActiveHash(`#${top.target.id}`)
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    sections.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [pathname])

  const activityControl = (connected || transactions.length > 0) && (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      aria-label={t('activityHistory')}
      title={t('activityHistory')}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '6px 12px',
        borderRadius: 'var(--radius-pill)',
        border: pendingCount > 0 ? '1px solid rgba(59, 130, 246, 0.4)' : '1px solid var(--ink-12)',
        background: pendingCount > 0 ? 'rgba(59, 130, 246, 0.1)' : 'var(--surface)',
        color: pendingCount > 0 ? '#3b82f6' : 'var(--ink)',
        fontFamily: 'var(--font-data)',
        fontSize: 'var(--type-caption)',
        fontWeight: 600,
        cursor: 'pointer',
        transition: 'all var(--dur-press) var(--ease-out)',
      }}
    >
      {pendingCount > 0 && (
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: '#3b82f6',
            animation: 'hb-pulse 1.4s ease-in-out infinite',
          }}
        />
      )}
      {pendingCount > 0 ? `${pendingCount} Pending` : 'Activity'}
    </button>
  )
  const accountControl =
    connected && address ? (
      <WalletMenu address={address} isDemo={isDemo} syncing={syncing || restoring || connecting} />
    ) : (
      <Button
        variant="primary"
        size="md"
        loading={(connecting || syncing || restoring) && networkOnline}
        onClick={() => router.push('/connect')}
      >
        {t('connect')}
      </Button>
    )

  return (
    <>
      <header className="hb-topbar">
        <Link href="/" aria-label={t('brandHome')} className="hb-topbar__home">
          {mounted && pathname === '/' ? <Mark /> : null}
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 21,
              letterSpacing: '-0.01em',
              color: 'var(--ink)',
            }}
          >
            heliobond
          </span>
        </Link>

        <nav className="hb-topbar-nav hb-topbar__nav">
          {NAV.map(({ href, key }) => {
            const active = href.includes('#')
              ? pathname === '/' && activeHash === href.slice(href.indexOf('#'))
              : pathname === href
            return (
              <Link
                key={key}
                href={href}
                aria-current={active ? 'page' : undefined}
                style={{
                  textDecoration: 'none',
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-pill)',
                  fontFamily: 'var(--font-body)',
                  fontSize: 14.5,
                  fontWeight: 500,
                  color: active ? 'var(--ink)' : 'var(--ink-60)',
                }}
              >
                {t(key)}
              </Link>
            )
          })}
        </nav>

        <div className="hb-topbar__actions">
          <NetworkPill passphrase={NETWORK_PASSPHRASE} />

          <span
            role="status"
            aria-label={networkOnline ? t('networkOnline', { name: NETWORK_NAME }) : t('offline')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontFamily: 'var(--font-data)',
              fontSize: 12,
              color: networkOnline ? 'var(--ink-60)' : '#fff',
              background: networkOnline ? 'transparent' : 'var(--ember)',
              borderRadius: networkOnline ? 0 : 'var(--radius-pill)',
              padding: networkOnline ? 0 : '4px 10px',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: networkOnline ? 'var(--growth)' : '#fff',
                boxShadow: networkOnline ? '0 0 0 3px var(--growth-12)' : 'none',
              }}
            />
            {networkOnline ? null : t('offline')}
          </span>

          <PreferencesDropdown />

          {activityControl}
          {accountControl}
        </div>

        <button
          ref={mobileMenuButtonRef}
          type="button"
          className="hb-mobile-menu-button"
          aria-label={t('openSiteMenu')}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-site-menu"
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          Menu
        </button>

        {mobileMenuOpen && (
          <nav
            id="mobile-site-menu"
            className="hb-mobile-menu-panel"
            aria-label={t('openSiteMenu')}
          >
            {NAV.map(({ href, key }) => (
              <Link
                key={key}
                href={href}
                onClick={() => setMobileMenuOpen(false)}
                className="hb-mobile-menu-link"
              >
                {t(key)}
              </Link>
            ))}
            <div className="hb-mobile-menu-actions">
              <PreferencesDropdown />
              {activityControl}
              {accountControl}
            </div>
          </nav>
        )}
        <TransactionsDrawer open={drawerOpen} onClose={closeDrawer} />
      </header>
      {!networkOnline && (
        <div
          role="alert"
          style={{
            position: 'sticky',
            top: 68,
            zIndex: 199,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '8px 16px',
            background: 'var(--ember)',
            color: '#fff',
            fontFamily: 'var(--font-body)',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          {t('offlineCached')}
        </div>
      )}
      {networkMismatch && walletNetworkPassphrase && (
        <div
          role="alert"
          data-testid="network-mismatch"
          style={{
            position: 'sticky',
            top: 68,
            zIndex: 199,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: 12,
            padding: '8px 16px',
            background: 'var(--ember)',
            color: '#fff',
            fontFamily: 'var(--font-body)',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <span>
            {networkMismatchMessage(walletNetworkPassphrase, NETWORK_PASSPHRASE)}{' '}
            {t('signingBlocked')}
          </span>
          <button
            type="button"
            onClick={() => void checkWalletNetwork()}
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 13,
              fontWeight: 600,
              padding: '4px 12px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid #fff',
              background: 'transparent',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            {t('checkAgain')}
          </button>
        </div>
      )}
    </>
  )
}

/**
 * Persistent network pill ("TESTNET", "STANDALONE", …) on every non-mainnet
 * build, so nobody mistakes test balances for real ones (#611).
 */
export function NetworkPill({ passphrase }: { passphrase: string }) {
  const t = useTranslations('Nav')
  const name = networkLabel(passphrase)
  if (name === 'Mainnet') return null
  return (
    <span
      data-testid="network-pill"
      title={t('networkPillTitle', { name })}
      style={{
        fontFamily: 'var(--font-data)',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.08em',
        color: 'var(--ink)',
        background: 'var(--solar-12)',
        border: '1px solid var(--solar)',
        borderRadius: 'var(--radius-pill)',
        padding: '3px 10px',
        whiteSpace: 'nowrap',
      }}
    >
      {name.toUpperCase()}
    </span>
  )
}

const iconBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 38,
  height: 38,
  borderRadius: 'var(--radius-pill)',
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  color: 'var(--ink-60)',
} as const

const preferenceHeadingStyle: CSSProperties = {
  padding: '4px 10px',
  fontFamily: 'var(--font-data)',
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: 'var(--ink-40)',
}

function preferenceItemStyle(selected: boolean): CSSProperties {
  return {
    display: 'block',
    width: '100%',
    textAlign: 'start',
    border: 'none',
    cursor: 'pointer',
    padding: '9px 10px',
    borderRadius: 'var(--radius-input)',
    fontFamily: 'var(--font-body)',
    fontSize: 14,
    fontWeight: selected ? 600 : 500,
    color: selected ? 'var(--ink)' : 'var(--ink-60)',
    background: 'transparent',
  }
}

function PreferencesDropdown() {
  const t = useTranslations('Nav')
  const { locale, switchLocale } = useLocaleSwitcher()
  const { toast } = useToast()
  const { preference, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    if (open) {
      const timer = setTimeout(
        () => menuRef.current?.querySelector<HTMLElement>('[role="menuitemradio"]')?.focus(),
        0,
      )
      return () => clearTimeout(timer)
    }
  }, [open])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    )
    if (!items.length) return
    const focused = document.activeElement
    const idx = items.findIndex((item) => item === focused)

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(idx + 1) % items.length].focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(idx - 1 + items.length) % items.length].focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0].focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1].focus()
    } else if (e.key === 'Escape') {
      // Mark handled so an enclosing panel (mobile site nav) stays open.
      e.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('preferences')}
        title={t('preferences')}
        style={iconBtnStyle}
      >
        <SettingsIcon />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-orientation="vertical"
          onKeyDown={handleKeyDown}
          style={{
            position: 'absolute',
            top: 48,
            insetInlineEnd: 0,
            minWidth: 200,
            background: 'var(--surface)',
            border: '1px solid var(--ink-12)',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-md)',
            padding: 6,
            zIndex: 400,
          }}
        >
          <div role="group" aria-label={t('theme')}>
            <div aria-hidden="true" style={preferenceHeadingStyle}>
              {t('theme')}
            </div>
            {(['system', 'light', 'dark'] as const).map((option) => (
              <button
                key={option}
                role="menuitemradio"
                aria-checked={option === preference}
                tabIndex={-1}
                type="button"
                onClick={() => setTheme(option)}
                style={preferenceItemStyle(option === preference)}
              >
                {t(`themeOptions.${option}`)}
              </button>
            ))}
          </div>
          <div
            role="separator"
            style={{ height: 1, background: 'var(--ink-12)', margin: '6px 0' }}
          />
          <div role="group" aria-label={t('language')}>
            <div aria-hidden="true" style={preferenceHeadingStyle}>
              {t('language')}
            </div>
            {(Object.keys(LOCALE_LABELS) as Locale[]).map((code) => (
              <button
                key={code}
                role="menuitemradio"
                aria-checked={code === locale}
                tabIndex={-1}
                type="button"
                onClick={() => {
                  void switchLocale(code).then((result) => {
                    if (result === 'applied') setOpen(false)
                    if (result === 'failed') {
                      toast({ tone: 'error', title: t('languageLoadFailed') })
                    }
                  })
                }}
                style={preferenceItemStyle(code === locale)}
              >
                <span lang={code}>{LOCALE_NAMES[code]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  )
}
/** The connected wallet pill + its account menu (incl. Disconnect / sign out). */
function WalletMenu({
  address,
  isDemo,
  syncing = false,
}: {
  address: string
  isDemo: boolean
  syncing?: boolean
}) {
  const t = useTranslations('Nav')
  const { toast } = useToast()
  const router = useRouter()
  const { disconnect } = useWallet()
  const explorerUrl = getExplorerAccountUrl(address)

  useEffect(() => {
    router.prefetch('/watchlist')
    router.prefetch('/portfolio')
  }, [router])

  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)

  // Closing the menu resets the confirm step. Adjusting during render is React's
  // sanctioned way to reset state for a changed prop (#598).
  const [wasMenuOpen, setWasMenuOpen] = useState(false)
  if (wasMenuOpen !== open) {
    setWasMenuOpen(open)
    if (!open) setConfirming(false)
  }
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | HTMLAnchorElement | null)[]>([])
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
      if (cancelTimerRef.current) {
        clearTimeout(cancelTimerRef.current)
      }
    }
  }, [])

  // Focus first item when menu opens; restore trigger focus when it closes.
  const prevOpen = useRef(false)
  useEffect(() => {
    if (open && !prevOpen.current) {
      setTimeout(() => itemRefs.current[0]?.focus(), 0)
    }
    if (!open && prevOpen.current) {
      triggerRef.current?.focus()
    }
    prevOpen.current = open
  }, [open])

  useEffect(() => {
    if (open) {
      const onDown = (e: MouseEvent) => {
        if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
      }
      document.addEventListener('mousedown', onDown)
      return () => document.removeEventListener('mousedown', onDown)
    }
    // Closing cancels a pending confirm-reset so it cannot fire on a later open.
    if (cancelTimerRef.current) {
      clearTimeout(cancelTimerRef.current)
      cancelTimerRef.current = null
    }
  }, [open])

  const copy = async () => {
    let success = false
    if (navigator?.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(address)
        success = true
      } catch {
        success = false
      }
    }
    if (!success) {
      try {
        const textarea = document.createElement('textarea')
        textarea.value = address
        textarea.style.position = 'fixed'
        textarea.style.top = '0'
        textarea.style.left = '0'
        textarea.style.width = '2em'
        textarea.style.height = '2em'
        textarea.style.padding = '0'
        textarea.style.border = 'none'
        textarea.style.outline = 'none'
        textarea.style.boxShadow = 'none'
        textarea.style.background = 'transparent'
        document.body.appendChild(textarea)
        textarea.focus()
        textarea.select()
        success = document.execCommand('copy')
        document.body.removeChild(textarea)
      } catch {
        success = false
      }
    }

    if (success) {
      setCopied(true)
      toast({
        tone: 'success',
        title: t('copied'),
        message: address,
      })
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
      timeoutRef.current = setTimeout(() => {
        setCopied(false)
        timeoutRef.current = null
      }, 1400)
    }
  }

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = itemRefs.current.filter(
      (el): el is HTMLButtonElement | HTMLAnchorElement => el !== null,
    )
    if (!items.length) return
    const focused = document.activeElement
    const idx = items.indexOf(focused as HTMLButtonElement)

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(idx + 1) % items.length].focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(idx - 1 + items.length) % items.length].focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0].focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1].focus()
    } else if (e.key === 'Escape') {
      if (confirming) {
        setConfirming(false)
        if (cancelTimerRef.current) {
          clearTimeout(cancelTimerRef.current)
          cancelTimerRef.current = null
        }
      } else {
        setOpen(false)
      }
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  // Reset item refs array before each render so stale refs don't linger
  // eslint-disable-next-line react-hooks/refs
  itemRefs.current = []

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('account')}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: 'var(--surface)',
          border: '1px solid var(--ink-12)',
          borderRadius: 'var(--radius-pill)',
          height: 40,
          padding: '0 6px 0 14px',
          cursor: 'pointer',
        }}
      >
        <span style={{ fontFamily: 'var(--font-data)', fontSize: 13, color: 'var(--ink)' }}>
          {shortAddress(address)}
        </span>
        {syncing ? (
          <span
            role="status"
            aria-label={t('syncing')}
            title={t('syncing')}
            style={{
              width: 16,
              height: 16,
              border: '2px solid var(--ink-20, rgba(0,0,0,0.2))',
              borderTopColor: 'var(--solar)',
              borderRadius: '50%',
              animation: 'hb-spin 0.8s linear infinite',
              display: 'inline-block',
              marginInline: 6,
            }}
          />
        ) : (
          <span
            style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--solar)' }}
          />
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-orientation="vertical"
          onKeyDown={handleMenuKeyDown}
          style={{
            position: 'absolute',
            top: 48,
            insetInlineEnd: 0,
            minWidth: 224,
            background: 'var(--surface)',
            border: '1px solid var(--ink-12)',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-md)',
            padding: 6,
            zIndex: 400,
          }}
        >
          <div
            style={{ padding: '8px 10px 6px', display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            <span
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, position: 'relative' }}
            >
              <span style={{ fontFamily: 'var(--font-data)', fontSize: 12.5, color: 'var(--ink)' }}>
                {shortAddress(address, 6, 6)}
              </span>
              {/* One-tap copy next to the address (#1205); the menu item below stays for keyboard users. */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="wallet-copy-icon"
                aria-label={t('copyAddress')}
                title={copied ? t('copied') : t('copyAddress')}
                onClick={copy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 24,
                  height: 24,
                  padding: 0,
                  border: 'none',
                  borderRadius: 6,
                  background: 'transparent',
                  color: copied ? 'var(--growth)' : 'var(--ink-60)',
                  cursor: 'pointer',
                }}
              >
                {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              </button>
              {copied && (
                <span
                  role="status"
                  style={{
                    position: 'absolute',
                    insetInlineEnd: 0,
                    top: -26,
                    padding: '2px 8px',
                    borderRadius: 6,
                    background: 'var(--ink)',
                    color: 'var(--surface)',
                    fontFamily: 'var(--font-body)',
                    fontSize: 11.5,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t('copiedTooltip')}
                </span>
              )}
            </span>
            <span
              style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'var(--ink-40)' }}
            >
              {isDemo ? t('demoSession') : `${t('activeWallet')} · ${NETWORK_NAME}`}
            </span>
          </div>
          <div style={{ height: 1, background: 'var(--ink-12)', margin: '4px 0' }} />
          <MenuItem
            ref={(el) => {
              itemRefs.current.push(el)
            }}
            onClick={() => {
              setOpen(false)
              router.push('/watchlist')
            }}
          >
            {t('watchlist')}
          </MenuItem>
          <MenuItem
            ref={(el) => {
              itemRefs.current.push(el)
            }}
            onClick={() => {
              setOpen(false)
              router.push('/portfolio')
            }}
          >
            {t('portfolio')}
          </MenuItem>
          <MenuItem
            ref={(el) => {
              itemRefs.current.push(el)
            }}
            onClick={copy}
          >
            {copied ? t('copied') : t('copyAddress')}
          </MenuItem>
          {!isDemo && explorerUrl && (
            <MenuLink
              ref={(el) => {
                itemRefs.current.push(el)
              }}
              href={explorerUrl}
            >
              {t('viewOnExplorer')}
            </MenuLink>
          )}
          {confirming ? (
            <div
              style={{
                padding: '8px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <p
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 13,
                  lineHeight: 1.45,
                  color: 'var(--ink-60)',
                  margin: 0,
                }}
              >
                {t('disconnectConfirmBody')}
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  ref={(el) => {
                    itemRefs.current.push(el)
                  }}
                  onClick={() => {
                    if (cancelTimerRef.current) {
                      clearTimeout(cancelTimerRef.current)
                      cancelTimerRef.current = null
                    }
                    disconnect()
                    setConfirming(false)
                    setOpen(false)
                    router.push('/')
                  }}
                  style={{
                    ...menuItemStyle,
                    flex: 1,
                    background: 'var(--ember)',
                    color: '#fff',
                    fontWeight: 600,
                  }}
                >
                  {t('disconnectConfirm')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  ref={(el) => {
                    itemRefs.current.push(el)
                  }}
                  onClick={() => {
                    if (cancelTimerRef.current) {
                      clearTimeout(cancelTimerRef.current)
                      cancelTimerRef.current = null
                    }
                    setConfirming(false)
                  }}
                  style={{
                    ...menuItemStyle,
                    flex: 1,
                    background: 'var(--ink-06)',
                    color: 'var(--ink)',
                  }}
                >
                  {t('disconnectCancel')}
                </button>
              </div>
            </div>
          ) : (
            <MenuItem
              ref={(el) => {
                itemRefs.current.push(el)
              }}
              tone="ember"
              onClick={() => {
                setConfirming(true)
                cancelTimerRef.current = setTimeout(() => {
                  setConfirming(false)
                  cancelTimerRef.current = null
                }, 10000)
              }}
            >
              {t('disconnect')}
            </MenuItem>
          )}
        </div>
      )}
    </div>
  )
}

const MenuItem = function MenuItem({
  children,
  onClick,
  tone,
  ref: _ref,
}: {
  children: ReactNode
  onClick: () => void
  tone?: 'ember'
  ref?: ((el: HTMLButtonElement | null) => void) | null
}) {
  const [hover, setHover] = useState(false)
  return (
    <button
      role="menuitem"
      tabIndex={-1}
      ref={_ref}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...menuItemStyle,
        background: hover ? 'var(--ink-06)' : 'transparent',
        color: tone === 'ember' ? 'var(--ember)' : 'var(--ink)',
      }}
    >
      {children}
    </button>
  )
}

const MenuLink = function MenuLink({
  children,
  href,
  ref: _ref,
}: {
  children: ReactNode
  href: string
  ref?: ((el: HTMLAnchorElement | null) => void) | null
}) {
  const [hover, setHover] = useState(false)
  return (
    <a
      role="menuitem"
      tabIndex={-1}
      ref={_ref}
      href={href}
      target="_blank"
      rel="noreferrer"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...menuItemStyle,
        textDecoration: 'none',
        background: hover ? 'var(--ink-06)' : 'transparent',
        color: 'var(--ink)',
      }}
    >
      {children} ↗
    </a>
  )
}

const menuItemStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'start',
  border: 'none',
  cursor: 'pointer',
  padding: '9px 10px',
  borderRadius: 'var(--radius-input)',
  fontFamily: 'var(--font-body)',
  fontSize: 14,
  fontWeight: 500,
}
