/**
 * Yield alert notification email (#1211). Every alert email links straight
 * back to the bond's project page, so the investor can act on the alert
 * without hunting for the bond.
 */
import { escapeHtml, sanitizeUrl } from './passwordResetTemplate'
import { getSiteUrl } from '../siteUrl'

export interface YieldAlertEmailOptions {
  bondId: number
  bondName: string
  /** The yield that crossed the threshold, as a percentage (e.g. 6.4). */
  currentYield: number
  threshold: number
  operator: 'above' | 'below'
  /** Absolute site origin. Defaults to `getSiteUrl()`. */
  siteUrl?: string
}

export interface YieldAlertEmail {
  subject: string
  text: string
  html: string
  /** Absolute link to the bond's project page. */
  bondUrl: string
}

/** Absolute URL of a bond's project detail page. */
export function getBondUrl(bondId: number, siteUrl: string = getSiteUrl()): string {
  if (!Number.isSafeInteger(bondId) || bondId < 0) {
    throw new Error(`Invalid bond id: ${bondId}`)
  }
  return `${siteUrl.replace(/\/+$/, '')}/project/${bondId}`
}

export function generateYieldAlertEmail(options: YieldAlertEmailOptions): YieldAlertEmail {
  const bondUrl = sanitizeUrl(getBondUrl(options.bondId, options.siteUrl))
  const yieldText = `${options.currentYield.toFixed(1)}%`
  const direction = options.operator === 'above' ? 'above' : 'below'
  const summary = `${options.bondName} yield is ${yieldText}, ${direction} your ${options.threshold}% alert.`
  const subject = `Yield alert: ${options.bondName} is ${direction} ${options.threshold}%`

  const text = [
    summary,
    '',
    `View the bond: ${bondUrl}`,
    '',
    'You are receiving this because you set a yield alert on Heliobond.',
  ].join('\n')

  const name = escapeHtml(options.bondName)
  const href = escapeHtml(bondUrl)
  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;font-family:Arial,sans-serif;color:#111;background:#fff;">
    <h1 style="font-size:20px;margin:0 0 12px;">Yield alert: ${name}</h1>
    <p style="font-size:16px;line-height:1.5;margin:0 0 20px;">${escapeHtml(summary)}</p>
    <p style="margin:0 0 24px;">
      <a href="${href}" style="display:inline-block;padding:12px 20px;background:#111;color:#fff;text-decoration:none;border-radius:999px;">View ${name}</a>
    </p>
    <p style="font-size:13px;color:#555;margin:0;">Or open this link: <a href="${href}" style="color:#111;">${href}</a></p>
  </body>
</html>`

  return { subject, text, html, bondUrl }
}
