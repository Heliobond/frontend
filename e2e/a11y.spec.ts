import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { ROUTES, AUTH_ROUTES } from '../src/lib/routeMetadata'
import { seedDemoWallet } from './wallet-fixtures'

/**
 * Known violations allowlist.
 * Each entry must link to an open issue tracking remediation.
 */
const KNOWN_VIOLATIONS: Record<string, string> = {
  // Color contrast refinement on historical sparklines and badges: tracked in issue #467
  'color-contrast': 'https://github.com/Heliobond/frontend/issues/467',
}

// RequireWallet redirects guests to /connect. Audit that page once per theme
// and verify each redirect separately instead of rescanning the same form.
const gated = new Set<string>(AUTH_ROUTES)
const paths = [...ROUTES.map(({ path }) => path), '/project/1']

for (const path of gated) {
  test(`guest on ${path} is sent to Connect with a return URL`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL('/connect?next=' + encodeURIComponent(path))
    await expect(page.getByRole('button', { name: /try the demo/i })).toBeVisible()
  })
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`Automated Axe Accessibility Audit — ${theme}`, () => {
    test.use({ colorScheme: theme })
    for (const path of paths) {
      const needsWallet = gated.has(path)
      test(`${path} (${needsWallet ? 'authenticated' : 'guest'})`, async ({ page }, testInfo) => {
        if (needsWallet) await seedDemoWallet(page)
        await page.goto(path, { waitUntil: 'domcontentloaded' })
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        await expect(page.getByRole('main').first()).toBeVisible()
        await expect(page).toHaveURL(path)

        const audit = new AxeBuilder({ page })
          .options({ resultTypes: ['violations', 'incomplete'] })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .exclude('canvas')
        // A single document needs no extra page to merge cross-frame results.
        if (page.frames().length === 1) audit.setLegacyMode()
        const { violations, incomplete } = await audit.analyze()
        if (violations.length || incomplete.length) {
          await testInfo.attach('axe-results', {
            body: JSON.stringify({ path, theme, violations, incomplete }),
            contentType: 'application/json',
          })
        }
        const blocking = violations.filter(
          (v) => (v.impact === 'serious' || v.impact === 'critical') && !KNOWN_VIOLATIONS[v.id],
        )
        expect(blocking).toEqual([])
      })
    }
  })
}
