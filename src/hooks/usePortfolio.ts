import { useEffect, useState, useCallback } from 'react'
import { useWallet } from '../wallet/WalletProvider'
import { useVaultRefresh } from '../wallet/useVaultRefresh'
import {
  fetchPortfolio,
  fetchClaimableYield,
  fetchTotalAssets,
  fetchUtilizationBps,
  fetchVaultLiquidUsdc,
  type OnChainPortfolio,
} from '../wallet/vault'
import { selectYou, selectActivity, selectPoolSummary, type YouSummary } from '../state/selectors'
import { type Activity } from '../data'
import { fetchBackendPortfolio } from '../lib/apiClient'
import { useOptionalSession } from '../session/SessionProvider'

export interface VaultLiquidity {
  liquid: number
  total: number
}

export interface UsePortfolioResult {
  portfolio: OnChainPortfolio | null
  claimableYield: number
  positionUnavailable: boolean
  you: YouSummary
  activity: Activity[]
  loading: boolean
  error: string | null
  refresh: () => void
  vaultLiquidity: VaultLiquidity | null
}

interface ChainState {
  address: string
  portfolio: OnChainPortfolio | null
  claimableYield: number | null
  positionUnavailable: boolean
  vaultLiquidity: VaultLiquidity | null
  error: string | null
}

/**
 * Drives investor portfolio metrics from the connected wallet's live Soroban contract state.
 *
 * Falls back to demo fixtures when no vault contract is configured or demo mode is active.
 *
 * @param customAddress - Optional wallet address to load instead of the connected wallet.
 * @returns Portfolio state, derived summaries, loading/error flags, and a refresh action.
 */
export function usePortfolio(customAddress?: string): UsePortfolioResult {
  const { address: walletAddress, isDemo, connected } = useWallet()
  const accessToken = useOptionalSession()?.accessToken ?? null
  const address = customAddress ?? walletAddress

  const enabled =
    Boolean(process.env.NEXT_PUBLIC_VAULT_CONTRACT_ID) && !isDemo && Boolean(connected && address)

  /**
   * Fetched state is stamped with the address it belongs to, so switching
   * address can never surface the previous wallet's figures: anything stamped
   * for a different address is ignored when deriving the result (#821).
   */
  const [chain, setChain] = useState<ChainState | null>(null)
  const [activityState, setActivityState] = useState<{ address: string; feed: Activity[] } | null>(
    null,
  )
  // Bumped when a tab that was hidden at mount becomes visible.
  const [visibleTick, setVisibleTick] = useState(0)

  const { tick: reloads, refresh: triggerVaultRefresh } = useVaultRefresh(enabled)

  /**
   * Identifies the fetch currently on screen. `settledKey` is the last request
   * that finished, so `loading` is derived rather than toggled from the effect
   * body, which would cause a cascading render (#598). Changing address or
   * asking for a refresh changes the key and re-arms the spinner.
   */
  const requestKey = enabled && address ? `${address}:${reloads}:${visibleTick}` : null
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const loading = requestKey !== null && settledKey !== requestKey

  const loadActivity = useCallback(
    async (addr: string, isCancelled: () => boolean) => {
      if (!process.env.NEXT_PUBLIC_API_URL) return
      try {
        const portfolio = accessToken
          ? await fetchBackendPortfolio(addr, accessToken)
          : await fetchBackendPortfolio(addr)
        if (isCancelled() || !Array.isArray(portfolio.events)) return
        const feed = portfolio.events.flatMap((event): Activity[] => {
          if (!event || (event.type !== 'deposit' && event.type !== 'withdraw')) return []
          if (typeof event.timestamp !== 'number') return []
          const date = new Date(event.timestamp)
          if (
            !Number.isFinite(date.getTime()) ||
            !Number.isFinite(event.amount) ||
            !Number.isFinite(event.shares) ||
            typeof event.txHash !== 'string' ||
            !event.txHash
          )
            return []
          return [
            {
              kind: event.type === 'deposit' ? 'Deposit' : 'Withdrawal',
              amount: String(event.amount),
              shares: String(event.shares),
              when: date.toISOString(),
              hash: event.txHash,
            },
          ]
        })
        setActivityState({ address: addr, feed })
      } catch {
        // Silent fallback to standard demo activity when backend indexer endpoint is unavailable
      }
    },
    [accessToken],
  )

  const loadData = useCallback(
    async (isCancelled: () => boolean) => {
      if (!enabled || !address || isCancelled()) {
        return
      }

      const key = `${address}:${reloads}:${visibleTick}`
      try {
        // Fetch Soroban portfolio, yield, and pool liquidity in parallel for time complexity O(1)
        const [portResult, yieldResult, totalAssetsResult, utilBpsResult, liquidResult] =
          await Promise.allSettled([
            fetchPortfolio(address),
            fetchClaimableYield(address),
            fetchTotalAssets(address),
            fetchUtilizationBps(address),
            fetchVaultLiquidUsdc(address),
          ])

        if (isCancelled()) return

        const portfolioValue = portResult.status === 'fulfilled' ? portResult.value : null
        let claimable: number | null = null
        let error: string | null = null

        if (portResult.status === 'rejected') {
          error = 'portfolioFailed'
        }

        if (yieldResult.status === 'fulfilled') {
          claimable = yieldResult.value
        } else if (portfolioValue) {
          error = 'portfolioFailed'
        }

        let liquidity: VaultLiquidity | null = null
        if (totalAssetsResult.status === 'fulfilled' && totalAssetsResult.value > 0) {
          const total = totalAssetsResult.value
          if (liquidResult.status === 'fulfilled') {
            liquidity = { liquid: liquidResult.value, total }
          } else if (utilBpsResult.status === 'fulfilled') {
            const bps = utilBpsResult.value
            liquidity = { liquid: total * (1 - bps / 10000), total }
          }
        }

        setChain((prev) => ({
          address,
          // A failed refetch keeps the last good position, but only for this address.
          portfolio: portfolioValue ?? (prev?.address === address ? prev.portfolio : null),
          claimableYield: claimable,
          positionUnavailable: portResult.status === 'rejected',
          vaultLiquidity: liquidity ?? (prev?.address === address ? prev.vaultLiquidity : null),
          error,
        }))
      } catch {
        if (!isCancelled()) {
          setChain((prev) => ({
            address,
            portfolio: prev?.address === address ? prev.portfolio : null,
            claimableYield: prev?.address === address ? prev.claimableYield : null,
            positionUnavailable: true,
            vaultLiquidity: prev?.address === address ? prev.vaultLiquidity : null,
            // Error code, not user-facing copy — the component translates (#900).
            error: 'portfolioFailed',
          }))
        }
      } finally {
        if (!isCancelled()) {
          // Loading ends with the on-chain results; activity is fetched separately below.
          setSettledKey(key)
        }
      }

      if (!isCancelled()) void loadActivity(address, isCancelled)
    },
    [enabled, address, reloads, visibleTick, loadActivity],
  )

  useEffect(() => {
    if (document.hidden) {
      // Nothing is fetched while hidden; retry once the tab becomes visible (#821).
      const onVisible = () => {
        if (!document.hidden) setVisibleTick((n) => n + 1)
      }
      document.addEventListener('visibilitychange', onVisible)
      return () => document.removeEventListener('visibilitychange', onVisible)
    }
    let cancelled = false
    // Kick the fetch off from a microtask so the effect body itself only
    // subscribes; every state update happens in the async continuation (#598).
    void Promise.resolve().then(() => loadData(() => cancelled))
    return () => {
      cancelled = true
    }
  }, [loadData, reloads])

  const current = chain && chain.address === address ? chain : null
  const portfolio = current?.portfolio ?? null
  const claimableYield = current?.claimableYield ?? portfolio?.claimableYield ?? 0
  const vaultLiquidity = current?.vaultLiquidity ?? null
  const error = current?.error ?? null
  const activityFeed =
    activityState && activityState.address === address ? activityState.feed : null

  // Derive YouSummary structure for UI compatibility
  const demoYou = selectYou()
  const demoActivity = selectActivity()
  const demoPool = selectPoolSummary()
  const demoVaultLiquidity: VaultLiquidity = {
    liquid: demoPool.liquid,
    total: demoPool.totalAssets,
  }

  const isReferralEnabled = process.env.NEXT_PUBLIC_ENABLE_REFERRALS === 'true'
  const liveReferralLink =
    isReferralEnabled && address
      ? `${process.env.NEXT_PUBLIC_APP_URL || 'https://heliobond.fi'}/ref/${address}`
      : undefined

  const derivedYou: YouSummary = portfolio
    ? {
        value: portfolio.usdcValue,
        deltaAbs:
          portfolio.usdcValue >= portfolio.totalDeposited
            ? portfolio.usdcValue - portfolio.totalDeposited
            : 0,
        deltaPct:
          portfolio.totalDeposited > 0
            ? Number(
                (
                  ((portfolio.usdcValue - portfolio.totalDeposited) / portfolio.totalDeposited) *
                  100
                ).toFixed(1),
              )
            : 0,
        hbs: portfolio.shares,
        poolSharePct: Number((portfolio.shareOfPoolBps / 100).toFixed(2)),
        weightedGreen: demoYou.weightedGreen,
        backed: portfolio.shares > 0 ? demoYou.backed : 0,
        // Do NOT copy demoYou.riskScore or demoYou.riskLevel for on-chain positions (#702)
        referralLink: liveReferralLink,
      }
    : demoYou

  const finalActivity = enabled && activityFeed ? activityFeed : demoActivity

  return {
    portfolio: enabled ? portfolio : null,
    claimableYield: enabled ? claimableYield : 0,
    positionUnavailable: enabled && (current?.positionUnavailable ?? false),
    you: enabled && portfolio ? derivedYou : demoYou,
    activity: finalActivity,
    loading: enabled ? loading : false,
    error: enabled ? error : null,
    refresh: triggerVaultRefresh,
    vaultLiquidity: enabled ? vaultLiquidity : demoVaultLiquidity,
  }
}
