import { fireEvent, render } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from '@/test/bun'
import en from '../../messages/en.json'
import { YieldAlertModal } from './YieldAlertModal'

function renderModal(onSave = vi.fn()) {
  return {
    onSave,
    ...render(
      <NextIntlClientProvider locale="en" messages={en}>
        <YieldAlertModal
          open
          bondName="Test bond"
          currentYield={5}
          onSave={onSave}
          onClose={vi.fn()}
        />
      </NextIntlClientProvider>,
    ),
  }
}

describe('YieldAlertModal threshold validation', () => {
  it('shows an accessible error and prevents saving a negative threshold', () => {
    const { getByLabelText, getByRole, onSave } = renderModal()
    const thresholdInput = getByLabelText('Threshold')

    fireEvent.change(thresholdInput, { target: { value: '-1' } })

    expect(getByRole('alert')).toHaveTextContent('Enter a threshold between 0 and 100%.')
    expect(thresholdInput).toHaveAttribute('aria-invalid', 'true')
    expect(getByRole('button', { name: 'Save alert' })).toBeDisabled()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('allows saving an in-range threshold after correcting an invalid value', () => {
    const { getByLabelText, getByRole, onSave } = renderModal()
    const thresholdInput = getByLabelText('Threshold')

    fireEvent.change(thresholdInput, { target: { value: '-1' } })
    fireEvent.change(thresholdInput, { target: { value: '12.5' } })

    expect(getByRole('button', { name: 'Save alert' })).toBeEnabled()
    expect(() => getByRole('alert')).toThrow()
    fireEvent.click(getByRole('button', { name: 'Save alert' }))
    expect(onSave).toHaveBeenCalledWith(12.5, 'above')
  })
})
