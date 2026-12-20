import { act, render, renderHook } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from '@/test/bun'
import type { Project } from '../data'
import type { YieldAlert } from '../lib/yieldAlerts'
import en from '../../messages/en.json'
import fr from '../../messages/fr.json'

const { toastMock, getProjectsMock, getProjectMock } = {
  toastMock: vi.fn(),
  getProjectsMock: vi.fn<() => Promise<Project[]>>(),
  getProjectMock: vi.fn<(id: number) => Promise<{ project: Project } | null>>(),
}

vi.mock('../components/Toast', () => ({
  useToast: () => ({ toast: toastMock }),
}))

vi.mock('../lib/api', () => ({
  getProjects: getProjectsMock,
  getProject: getProjectMock,
}))

const { getAlerts, writeAlerts } = await import('../lib/yieldAlerts')
const { selectProjects } = await import('../state/selectors')
const { YieldAlertProvider, resolveAlertProjects, useYieldAlerts } =
  await import('./YieldAlertProvider')

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <NextIntlClientProvider locale="en" messages={en}>
    <YieldAlertProvider>{children}</YieldAlertProvider>
  </NextIntlClientProvider>
)

const makeAlert = (overrides: Partial<YieldAlert> = {}): YieldAlert => ({
  id: 'alert-1',
  bondId: selectProjects()[0].id,
  bondName: 'Test bond',
  threshold: -100000,
  operator: 'above',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

const makeLiveProject = (overrides: Partial<Project> = {}): Project => ({
  ...selectProjects()[0],
  id: 9001,
  name: 'Live Registry Solar Bond',
  credit: 92,
  green: 96,
  ...overrides,
})

describe('YieldAlertProvider', () => {
  beforeEach(() => {
    localStorage.clear()
    writeAlerts([])
    toastMock.mockClear()
    getProjectsMock.mockReset().mockResolvedValue(selectProjects())
    getProjectMock.mockReset().mockResolvedValue(null)
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  })

  it('does not register an interval without alerts and starts one when an alert is added', () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval')
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval')
    const { result, unmount } = renderHook(useYieldAlerts, { wrapper })

    expect(setIntervalSpy).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)

    let alert!: YieldAlert
    act(() => {
      alert = result.current.add(makeAlert().bondId, 'Test bond', -100000, 'above')
    })
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 60_000)
    expect(result.current.getAlertsForBond(alert.bondId)).toEqual([alert])
    expect(result.current.hasAlertForBond(alert.bondId)).toBe(true)

    act(() => result.current.update(alert.id, 10, 'below'))
    expect(getAlerts()[0]).toMatchObject({ threshold: 10, operator: 'below' })
    act(() => result.current.remove(alert.id))
    expect(result.current.count).toBe(0)
    expect(clearIntervalSpy).toHaveBeenCalled()
    unmount()
  })

  it('uses the selected language for an existing alert after a locale switch', async () => {
    writeAlerts([makeAlert()])
    const { rerender } = render(
      <NextIntlClientProvider locale="en" messages={en}>
        <YieldAlertProvider>{null}</YieldAlertProvider>
      </NextIntlClientProvider>,
    )

    rerender(
      <NextIntlClientProvider locale="fr" messages={fr}>
        <YieldAlertProvider>{null}</YieldAlertProvider>
      </NextIntlClientProvider>,
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })

    expect(toastMock).toHaveBeenCalledTimes(1)
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: fr.YieldAlert.triggeredToastTitle,
        message: expect.stringContaining('Le rendement de Test bond'),
      }),
    )
  })

  it('skips hidden-tab evaluations and evaluates immediately when the tab becomes visible', async () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval')
    writeAlerts([makeAlert()])
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    const { unmount } = renderHook(useYieldAlerts, { wrapper })

    expect(setIntervalSpy).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(toastMock).not.toHaveBeenCalled()

    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await Promise.resolve()
    })

    expect(toastMock).toHaveBeenCalledTimes(1)
    expect(getAlerts()[0].lastTriggeredAt).toBeDefined()
    unmount()
  })

  it('evaluates alerts for live project IDs absent from the bundled demo catalog (#1139)', async () => {
    const liveOnlyProject = makeLiveProject({ id: 9001, credit: 90, green: 94 }) // yield: 92
    getProjectsMock.mockResolvedValue([liveOnlyProject])
    writeAlerts([
      makeAlert({
        id: 'live-only-alert',
        bondId: 9001,
        bondName: liveOnlyProject.name,
        threshold: 85,
        operator: 'above',
      }),
    ])

    const { unmount } = renderHook(useYieldAlerts, { wrapper })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(getProjectsMock).toHaveBeenCalledTimes(1)
    expect(toastMock).toHaveBeenCalledTimes(1)
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining(liveOnlyProject.name),
      }),
    )
    expect(getAlerts()[0].lastTriggeredAt).toBeDefined()
    unmount()
  })

  it('evaluates overlapping project IDs against live catalog scores instead of demo data (#1139)', async () => {
    const demoProject = selectProjects()[0]
    // Demo yield is (credit + green) / 2; set live yield to 20 so threshold 50 above must NOT fire,
    // even if demo yield exceeds 50.
    const liveOverride = makeLiveProject({
      id: demoProject.id,
      name: demoProject.name,
      credit: 20,
      green: 20,
    })
    getProjectsMock.mockResolvedValue([liveOverride])
    writeAlerts([
      makeAlert({
        id: 'overlap-alert',
        bondId: demoProject.id,
        bondName: demoProject.name,
        threshold: 50,
        operator: 'above',
      }),
    ])

    const { unmount } = renderHook(useYieldAlerts, { wrapper })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(toastMock).not.toHaveBeenCalled()
    expect(getAlerts()[0].lastTriggeredAt).toBeUndefined()
    unmount()
  })

  it('resolves live project IDs outside the initial catalog page via getProject (#1139)', async () => {
    const firstPageProject = makeLiveProject({ id: 101, credit: 50, green: 50 })
    const secondPageProject = makeLiveProject({
      id: 202,
      name: 'Page 2 Bond',
      credit: 96,
      green: 98,
    })
    getProjectsMock.mockResolvedValue([firstPageProject])
    getProjectMock.mockResolvedValue({ project: secondPageProject })

    const alerts = [
      makeAlert({
        id: 'page-2-alert',
        bondId: 202,
        bondName: secondPageProject.name,
        threshold: 90,
        operator: 'above',
      }),
    ]
    writeAlerts(alerts)

    const resolved = await resolveAlertProjects(alerts, getProjectsMock, getProjectMock)
    expect(resolved.map((p) => p.id)).toEqual([101, 202])

    const { unmount } = renderHook(useYieldAlerts, { wrapper })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(getProjectMock).toHaveBeenCalledWith(202)
    expect(toastMock).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('skips evaluation without falling back to demo data when live catalog fetch fails (#1139)', async () => {
    getProjectsMock.mockRejectedValue(new Error('Horizon unavailable'))
    writeAlerts([makeAlert()])

    const { unmount } = renderHook(useYieldAlerts, { wrapper })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(toastMock).not.toHaveBeenCalled()
    expect(getAlerts()[0].lastTriggeredAt).toBeUndefined()
    unmount()
  })
})
