import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from '@/test/bun'

// Mock AddressChip to test rendering
vi.mock('./AddressChip', () => ({
  AddressChip: ({ value, explorerUrl }: { value: string; explorerUrl?: string }) => (
    <a href={explorerUrl}>{value}</a>
  ),
}))

const { render } = await import('@/test/render')
const { TransactionsDrawer } = await import('./TransactionsDrawer')
const { recordTransaction } = await import('../wallet/transactions')
const { TransactionsProvider } = await import('../wallet/TransactionsProvider')
const networkConfig = await import('../config/network')

beforeEach(() => sessionStorage.clear())

describe('TransactionsDrawer', () => {
  it('does not render when closed', () => {
    const { container } = render(
      <TransactionsProvider>
        <TransactionsDrawer open={false} onClose={() => {}} />
      </TransactionsProvider>,
    )

    expect(container.firstChild).toBeNull()
  })

  it('renders title and empty state when open', () => {
    render(
      <TransactionsProvider>
        <TransactionsDrawer open={true} onClose={() => {}} />
      </TransactionsProvider>,
    )

    expect(screen.getByText('Transaction Activity')).toBeInTheDocument()
    expect(screen.getByText('No transactions recorded in this session.')).toBeInTheDocument()
  })

  it('renders translated labels in the selected locale', () => {
    render(
      <TransactionsProvider>
        <TransactionsDrawer open onClose={() => {}} />
      </TransactionsProvider>,
      { locale: 'fr' },
    )
    expect(screen.getByText('Activité des transactions')).toBeInTheDocument()
    expect(
      screen.getByText('Aucune transaction enregistrée dans cette session.'),
    ).toBeInTheDocument()
  })

  it('does not link a transaction when the configured network has no explorer', () => {
    vi.spyOn(networkConfig, 'getExplorerTxUrl').mockReturnValue(undefined)
    render(
      <TransactionsProvider>
        <TransactionsDrawer open onClose={() => {}} />
      </TransactionsProvider>,
    )
    const hash = 'f'.repeat(64)
    act(() => recordTransaction({ hash, kind: 'deposit', status: 'confirmed', network: 'testnet' }))
    expect(screen.getByText(hash)).not.toHaveAttribute('href')
  })

  it('renders statuses, XLM fee components, explorer links, and keyboard dismissal', () => {
    const onClose = vi.fn()
    render(
      <TransactionsProvider>
        <TransactionsDrawer open onClose={onClose} />
      </TransactionsProvider>,
    )
    act(() =>
      recordTransaction({
        hash: 'test-hash',
        kind: 'deposit',
        status: 'confirmed',
        amount: 100,
        fee: 0.2,
        inclusionFee: 0.01,
        resourceFee: 0.19,
        network: 'testnet',
      }),
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByText('Estimated maximum fee: 0.2000000 XLM')).toBeInTheDocument()
    expect(screen.getByText('Resource fee: 0.1900000 XLM')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'test-hash' })).toHaveAttribute(
      'href',
      'https://stellar.expert/explorer/testnet/tx/test-hash',
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('renders transactions a page at a time with Load more (#1207)', () => {
    render(
      <TransactionsProvider>
        <TransactionsDrawer open onClose={() => {}} />
      </TransactionsProvider>,
    )
    act(() => {
      for (let i = 0; i < 45; i++) {
        recordTransaction({
          hash: `page-hash-${String(i).padStart(2, '0')}`,
          kind: 'deposit',
          status: 'confirmed',
          network: 'testnet',
        })
      }
    })
    expect(screen.getAllByText(/^page-hash-/)).toHaveLength(20)
    fireEvent.click(screen.getByRole('button', { name: 'Load 20 more' }))
    expect(screen.getAllByText(/^page-hash-/)).toHaveLength(40)
    fireEvent.click(screen.getByRole('button', { name: 'Load 5 more' }))
    expect(screen.getAllByText(/^page-hash-/)).toHaveLength(45)
    expect(screen.queryByRole('button', { name: /^Load \d+ more$/ })).toBeNull()
  })
})
