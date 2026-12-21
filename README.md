# Heliobond frontend

Heliobond is a web app for a pooled green-bond vault on Stellar. Investors
deposit USDC into the pool and can explore the projects it funds. Choosing a
project opens its details. Deposits go to the pool as a whole.

![Heliobond landing page in light mode showing the investment options, solar visualization and pool metrics](docs/landing-page.png)

The app also includes a creator workspace and an admin console for registry,
oracle and vault operations. See the [route guide](#routes),
[architecture](ARCHITECTURE.md) and [security guide](SECURITY.md).

## Run

Use Node.js 22 or newer ([.nvmrc](.nvmrc) selects 22) and
[Bun](https://bun.sh) 1.4.5, the version pinned in [package.json](package.json).
From the repository root, run these commands in a fresh checkout.

```bash
bun install --frozen-lockfile
bun run dev
```

Open [Explore](http://localhost:3000/explore) to browse the bundled catalog.
For a simulated investment, open [Connect](http://localhost:3000/connect),
choose **Try the demo**, then visit [Deposit](http://localhost:3000/deposit).
Check the position in [Portfolio](http://localhost:3000/portfolio) and try
[Withdraw](http://localhost:3000/withdraw). Review the amount, estimated fee
and destination before choosing **Confirm and sign**.

The demo needs no wallet extension, API credentials or `.env.local`. Leave
backend URLs, keys and contract IDs unset for this walkthrough. The sample
environment points to a local backend. See [Local environment](#local-environment)
before copying it.

## Verify changes

```bash
bun run typecheck
bun run lint
bun run format:check
node scripts/check-unused-keys.mjs
bun run test
```

Use `bun run test:coverage` to run the unit suite with the
[CI coverage thresholds](docs/COVERAGE_POLICY.md). For a production smoke test,
stop the development server, run `bun run build`, then `bun run start`.

### Browser tests

Install Chromium once with `bunx playwright install chromium`. Stop any app
already running on port 3000 so Playwright can start its own development
server with the test wallet enabled.

```bash
bun run test:e2e --project=chromium
bunx playwright test --project=chromium e2e/mobile-navigation.spec.ts
bun run test:e2e:production
```

The second command runs just the mobile suite, including Arabic RTL, dark
mode and the watchlist-to-alert flow. The production command checks security
headers on port 3200. For the separate on-chain journey, follow the
[local network setup](CONTRIBUTING.md#local-devnet-setup) before
running `bun run test:e2e:chain`.

### Reproduce the CI browser run

These commands use a dedicated test build on port 3001. Stop any local
backend using that port first. Never deploy this build. Rebuild without the
test-wallet flag for deployment.

```bash
NEXT_PUBLIC_E2E_TEST_WALLET=true bun run build
E2E_PRODUCTION_SERVER=true bunx playwright test --project=chromium --fully-parallel --workers=2
```

## Stack

- Next.js 16 App Router, React 19 and strict TypeScript
- Bun for package installation, scripts and unit tests
- Stellar Wallets Kit for wallet connections and the Stellar SDK for Soroban
- Three.js, React Three Fiber and Drei for the Helio visualization
- next-intl for English, French, Spanish, Arabic (RTL) and Portuguese

## Design Tokens Quick Reference

The shared CSS variables live in `src/styles/tokens/`.

- Colors: `--ink`, `--canvas`, `--surface`, `--solar`, `--growth`, `--ember`, plus the semantic text / border aliases.
- Typography: `--font-display`, `--font-body`, `--font-data`, and the type ladder (`--type-display-xl`, `--type-h3`, `--type-body`, `--type-small`, etc.).
- Spacing and radii: `--space-1` through `--space-32`, plus `--radius-input`, `--radius-card`, `--radius-modal`, and `--radius-pill`.
- Breakpoints: the shared layout uses `680px` and `960px` responsive cuts, with a max content width of `90rem`.

For the full token table and rules, see [src/styles/tokens/README.md](src/styles/tokens/README.md).

## Preview gallery

The SVGs below illustrate the landing, deposit and admin screens. The
[mobile screenshots](docs/mobile-qa) show the Arabic yield alert dialog in
light and dark mode.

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

## Local environment

For backend or contract development, start with the settings you need from
[.env.example](.env.example). If you have no local file yet, copy the template.

```bash
cp -n .env.example .env.local
```

- **Backend** — The template sets both API URLs to `http://localhost:3001`.
  Set `HELIOBOND_API_URL` and the server-only `HELIOBOND_API_KEY` for
  authenticated backend calls. Set `NEXT_PUBLIC_API_URL` for browser-facing
  endpoints. To return to fixtures, remove both URLs and the key, and unset
  the registry ID.
- **Stellar** — The default network is `testnet`. Set
  `NEXT_PUBLIC_REGISTRY_CONTRACT_ID` for the project registry. For the vault,
  configure `NEXT_PUBLIC_VAULT_CONTRACT_ID` and `NEXT_PUBLIC_USDC_SAC_ID`.
  Use contract IDs, wallet, RPC and Horizon endpoints for the same network.
- **Secrets** — Keep credentials in server-only variables. Restart the dev
  server after editing local settings. Rebuild deployed clients after changing
  public variables.

## What runs where

A demo project list does not tell you whether vault transactions are simulated.
Check the configuration for each feature before signing.

| Feature                     | Behavior                                                                                                                                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Explore and project details | [Project API](src/lib/api.ts) checks the configured registry first. Without a registry, it uses the configured backend or bundled examples. Explore can show demo data with a retry action after a failed load. Missing detail sections can be marked unavailable. |
| Wallet and vault            | [WalletProvider](src/wallet/WalletProvider.tsx) handles wallet connections. [Vault helpers](src/wallet/vault.ts) simulate deposits and withdrawals without a vault contract ID. Live transactions require a configured contract and wallet signature.              |
| Backend                     | The browser uses the same-origin [backend proxy](src/app/api/backend) for protected API requests. The proxy attaches the server-side key.                                                                                                                          |
| Creator and admin           | The creator application tracks submission locally. [Project publishing](src/screens/creator/ProjectBuilder.tsx) can submit a registry transaction. [Admin helpers](src/wallet/admin.ts) handle privileged operations.                                              |
| Watchlist and yield alerts  | Both use local storage and support [remote sync](src/session/useRemoteSync.ts) for signed-in sessions.                                                                                                                                                             |
| Tax reports                 | [TaxReports](src/screens/TaxReports.tsx) builds quarterly reports from portfolio activity for connected wallets and uses sample events in demo or disconnected mode. CSV generation runs in the browser.                                                           |

## Deployment environment variables

`NEXT_PUBLIC_*` values are
**inlined into the client bundle at build time**: changing one needs a rebuild,
and none of them may hold a secret. Server-only variables are read at runtime
by route handlers and the `/api/backend` proxy and never reach the browser.
Before a mainnet release, also work through
[docs/MAINNET_CHECKLIST.md](docs/MAINNET_CHECKLIST.md).

**Network and contracts**

| Variable                                 | Scope  | Production                     | Notes                                                                                                                                        |
| ---------------------------------------- | ------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_STELLAR_NETWORK`            | Client | Required (`public` on mainnet) | `testnet` (default) or `public`. Selects the default RPC, Horizon and passphrase.                                                            |
| `NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE` | Client | Leave unset                    | Overrides the network passphrase. Setting the mainnet passphrase also switches the app into mainnet mode.                                    |
| `NEXT_PUBLIC_SOROBAN_RPC_URL`            | Client | Recommended                    | Soroban RPC endpoint. Defaults to the public endpoint for the selected network.                                                              |
| `NEXT_PUBLIC_HORIZON_URL`                | Client | Recommended                    | Horizon endpoint. Defaults to the public endpoint for the selected network.                                                                  |
| `NEXT_PUBLIC_VAULT_CONTRACT_ID`          | Client | Required for live vault        | `InvestmentVault` contract. Unset, vault reads and writes run in demo mode.                                                                  |
| `NEXT_PUBLIC_REGISTRY_CONTRACT_ID`       | Client | **Required on mainnet**        | `ProjectRegistry` contract. Registry helpers require an ID on mainnet. Without a registry, the project API can use the backend.              |
| `NEXT_PUBLIC_USDC_SAC_ID`                | Client | Required for live vault        | USDC Stellar Asset Contract, used for wallet balances and deposit allowances.                                                                |
| `NEXT_PUBLIC_ADMIN_ADDRESS`              | Client | Optional                       | Comma-separated addresses for admin UI access. Otherwise the app checks contract roles or the demo account when no contracts are configured. |
| `NEXT_PUBLIC_IPFS_GATEWAY_URL`           | Client | Optional                       | HTTPS gateway for `ipfs:` metadata URIs. Defaults to `https://ipfs.io/ipfs/`.                                                                |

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
and `src/data/projectDetails.ts` (`ProjectDetail`). The registry client, backend adapter and bundled fixtures share these
shapes. The UI uses the source to label demo data.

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
| `couponRateBps`  | `number?`                           | Coupon rate in basis points. For example, 750 represents 7.50%.                                            |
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

| Route                                           | What it is                                                | Indexable? |
| ----------------------------------------------- | --------------------------------------------------------- | ---------- |
| `/`                                             | Landing hero and the "how it works" walkthrough           | yes        |
| `/explore`                                      | Search, filter, sort and paginate projects                | yes        |
| `/project/[id]`                                 | Per-bond detail, scores and funding timeline              | yes        |
| `/creator`                                      | Whitelist application, project builder, creator dashboard | yes        |
| `/learn`, `/verify`, `/risk`                    | Explainer and trust / disclosure pages                    | yes        |
| `/connect`                                      | Wallet connection (or a demo session)                     | no         |
| `/portfolio`, `/portfolio/tax-reports`          | Position, returns, tax reports                            | no         |
| `/deposit`, `/withdraw`                         | Invest and redeem                                         | no         |
| `/watchlist`                                    | Per-user saved bonds                                      | no         |
| `/admin`                                        | Internal vault / oracle console                           | no         |
| `/contrast-test`, `/learn/password-reset-email` | Internal tools, disabled by default in production         | no         |

[Route metadata](src/lib/routeMetadata.ts) lists static public and private
pages. [Project pages](src/app/project/[id]/page.tsx) generate metadata per ID.
The `(dev)` folder is a route group and does not appear in URLs. See
[dev route settings](src/lib/devRoutes.ts) for preview overrides.

## Features

- **Preferences** — Open the top bar or mobile menu to switch language or
  choose light, dark or system theme. The theme persists in local storage.
  The `NEXT_LOCALE` cookie selects the language without changing the URL.
  See [Adding a locale](CONTRIBUTING.md#adding-a-locale) for catalog checks.
- **Project discovery** — Search and filter the catalog, compare project
  scores and review funding history. Save a project with the watchlist star
  or open the project to set a yield alert. The star and project button
  work independently with touch or keyboard.
- **Reporting** — Export quarterly activity from Portfolio. The tax-report
  screen uses the `TaxReports` translation catalog. Project names and
  descriptions can remain in the language supplied by the data source.
- **Creator and admin tools** — Preview a project before publishing it,
  review registry entries and manage scores and whitelist access. See
  [What runs where](#what-runs-where) for persistence and data sources.
- **Wallet sessions** — The app supports wallet-signature sign-in and warns
  before an idle session expires. See [Authentication](docs/AUTH.md).
- **Privacy** — Use the consent banner or footer to manage optional client
  error reports and web vitals. See [Security](SECURITY.md).
- **Reduced motion** — [LiveHelio](src/brand/LiveHelio.tsx) uses a static
  illustration when reduced motion is requested or WebGL is unavailable.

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
  styles/                  design tokens and responsive app shell
  test/, __tests__/        shared render helper + cross-cutting tests
messages/                  ar.json, en.json, es.json, fr.json, pt.json
e2e/                       Playwright journeys (deposit, watchlist, headers)
e2e/chain/                 local-network investor journey against real contracts
scripts/                   bundle, coverage, catalog and dependency checks
public/assets/             analemma marks, wordmark, favicon
```

For contribution guidelines and review requirements, see
[CONTRIBUTING.md](CONTRIBUTING.md). Before deploying to the public Stellar
network, follow the [mainnet checklist](docs/MAINNET_CHECKLIST.md).
