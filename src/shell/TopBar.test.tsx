import { beforeEach, describe, expect, it, vi } from '@/test/bun'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  usePathname: () => '/explore',
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn(), refresh }),
}))

const wallet = {
  connected: false,
  address: null as string | null,
  connecting: false,
  isDemo: false,
  disconnect: vi.fn(),
}
vi.mock('../wallet/WalletProvider', () => ({
  useWallet: () => wallet,
  shortAddress: (address: string) => address,
}))

const { fireEvent, render, screen, waitFor, within } = await import('@/test/render')
const catalog = await import('../i18n/loadMessages')
const { TopBar } = await import('./TopBar')

class MockIntersectionObserver {
  observe() {}
  disconnect() {}
}

Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  value: MockIntersectionObserver,
})

describe('TopBar preferences menu', () => {
  beforeEach(() => {
    localStorage.removeItem('hb-theme')
    document.cookie = 'NEXT_LOCALE=en;path=/'
    refresh.mockClear()
  })

  const openMenu = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Preferences' }))
    return screen.findByRole('menu')
  }

  it('announces a stored dark preference and lets users return to System', async () => {
    localStorage.setItem('hb-theme', 'dark')

    render(<TopBar />)
    await openMenu()
    const themes = within(screen.getByRole('group', { name: 'Theme' }))
    const dark = themes.getByRole('menuitemradio', { name: 'Dark' })
    const system = themes.getByRole('menuitemradio', { name: 'System' })
    expect(dark).toHaveAttribute('aria-checked', 'true')
    expect(system).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(system)
    expect(system).toHaveAttribute('aria-checked', 'true')
    expect(dark).toHaveAttribute('aria-checked', 'false')
    expect(localStorage.getItem('hb-theme')).toBeNull()

    const light = themes.getByRole('menuitemradio', { name: 'Light' })
    fireEvent.click(light)
    expect(light).toHaveAttribute('aria-checked', 'true')
    expect(system).toHaveAttribute('aria-checked', 'false')
    expect(localStorage.getItem('hb-theme')).toBe('light')
  })

  it('keeps the last working language selected after a load failure and lets users retry', async () => {
    const load = vi
      .spyOn(catalog, 'loadMessages')
      .mockRejectedValueOnce(new Error('Chunk unavailable'))

    try {
      render(<TopBar />)
      const menu = await openMenu()
      const french = within(menu).getByRole('menuitemradio', { name: 'Français' })
      const english = within(menu).getByRole('menuitemradio', { name: 'English' })

      fireEvent.click(french)
      expect(
        await screen.findByText('Could not load that language. Please try again.'),
      ).toBeInTheDocument()
      expect(english).toHaveAttribute('aria-checked', 'true')
      expect(document.cookie).toContain('NEXT_LOCALE=en')
      expect(refresh).not.toHaveBeenCalled()

      fireEvent.click(french)
      await waitFor(() => expect(document.documentElement.lang).toBe('fr'))
      expect(document.cookie).toContain('NEXT_LOCALE=fr')
      expect(refresh).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('menu')).toBeNull()
    } finally {
      load.mockRestore()
    }
  })

  it('moves focus with the arrow keys and closes on Escape', async () => {
    render(<TopBar />)
    const menu = await openMenu()
    const items = within(menu).getAllByRole('menuitemradio')

    await waitFor(() => expect(items[0]).toHaveFocus())
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(items[1]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'End' })
    expect(items[items.length - 1]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.getByRole('button', { name: 'Preferences' })).toHaveFocus()
  })
})

describe('TopBar mobile navigation (#714, #1074)', () => {
  it('opens the mobile navigation disclosure with all primary destinations and closes on Escape', () => {
    render(<TopBar />)
    const toggle = screen.getByRole('button', { name: 'Open site menu' })
    fireEvent.click(toggle)

    const nav = screen.getByRole('navigation', { name: 'Open site menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // Ordinary links in Tab order, not a menu that would owe arrow-key handling.
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument()
    for (const label of ['explore', 'how', 'learn', 'creator']) {
      expect(within(nav).getByRole('link', { name: new RegExp(label, 'i') })).toBeInTheDocument()
    }

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('navigation', { name: 'Open site menu' })).not.toBeInTheDocument()
    expect(toggle).toHaveFocus()
  })

  it('closes the preferences popup on Escape first and keeps the site navigation open', () => {
    render(<TopBar />)
    const toggle = screen.getByRole('button', { name: 'Open site menu' })
    fireEvent.click(toggle)
    const nav = screen.getByRole('navigation', { name: 'Open site menu' })

    fireEvent.click(within(nav).getByRole('button', { name: 'Preferences' }))
    const popup = within(nav).getByRole('menu')
    fireEvent.keyDown(popup, { key: 'Escape' })

    expect(within(nav).queryByRole('menu')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Open site menu' })).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'Preferences' })).toHaveFocus()

    // A second Escape, with no popup open, then dismisses the navigation.
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('navigation', { name: 'Open site menu' })).not.toBeInTheDocument()
    expect(toggle).toHaveFocus()
  })
})

it('identifies the connected account as the active wallet', async () => {
  wallet.connected = true
  wallet.address = 'GBQHWXVZ2K4M6N8P3R5T7W9YA2C4E6G8J3L5Q7S9U2X4Z6B8D1F3H59XQ'
  try {
    render(<TopBar />)
    fireEvent.click(screen.getByRole('button', { name: 'Account' }))
    const menu = await screen.findByRole('menu')

    expect(within(menu).getByText(/Active wallet/)).toBeInTheDocument()
    expect(within(menu).getByText(wallet.address)).toBeInTheDocument()
  } finally {
    wallet.connected = false
    wallet.address = null
  }
})

it('copies the wallet address from the icon next to it and confirms (#1205)', async () => {
  wallet.connected = true
  wallet.address = 'GBQHWXVZ2K4M6N8P3R5T7W9YA2C4E6G8J3L5Q7S9U2X4Z6B8D1F3H59XQ'
  const writeText = vi.fn().mockResolvedValue(undefined)
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<TopBar />)
    fireEvent.click(screen.getByRole('button', { name: 'Account' }))
    const menu = await screen.findByRole('menu')
    fireEvent.click(within(menu).getByTestId('wallet-copy-icon'))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(wallet.address))
    expect(await within(menu).findByText('Copied!')).toBeInTheDocument()
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original)
    else delete (navigator as { clipboard?: unknown }).clipboard
    wallet.connected = false
    wallet.address = null
  }
})
