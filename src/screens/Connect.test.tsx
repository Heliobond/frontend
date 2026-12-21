import { describe, expect, it, vi, beforeEach } from '@/test/bun'

const mockWallet = {
  connectionError: null as string | null,
  connecting: false,
  syncing: false,
  retry: vi.fn(),
}

vi.mock('../wallet/WalletProvider', () => ({
  useWallet: () => mockWallet,
}))

const { render, screen } = await import('@/test/render')
const { Connect } = await import('./Connect')

describe('Connect screen - Wallet syncing indicator (#473)', () => {
  beforeEach(() => {
    mockWallet.connectionError = null
    mockWallet.connecting = false
    mockWallet.syncing = false
    mockWallet.retry.mockClear()
  })

  it('renders connect doors without syncing indicator when idle', () => {
    render(<Connect onWallet={vi.fn()} onNew={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.queryByTestId('wallet-syncing-indicator')).toBeNull()
    expect(screen.getByRole('button', { name: /connect wallet/i })).toBeInTheDocument()
  })

  it('displays syncing indicator and loading state when syncing with Stellar', () => {
    mockWallet.connecting = true
    mockWallet.syncing = true

    render(<Connect onWallet={vi.fn()} onNew={vi.fn()} onCancel={vi.fn()} />)

    const indicator = screen.getByTestId('wallet-syncing-indicator')
    expect(indicator).toBeInTheDocument()
    expect(indicator).toHaveTextContent(/syncing with stellar/i)

    const button = screen.getByRole('button', { name: /syncing…/i })
    expect(button).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })
})

describe('Connect screen - demo door (#866)', () => {
  it('labels the demo path as a demo and runs it on click', () => {
    const onNew = vi.fn()
    render(<Connect onWallet={vi.fn()} onNew={onNew} onCancel={vi.fn()} />)

    expect(screen.getByRole('heading', { name: "I'm new — try the demo" })).toBeInTheDocument()
    screen.getByRole('button', { name: 'Try the demo' }).click()
    expect(onNew).toHaveBeenCalledTimes(1)
  })

  it('does not promise wallet creation or in-app funding', () => {
    render(<Connect onWallet={vi.fn()} onNew={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.queryByText(/create a secure wallet/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/add funds/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Email')).not.toBeInTheDocument()
    expect(screen.queryByText('Passkey')).not.toBeInTheDocument()
  })
})

describe('Connect screen - wallet connection failure (#1290)', () => {
  beforeEach(() => {
    mockWallet.connectionError = null
    mockWallet.connecting = false
    mockWallet.syncing = false
    mockWallet.retry.mockClear()
  })

  it('shows no error alert while the connection has not failed', () => {
    render(<Connect onWallet={vi.fn()} onNew={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('surfaces the connection error in an alert', () => {
    mockWallet.connectionError = 'Freighter rejected the connection request.'

    render(<Connect onWallet={vi.fn()} onNew={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Freighter rejected the connection request.',
    )
  })

  it('retries the connection from the alert', () => {
    mockWallet.connectionError = 'Wallet extension not found.'

    render(<Connect onWallet={vi.fn()} onNew={vi.fn()} onCancel={vi.fn()} />)

    screen.getByRole('button', { name: 'Try again' }).click()
    expect(mockWallet.retry).toHaveBeenCalledTimes(1)
  })

  it('leaves the Connect wallet button usable after a failure', () => {
    mockWallet.connectionError = 'Wallet extension not found.'
    const onWallet = vi.fn()

    render(<Connect onWallet={onWallet} onNew={vi.fn()} onCancel={vi.fn()} />)

    const button = screen.getByRole('button', { name: 'Connect wallet' })
    expect(button).not.toBeDisabled()
    expect(button).not.toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByTestId('wallet-syncing-indicator')).toBeNull()

    button.click()
    expect(onWallet).toHaveBeenCalledTimes(1)
  })

  it('shows the retry as loading while a reconnect is in flight', () => {
    mockWallet.connectionError = 'Wallet extension not found.'
    mockWallet.connecting = true

    render(<Connect onWallet={vi.fn()} onNew={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByTestId('wallet-syncing-indicator')).toBeInTheDocument()
  })
})
