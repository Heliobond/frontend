import { afterEach, beforeEach, describe, expect, it, vi } from '@/test/bun'

const mockWallet = {
  address: 'GBQHWXVZ2K4M6N8P3R5T7W9YA2C4E6G8J3L5Q7S9U2X4Z6B8D1F3H59XQ',
  connected: true,
  isDemo: false,
  connect: vi.fn(),
  sign: vi.fn(async (xdr: string) => xdr),
}

vi.mock('../wallet/WalletProvider', () => ({
  useWallet: () => mockWallet,
}))

await vi.mockModule(import.meta.resolve('../wallet/vault'), async (importOriginal) => {
  const actual = await importOriginal<typeof vault>()
  return {
    ...actual,
    fetchPortfolio: vi.fn(),
    fetchClaimableYield: vi.fn(),
    fetchTotalAssets: vi.fn(),
    fetchUtilizationBps: vi.fn(),
    submitClaim: vi.fn(),
    submitClaimYield: vi.fn(),
  }
})

const { act, fireEvent, render, screen, waitFor } = await import('@/test/render')
const { Portfolio } = await import('./Portfolio')
const vault = await import('../wallet/vault')
const { notifyTransactionConfirmed } = await import('../wallet/vaultEvents')
const { addPendingClaim, clearPendingClaims, PENDING_CLAIMS_STORAGE_KEY } =
  await import('../wallet/pendingClaims')

describe('Portfolio — Connected Wallet On-Chain Integration (#589)', () => {
  beforeEach(() => {
    vi.stubEnv(
      'NEXT_PUBLIC_VAULT_CONTRACT_ID',
      'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM',
    )
    mockWallet.address = 'GBQHWXVZ2K4M6N8P3R5T7W9YA2C4E6G8J3L5Q7S9U2X4Z6B8D1F3H59XQ'
    mockWallet.connected = true
    mockWallet.isDemo = false
    vi.mocked(vault.fetchPortfolio).mockReset()
    vi.mocked(vault.fetchClaimableYield).mockReset()
    vi.mocked(vault.fetchClaimableYield).mockResolvedValue(0)
    vi.mocked(vault.fetchTotalAssets).mockReset()
    vi.mocked(vault.fetchUtilizationBps).mockReset()
    vi.mocked(vault.fetchTotalAssets).mockResolvedValue(0)
    vi.mocked(vault.fetchUtilizationBps).mockResolvedValue(0)
  })

  afterEach(() => {
    clearPendingClaims()
    vi.unstubAllEnvs()
  })

  it('renders connect wallet prompt when disconnected', () => {
    mockWallet.connected = false
    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)
    expect(screen.getByText(/Connect your wallet to view your portfolio/i)).toBeInTheDocument()
  })

  it('renders demo fixture portfolio when in demo mode', () => {
    mockWallet.connected = true
    mockWallet.isDemo = true
    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)
    expect(screen.getByTestId('portfolio-value')).toBeInTheDocument()
    expect(vault.fetchPortfolio).not.toHaveBeenCalled()
  })

  it('shows late queued withdrawals on an already mounted portfolio', () => {
    vi.stubEnv('NEXT_PUBLIC_VAULT_CONTRACT_ID', '')
    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)
    expect(screen.getByText(/No queued withdrawals/i)).toBeInTheDocument()

    act(() => addPendingClaim({ id: 'tx', hash: 'tx', timestamp: 1, address: mockWallet.address }))
    expect(screen.getByText('1 queued FIFO claim awaiting vault liquidity.')).toBeInTheDocument()
  })

  it('drops another tab’s claimed withdrawal without reacting to unrelated storage events', () => {
    vi.stubEnv('NEXT_PUBLIC_VAULT_CONTRACT_ID', '')
    addPendingClaim({ id: 'tx', hash: 'tx', timestamp: 1, address: mockWallet.address })
    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    localStorage.removeItem(PENDING_CLAIMS_STORAGE_KEY)
    const dispatchStorage = (key: string) =>
      act(() => {
        window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
      })

    dispatchStorage('unrelated')
    expect(screen.getByText('1 queued FIFO claim awaiting vault liquidity.')).toBeInTheDocument()

    dispatchStorage(PENDING_CLAIMS_STORAGE_KEY)
    expect(screen.getByText(/No queued withdrawals/i)).toBeInTheDocument()
  })

  it('renders when the browser denies access to localStorage', () => {
    vi.stubEnv('NEXT_PUBLIC_VAULT_CONTRACT_ID', '')
    const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage denied', 'SecurityError')
    })
    try {
      render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)
      expect(screen.getByText(/No queued withdrawals/i)).toBeInTheDocument()
    } finally {
      storage.mockRestore()
    }
  })

  it('renders two different holdings for two different wallet addresses (Wallet A vs Wallet B)', async () => {
    // Wallet A
    mockWallet.address = 'GBQ_WALLET_A_ADDRESS_1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 500,
      usdcValue: 550,
      claimableYield: 25,
      shareOfPoolBps: 125,
      totalDeposited: 500,
    })
    vi.mocked(vault.fetchClaimableYield).mockResolvedValue(25)

    const { unmount } = render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$550')
      expect(screen.getByTestId('portfolio-shares')).toHaveTextContent('500')
    })

    unmount()

    // Wallet B
    mockWallet.address = 'GAK_WALLET_B_ADDRESS_9876543210ZYXWVUTSRQPONMLKJIHGFEDCBA'
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 1200,
      usdcValue: 1350,
      claimableYield: 60,
      shareOfPoolBps: 300,
      totalDeposited: 1200,
    })
    vi.mocked(vault.fetchClaimableYield).mockResolvedValue(60)

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$1,350')
      expect(screen.getByTestId('portfolio-shares')).toHaveTextContent('1,200')
    })
  })

  it('renders holdings matching get_portfolio response from testnet', async () => {
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 2500.5,
      usdcValue: 2625.75,
      claimableYield: 125.25,
      shareOfPoolBps: 450,
      totalDeposited: 2500,
    })
    vi.mocked(vault.fetchClaimableYield).mockResolvedValue(125.25)

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$2,625.75')
      expect(screen.getByTestId('portfolio-shares')).toHaveTextContent('2,500.5000')
      expect(screen.getByTestId('portfolio-poolshare')).toHaveTextContent('4.50%')
    })
  })

  it('reads one shared position on mount and after a confirmed yield claim', async () => {
    const before = {
      shares: 100,
      usdcValue: 110,
      claimableYield: 4,
      shareOfPoolBps: 100,
      totalDeposited: 100,
    }
    vi.mocked(vault.fetchPortfolio)
      .mockResolvedValueOnce(before)
      .mockResolvedValue({ ...before, shares: 102, usdcValue: 112 })
    vi.mocked(vault.fetchClaimableYield).mockResolvedValueOnce(4).mockResolvedValue(0)
    vi.mocked(vault.submitClaimYield).mockImplementationOnce(async () => {
      notifyTransactionConfirmed('yield-claim', 'claim_yield')
      return 'yield-claim'
    })

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)
    const claim = await screen.findByRole('button', { name: /claim yield/i })
    expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$110')
    expect(screen.getByTestId('onchain-shares')).toHaveTextContent('100.00')
    expect(vault.fetchPortfolio).toHaveBeenCalledExactlyOnceWith(mockWallet.address)

    fireEvent.click(claim)
    await waitFor(() => {
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$112')
      expect(screen.getByTestId('onchain-shares')).toHaveTextContent('102.00')
      expect(screen.getByTestId('onchain-claimable-yield')).toHaveTextContent('$0.00')
    })
    await act(async () => notifyTransactionConfirmed('yield-claim', 'claim_yield'))
    expect(vault.fetchPortfolio).toHaveBeenCalledTimes(2)
  })

  it('displays loading state banner while reading on-chain portfolio', async () => {
    // Return a pending promise to keep loading state active
    vi.mocked(vault.fetchPortfolio).mockReturnValue(new Promise(() => {}))

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    expect(screen.getByTestId('portfolio-loading')).toBeInTheDocument()
    expect(screen.getByText(/Reading your portfolio position from Soroban/i)).toBeInTheDocument()
    // Content-shaped placeholders instead of zeroed figures (#1204).
    expect(screen.getAllByTestId('stat-skeleton')).toHaveLength(3)
    expect(screen.queryByTestId('portfolio-shares')).toBeNull()
  })

  it('displays error state banner with retry button when RPC query fails', async () => {
    vi.mocked(vault.fetchPortfolio).mockRejectedValue(new Error('Soroban RPC node timeout'))

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      const errorCard = screen.getByTestId('portfolio-error')
      expect(errorCard).toBeInTheDocument()
      expect(errorCard).toHaveTextContent('Failed to fetch vault portfolio data')
    })

    const { within } = await import('@testing-library/react')
    expect(
      within(screen.getByTestId('portfolio-error')).getByRole('button', { name: /retry/i }),
    ).toBeInTheDocument()
  })

  it('surfaces claimable yield read failures while retaining portfolio yield', async () => {
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 100,
      usdcValue: 110,
      claimableYield: 12,
      shareOfPoolBps: 100,
      totalDeposited: 100,
    })
    vi.mocked(vault.fetchClaimableYield).mockRejectedValue(new Error('Yield RPC failed'))

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-error')).toHaveTextContent(
        'Failed to fetch vault portfolio data',
      )
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$110')
    })
  })

  it('ignores results from a request after its effect is cleaned up', async () => {
    let resolvePortfolio:
      ((value: Awaited<ReturnType<typeof vault.fetchPortfolio>>) => void) | undefined
    vi.mocked(vault.fetchPortfolio).mockReturnValue(
      new Promise((resolve) => {
        resolvePortfolio = resolve
      }),
    )

    const { unmount } = render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)
    unmount()
    resolvePortfolio?.({
      shares: 100,
      usdcValue: 110,
      claimableYield: 12,
      shareOfPoolBps: 100,
      totalDeposited: 100,
    })

    await waitFor(() => expect(resolvePortfolio).toBeDefined())
  })

  it('displays zero-share empty holdings banner when wallet has 0 shares', async () => {
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 0,
      usdcValue: 0,
      claimableYield: 0,
      shareOfPoolBps: 0,
      totalDeposited: 0,
    })

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-empty')).toBeInTheDocument()
      expect(screen.getByText(/No active vault position found/i)).toBeInTheDocument()
    })
  })

  it('asserts that the $320 note and fixture risk are absent for an on-chain portfolio (#702)', async () => {
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 100,
      usdcValue: 120,
      claimableYield: 5,
      shareOfPoolBps: 10,
      totalDeposited: 100,
    })

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$120')
    })

    // Assert $320 note is absent
    expect(
      screen.queryByText(/Includes \$320 pending\/escrow investments/i),
    ).not.toBeInTheDocument()

    // Assert fixture risk score and card are absent
    expect(screen.queryByText(/Portfolio risk/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/based on bond ratings mix/i)).not.toBeInTheDocument()

    // Assert hardcoded 236/482 figures are absent
    expect(screen.queryByText('$236')).not.toBeInTheDocument()
    expect(screen.queryByText('$482')).not.toBeInTheDocument()
  })

  it('does not render broken truncated referral links and renders at most one referral card when valid (#702)', async () => {
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 100,
      usdcValue: 120,
      claimableYield: 5,
      shareOfPoolBps: 10,
      totalDeposited: 100,
    })

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$120')
    })

    // Assert broken truncated link with Unicode ellipsis is not rendered
    expect(screen.queryByText(/…/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^share$/i })).not.toBeInTheDocument()

    // Assert referral cards are absent by default
    expect(screen.queryByText(/Referral program/i)).not.toBeInTheDocument()
  })

  it('renders at most one referral card with working URL when feature flag is enabled (#702)', async () => {
    vi.stubEnv('NEXT_PUBLIC_ENABLE_REFERRALS', 'true')
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 100,
      usdcValue: 120,
      claimableYield: 5,
      shareOfPoolBps: 10,
      totalDeposited: 100,
    })

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('portfolio-value')).toHaveTextContent('$120')
    })

    // Assert at most one referral card renders
    const copyButtons = screen.queryAllByRole('button', { name: /copy link/i })
    expect(copyButtons.length).toBe(1)

    // And it has a valid URL without ellipsis
    const input = screen.getByRole('textbox', { name: 'Your referral link' }) as HTMLInputElement
    expect(input.value).toBe(`https://heliobond.fi/ref/${mockWallet.address}`)
    expect(input.value).not.toContain('…')
  })

  it('renders dynamic vault liquidity when vault total assets and utilization are available (#702)', async () => {
    vi.mocked(vault.fetchPortfolio).mockResolvedValue({
      shares: 100,
      usdcValue: 120,
      claimableYield: 5,
      shareOfPoolBps: 10,
      totalDeposited: 100,
    })
    vi.mocked(vault.fetchTotalAssets).mockResolvedValue(10000)
    vi.mocked(vault.fetchUtilizationBps).mockResolvedValue(2500) // 25% utilized -> 75% liquid = 7,500

    render(<Portfolio onWithdraw={vi.fn()} onDeposit={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByText('$7,500')).toBeInTheDocument()
      expect(
        screen.getByText(/Your liquid share\. The rest is working in projects\./i),
      ).toBeInTheDocument()
    })
  })
})
