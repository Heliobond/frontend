'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useTranslations } from 'next-intl'
import {
  getAlerts,
  getServerAlerts,
  setAlerts as commitAlerts,
  subscribeAlerts,
  evaluateAlerts,
  generateAlertId,
  isValidAlert,
  mergeAlerts,
  type YieldAlert,
  type AlertOperator,
} from '../lib/yieldAlerts'
import type { Project } from '../data'
import * as api from '../lib/api'
import { useToast } from '../components/Toast'
import { useRemoteSync } from '../session/useRemoteSync'
import { formatDecimal } from '../lib/format'
import { ALERT_EVAL_INTERVAL_MS } from '../lib/polling'

interface YieldAlertContextValue {
  /** All saved alerts, most-recently-added last. */
  alerts: YieldAlert[]
  /** Total number of alerts. */
  count: number
  /** Add a new yield alert. Returns the created alert. */
  add: (bondId: number, bondName: string, threshold: number, operator: AlertOperator) => YieldAlert
  /** Remove an alert by its id. */
  remove: (alertId: string) => void
  /** Update an existing alert's threshold and/or operator. */
  update: (alertId: string, threshold: number, operator: AlertOperator) => void
  /** Get all alerts for a specific bond. */
  getAlertsForBond: (bondId: number) => YieldAlert[]
  /** Check if a bond has any alerts set. */
  hasAlertForBond: (bondId: number) => boolean
}

const YieldAlertContext = createContext<YieldAlertContextValue | null>(null)

/**
 * Read and manage the user's yield alerts (#1298).
 *
 * Alerts are persisted in `localStorage` (and synced across devices once the
 * wallet session is signed in) by {@link YieldAlertProvider}, which also evaluates them
 * against the live project catalog every {@link ALERT_EVAL_INTERVAL_MS} while
 * the tab is visible and shows a toast when one fires. This hook is the only
 * way components should read or change that state.
 *
 * @returns An object with this shape:
 * - `alerts: YieldAlert[]` — every saved alert, most recently added last. Each
 *   carries `id`, `bondId`, `bondName`, `threshold` (a percentage, `5` = 5 %),
 *   `operator` (`'above' | 'below'`), `createdAt` and, once it has fired,
 *   `lastTriggeredAt` (ISO strings).
 * - `count: number` — `alerts.length`, for badges.
 * - `add(bondId, bondName, threshold, operator): YieldAlert` — creates,
 *   persists and returns a new alert.
 * - `remove(alertId): void` — deletes the alert with that id; unknown ids are
 *   ignored.
 * - `update(alertId, threshold, operator): void` — changes an existing alert's
 *   threshold and operator, stamps `updatedAt`, and clears `lastTriggeredAt` so the
 *   edited alert can fire again.
 * - `getAlertsForBond(bondId): YieldAlert[]` — the alerts for one bond (empty
 *   array when none).
 * - `hasAlertForBond(bondId): boolean` — whether that bond has any alert.
 *
 * `add`, `remove` and `update` keep the same identity for the provider's
 * lifetime; `getAlertsForBond` and `hasAlertForBond` change whenever `alerts`
 * does.
 *
 * @throws {Error} When called outside a `<YieldAlertProvider>`.
 *
 * @example
 * const { hasAlertForBond, add } = useYieldAlerts()
 * if (!hasAlertForBond(bond.id)) add(bond.id, bond.name, 8, 'above')
 *
 * @returns Yield-alert state and actions for adding, removing, and checking alerts.
 */
export function useYieldAlerts(): YieldAlertContextValue {
  const ctx = useContext(YieldAlertContext)
  if (!ctx) throw new Error('useYieldAlerts must be used within <YieldAlertProvider>')
  return ctx
}

const EVAL_INTERVAL_MS = ALERT_EVAL_INTERVAL_MS

/**
 * Load the live project catalog for background alert evaluation (#1139).
 * Falls back per missing bondId to `loadProject` so projects beyond the first
 * catalog page are still evaluated, while never falling back to demo data if
 * the live catalog request fails.
 */
export async function resolveAlertProjects(
  alerts: readonly YieldAlert[],
  loadCatalog: () => Promise<Project[]> = api.getProjects,
  loadProject:
    ((id: number) => Promise<{ project: Project } | null>) | undefined = typeof api.getProject ===
  'function'
    ? api.getProject
    : undefined,
): Promise<Project[]> {
  const catalog = await loadCatalog()
  const knownIds = new Set(catalog.map((project) => project.id))
  const missingIds = [
    ...new Set(
      alerts
        .filter(isValidAlert)
        .map((alert) => alert.bondId)
        .filter((bondId) => !knownIds.has(bondId)),
    ),
  ]

  if (missingIds.length === 0 || !loadProject) {
    return catalog
  }

  const extra = await Promise.all(
    missingIds.map(async (id) => {
      try {
        const result = await loadProject(id)
        return result?.project ?? null
      } catch {
        return null
      }
    }),
  )

  const resolved = [...catalog]
  for (const project of extra) {
    if (project && !knownIds.has(project.id)) {
      knownIds.add(project.id)
      resolved.push(project)
    }
  }
  return resolved
}

/**
 * Holds the yield alert state and mirrors it to localStorage. The list is read
 * through an external store, so the first client render already matches the
 * server HTML and no hydration pass is needed. Evaluates saved alerts while
 * the page is visible, firing toasts for triggered ones.
 */
export function YieldAlertProvider({ children }: { children: ReactNode }) {
  const alerts = useSyncExternalStore(subscribeAlerts, getAlerts, getServerAlerts)
  const { toast } = useToast()
  const t = useTranslations('YieldAlert')
  // Read by callbacks and the interval below, which must not re-subscribe
  // whenever the list changes. Kept in sync after commit instead of during render.
  const alertsRef = useRef(alerts)

  // Persist + commit helper.
  const commit = useCallback((next: YieldAlert[]) => {
    alertsRef.current = next
    commitAlerts(next)
  }, [])

  // Mirror list changes that came from outside this component (another tab, a
  // storage repair) so the callbacks and the evaluator below read current data.
  useEffect(() => {
    alertsRef.current = alerts
  }, [alerts])

  // Sync across devices once the wallet session is signed in (#603). Alerts are
  // merged by id so one created while signed out is kept.
  useRemoteSync<YieldAlert[]>({
    resource: 'alerts',
    value: alerts,
    apply: commit,
    merge: mergeAlerts,
  })

  // Evaluate alerts while there is work to do and the page is visible.
  useEffect(() => {
    if (alerts.length === 0) return

    let initialTimeout: ReturnType<typeof setTimeout> | undefined
    let interval: ReturnType<typeof setInterval> | undefined
    let cancelled = false
    let evaluating = false
    const evaluate = async () => {
      if (cancelled || evaluating || document.hidden) return
      const current = alertsRef.current
      if (current.length === 0) return

      evaluating = true
      try {
        const projects = await resolveAlertProjects(current)
        if (cancelled || document.hidden) return

        const latestAlerts = alertsRef.current
        if (latestAlerts.length === 0) return

        const triggered = evaluateAlerts(latestAlerts, projects)
        if (triggered.length === 0) return

        // Mark triggered alerts with the current timestamp.
        const now = new Date().toISOString()
        const updatedAlerts = latestAlerts.map((a) => {
          const hit = triggered.find((t) => t.alert.id === a.id)
          if (hit) return { ...a, lastTriggeredAt: now }
          return a
        })
        commit(updatedAlerts)

        // Fire a toast for each triggered alert.
        for (const { alert, currentYield } of triggered) {
          toast({
            tone: 'solar',
            title: t('triggeredToastTitle'),
            message: t('triggeredToastMessage', {
              name: alert.bondName,
              yield: formatDecimal(currentYield, 1),
              direction: alert.operator === 'above' ? t('operatorAbove') : t('operatorBelow'),
              threshold: alert.threshold,
            }),
            duration: 8000,
          })
        }
      } catch {
        // Skip this evaluation cycle when the live catalog cannot be fetched so
        // overlapping IDs are never evaluated against stale bundled demo data.
      } finally {
        evaluating = false
      }
    }

    const start = (evaluateImmediately: boolean) => {
      if (document.hidden) return
      if (initialTimeout !== undefined) clearTimeout(initialTimeout)
      if (interval !== undefined) clearInterval(interval)
      if (evaluateImmediately) void evaluate()
      else initialTimeout = setTimeout(() => void evaluate(), 2000)
      interval = setInterval(() => void evaluate(), EVAL_INTERVAL_MS)
    }
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (initialTimeout !== undefined) clearTimeout(initialTimeout)
        if (interval !== undefined) clearInterval(interval)
        initialTimeout = undefined
        interval = undefined
      } else {
        start(true)
      }
    }

    start(false)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      cancelled = true
      if (initialTimeout !== undefined) clearTimeout(initialTimeout)
      if (interval !== undefined) clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [alerts.length, commit, t, toast])

  const add = useCallback(
    (bondId: number, bondName: string, threshold: number, operator: AlertOperator): YieldAlert => {
      const newAlert: YieldAlert = {
        id: generateAlertId(),
        bondId,
        bondName,
        threshold,
        operator,
        createdAt: new Date().toISOString(),
      }
      commit([...alertsRef.current, newAlert])
      return newAlert
    },
    [commit],
  )

  const remove = useCallback(
    (alertId: string) => {
      commit(alertsRef.current.filter((a) => a.id !== alertId))
    },
    [commit],
  )

  const update = useCallback(
    (alertId: string, threshold: number, operator: AlertOperator) => {
      commit(
        alertsRef.current.map((a) =>
          a.id === alertId
            ? {
                ...a,
                threshold,
                operator,
                lastTriggeredAt: undefined,
                updatedAt: new Date().toISOString(),
              }
            : a,
        ),
      )
    },
    [commit],
  )

  const getAlertsForBond = useCallback(
    (bondId: number) => alerts.filter((a) => a.bondId === bondId),
    [alerts],
  )

  const hasAlertForBond = useCallback(
    (bondId: number) => alerts.some((a) => a.bondId === bondId),
    [alerts],
  )

  const value = useMemo<YieldAlertContextValue>(
    () => ({
      alerts,
      count: alerts.length,
      add,
      remove,
      update,
      getAlertsForBond,
      hasAlertForBond,
    }),
    [alerts, add, remove, update, getAlertsForBond, hasAlertForBond],
  )

  return <YieldAlertContext.Provider value={value}>{children}</YieldAlertContext.Provider>
}
