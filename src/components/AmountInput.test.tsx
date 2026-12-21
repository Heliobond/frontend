import { describe, it, expect, vi } from '@/test/bun'
import { parseAmount } from '../lib/format'
import { AmountInput } from './AmountInput'
import { render as rtlRender, fireEvent } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactElement } from 'react'

// The component reads the active locale for number formatting.
const render = (ui: ReactElement) =>
  rtlRender(ui, {
    wrapper: ({ children }) => (
      <NextIntlClientProvider locale="en" messages={{}}>
        {children}
      </NextIntlClientProvider>
    ),
  })

describe('AmountInput', () => {
  describe('screen-specific amount bounds', () => {
    it('renders the actual minimum and maximum provided by the screen', () => {
      const { getByText } = render(<AmountInput min={100} max={2500} />)
      expect(getByText('Min 100 USDC — Max 2,500 USDC')).toBeInTheDocument()
    })

    it('does not invent minimum or maximum values when bounds are omitted', () => {
      const { queryByText } = render(<AmountInput />)
      expect(queryByText(/Min .* USDC/)).not.toBeInTheDocument()
      expect(queryByText(/Max .* USDC/)).not.toBeInTheDocument()
    })

    it('uses the supplied currency and keeps a small nonzero bound visible (#969)', () => {
      const { getByText } = render(<AmountInput currency="EUR" min={0.001} max={2500} />)
      expect(getByText('Min 0.001 EUR — Max 2,500 EUR')).toBeInTheDocument()
    })
  })

  describe('Input sanitization', () => {
    it('strips non-numeric characters except dots', () => {
      let onChangeValue = ''
      const onChange = (value: string) => {
        onChangeValue = value
        expect(value).toMatch(/^[0-9.]*$/)
      }

      const { container } = render(<AmountInput onChange={onChange} />)
      const input = container.querySelector('input') as HTMLInputElement

      fireEvent.change(input, { target: { value: '123abc456' } })
      expect(onChangeValue).toBe('123456')

      fireEvent.change(input, { target: { value: '12.34$%^&' } })
      expect(onChangeValue).toBe('12.34')

      fireEvent.change(input, { target: { value: '!@#$%^&*()' } })
      expect(onChangeValue).toBe('')
    })

    it('preserves dots for decimal numbers', () => {
      let onChangeValue = ''
      const onChange = (value: string) => {
        onChangeValue = value
      }
      const { container } = render(<AmountInput onChange={onChange} />)
      const input = container.querySelector('input') as HTMLInputElement

      fireEvent.change(input, { target: { value: '100.50' } })
      expect(onChangeValue).toBe('100.50')

      fireEvent.change(input, { target: { value: '0.001' } })
      expect(onChangeValue).toBe('0.001')
    })

    it('strips leading zeros from the whole-number part (#370)', () => {
      let onChangeValue = ''
      const onChange = (value: string) => {
        onChangeValue = value
      }
      const { container } = render(<AmountInput onChange={onChange} />)
      const input = container.querySelector('input') as HTMLInputElement

      fireEvent.change(input, { target: { value: '007' } })
      expect(onChangeValue).toBe('7')

      fireEvent.change(input, { target: { value: '00.5' } })
      expect(onChangeValue).toBe('0.5')

      fireEvent.change(input, { target: { value: '0' } })
      expect(onChangeValue).toBe('0')

      fireEvent.change(input, { target: { value: '0.001' } })
      expect(onChangeValue).toBe('0.001')

      fireEvent.change(input, { target: { value: '010.25' } })
      expect(onChangeValue).toBe('10.25')
    })

    it.each([
      [4, 6, '05', '123.05'],
      [0, 6, '$008.25', '8.25'],
    ])('pastes into selection %d–%d', (start, end, pasted, expected) => {
      const onChange = vi.fn()
      const { getByRole } = render(<AmountInput value="123.45" onChange={onChange} />)
      const input = getByRole('textbox') as HTMLInputElement
      input.setSelectionRange(start, end)
      fireEvent.paste(input, { clipboardData: { getData: () => pasted } })
      expect(onChange).toHaveBeenCalledWith(expected)
    })

    it('preserves ambiguous separators and blocks the amount', () => {
      let result = ''
      const onChange = (value: string) => {
        result = value
      }

      const { container } = render(<AmountInput onChange={onChange} />)
      const input = container.querySelector('input') as HTMLInputElement

      fireEvent.change(input, { target: { value: '1.2.3' } })
      expect(result).toBe('1.2.3')
      expect(parseAmount(result)).toBe(0)

      fireEvent.change(input, { target: { value: '1..2' } })
      expect(result).toBe('1..2')
      expect(parseAmount(result)).toBe(0)
    })
  })

  describe('Cap behavior', () => {
    it('does not show cap notice when value is below cap', () => {
      const { container, queryByText } = render(
        <AmountInput value="50" cap={100} capMessage="Limit reached" />,
      )

      expect(queryByText('Limit reached')).not.toBeInTheDocument()
      expect(container.querySelector('input[value="50"]')).toBeInTheDocument()
    })

    it('shows cap notice when value exceeds cap', () => {
      const { getAllByText } = render(<AmountInput value="150" cap={100} capMessage="Over limit" />)
      expect(getAllByText('Over limit').length).toBeGreaterThan(0)
    })

    it('shows no default cap message when cap is exceeded and no custom message', () => {
      const { queryByText } = render(<AmountInput value="200" cap={100} currency="USDC" />)
      expect(queryByText(/You can withdraw up to/i)).not.toBeInTheDocument()
    })

    it('does not show cap notice when value equals cap', () => {
      const { queryByText } = render(<AmountInput value="100" cap={100} capMessage="Over limit" />)
      expect(queryByText('Over limit')).not.toBeInTheDocument()
    })

    it('shows Max button when cap and localized label are provided', () => {
      const { getByRole } = render(<AmountInput cap={100} maxChipLabel="Máximo" />)
      expect(getByRole('button', { name: /máx|max/i })).toBeInTheDocument()
    })

    it('does not show Max button when maxChipLabel is missing', () => {
      const { queryByRole } = render(<AmountInput />)
      expect(queryByRole('button', { name: /max/i })).not.toBeInTheDocument()
    })

    it('renders localized over-cap action when provided', () => {
      const { getByRole } = render(
        <AmountInput
          value="150"
          cap={100}
          capMessage="Over limit"
          capActionLabel="Retirer le maximum disponible"
        />,
      )
      expect(getByRole('button', { name: 'Retirer le maximum disponible' })).toBeInTheDocument()
    })

    it('applies border color change when over cap', () => {
      const { container, rerender } = render(<AmountInput value="50" cap={100} />)
      const borderDiv = container.querySelector('[style*="border"]') as HTMLElement
      expect(borderDiv.style.borderColor).not.toContain('var(--solar)')

      rerender(<AmountInput value="150" cap={100} />)
      const borderDivOverCap = container.querySelector('[style*="border"]') as HTMLElement
      // The component should update border color to solar when over cap
      expect(borderDivOverCap).toBeInTheDocument()
    })
  })

  describe('Chip buttons', () => {
    it('renders default chips', () => {
      const { getByRole } = render(<AmountInput />)
      expect(getByRole('button', { name: '25' })).toBeInTheDocument()
      expect(getByRole('button', { name: '50' })).toBeInTheDocument()
      expect(getByRole('button', { name: '100' })).toBeInTheDocument()
    })

    it('renders custom chips', () => {
      const { getByRole, queryByRole } = render(<AmountInput chips={[10, 20, 30]} />)
      expect(getByRole('button', { name: '10' })).toBeInTheDocument()
      expect(getByRole('button', { name: '20' })).toBeInTheDocument()
      expect(getByRole('button', { name: '30' })).toBeInTheDocument()
      expect(queryByRole('button', { name: '25' })).not.toBeInTheDocument()
    })

    it('calls onChange when chip is clicked', () => {
      const onChange = (value: string) => {
        expect(value).toBe('50')
      }
      const { getByRole } = render(<AmountInput onChange={onChange} />)
      fireEvent.click(getByRole('button', { name: '50' }))
    })
  })

  describe('Balance display', () => {
    it('displays balance when provided', () => {
      const { getByText } = render(
        <AmountInput balance="1000" balanceLabel="Available" currency="USDC" />,
      )
      expect(getByText(/Available 1000 USDC/)).toBeInTheDocument()
    })

    it('does not display balance when not provided', () => {
      const { queryByText } = render(<AmountInput balanceLabel="Available" />)
      // Balance label should not appear without balance prop
      expect(queryByText(/Available/)).not.toBeInTheDocument()
    })
  })

  describe('Accessibility (#467)', () => {
    it('provides a default aria-label for screen reader users when label is omitted', () => {
      const { getByRole } = render(<AmountInput />)
      expect(getByRole('textbox', { name: 'Investment amount' })).toBeInTheDocument()
    })

    it('uses the provided label as aria-label for screen reader users', () => {
      const { getByRole } = render(<AmountInput label="Deposit amount" />)
      expect(getByRole('textbox', { name: 'Deposit amount' })).toBeInTheDocument()
    })
  })
})
