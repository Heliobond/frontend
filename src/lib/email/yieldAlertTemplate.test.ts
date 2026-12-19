import { describe, it, expect } from '@/test/bun'
import { generateYieldAlertEmail, getBondUrl } from './yieldAlertTemplate'

const base = {
  bondId: 42,
  bondName: 'Solar Park Alpha',
  currentYield: 6.43,
  threshold: 6,
  operator: 'above' as const,
  siteUrl: 'https://heliobond.io/',
}

describe('yield alert email (#1211)', () => {
  it('links straight to the bond page in both text and HTML', () => {
    const email = generateYieldAlertEmail(base)
    expect(email.bondUrl).toBe('https://heliobond.io/project/42')
    expect(email.text).toContain('https://heliobond.io/project/42')
    expect(email.html).toContain('href="https://heliobond.io/project/42"')
    expect(email.subject).toBe('Yield alert: Solar Park Alpha is above 6%')
    expect(email.text).toContain('6.4%')
  })

  it('escapes the bond name in HTML', () => {
    const email = generateYieldAlertEmail({ ...base, bondName: '<script>x</script>' })
    expect(email.html).not.toContain('<script>')
  })

  it('refuses non-https sites and bad ids', () => {
    expect(() => generateYieldAlertEmail({ ...base, siteUrl: 'http://heliobond.io' })).toThrow()
    expect(() => getBondUrl(-1, 'https://heliobond.io')).toThrow()
  })
})
