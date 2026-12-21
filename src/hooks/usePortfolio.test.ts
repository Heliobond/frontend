import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from '@/test/bun'

const A = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const B = 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB'

const mockWallet = { address: A, isDemo: false, connected: true }

vi.mock('../wallet/WalletProvider', () => ({ useWallet: () => mockWallet }))
vi.mock('../wallet/useVaultRefresh', () => ({
  useVaultRefresh: () => ({ tick: 0, refresh: vi.fn() }),
}))
vi.mock('../wallet/vault', () => ({
  fetchPortfolio: vi.fn(),
  fetchClaimableYield: vi.fn(),
  fetchTotalAssets: vi.fn(),
  fetchUtilizationBps: vi.fn(),
  fetchVaultLiquidUsdc: vi.fn(),
}))
vi.mock('../lib/apiClient', () => ({ fetchBackendPortfolio: vi.fn() }))

const { usePortfolio } = await import('./usePortfolio')
const vault = await import('../wallet/vault')
const { fetchBackendPortfolio } = await import('../lib/apiClient')
type BackendPortfolio = Awaited<ReturnType<typeof fetchBackendPortfolio>>

function position(usdcValue: number) {
  return {
    usdcValue,
    totalDeposited: usdcValue,
    shares: usdcValue,
    shareOfPoolBps: 100,
    claimableYield: 0,
  } as unknown as Awaited<ReturnType<typeof vault.fetchPortfolio>>
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
}

describe('usePortfolio (#821)', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_VAULT_CONTRACT_ID', 'CVAULT')
    vi.stubEnv('NEXT_PUBLIC_API_URL', '')
    mockWallet.address = A
    setHidden(false)
    vi.mocked(vault.fetchPortfolio).mockReset()
    vi.mocked(vault.fetchClaimableYield).mockResolvedValue(0)
    vi.mocked(vault.fetchTotalAssets).mockResolvedValue(1000)
    vi.mocked(vault.fetchUtilizationBps).mockResolvedValue(0)
    vi.mocked(vault.fetchVaultLiquidUsdc).mockResolvedValue(1000)
    vi.mocked(fetchBackendPortfolio).mockReset()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    setHidden(false)
  })

  it('never exposes the previous address figures after switching address', async () => {
    vi.mocked(vault.fetchPortfolio).mockImplementation(async (addr) =>
      addr === A ? position(111) : new Promise(() => {}),
    )
    const { result, rerender } = renderHook(() => usePortfolio())
    await waitFor(() => expect(result.current.portfolio?.usdcValue).toBe(111))

    mockWallet.address = B
    rerender()
    expect(result.current.portfolio).toBeNull()
    expect(result.current.you.value).not.toBe(111)
    expect(result.current.loading).toBe(true)
  })

  it('does not fall back to the old address when the new fetch fails', async () => {
    vi.mocked(vault.fetchPortfolio).mockImplementation(async (addr) => {
      if (addr === A) return position(111)
      throw new Error('boom')
    })
    const { result, rerender } = renderHook(() => usePortfolio())
    await waitFor(() => expect(result.current.portfolio?.usdcValue).toBe(111))

    mockWallet.address = B
    rerender()
    await waitFor(() => expect(result.current.error).toBe('portfolioFailed'))
    expect(result.current.portfolio).toBeNull()
  })

  it('reports a portfolio error and settles loading when the initial response fails', async () => {
    vi.mocked(vault.fetchPortfolio).mockRejectedValue(new Error('HTTP 503'))

    const { result } = renderHook(() => usePortfolio())
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toBe('portfolioFailed')
    expect(result.current.portfolio).toBeNull()
  })

  it('keeps the on-chain portfolio available when the activity response fails', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
    vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(5))
    vi.mocked(fetchBackendPortfolio).mockRejectedValue(new Error('HTTP 502'))

    const { result } = renderHook(() => usePortfolio())
    await waitFor(() => expect(fetchBackendPortfolio).toHaveBeenCalledWith(A))

    expect(result.current.loading).toBe(false)
    expect(result.current.portfolio?.usdcValue).toBe(5)
    expect(result.current.error).toBeNull()
  })

  it.each([0, null])('uses dedicated yield %s when available', async (dedicated) => {
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({ ...position(111), claimableYield: 12 })
    if (dedicated === null) {
      vi.mocked(vault.fetchClaimableYield).mockRejectedValueOnce(new Error('rpc down'))
    } else {
      vi.mocked(vault.fetchClaimableYield).mockResolvedValueOnce(dedicated)
    }

    const { result } = renderHook(() => usePortfolio())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.portfolio?.claimableYield).toBe(12)
    expect(result.current.claimableYield).toBe(dedicated ?? 12)
  })

  it('ends loading when on-chain calls finish, without waiting for activity', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
    vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(5))
    vi.mocked(fetchBackendPortfolio).mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(() => usePortfolio())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.portfolio?.usdcValue).toBe(5)
  })

  it('applies activity once it arrives', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
    vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(5))
    const events = [
      {
        id: 'a',
        type: 'deposit',
        amount: 100,
        shares: 10,
        timestamp: 1700000000000,
        txHash: 'tx-a',
      },
      {
        id: 'b',
        type: 'withdraw',
        amount: 50,
        shares: 5,
        timestamp: 1699999999000,
        txHash: 'tx-b',
      },
    ]
    vi.mocked(fetchBackendPortfolio).mockResolvedValue({ events } as BackendPortfolio)
    const { result } = renderHook(() => usePortfolio())
    await waitFor(() => {
      expect(result.current.activity).toEqual([
        {
          kind: 'Deposit',
          amount: '100',
          shares: '10',
          when: '2023-11-14T22:13:20.000Z',
          hash: 'tx-a',
        },
        {
          kind: 'Withdrawal',
          amount: '50',
          shares: '5',
          when: '2023-11-14T22:13:19.000Z',
          hash: 'tx-b',
        },
      ])
    })
    expect(fetchBackendPortfolio).toHaveBeenCalledWith(A)
  })

  it('keeps a successfully empty live activity feed empty', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
    vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(5))
    vi.mocked(fetchBackendPortfolio).mockResolvedValue({
      events: [],
    } as unknown as BackendPortfolio)
    const { result } = renderHook(() => usePortfolio())
    await waitFor(() => expect(result.current.activity).toEqual([]))
  })

  it('loads when a tab hidden at mount becomes visible', async () => {
    setHidden(true)
    vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(7))
    const { result } = renderHook(() => usePortfolio())
    await act(async () => {
      await Promise.resolve()
    })
    expect(vault.fetchPortfolio).not.toHaveBeenCalled()
    expect(result.current.loading).toBe(true)

    setHidden(false)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(result.current.portfolio?.usdcValue).toBe(7))
    expect(result.current.loading).toBe(false)
  })

  describe('vault liquidity supporting reads (#972)', () => {
    it('represents vault liquidity as null when liquid and utilization reads both fail', async () => {
      vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(10))
      vi.mocked(vault.fetchTotalAssets).mockResolvedValue(1000)
      vi.mocked(vault.fetchVaultLiquidUsdc).mockRejectedValueOnce(new Error('liquid failed'))
      vi.mocked(vault.fetchUtilizationBps).mockRejectedValueOnce(new Error('utilization failed'))

      const { result } = renderHook(() => usePortfolio())
      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.vaultLiquidity).toBeNull()
    })

    it('permits a full-liquidity estimate when zero utilization is confirmed', async () => {
      vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(10))
      vi.mocked(vault.fetchTotalAssets).mockResolvedValue(1000)
      vi.mocked(vault.fetchVaultLiquidUsdc).mockRejectedValueOnce(new Error('liquid failed'))
      vi.mocked(vault.fetchUtilizationBps).mockResolvedValueOnce(0)

      const { result } = renderHook(() => usePortfolio())
      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.vaultLiquidity).toEqual({
        liquid: 1000,
        total: 1000,
      })
    })

    it('derives liquidity estimate from confirmed non-zero utilization when direct liquid read fails', async () => {
      vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(10))
      vi.mocked(vault.fetchTotalAssets).mockResolvedValue(1000)
      vi.mocked(vault.fetchVaultLiquidUsdc).mockRejectedValueOnce(new Error('liquid failed'))
      vi.mocked(vault.fetchUtilizationBps).mockResolvedValueOnce(2000) // 20%

      const { result } = renderHook(() => usePortfolio())
      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.vaultLiquidity).toEqual({
        liquid: 800,
        total: 1000,
      })
    })

    it('retains a known vault liquidity reading when a subsequent refetch fails both supporting reads', async () => {
      vi.mocked(vault.fetchPortfolio).mockResolvedValue(position(10))
      vi.mocked(vault.fetchTotalAssets).mockResolvedValue(1000)
      vi.mocked(vault.fetchVaultLiquidUsdc).mockResolvedValueOnce(900)
      vi.mocked(vault.fetchUtilizationBps).mockResolvedValueOnce(1000)

      const { result } = renderHook(() => usePortfolio())
      await waitFor(() => expect(result.current.loading).toBe(false))
      expect(result.current.vaultLiquidity).toEqual({ liquid: 900, total: 1000 })

      // Next fetch fails both supporting reads
      vi.mocked(vault.fetchVaultLiquidUsdc).mockRejectedValueOnce(new Error('fail'))
      vi.mocked(vault.fetchUtilizationBps).mockRejectedValueOnce(new Error('fail'))

      act(() => {
        result.current.refresh()
      })

      await waitFor(() => expect(result.current.loading).toBe(false))
      expect(result.current.vaultLiquidity).toEqual({ liquid: 900, total: 1000 })
    })
  })
})
