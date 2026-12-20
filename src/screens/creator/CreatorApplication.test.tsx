import { describe, it, expect, vi } from '@/test/bun'
import { render, screen, fireEvent } from '@/test/render'
import { CreatorApplication } from './CreatorApplication'

describe('CreatorApplication form validation', () => {
  it('disables submit when both fields are empty', () => {
    render(<CreatorApplication />)
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    expect(submitButton).toBeDisabled()
  })

  it('disables submit when only org name is filled', () => {
    render(<CreatorApplication />)
    const orgInput = screen.getByLabelText(/organization name/i)
    fireEvent.change(orgInput, { target: { value: 'Test Org' } })
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    expect(submitButton).toBeDisabled()
  })

  it('disables submit when only location is filled', () => {
    render(<CreatorApplication />)
    const locationInput = screen.getByLabelText(/location/i)
    fireEvent.change(locationInput, { target: { value: 'Test City' } })
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    expect(submitButton).toBeDisabled()
  })

  it('enables submit when both fields are non-empty', () => {
    render(<CreatorApplication />)
    const orgInput = screen.getByLabelText(/organization name/i)
    const locationInput = screen.getByLabelText(/location/i)
    fireEvent.change(orgInput, { target: { value: 'Test Org' } })
    fireEvent.change(locationInput, { target: { value: 'Test City' } })
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    expect(submitButton).not.toBeDisabled()
  })

  it('does not enable submit with whitespace-only values', () => {
    render(<CreatorApplication />)
    const orgInput = screen.getByLabelText(/organization name/i)
    const locationInput = screen.getByLabelText(/location/i)
    fireEvent.change(orgInput, { target: { value: '   ' } })
    fireEvent.change(locationInput, { target: { value: '   ' } })
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    expect(submitButton).toBeDisabled()
  })

  it('advances stage to in review after submit', () => {
    render(<CreatorApplication stage="submitted" />)
    const orgInput = screen.getByLabelText(/organization name/i)
    const locationInput = screen.getByLabelText(/location/i)
    fireEvent.change(orgInput, { target: { value: 'Test Org' } })
    fireEvent.change(locationInput, { target: { value: 'Test City' } })
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    fireEvent.click(submitButton)
    expect(screen.getByText(/in review/i)).toBeInTheDocument()
  })

  it('shows feedback and blocks submit for invalid links', () => {
    const handleSubmit = vi.fn()
    render(<CreatorApplication onSubmit={handleSubmit} />)
    const orgInput = screen.getByLabelText(/organization name/i)
    const locationInput = screen.getByLabelText(/location/i)
    const linksInput = screen.getByLabelText(/links/i)
    fireEvent.change(orgInput, { target: { value: 'Test Org' } })
    fireEvent.change(locationInput, { target: { value: 'Test City' } })
    fireEvent.change(linksInput, { target: { value: 'not-a-valid-url' } })
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    fireEvent.click(submitButton)
    expect(screen.getByText(/enter a valid url/i)).toBeInTheDocument()
    expect(handleSubmit).not.toHaveBeenCalled()
  })

  it('rejects scheme-only HTTP(S) URLs with a field-level validation message (#1145)', () => {
    for (const invalidUrl of ['https://', 'http://', 'https://   ']) {
      const handleSubmit = vi.fn()
      const { unmount } = render(<CreatorApplication onSubmit={handleSubmit} />)
      fireEvent.change(screen.getByLabelText(/organization name/i), {
        target: { value: 'Test Org' },
      })
      fireEvent.change(screen.getByLabelText(/location/i), { target: { value: 'Test City' } })
      fireEvent.change(screen.getByLabelText(/links/i), { target: { value: invalidUrl } })
      fireEvent.click(screen.getByRole('button', { name: /submit application/i }))

      expect(screen.getByRole('alert')).toHaveTextContent(/enter a valid url/i)
      expect(screen.getByLabelText(/links/i)).toHaveAttribute('aria-invalid', 'true')
      expect(handleSubmit).not.toHaveBeenCalled()
      unmount()
    }
  })

  it('accepts valid HTTP(S) links (#1145)', () => {
    const handleSubmit = vi.fn()
    render(<CreatorApplication onSubmit={handleSubmit} />)
    fireEvent.change(screen.getByLabelText(/organization name/i), { target: { value: 'Test Org' } })
    fireEvent.change(screen.getByLabelText(/location/i), { target: { value: 'Test City' } })
    fireEvent.change(screen.getByLabelText(/links/i), {
      target: { value: 'https://example.org/solar-project' },
    })
    fireEvent.click(screen.getByRole('button', { name: /submit application/i }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(handleSubmit).toHaveBeenCalledWith({
      orgName: 'Test Org',
      projectType: 'Solar',
      location: 'Test City',
      links: 'https://example.org/solar-project',
    })
  })

  it('calls onSubmit with form values', () => {
    const handleSubmit = vi.fn()
    render(<CreatorApplication onSubmit={handleSubmit} />)
    const orgInput = screen.getByLabelText(/organization name/i)
    const locationInput = screen.getByLabelText(/location/i)
    fireEvent.change(orgInput, { target: { value: 'Test Org' } })
    fireEvent.change(locationInput, { target: { value: 'Test City' } })
    const submitButton = screen.getByRole('button', { name: /submit application/i })
    fireEvent.click(submitButton)
    expect(handleSubmit).toHaveBeenCalledWith({
      orgName: 'Test Org',
      projectType: 'Solar',
      location: 'Test City',
      links: '',
    })
  })
})
