'use client'

import { useEffect, useRef, useState } from 'react'

export interface ProjectMetrics {
  tvl: number
  apy: number
  investorCount: number
  lastUpdatedAt: number
}

const POLL_INTERVAL_MS = 5_000

async function fetchProjectMetrics(projectId: number): Promise<ProjectMetrics> {
  const res = await fetch(`/api/backend/projects/${projectId}/metrics`)
  if (!res.ok) throw new Error(`metrics fetch failed: ${res.status}`)
  return res.json() as Promise<ProjectMetrics>
}

/**
 * Polls project metrics every 5 s. Pauses when the tab is hidden to avoid
 * unnecessary network requests; resumes immediately when the tab becomes
 * visible again (#1195).
 *
 * @param projectId - ID of the project whose metrics should be polled.
 * @returns The latest metrics and any error from the last request.
 */
export function useProjectMetrics(projectId: number) {
  const [metrics, setMetrics] = useState<ProjectMetrics | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeRef = useRef(true)

  useEffect(() => {
    activeRef.current = true

    function schedule() {
      timerRef.current = setTimeout(tick, POLL_INTERVAL_MS)
    }

    async function tick() {
      if (!activeRef.current) return
      if (document.visibilityState === 'hidden') {
        return
      }
      try {
        const data = await fetchProjectMetrics(projectId)
        if (activeRef.current) {
          setMetrics(data)
          setError(null)
        }
      } catch (err) {
        if (activeRef.current) setError(err instanceof Error ? err : new Error(String(err)))
      } finally {
        if (activeRef.current) schedule()
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') {
        if (timerRef.current === null) {
          void tick()
        }
      }
    }

    void tick()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      activeRef.current = false
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [projectId])

  return { metrics, error }
}
