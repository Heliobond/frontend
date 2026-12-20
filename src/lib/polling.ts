/**
 * Shared polling and refresh settings for the data hooks (#1212). Changing the
 * polling strategy means editing this file, not every hook that polls.
 */
export const defaultPollingConfig = {
  /** How often visible vault and portfolio data refreshes. */
  refreshIntervalMs: 30_000,
  /** How long a fetched result is reused before it is fetched again. */
  dedupingIntervalMs: 30_000,
  /** Refresh as soon as the tab becomes visible again. */
  revalidateOnFocus: true,
} as const

export type PollingConfig = typeof defaultPollingConfig

/** Yield alerts are checked less often: they compare slow-moving yields. */
export const ALERT_EVAL_INTERVAL_MS = 60_000

/** A submitted transaction still pending after this long is shown as "still pending". */
export const TX_PENDING_TIMEOUT_MS = 30_000
