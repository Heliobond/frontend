import { describe, expect, it, vi } from '@/test/bun'
import en from '../../../messages/en.json'

const nav = {
  tab: 'build',
  replace: vi.fn(),
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: (url: string) => {
      const params = new URL(url, 'http://localhost').searchParams
      nav.tab = params.get('tab') ?? 'apply'
      nav.replace(url)
    },
  }),
  useSearchParams: () => new URLSearchParams(`tab=${nav.tab}`),
}))

vi.mock('@/wallet/WalletProvider', () => ({
  useWallet: () => ({ address: null, sign: vi.fn() }),
}))

const { fireEvent, render, screen } = await import('@/test/render')
const { default: CreatorPage } = await import('./page')

function goTo(tab: string, rerender: (ui: React.ReactNode) => void) {
  fireEvent.click(
    screen.getByRole('tab', { name: en.Creator[`tab${tab}` as keyof typeof en.Creator] as string }),
  )
  rerender(<CreatorPage />)
}

describe('creator workspace drafts', () => {
  it('keeps a typed project name and story across a dashboard round trip', () => {
    nav.tab = 'build'
    const { rerender } = render(<CreatorPage />)

    fireEvent.change(screen.getByLabelText(en.Creator.fieldName), {
      target: { value: 'Sunrise Co-op Array' },
    })
    fireEvent.change(screen.getByLabelText(en.Creator.fieldStory), {
      target: { value: 'A story that must survive a tab change.' },
    })

    goTo('Dashboard', rerender)
    goTo('Build', rerender)

    expect(screen.getByLabelText(en.Creator.fieldName)).toHaveValue('Sunrise Co-op Array')
    expect(screen.getByLabelText(en.Creator.fieldStory)).toHaveValue(
      'A story that must survive a tab change.',
    )
  })

  it('keeps application fields independently of the project draft', () => {
    nav.tab = 'apply'
    const { rerender } = render(<CreatorPage />)

    fireEvent.change(screen.getByLabelText(en.Creator.fieldOrg), {
      target: { value: 'Valley Energy Cooperative' },
    })

    goTo('Build', rerender)
    goTo('Apply', rerender)
    expect(screen.getByLabelText(en.Creator.fieldOrg)).toHaveValue('Valley Energy Cooperative')

    // Typing in the project form does not disturb the application draft.
    goTo('Build', rerender)
    fireEvent.change(screen.getByLabelText(en.Creator.fieldName), {
      target: { value: 'Independent Project' },
    })
    goTo('Apply', rerender)
    expect(screen.getByLabelText(en.Creator.fieldOrg)).toHaveValue('Valley Energy Cooperative')
  })
})

describe('creator tabs keyboard navigation (#1144)', () => {
  it('navigates Apply -> Build project -> Dashboard with arrow keys and exposes tabpanel association', () => {
    nav.tab = 'apply'
    const { rerender } = render(<CreatorPage />)

    const applyTab = screen.getByRole('tab', { name: en.Creator.tabApply })
    const buildTab = screen.getByRole('tab', { name: en.Creator.tabBuild })
    const dashboardTab = screen.getByRole('tab', { name: en.Creator.tabDashboard })

    expect(applyTab).toHaveAttribute('aria-selected', 'true')
    expect(applyTab).toHaveAttribute('tabindex', '0')
    expect(buildTab).toHaveAttribute('tabindex', '-1')
    expect(dashboardTab).toHaveAttribute('tabindex', '-1')

    const applyPanel = screen.getByRole('tabpanel')
    expect(applyPanel).toHaveAttribute('id', applyTab.getAttribute('aria-controls'))
    expect(applyPanel).toHaveAttribute('aria-labelledby', applyTab.getAttribute('id'))

    applyTab.focus()
    fireEvent.keyDown(applyTab, { key: 'ArrowRight' })
    rerender(<CreatorPage />)

    expect(document.activeElement).toBe(buildTab)
    expect(buildTab).toHaveAttribute('aria-selected', 'true')
    expect(buildTab).toHaveAttribute('tabindex', '0')
    const buildPanel = screen.getByRole('tabpanel')
    expect(buildPanel).toHaveAttribute('id', buildTab.getAttribute('aria-controls'))
    expect(buildPanel).toHaveAttribute('aria-labelledby', buildTab.getAttribute('id'))

    fireEvent.keyDown(buildTab, { key: 'ArrowRight' })
    rerender(<CreatorPage />)

    expect(document.activeElement).toBe(dashboardTab)
    expect(dashboardTab).toHaveAttribute('aria-selected', 'true')
    expect(dashboardTab).toHaveAttribute('tabindex', '0')
    const dashboardPanel = screen.getByRole('tabpanel')
    expect(dashboardPanel).toHaveAttribute('id', dashboardTab.getAttribute('aria-controls'))
    expect(dashboardPanel).toHaveAttribute('aria-labelledby', dashboardTab.getAttribute('id'))

    // Wrapping around and navigating backward
    fireEvent.keyDown(dashboardTab, { key: 'ArrowRight' })
    rerender(<CreatorPage />)
    expect(document.activeElement).toBe(applyTab)
    expect(applyTab).toHaveAttribute('aria-selected', 'true')

    fireEvent.keyDown(applyTab, { key: 'ArrowLeft' })
    rerender(<CreatorPage />)
    expect(document.activeElement).toBe(dashboardTab)
    expect(dashboardTab).toHaveAttribute('aria-selected', 'true')
  })
})
