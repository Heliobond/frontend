import { describe, it, expect } from '@/test/bun'
import { fireEvent, render, screen } from '@/test/render'
import { ErrorBoundary } from './ErrorBoundary'
import { SectionErrorFallback } from './SectionErrorFallback'

let shouldThrow = true
function Flaky() {
  if (shouldThrow) throw new Error('chart exploded')
  return <p>Chart ready</p>
}

describe('section-level ErrorBoundary (#1215)', () => {
  it('keeps sibling sections mounted when one section throws', () => {
    shouldThrow = true
    render(
      <div>
        <p>Portfolio summary</p>
        <ErrorBoundary fallback={<p>Chart unavailable</p>}>
          <Flaky />
        </ErrorBoundary>
      </div>,
    )
    expect(screen.getByText('Portfolio summary')).toBeInTheDocument()
    expect(screen.getByText('Chart unavailable')).toBeInTheDocument()
    expect(screen.queryByText(/chart exploded/)).toBeNull()
  })

  it('lets a section retry through the render-prop fallback', () => {
    shouldThrow = true
    render(
      <ErrorBoundary
        section="test"
        fallback={(reset) => <SectionErrorFallback title="The chart" onRetry={reset} />}
      >
        <Flaky />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('The chart')
    shouldThrow = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('Chart ready')).toBeInTheDocument()
  })

  it('falls back to the generic message without a custom fallback', () => {
    shouldThrow = true
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    )
    expect(screen.getByText('Something went wrong. Please try again.')).toBeInTheDocument()
  })
})
