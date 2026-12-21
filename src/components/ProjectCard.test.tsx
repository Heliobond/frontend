import { describe, expect, it, vi } from '@/test/bun'
import { render, screen } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { ProjectCard } from './ProjectCard'
import { WatchlistButton } from './WatchlistButton'

describe('ProjectCard keyboard actions', () => {
  it.each(['en', 'ar'] as const)('keeps watchlist activation independent in %s', async (locale) => {
    localStorage.clear()
    const user = userEvent.setup()
    const open = vi.fn()
    const name = locale === 'ar' ? 'طاقة شمسية' : 'Solar farm'
    render(
      <ProjectCard
        name={name}
        location="Sokoto"
        onOpen={open}
        action={<WatchlistButton bondId={1} bondName={name} />}
      />,
      { locale },
    )
    const star = screen.getByRole('button', { pressed: false })
    star.focus()
    await user.keyboard('{Enter}')
    expect(open).not.toHaveBeenCalled()
    expect(star).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard(' ')
    expect(star).toHaveAttribute('aria-pressed', 'false')
    expect(open).not.toHaveBeenCalled()

    const project = screen.getByRole('button', { name })
    project.focus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(open).toHaveBeenCalledTimes(2)
  })
})
