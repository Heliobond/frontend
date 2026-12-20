# Changelog

All notable changes to Heliobond are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project intends to follow [Semantic Versioning](https://semver.org/)
once it cuts its first tagged release (it currently ships continuously from
`main` at `0.1.0`, per `package.json`).

## How entries are added

- Every PR that changes user-facing behaviour (a feature, a fix, a breaking
  change) adds one line under **`[Unreleased]`**, in the category it belongs
  to — `Added`, `Changed`, `Fixed`, `Removed`, `Security` — creating the
  category heading if it doesn't exist yet. See [`CONTRIBUTING.md`](./CONTRIBUTING.md#development-workflow).
- Purely internal changes (refactors, tooling, formatting, CI, dependency
  bumps with no behaviour change) don't need an entry.
- Word each entry from the user's or contributor's point of view, past tense,
  one line, with the issue/PR number where useful — e.g.
  `- Fixed the withdraw amount rounding to two decimals (#123).`
- When a release is cut, `[Unreleased]` is renamed to the new version and
  date (`## [0.2.0] - 2026-09-01`), and a fresh empty `[Unreleased]` heading is
  added above it.
- History prior to this file's creation isn't backfilled beyond the seed
  entries below; see `git log` or the repo's GitHub releases for the full
  commit history.

## [Unreleased]

### Added

- Coupon rate row on bond cards, shown as a two-decimal percentage converted from the contract's basis points (`750` → `7.50 %`) via `formatBasisPoints` (#1171).
- Risk rating badge (low / medium / high) on bond cards when the registry supplies a rating (#1206).
- "Sort by" on Explore (Newest, Highest yield, Closing soon, Most funded), kept in the URL as `?sort=` (#1208).
- A confirmation step before an irreversible withdraw, showing the amount, estimated network fee and destination (#1209).
- "Load more" pagination in the transactions drawer (#1207).
- Section-level error fallbacks with "Try again" for the portfolio position, performance chart and price history, so one failing section no longer blanks the page (#1215, #1246).
- An architecture diagram of the data-fetching layer in `ARCHITECTURE.md` (#1299).
- JSDoc for the `useYieldAlerts` hook describing its return shape (#1298), and for the other exported hooks in `src/hooks/` (#1230).
- Full Right-to-Left (RTL) language support for Arabic with CSS logical properties, locale selection dropdown, and `dir="rtl"` attribute handling (#458).
- Creator space page shell internationalization with dynamic translation catalogs (#45).
- Bond watchlist — save bonds of interest without investing, reach them from the
  wallet menu at `/watchlist`, and see which are open for funding (#407).
- Preemptive session timeout warning on auth forms, so in-progress form data
  isn't silently lost (#352).
- A route table in the README, and a "What runs where" section that separates
  on-chain, env-var-dependent and fixture data, so new contributors can tell what
  is real (#659).
- Return projection on the investment form.
- Telemetry consent banner on first visit, plus a privacy control in the footer to
  change the choice later (#658).
- Every route now has its own page title and meta description, so browser tabs,
  history and screen-reader announcements identify the page you're on (#657).

### Changed

- Explore search ignores accents, so `ria de vigo` matches `Ría de Vigo` (#1146).
- Wallet address and wallet ID are kept in `sessionStorage` instead of `localStorage` (#1243).
- Deposit and withdraw fetch a fresh Horizon base fee before building the transaction (#1243).
- Primary Deposit and Withdraw buttons share one size, and the funding progress bar uses theme tokens (#1201, #1202).
- Webfonts (Cabinet Grotesk, Hanken Grotesk, Spline Sans Mono) are now
  self-hosted through `next/font` instead of loading from the Fontshare and
  Google CDNs via render-blocking CSS imports (#387).
- Auth login now detects existing social accounts during email login to
  prevent duplicate accounts (#353).
- Client telemetry (error reports and web-vitals) is now opt-in: nothing is sent
  until you allow it from the consent banner, and the footer control lets you
  change that choice (#658).
- Wallet-private pages (`/portfolio`, `/deposit`, `/withdraw`, `/connect`,
  `/watchlist`, `/portfolio/tax-reports`, `/admin`) are marked `noindex` and
  disallowed in `robots.txt`; `/risk`, `/verify` and `/learn` are now in the
  sitemap and the per-user `/watchlist` is out of it (#657).

### Fixed

- Fixed the locale files failing to parse after overlapping merges, which broke every translated screen and the unit test suite.
- Yield alerts are evaluated against the live project catalog, including projects missing from the demo fixtures (#1139).
- Backend project pages no longer show bundled fixture details (#1137).
- A new yield alert can be created when one already exists, and the above/below choice is exposed to assistive tech (#1238).
- Focus moves to the step heading on deposit/withdraw step changes, and returns to the list after removing a watchlist item (#1237, #1238).
- Localized decimal separators and Arabic-Indic digits are accepted in money inputs (#1066, #1237).
- Slippage options in Deposit and Withdraw each show a distinct percentage, and the Withdraw pending state no longer shows a placeholder transaction ID (#1237).
- Project detail back arrows mirror in RTL, and the Explore empty state is announced to screen readers (#1239).
- The mobile site menu is visible again at 680px and below (#1148).
- The landing hero no longer scrolls horizontally on phones, and the Arabic funding caption reads as one sentence (#1149, #1155).
- Stale portfolio performance retries no longer overwrite a newly connected wallet's chart (#1141).
- Oracle drafts edited during a pending submission are no longer cleared when the earlier submission succeeds (#1008).
- KYC addresses accept the typographic apostrophe (`’`) (#967).
- The demo wallet stays connected for the visit when browser storage is blocked (#1126).
- Pending claims removed in another tab disappear from an open Portfolio (#1124).
- Quarterly tax report filenames name the periods they cover instead of the current year (#980).
- Large tax CSV exports keep Unicode project names; expired or malformed pending deposits are dropped; pasting over selected digits keeps the rest of the amount (#1122).
- Unrated builder preview scores are labelled pending, and an assigned score of zero is kept (#1121).
- Deposit presets and Max stay within the balance and transaction limits (#1120).
- The portfolio activity feed reads the correct backend endpoint (#1062).
- Fixed a link to a section of a gated page (`/portfolio#section`) returning to the top of the page after connecting a wallet; the fragment is now carried through the connect detour (#1058).
- Fixed the landing verification panel showing placeholder strings as the registry and vault addresses; it now shows the configured contract IDs in full, or says the deployment isn't configured (#1069).
- Fixed small price moves on the project detail screen showing as `+0`/`-0`; the latest price and change now use the same two-decimal precision and unit as the price chart (#1070).
- Fixed live projects all showing "Verified creator · since 2025"; a creator tenure is only shown when a source supplies it (#1071).
- Telemetry prompt: choosing Decline now dismisses the banner for the visit and keeps telemetry off even when `localStorage` writes are blocked (#1072).
- Disabled buttons with a `reason` now expose it as the accessible description instead of only a hover `title` (#1073).
- Mobile site menu is now a navigation disclosure (ordinary links, Tab order) rather than a `menu`, and Escape in the nested preferences popup closes only the popup (#1074).
- Opened `InfoTooltip` help text is now the trigger's accessible description; the reference is removed on close (#1075).

- Concurrent 401s racing each other and the expiry timer on /auth/refresh signing the user out.
- WCAG AA dark mode contrast for financial figures, deltas, and semantic tokens (`--growth`, `--ember`) (#503).
- Wallet account menu keyboard navigation with roving tabindex and ARIA menu roles (#66).
- Project-type chips radio semantics by removing conflicting radiogroup role wrapper (#70).
- ScoreGauge value double ARIA announcement prevention with `aria-hidden` (#74).
- Addresses, transaction hashes and emails passed in an error report's context are
  now redacted before they are sent (#658).
- Fixed transaction hashes wrapping awkwardly on mobile and made them easier to
  copy (#418).
- Investment form leading zeros, a nav prop mismatch, and decimal rounding.
- Text link and "Forgot Password" contrast on dark backgrounds (#351).
- Password reset emails now include an explicit token expiration time (#354).
- Investment hints, real-time fees, edit UX, and portfolio pending state.
- Bond filters, search, sort, and comparison.

### Removed

- Unrelated Flask tasks app (`app.py`, `webauthn.py`, `templates/`, `static/`, `requirements.txt`) and stray PR documentation (#599).

### Security

- Strict Content-Security-Policy on API routes, and Markdown project descriptions are sanitized with an explicit allowlist (#1199, #1200).
- `/api/portfolio` requires and verifies the signed-in session's JWT and returns 403 when the address does not match (#1243).
- Patched high-severity advisories in `axios`, `next` and several transitive packages, and added install-time checks: a dependency review on pull requests, a fail-closed `bun audit` gate and a lockfile lint in CI, and a bun-only install policy with a 3-day release-age cooldown (#917, #918, #919).
