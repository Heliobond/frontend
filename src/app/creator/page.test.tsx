import { afterEach, describe, expect, it, vi } from '@/test/bun'
import en from '../../../messages/en.json'

const CREATOR = 'GCOQ4JRRUC7SBUXLKYXFCZPJWTKDFTULI6DOGB75DZNAVGIST3BNC6UX'
const TX_HASH = 'a'.repeat(64)

const nav = {
  tab: 'build',
  replace: vi.fn(),
}

const wallet: { address: string | null; sign: ReturnType<typeof vi.fn> } = {
  address: null,
  sign: vi.fn(),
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
  useWallet: () => wallet,
}))

const builders = await import('@/wallet/createProject')
const { CreateProjectError } = builders
const { act, fireEvent, render, screen, waitFor } = await import('@/test/render')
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

describe('creator project publish across tab switches (#1140)', () => {
  afterEach(() => {
    wallet.address = null
    vi.restoreAllMocks()
  })

  it('preserves an in-flight publish across tab switches and submits only once', async () => {
    wallet.address = CREATOR
    nav.tab = 'build'

    let resolveSubmit!: (value: { projectId: number; hash: string }) => void
    const submitPromise = new Promise<{ projectId: number; hash: string }>((resolve) => {
      resolveSubmit = resolve
    })

    vi.spyOn(builders, 'simulateCreateProject').mockResolvedValue(42)
    const submitSpy = vi.spyOn(builders, 'submitCreateProject').mockReturnValue(submitPromise)

    const { rerender } = render(<CreatorPage />)

    fireEvent.change(screen.getByLabelText(en.Creator.fieldMetadataUri), {
      target: { value: 'ipfs://bafyproject' },
    })

    const publishButton = () => screen.getByRole('button', { name: en.Creator.publishCta })
    await waitFor(() => expect(publishButton()).toBeEnabled())

    fireEvent.click(publishButton())
    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: en.Creator.publishing })).toBeDisabled()

    // Switch away to Dashboard and return to Build while submission is still pending
    goTo('Dashboard', rerender)
    goTo('Build', rerender)

    const pendingButton = screen.getByRole('button', { name: en.Creator.publishing })
    expect(pendingButton).toBeDisabled()
    fireEvent.click(pendingButton)
    expect(submitSpy).toHaveBeenCalledTimes(1)

    // Resolving the original submission updates the restored Build panel
    await act(async () => {
      resolveSubmit({ projectId: 42, hash: TX_HASH })
      await submitPromise
    })

    expect(await screen.findByText('Project #42 is on-chain.')).toBeInTheDocument()
    expect(submitSpy).toHaveBeenCalledTimes(1)
  })

  it('restores failure feedback when a publish rejects while on another tab', async () => {
    wallet.address = CREATOR
    nav.tab = 'build'

    let rejectSubmit!: (reason?: unknown) => void
    const submitPromise = new Promise<{ projectId: number; hash: string }>((_, reject) => {
      rejectSubmit = reject
    })

    vi.spyOn(builders, 'simulateCreateProject').mockResolvedValue(42)
    const submitSpy = vi.spyOn(builders, 'submitCreateProject').mockReturnValue(submitPromise)

    const { rerender } = render(<CreatorPage />)

    fireEvent.change(screen.getByLabelText(en.Creator.fieldMetadataUri), {
      target: { value: 'ipfs://bafyproject' },
    })

    const publishButton = () => screen.getByRole('button', { name: en.Creator.publishCta })
    await waitFor(() => expect(publishButton()).toBeEnabled())

    fireEvent.click(publishButton())
    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1))

    goTo('Dashboard', rerender)

    await act(async () => {
      rejectSubmit(new CreateProjectError('uri', 'Error(Contract, #29)', 29))
      await submitPromise.catch(() => {})
    })

    goTo('Build', rerender)

    expect(await screen.findByText(en.Creator.publishUriRejected)).toBeInTheDocument()
    expect(submitSpy).toHaveBeenCalledTimes(1)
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
