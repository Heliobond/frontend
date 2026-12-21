import { describe, it, expect } from '@/test/bun'
import { render, screen } from '@/test/render'
import { ProjectCard } from './ProjectCard'
import { RATING_TONES, RatingBadge, isRiskRating } from './RatingBadge'

describe('RatingBadge (#1206)', () => {
  it('labels each level in text, not only colour', () => {
    render(
      <>
        <RatingBadge rating="low" />
        <RatingBadge rating="medium" />
        <RatingBadge rating="high" />
      </>,
    )
    expect(screen.getByText('Low risk')).toHaveAttribute('data-rating', 'low')
    expect(screen.getByText('Medium risk')).toHaveAttribute('data-rating', 'medium')
    expect(screen.getByText('High risk')).toHaveAttribute('data-rating', 'high')
  })

  it('uses design token variables, not hardcoded colours (#1292)', () => {
    for (const tone of Object.values(RATING_TONES)) {
      for (const value of Object.values(tone)) {
        expect(value).toMatch(/^var\(--rating-(low|medium|high)-(bg|fg|border)\)$/)
      }
    }
  })

  it('validates ratings', () => {
    expect(isRiskRating('low')).toBe(true)
    expect(isRiskRating('LOW')).toBe(false)
    expect(isRiskRating(undefined)).toBe(false)
  })
})

describe('BondCard risk rating (#1206)', () => {
  it('shows the badge when the project has a rating', () => {
    render(<ProjectCard name="Solar Park" location="Nevada" riskRating="medium" />)
    expect(screen.getByTestId('rating-badge')).toHaveTextContent('Medium risk')
  })

  it('shows nothing when the rating is undefined', () => {
    render(<ProjectCard name="Solar Park" location="Nevada" />)
    expect(screen.queryByTestId('rating-badge')).toBeNull()
  })
})
