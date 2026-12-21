# Heliobond — investor app

> Sunlight made financial. The investor frontend for **Heliobond**, a green-bond
> pool on Stellar that opens green investing to everyone — from a €5 first-timer
> to a €5M institution.

A faithful, production-grade implementation of the **Heliobond Design System**
handoff. The investor click-through —

```
landing → connect → explore → project detail → deposit → portfolio → withdraw
```

— plus the **creator space**, the internal **admin / oracle console**, real
**Stellar wallet** connection, a first-class **dark theme**, **five-language**
i18n, and the live WebGL **Helio**. It honours the brand's _warm · lucid · alive_
brief: a two-color world (deep-pine ink on morning-air canvas) plus one solar
accent, Cabinet Grotesk / Hanken Grotesk / Spline Sans Mono type.

[ARCHITECTURE.md](ARCHITECTURE.md) maps every surface to the Soroban contracts
it touches, and [SECURITY.md](SECURITY.md) covers CSP, telemetry and sign-in.

## Stack

- **Next.js 16 (App Router) + React 19 + TypeScript** (strict). Each screen is a
  real route → per-route code splitting, real URLs, SSR-ready shells.
- **bun** package manager / runner.
- **@creit.tech/stellar-wallets-kit** — multi-wallet connection (Freighter, xBull,
  Albedo, Lobstr, Hana, WalletConnect) on testnet.
- **three + @react-three/fiber + @react-three/drei** — the live Helio (WebGL/R3F).
- **next-intl** — English, French, Spanish, Arabic (RTL) and Portuguese, selected
  by cookie rather than a `[locale]` URL segment, so routes are unchanged.
- Design tokens are plain CSS custom properties (verbatim from the handoff);
  components reference them via `var(--token)`, so light/dark is a pure token swap. See the [Design Tokens & Brand Guide](src/styles/tokens/README.md) for details.

## Design Tokens Quick Reference

The app’s source of truth is the CSS token layer in `src/styles/tokens/`:

- Colors: `--ink`, `--canvas`, `--surface`, `--solar`, `--growth`, `--ember`, plus the semantic text / border aliases.
- Typography: `--font-display`, `--font-body`, `--font-data`, and the type ladder (`--type-display-xl`, `--type-h3`, `--type-body`, `--type-small`, etc.).
- Spacing and radii: `--space-1` through `--space-32`, plus `--radius-input`, `--radius-card`, `--radius-modal`, and `--radius-pill`.
- Breakpoints: the shared layout uses `680px` and `960px` responsive cuts, with a max content width of `90rem`.

For the full token table and rules, see [src/styles/tokens/README.md](src/styles/tokens/README.md).

## Preview gallery

<p align="center">
  <img src="public/screenshots/landing-light.svg" alt="Landing page in light mode" width="420" height="280" />
  <img src="public/screenshots/landing-dark.svg" alt="Landing page in dark mode" width="420" height="280" />
</p>

<p align="center">
  <img src="public/screenshots/deposit-light.svg" alt="Deposit flow in light mode" width="420" height="280" />
  <img src="public/screenshots/deposit-dark.svg" alt="Deposit flow in dark mode" width="420" height="280" />
</p>

<p align="center">
  <img src="public/screenshots/admin-light.svg" alt="Admin console in light mode" width="420" height="280" />
  <img src="public/screenshots/admin-dark.svg" alt="Admin console in dark mode" width="420" height="280" />
</p>

## Run

Prerequisites: [**bun**](https://bun.sh) **1.4.5** (the package manager / runner) and Node 22+ (see `.nvmrc`).

```bash
bun install
bun run dev        # http://localhost:3000 (Turbopack)
bun run build      # next build
bun run start      # serve the production build
bun run typecheck  # tsc --noEmit
```

## Local environment

Copy `.env.example` to `.env.local` before running against a backend or Soroban
vault:

```bash
cp .env.example .env.local
```

The app runs without a `.env.local` file and falls back to bundled demo data. Set
only the values needed for the mode you are testing.

| Variable                           | Required? | Default / fallback                          | Purpose                                                                                                              |
| ---------------------------------- | --------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`              | No        | Demo fixture data                           | Backend API base URL, for example `http://localhost:3001`.                                                           |
| `NEXT_PUBLIC_STELLAR_NETWORK`      | No        | `testnet`                                   | Stellar network for wallet and Soroban helpers. Accepted values: `testnet` or `public`; any other value is rejected. |
| `NEXT_PUBLIC_VAULT_CONTRACT_ID`    | No        | Demo vault mode                             | Soroban vault contract ID for live vault reads and transactions.                                                     |
| `NEXT_PUBLIC_REGISTRY_CONTRACT_ID` | No        | Fixtures for the project list               | Soroban `ProjectRegistry` ID, for live project and score-history reads.                                              |
| `NEXT_PUBLIC_ADMIN_ADDRESS`        | No        | Deployer address of the configured contract | Address allowed to use the admin / oracle console.                                                                   |
| `NEXT_PUBLIC_SOROBAN_RPC_URL`      | No        | Network-specific Stellar RPC URL            | Override the Soroban RPC endpoint.                                                                                   |
| `NEXT_PUBLIC_HORIZON_URL`          | No        | Network-specific Horizon URL                | Override the Horizon endpoint used for transaction account loading.                                                  |

The app uses demo fixtures when no backend URL or API key is configured. Every
other variable, with its scope and production requirements, is listed under
[Deployment environment variables](#deployment-environment-variables); see also
`.env.example` and [SECURITY.md](SECURITY.md). For backend configuration, see the backend
repository's `.env.example`.

## What runs where

New contributors get this wrong most often, so it is worth being explicit. Every
data path in the app falls back rather than failing, and the fallback is visible
in the UI as a "Demo data" badge.

- **On-chain, no env var needed:** wallet connection and message signing
  (Stellar Wallets Kit), network and Horizon health checks.
- **On-chain when the contract ID is set:** vault reads
  (`share_price`, `total_assets`, `get_portfolio`) and signed writes (`deposit`,
  `withdraw`, `claim`, `claim_yield`) in `src/wallet/vault.ts`; project and
  score-history reads in `src/wallet/registry.ts`; oracle writes (`fund_project`,
  `update_impact_score`, `set_whitelist`, `pause`) in `src/wallet/admin.ts`.
  Unset, those return deterministic fixture data instead.
- **Backend, when `NEXT_PUBLIC_API_URL` is set:** project reads, investment
  writes, biometric login, price history.
- **Fixture / demo data:** everything in `src/data.ts` and `src/data/` — the pool
  totals, the project list, creator records, and the admin registry table. The
  creator application form and the oracle forms keep their own state client-side
  rather than persisting.
- **Frontend-only:** i18n, tax reports, watchlist (localStorage), the WebGL
  Helio, the session-timeout warning, and the CSP / security headers.

## Deployment environment variables

Every variable the app reads at build or run time. `NEXT_PUBLIC_*` values are
**inlined into the client bundle at build time**: changing one needs a rebuild,
and none of them may hold a secret. Server-only variables are read at runtime
by route handlers and the `/api/backend` proxy and never reach the browser.
Before a mainnet release, also work through
[docs/MAINNET_CHECKLIST.md](docs/MAINNET_CHECKLIST.md).

**Network and contracts**

| Variable                                 | Scope  | Production                     | Notes                                                                                                                            |
| ---------------------------------------- | ------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_STELLAR_NETWORK`            | Client | Required (`public` on mainnet) | `testnet` (default) or `public`. Selects the default RPC, Horizon and passphrase.                                                |
| `NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE` | Client | Leave unset                    | Overrides the network passphrase. Setting the mainnet passphrase also switches the app into mainnet mode.                        |
| `NEXT_PUBLIC_SOROBAN_RPC_URL`            | Client | Recommended                    | Soroban RPC endpoint. Defaults to the public endpoint for the selected network.                                                  |
| `NEXT_PUBLIC_HORIZON_URL`                | Client | Recommended                    | Horizon endpoint. Defaults to the public endpoint for the selected network.                                                      |
| `NEXT_PUBLIC_VAULT_CONTRACT_ID`          | Client | Required for live vault        | `InvestmentVault` contract. Unset, vault reads and writes run in demo mode.                                                      |
| `NEXT_PUBLIC_REGISTRY_CONTRACT_ID`       | Client | **Required on mainnet**        | `ProjectRegistry` contract. Unset on testnet, project reads fall back to fixtures; unset on mainnet, project detail reads throw. |
| `NEXT_PUBLIC_USDC_SAC_ID`                | Client | Required for live vault        | USDC Stellar Asset Contract, used for wallet balances and deposit allowances.                                                    |
| `NEXT_PUBLIC_ADMIN_ADDRESS`              | Client | Optional                       | Address allowed into the admin / oracle console. Defaults to the contract deployer.                                              |
| `NEXT_PUBLIC_IPFS_GATEWAY_URL`           | Client | Optional                       | HTTPS gateway for `ipfs:` metadata URIs. Defaults to `https://ipfs.io/ipfs/`.                                                    |

**Backend and auth**

| Variable                    | Scope       | Production                  | Notes                                                                                                                                                                          |
| --------------------------- | ----------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `HELIOBOND_API_URL`         | Server only | Required for live data      | Backend base URL used by the server and the `/api/backend` proxy. Falls back to `NEXT_PUBLIC_API_URL`. With no backend URL and no `HELIOBOND_API_KEY`, the app uses demo data. |
| `HELIOBOND_API_KEY`         | Server only | Required for live data      | Secret API key for `/v1` endpoints. Never put it in a `NEXT_PUBLIC_*` variable.                                                                                                |
| `HELIOBOND_AUTH_JWT_SECRET` | Server only | Required for portfolio auth | HS256 secret that verifies portfolio session tokens. `HELIOBOND_JWT_SECRET` is still read as a legacy fallback.                                                                |
| `NEXT_PUBLIC_API_URL`       | Client      | Required for live data      | Public backend URL the browser uses for the auth endpoints.                                                                                                                    |
| `NEXT_PUBLIC_AUTH_URL`      | Client      | Optional                    | Base URL of the wallet-signature sign-in endpoints. Defaults to `NEXT_PUBLIC_API_URL`.                                                                                         |
| `NEXT_PUBLIC_WS_URL`        | Client      | Optional                    | WebSocket URL for live vault events. It is also added to the CSP `connect-src`.                                                                                                |

**URLs, security and observability**

| Variable                       | Scope        | Production  | Notes                                                                                                                                                                |
| ------------------------------ | ------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`         | Client       | Recommended | Canonical origin for metadata, Open Graph images, sitemaps and emails. Defaults to `VERCEL_PROJECT_PRODUCTION_URL`, then `VERCEL_URL`, then `http://localhost:3000`. |
| `NEXT_PUBLIC_APP_URL`          | Client       | Optional    | Origin used in referral links. Defaults to `https://heliobond.fi`.                                                                                                   |
| `NEXT_PUBLIC_SUPPORT_URL`      | Client       | Optional    | `mailto:` or `https://` support link in the footer. Unset, the link is hidden.                                                                                       |
| `CSP_MODE`                     | Build/server | Leave unset | Production enforces CSP by default. `report-only` opts out temporarily during a monitored rollout.                                                                   |
| `NEXT_PUBLIC_CSP_REPORT_URI`   | Client       | Optional    | Receives CSP violation reports. Needed to collect anything when `CSP_MODE=report-only`.                                                                              |
| `NEXT_PUBLIC_ERROR_REPORT_URL` | Client       | Optional    | Sink for client errors and web vitals. Unset, remote reporting is disabled.                                                                                          |
| `NEXT_PUBLIC_RELEASE`          | Client       | Optional    | Release tag attached to error reports.                                                                                                                               |
| `SOURCE_MAPS`                  | Build        | Optional    | `true` publishes browser source maps for the error sink.                                                                                                             |

**Feature flags and testing (leave unset in production)**

| Variable                        | Scope  | Notes                                                                          |
| ------------------------------- | ------ | ------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_ENABLE_REFERRALS`  | Client | `true` shows the referral program in the portfolio view.                       |
| `NEXT_PUBLIC_ENABLE_DEV_ROUTES` | Client | `true` serves the `(dev)` route group, e.g. on a preview deployment.           |
| `NEXT_PUBLIC_E2E_TEST_WALLET`   | Client | `true` loads the keypair test wallet for Playwright. Never on mainnet.         |
| `E2E_*`, `CI`                   | Tests  | Playwright configuration only. See `.env.example` and `playwright*.config.ts`. |

**Set by the platform (do not set by hand):** `NODE_ENV`, plus Vercel's
`VERCEL_URL` and `VERCEL_PROJECT_PRODUCTION_URL`, which the site-URL fallback uses.

## Bond data model

Investor-facing copy says "bond", and the code models each bond as a
**project** funded by the pool. The shapes live in `src/data.ts` (`Project`)
and `src/data/projectDetails.ts` (`ProjectDetail`). The same shapes are filled
from the on-chain `ProjectRegistry` (`src/wallet/registry.ts`), the backend
(`mapBackendProject` in `src/lib/api.ts`), or the bundled fixtures, so
components never branch on the source.

**`Project`**: one row in the bond list and on cards.

| Field            | Type                                | Meaning                                                                                                    |
| ---------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `id`             | `number`                            | Registry project id; the key for detail, history and watchlist lookups.                                    |
| `name`           | `string`                            | Display name. Backend-only rows without a fixture show `Bond Project #<id>`.                               |
| `location`       | `string`                            | Human-readable site location.                                                                              |
| `type`           | `'Solar' \| 'Wind' \| 'Hydro'`      | Generation technology.                                                                                     |
| `credit`         | `number?` (0–100)                   | Oracle-verified **Credit Quality**. `undefined` until scored; an unscored bond must never show a default.  |
| `green`          | `number?` (0–100)                   | Oracle-verified **Green Impact**. `undefined` until scored.                                                |
| `lastVerifiedAt` | `number?` (ms since epoch)          | Time of the last confirmed oracle score update.                                                            |
| `funded`         | `string`                            | Capital deployed from the pool, pre-formatted for display (e.g. `$1,200,000`).                             |
| `fundedAmount`   | `number`                            | The same figure as a number, for progress bars and sorting.                                                |
| `fundingGoal`    | `number`                            | Stated funding target. `0` means unknown, and the UI then shows no percentage.                             |
| `status`         | `'open' \| 'upcoming' \| 'funded'`? | Whether the bond can take funding now. When absent, `getBondStatus()` derives it from the funding numbers. |
| `priceHistory`   | `PricePoint[]`                      | Price/yield observations for trend charts, oldest first.                                                   |
| `riskRating`     | `'low' \| 'medium' \| 'high'`?      | Registry risk rating. Omitted until assessed.                                                              |

**`PricePoint`**: `date` (ISO `YYYY-MM-DD`), `price` (percentage of par,
e.g. `102.5`), `yield` (yield to maturity in percent, e.g. `6.8`). Detail
records also carry `hash`, the oracle transaction that anchors the point.

**`ProjectDetail`**: the extra data for the bond detail screen.

| Field                                         | Meaning                                                                                                                                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `story`                                       | Two or three plain sentences about the project.                                                                                                                                                               |
| `creator`                                     | `{ name, verified, since? }`: the project creator. `since` is shown only when a source supplies it.                                                                                                           |
| `scoreHistory`                                | `{ credit: ScorePoint[], green: ScorePoint[] }`: oracle score updates. Each point has a `value`, its tx `hash`, and either `observedAt` (ms, or `null` if unknown) or a fixture `date`.                       |
| `fundingTimeline`                             | `FundingEvent[]` (`date`, `label`, `amount`, `hash`): capital drawn from the pool, most recent last.                                                                                                          |
| `fundedAmount`, `fundingGoal`, `priceHistory` | Same meaning as on `Project`.                                                                                                                                                                                 |
| `heroGradient`                                | CSS gradient used as the hero image placeholder.                                                                                                                                                              |
| `missingSections`                             | Sections the source could not supply (`story`, `creator`, `scoreHistory`, `fundingTimeline`, `priceHistory`). The UI shows an explicit "information unavailable" state for them instead of inventing content. |

**Backend mapping.** `GET /v1/projects` rows (`BackendProject` in
`src/lib/apiClient.ts`) carry `credit_quality` → `credit`, `green_impact` →
`green`, and `risk_rating` → `riskRating` (any value other than
`low`/`medium`/`high` is dropped). The backend also reports telemetry
(`power_output_kw`, `efficiency_pct`, `forest_density_pct`, `ndvi_score`) that
the `Project` shape does not carry. Score history comes from
`GET /v1/projects/:id/history` as dated `{ date, credit, green }` observations.

## Error codes

Frontend-friendly error messages are mapped in `src/lib/errorMessages.ts`.
Developers can find the supported codes, API response shape, and guidance for
opaque provider codes such as `ERR_008` in [ERROR_CODES.md](ERROR_CODES.md).

## Routes

| Route                                                       | What it is                                                | Indexable? |
| ----------------------------------------------------------- | --------------------------------------------------------- | ---------- |
| `/`                                                         | Landing hero and the "how it works" walkthrough           | yes        |
| `/explore`                                                  | Bond list with filters and search                         | yes        |
| `/project/[id]`                                             | Per-bond detail, scores and funding timeline              | yes        |
| `/creator`                                                  | Whitelist application, project builder, creator dashboard | yes        |
| `/learn`, `/verify`, `/risk`                                | Explainer and trust / disclosure pages                    | yes        |
| `/connect`                                                  | Wallet connection (or a demo session)                     | no         |
| `/portfolio`, `/portfolio/tax-reports`                      | Position, returns, tax reports                            | no         |
| `/deposit`, `/withdraw`                                     | Invest and redeem                                         | no         |
| `/watchlist`                                                | Per-user saved bonds                                      | no         |
| `/admin`                                                    | Internal vault / oracle console                           | no         |
| `/(dev)/contrast-test`, `/(dev)/learn/password-reset-email` | Internal tooling, 404 in production builds                | no         |

Metadata for all of them lives in one table, `src/lib/routeMetadata.ts`, which
also drives `robots.ts` and `sitemap.ts` — so a route can't be `noindex` in its
`<head>` while still being crawlable. See [ARCHITECTURE.md](ARCHITECTURE.md) for
what each surface reads and writes.

## Features

- **Wallet wiring** — `src/wallet/WalletProvider.tsx` connects a real Stellar
  wallet via the kit's modal and shows the live address; `connectDemo()` provides
  a placeholder session so the click-through works without an extension installed.
  Deposit, withdraw, claim and claim-yield flow through `src/wallet/vault.ts`,
  which builds, signs and submits real Soroban transactions when
  `NEXT_PUBLIC_VAULT_CONTRACT_ID` is set, and returns simulated results
  otherwise. See [What runs where](#what-runs-where).
- **Dark theme ("After Sunset")** — `src/theme/` provides a no-flash toggle
  (render-blocking bootstrap script + `data-theme` swap), persisted, defaulting to
  the OS preference. Toggle in the top bar.
- **i18n (5 locales)** — `src/i18n/` + `messages/{ar,en,es,fr,pt}.json`, kept in
  leaf-key parity by `src/__tests__/catalog-parity.test.ts`. The shell, the
  investor screens, the creator space and the route metadata are translated;
  the language switcher sets a cookie and refreshes. See
  [Adding a locale](CONTRIBUTING.md#adding-a-locale) before contributing a new
  catalog. Design-system primitives and the tax-report screen still ship
  English (i18n-ready).
- **Project detail** (`/project/[id]`) — hero, verified-creator badge, two large
  sun-arc scores with on-chain score-history sparklines, funding timeline, the
  expandable return formula, and honest pooled-model framing.
- **Creator space** (`/creator`) — whitelist application with a status tracker, a
  project builder with a live `ProjectCard` preview, and a creator dashboard that
  makes the oracle's scoring legible.
- **Admin / oracle console** (`/admin`, linked from the footer) — a denser
  internal surface: vault stats, a sortable project registry with inline score
  editing, oracle "push score / fund project" forms, and whitelist management.
- **Live Helio** — `src/brand/HelioWebGL.tsx`, a soft luminous R3F orb that
  breathes, leans toward the cursor, and carries a per-project mote corona.
  `src/brand/LiveHelio.tsx` swaps in the static SVG `<Helio>` under SSR, no-WebGL,
  or `prefers-reduced-motion`. Used at the landing hero; the smaller portfolio /
  deposit orbs stay static by design.
- **Watchlist, tax reports and yield alerts** — per-user surfaces backed by
  `localStorage` (`src/watchlist/`, `src/lib/tax-report.ts`, `src/alerts/`), so
  they work with no backend.
- **Wallet-signature sign-in** — SEP-53 / SEP-10 sessions with a short-lived JWT
  held in memory and an HttpOnly refresh cookie, plus a preemptive inactivity
  warning. See [docs/AUTH.md](docs/AUTH.md).
- **Telemetry you control** — client error reports and web-vitals are opt-in from
  a consent banner, with a privacy control in the footer and no addresses, hashes
  or emails in any payload. See [SECURITY.md](SECURITY.md).

## Structure

```
src/
  app/                     App Router: root layout (i18n + theme + shell +
                           providers), per-route metadata, sitemap.ts, robots.ts,
                           and the route segments themselves
  brand/                   Mark (analemma), Helio (static), HelioWebGL, LiveHelio
  components/              design-system primitives (+ Sparkline, charts, modals)
  screens/                 Landing/Connect/Explore/Deposit/Portfolio/Withdraw,
                           ProjectDetail, TaxReports, Watchlist, creator/*, admin/*
  shell/                   TopBar (nav, theme, language, wallet), Footer
  theme/                   ThemeProvider + no-flash script
  wallet/                  WalletProvider (Stellar Wallets Kit), vault service,
                           project registry client, admin / oracle client
  i18n/                    next-intl request config + LocaleProvider
  lib/                     api client, contracts, error reporting, formatting,
                           tax reports, watchlist/yield storage, security headers
  session/                 wallet-signature session (provider, client, sync)
  watchlist/, alerts/      localStorage-backed user state + alerts
  config/, state/          network config, flat read-only selectors
  data.ts, data/           typed fixture pool / project / creator / admin data
  styles/                  tokens (verbatim) + responsive app-shell layer
  test/, __tests__/        shared render helper + cross-cutting tests
messages/                  ar.json, en.json, es.json, fr.json, pt.json
e2e/                       Playwright journeys (deposit, watchlist, headers)
e2e/chain/                 local-network investor journey against real contracts
scripts/                   bundle-size and type-coverage checks used in CI
public/assets/             analemma marks, wordmark, favicon
```

Run the suites with `bun run test` (unit + jsdom), `bun run test:e2e` and
`bun run test:e2e:chain`.

## Not in scope (yet)

- **Persisting creator and oracle mutations.** The application, project-builder
  and score-editing forms keep their state client-side; only the contract calls
  in `src/wallet/admin.ts` and the registry writes are wired to chain.
- **Full i18n coverage.** Design-system primitives and the tax-report screen are
  still English; the pattern and catalogs are in place to extend.
- **Backend-owned data.** Funded totals, score history and investment records
  come from fixtures unless a registry contract or backend is configured.
- **Mainnet hardening.** See [docs/MAINNET_CHECKLIST.md](docs/MAINNET_CHECKLIST.md)
  for what has to be true before a production build points at the public network.

---

Implemented from the _Heliobond Design System_ handoff bundle exported from
Claude Design. The reference bundle lives under `.design-handoff/` (gitignored).
