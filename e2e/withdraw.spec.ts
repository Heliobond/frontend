import { test, expect } from '@playwright/test'
import { seedDemoWallet } from './wallet-fixtures'

test.describe('Withdraw flow — demo mode smoke test', () => {
  test('walks amount → confirmation → pending → success', async ({ page }) => {
    await page.clock.install()
    await seedDemoWallet(page)
    await page.goto('/withdraw')

    await expect(page.getByRole('heading', { name: 'Withdraw from the pool' })).toBeVisible()
    await page.getByRole('textbox', { name: 'Amount' }).fill('150')
    await page.getByRole('button', { name: /withdraw \$150/i }).click()
    const confirmation = page.getByTestId('withdraw-confirm')
    await expect(
      confirmation.getByRole('heading', { name: 'Confirm your withdrawal' }),
    ).toBeVisible()
    await expect(confirmation).toContainText('150.00 USDC')
    await confirmation.getByRole('button', { name: 'Confirm and sign' }).click()
    await expect(
      page.getByRole('main').getByRole('status').filter({ hasText: 'Processing your withdrawal' }),
    ).toBeVisible()
    // Advance only after the real pending state has rendered.
    await page.clock.fastForward(2000)
    await expect(page.getByRole('heading', { name: 'Withdrawal settled' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('button', { name: 'Back to portfolio' })).toBeVisible()
  })

  test('shows the locked state and disables withdrawal until unlock', async ({ page }) => {
    const unlockAt = Math.floor(Date.now() / 1000) + 3600
    await seedDemoWallet(page, { lockExpiresAt: unlockAt })
    await page.goto('/withdraw')

    await expect(page.getByRole('heading', { name: 'Withdraw from the pool' })).toBeVisible()
    await page.getByRole('textbox', { name: 'Amount', exact: true }).fill('150')
    const withdrawButton = page.getByRole('button', { name: 'Withdraw', exact: true })
    await expect(withdrawButton).toBeDisabled()
    await expect(withdrawButton).toHaveAttribute('title', /withdrawals unlock in/i)
  })
})
