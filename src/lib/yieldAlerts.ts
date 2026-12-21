// Yield alerts — lightweight client-side persistence + evaluation for
// threshold-based yield notifications. People set alerts like "notify me
// when Sokoto Solar yield goes above 5%". The list lives in localStorage
// under `hb-yield-alerts` and is mirrored into React state by
// `YieldAlertProvider`.

import { type Project } from '../data'
import { knownScores } from './score'

export const YIELD_ALERTS_STORAGE_KEY = 'hb-yield-alerts'

export type AlertOperator = 'above' | 'below'

export interface YieldAlert {
  /** Unique identifier for this alert. */
  id: string
  /** The bond/project this alert tracks. */
  bondId: number
  /** Human-readable name, shown in toasts and the modal. */
  bondName: string
  /** The threshold percentage value (e.g. 5 means 5%). */
  threshold: number
  /** Whether to trigger when yield goes above or below the threshold. */
  operator: AlertOperator
  /** ISO timestamp of when the alert was created. */
  createdAt: string
  /** ISO timestamp of the last time this alert fired. Undefined if never. */
  lastTriggeredAt?: string
  /** ISO timestamp of the last local edit. Set when an alert is revised offline. */
  updatedAt?: string
}

/** Inclusive bounds for an alert threshold, in percent (#1293). */
export const MIN_ALERT_THRESHOLD = 0
export const MAX_ALERT_THRESHOLD = 100

/**
 * Shared validation for the alert creation form (#1293). A threshold is valid
 * when it is a finite percentage within [MIN_ALERT_THRESHOLD, MAX_ALERT_THRESHOLD].
 */
export function isValidAlertThreshold(value: number): boolean {
  return Number.isFinite(value) && value >= MIN_ALERT_THRESHOLD && value <= MAX_ALERT_THRESHOLD
}

/**
 * Parse the raw threshold input. Returns the number when it passes
 * `isValidAlertThreshold`, otherwise `null`.
 */
export function parseAlertThreshold(raw: string): number | null {
  const parsed = parseFloat(raw)
  return isValidAlertThreshold(parsed) ? parsed : null
}

export interface TriggeredAlert {
  alert: YieldAlert
  currentYield: number
}

/**
 * Runtime guard for persisted or remotely synced alerts. Storage is untrusted:
 * older/corrupted records can carry an operator other than `above`/`below`,
 * which `evaluateAlerts` would otherwise treat as `below` and turn into a real
 * notification. Display fields are required because toasts and the modal show
 * them directly.
 */
export function isValidAlert(value: unknown): value is YieldAlert {
  if (typeof value !== 'object' || value === null) return false
  const alert = value as Record<string, unknown>
  return (
    typeof alert.id === 'string' &&
    alert.id.length > 0 &&
    typeof alert.bondId === 'number' &&
    Number.isFinite(alert.bondId) &&
    typeof alert.bondName === 'string' &&
    alert.bondName.trim().length > 0 &&
    typeof alert.threshold === 'number' &&
    Number.isFinite(alert.threshold) &&
    (alert.operator === 'above' || alert.operator === 'below') &&
    typeof alert.createdAt === 'string' &&
    alert.createdAt.length > 0
  )
}

/** Read the saved alerts. Returns [] when storage is empty or unreadable. */
export function readAlerts(): YieldAlert[] {
  if (typeof window === 'undefined') return []
  try {
    const stored = localStorage.getItem(YIELD_ALERTS_STORAGE_KEY)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidAlert)
  } catch {
    return []
  }
}

/** Persist the saved alerts. No-ops when storage is unavailable. */
export function writeAlerts(alerts: YieldAlert[]): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(YIELD_ALERTS_STORAGE_KEY, JSON.stringify(alerts))
  } catch {
    /* private mode / storage disabled — alerts just won't persist */
  }
}

const NO_ALERTS: YieldAlert[] = []

let snapshot: YieldAlert[] = NO_ALERTS
const listeners = new Set<() => void>()

function refresh(): void {
  snapshot = readAlerts()
}

/**
 * Subscribes to the alerts list, including changes made in another tab.
 *
 * The list is exposed as an external store so the provider reads it through
 * `useSyncExternalStore` instead of copying localStorage into state from an
 * effect (#598). The snapshot is cached and only recomputed on write or on a
 * `storage` event, which keeps it referentially stable between renders.
 */
export function subscribeAlerts(listener: () => void): () => void {
  if (!listeners.size) refresh()
  listeners.add(listener)
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorageEvent)
    window.addEventListener('focus', listener)
  }
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorageEvent)
      window.removeEventListener('focus', listener)
    }
  }
}

/** Ignores unrelated keys so unrelated storage writes do not churn the list. */
function onStorageEvent(event: StorageEvent): void {
  if (event.key !== null && event.key !== YIELD_ALERTS_STORAGE_KEY) return
  refresh()
  listeners.forEach((listener) => listener())
}

export function getAlerts(): YieldAlert[] {
  return snapshot
}

/** No alerts on the server, so the first client render matches the server HTML. */
export function getServerAlerts(): YieldAlert[] {
  return NO_ALERTS
}

/** Replaces the list and notifies subscribers. */
export function setAlerts(next: YieldAlert[]): void {
  snapshot = next
  writeAlerts(next)
  listeners.forEach((listener) => listener())
}

/** Last revision of an alert; a locally edited alert carries `updatedAt`. */
function revisionTime(alert: YieldAlert): number {
  const time = Date.parse(alert.updatedAt ?? alert.createdAt)
  return Number.isFinite(time) ? time : 0
}

/**
 * Reconcile the offline cache with the server copy on sign-in (#956). Remote
 * rows are the base, unseen local alerts are kept, and a local alert that was
 * revised more recently than its server row wins so offline edits survive.
 */
export function mergeAlerts(local: YieldAlert[], remote: YieldAlert[]): YieldAlert[] {
  const byId = new Map<string, YieldAlert>()

  for (const alert of Array.isArray(remote) ? remote : []) {
    if (isValidAlert(alert)) byId.set(alert.id, alert)
  }
  for (const alert of Array.isArray(local) ? local : []) {
    const serverAlert = byId.get(alert.id)
    if (!serverAlert || revisionTime(alert) > revisionTime(serverAlert)) {
      byId.set(alert.id, alert)
    }
  }

  return [...byId.values()]
}

/**
 * Compute the effective yield for a project based on its oracle scores.
 * Uses `(credit + green) / 2` as a percentage, giving each project a
 * distinct trackable value.
 */
export function getEffectiveYield(project: Pick<Project, 'credit' | 'green'>): number {
  const scores = knownScores(project.credit, project.green)
  return scores.length === 0 ? 0 : scores.reduce((sum, score) => sum + score, 0) / scores.length
}

/**
 * Evaluate all alerts against current project data. Returns the subset
 * that have crossed their threshold. Applies a 60-second cooldown to
 * avoid spamming the same alert repeatedly.
 */
export function evaluateAlerts(alerts: YieldAlert[], projects: Project[]): TriggeredAlert[] {
  const now = Date.now()
  const COOLDOWN_MS = 60_000

  const projectsById = new Map<number, Project>()
  for (const project of projects) {
    if (!projectsById.has(project.id)) projectsById.set(project.id, project)
  }

  const triggered: TriggeredAlert[] = []

  for (const alert of alerts) {
    // Defense in depth: a malformed record can also arrive from a remote merge
    // before storage is re-read, and must never become a `below` notification.
    if (!isValidAlert(alert)) continue

    const project = projectsById.get(alert.bondId)
    if (!project) continue

    const currentYield = getEffectiveYield(project)

    const crossed =
      alert.operator === 'above' ? currentYield > alert.threshold : currentYield < alert.threshold

    if (!crossed) continue

    // Cooldown: don't re-trigger within 60 seconds.
    if (alert.lastTriggeredAt) {
      const lastFired = new Date(alert.lastTriggeredAt).getTime()
      if (now - lastFired < COOLDOWN_MS) continue
    }

    triggered.push({ alert, currentYield })
  }

  return triggered
}

/** Generate a short, unique id for a new alert. */
export function generateAlertId(): string {
  return Math.random().toString(36).substring(2, 9) + Date.now().toString(36)
}
