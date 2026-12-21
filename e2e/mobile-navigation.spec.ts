import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { seedDemoWallet } from './wallet-fixtures'

for (const width of [320, 390]) {
  test(`mobile menu reaches Creator and demo wallet controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/explore')
    const consent = page.getByRole('button', { name: 'No thanks' })
    await consent.click()
    await expect(consent).toBeHidden()
    const menu = page.getByRole('navigation', { name: 'Open site menu' })
    await page.getByRole('button', { name: 'Open site menu' }).click()
    await menu.getByRole('link', { name: 'Creator', exact: true }).click()
    await expect(page).toHaveURL(/\/creator/)
    await expect(menu).toBeHidden()

    await seedDemoWallet(page)
    await page.reload()
    await expect(page.locator('.hb-topbar__actions button[aria-label="Account"]')).toHaveCount(1)
    await page.getByRole('button', { name: 'Open site menu' }).click()
    await menu.getByRole('button', { name: 'Account' }).click()
    await expect(page.getByRole('menu').getByText('Demo session')).toBeVisible()
    await menu.getByRole('button', { name: 'Account' }).click()
    await menu.getByRole('button', { name: 'Transaction activity history' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })
}

test('demo portfolio keeps translated actions in view without fetching live history', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 850 })
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'fr', url: 'http://localhost' }])
  await seedDemoWallet(page)
  const requestPaths: string[] = []
  page.on('request', (request) => requestPaths.push(new URL(request.url()).pathname))
  await page.goto('/portfolio')

  await expect(page.getByTestId('portfolio-performance-demo')).toBeVisible()
  const withdraw = page.getByRole('button', { name: 'Retirer', exact: true })
  const invest = page.getByRole('button', { name: 'Investir plus', exact: true })
  for (const action of [withdraw, invest]) {
    await expect(action).toBeVisible()
    const bounds = await action.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320)
    await action.click({ trial: true })
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  expect(requestPaths.some((path) => /\/portfolio\/[^/]+\/performance$/.test(path))).toBe(false)
})

test('Arabic mobile navigation reaches the final language on a short screen', async ({
  page,
  context,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'ar', url: baseURL! }])
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/watchlist')
  await page.getByRole('button', { name: 'لا، شكراً' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const menu = page.getByRole('button', { name: 'فتح قائمة الموقع' })
  await expect(menu).toHaveText('القائمة')
  await menu.click()
  await page.getByRole('button', { name: 'التفضيلات' }).click()
  const lastLanguage = page.getByRole('menuitemradio').last()
  await lastLanguage.scrollIntoViewIfNeeded()
  await expect(lastLanguage).toBeInViewport({ ratio: 1 })
  await lastLanguage.click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  expect(errors).toEqual([])
})

test('watchlist notification leaves Arabic yield alert actions tappable', async ({
  page,
  context,
  baseURL,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 320, height: 640 })
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'ar', url: baseURL! }])
  await page.goto('/explore')
  await page.getByRole('button', { name: 'لا، شكراً' }).click()
  const card = page.getByRole('article').first()
  const star = card.getByRole('button', { name: /^إضافة/ })
  await star.click()
  await expect(card.getByRole('button', { pressed: true })).toBeVisible()
  await card.getByRole('button').first().click()
  await page.getByRole('button', { name: /^تعيين تنبيه العائد/ }).click()
  const dialog = page.getByRole('dialog')
  const threshold = dialog.getByRole('spinbutton')
  const save = dialog.getByRole('button', { name: 'حفظ التنبيه' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await threshold.fill('-1')
  await expect(save).toBeDisabled()
  await threshold.fill('6')
  await save.click({ timeout: 2000 })
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: /تنبيه العائد/ }).click()
  await expect(dialog.getByRole('button', { pressed: true })).toBeVisible()
  const contrast = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
  expect(contrast.violations).toEqual([])
})
