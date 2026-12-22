'use client'

import { useCallback, useEffect, useState } from 'react'
import { subscribeVaultEvents } from '../lib/websocket'
import { subscribeTransactionConfirmed } from './vaultEvents'
import { defaultPollingConfig } from '../lib/polling'

/**
 * Refreshes visible vault consumers after transactions, contract events, or tab return.
 *
 * @param enabled - Whether event subscriptions and periodic refreshes should run.
 * @returns A refresh counter and an action to trigger an immediate refresh.
 */
export function useVaultRefresh(enabled: boolean) {
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => {
    if (!document.hidden) setTick((value) => value + 1)
  }, [])

  useEffect(() => {
    if (!enabled) return
    // The foreground submission and background poller can confirm the same hash.
    const confirmedHashes = new Set<string>()
    const unsubscribeTransaction = subscribeTransactionConfirmed((hash) => {
      if (hash) {
        if (confirmedHashes.has(hash)) return
        confirmedHashes.add(hash)
        if (confirmedHashes.size > 64)
          confirmedHashes.delete(confirmedHashes.values().next().value!)
      }
      refresh()
    })
    const unsubscribeEvents = subscribeVaultEvents((event) => {
      if (['Deposit', 'Withdraw', 'YieldReceived'].includes(event.type)) refresh()
    })
    let timer: ReturnType<typeof setInterval> | undefined
    const start = () => {
      timer = setInterval(refresh, defaultPollingConfig.refreshIntervalMs)
    }
    const visibilityChanged = () => {
      clearInterval(timer)
      if (!document.hidden) {
        if (defaultPollingConfig.revalidateOnFocus) refresh()
        start()
      }
    }
    if (!document.hidden) start()
    document.addEventListener('visibilitychange', visibilityChanged)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visibilityChanged)
      unsubscribeTransaction()
      unsubscribeEvents()
    }
  }, [enabled, refresh])
  return { tick, refresh }
}
