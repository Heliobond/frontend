import { describe, it, expect } from '@/test/bun'
import { render, screen } from '@/test/render'
import { BondCard } from './ProjectCard'

describe('BondCard coupon rate (#1171)', () => {
  it('shows a basis-point coupon as a two-decimal percentage, not the raw value', () => {
    render(<BondCard name="Solar Park" location="Nevada" couponRateBps={750} />)
    const row = screen.getByTestId('bond-card-coupon')
    expect(row).toHaveTextContent('Coupon')
    expect(row).toHaveTextContent('7.50 %')
    expect(row).not.toHaveTextContent('750')
  })

  it('uses a custom label when given one', () => {
    render(<BondCard name="Solar Park" location="Nevada" couponRateBps={425} couponLabel="Taux" />)
    expect(screen.getByTestId('bond-card-coupon')).toHaveTextContent('Taux4.25 %')
  })

  it('omits the row when no coupon rate is supplied', () => {
    render(<BondCard name="Solar Park" location="Nevada" />)
    expect(screen.queryByTestId('bond-card-coupon')).toBeNull()
  })
})
