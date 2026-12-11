# Changelog

All notable changes to Freshcast are documented here.

---

## Unreleased

### Added
- Figma components in `components/ui` (#234): `Checkbox`, `RadioGroup` and `Radio`, `Dialog`, `Avatar` (the first letter of a name), `AppBar` (small, large and centred) and `IconButton`, each with stories in both Appearances. `brand.css` gains Figma's `Surface/disabled` and None-hover button roles, a derived pressed role for None, a scrim behind dialogs, and two derived boundary roles that reach 3:1: `--border-input` for text fields and `--border-control` for unselected checkboxes and radios.
- `GET /dashboard` in `apps/api` (#39, ADR-023): the Home screen's sales figures, Next-day and Week-ahead forecasts, and today's Insights in one read, built from Sales history, a `Forecaster` and an `Insights` read-through cache. The forecast model, holiday multipliers, template Insights and the Insight prompt moved unchanged; Insights call Claude through the LLM port (#145) and fall back to the templates for every failure reason. Numbers are raw (`trend` is a number), unset units are omitted, and the forecasts are omitted until 5 Sales entries. The route keeps the `standard` rate limit, because the App reads it on every visit to Home and Claude is called at most once a Business date. Characterisation tests run the same cases against the Legacy API and the API. The App still calls the Legacy route until the switch.
- `POST /sales/parse` in `apps/api` (#38, ADR-023): the first feature on the LLM port (#145). It suggests Sales items from a Vendor's Natural language text with the Legacy prompt and mapping, and falls back to the rule-based parser for every failure reason (`unconfigured`, `upstream`, `invalid_output`, `refused`). `parseMethod` says which parser ran. The route has the `costly` rate limit (30 an hour per Business). Characterisation tests run the same cases against the Legacy parser and the API. The rule-based parser and its tests moved unchanged, and `KNOWN_UNITS` moved to `@freshcast/shared`. `createE2eApp({ logs })` captures log lines in e2e tests. The App still calls the Legacy route until the switch.
- Sales endpoints in `apps/api` (#37, ADR-023): `POST /sales`, `GET /sales` (`{ items, meta }`, newest first, 20 a page by default), `DELETE /sales/:id` (`204`) and `GET /sales/export` (the Legacy CSV), through the scoped Prisma client. Lists and the export default to the last 30 days of the Business's dates. A date after the Business's today is now `422 DATE_IN_FUTURE`, and another Business's Sales entry is `404 NOT_FOUND`. Characterisation tests run the same CSV cases against the Legacy API and the API. The App still calls the Legacy routes until the switch.
- `DELETE /me` in `apps/api` (#36, ADR-023): deletes the Vendor's account, their Business and all its data in one transaction and answers 204. The Demo account gets `422 DEMO_ACCOUNT_PROTECTED`, a new code in `PROBLEM_CODES`. Account delete is listed with onboarding as an unscoped provider in `docs/ARCHITECTURE.md` §4. The App still calls the Legacy route until the switch.
- Business endpoints in `apps/api` (#36, ADR-023): `GET /me/business` returns the session's Business, or `403 BUSINESS_REQUIRED` before onboarding, and `POST /me/business` creates it with its first Products during onboarding (`409 CONFLICT` if the Vendor already has one). Onboarding is the API's first unscoped provider outside the auth bridge, listed in `docs/ARCHITECTURE.md` §4. An unknown timezone and duplicate Product names are `400 VALIDATION_ERROR`. The App still calls the Legacy route until the switch.
- Products endpoints in `apps/api` (#36, ADR-023): `GET /products` (active Products by name, or all with `?active=false`, each with its 7-day average and trend), `POST /products` and `PATCH /products/:id`, through the scoped Prisma client. A duplicate name is `409 CONFLICT` and another Business's Product is `404 NOT_FOUND`. Characterisation tests run the same cases against the Legacy API and the API, so the 7-day figures match. `sanitizeText()` and `normalizeUnit()` moved to `@freshcast/shared`. The App still calls the Legacy route until the switch.
- `infra/` (`@freshcast/infra`): the API's AWS infrastructure as AWS CDK code (#79, ADR-021), in `ap-southeast-2`. `FreshcastAccount` holds GitHub's OIDC provider, a read-only role CI assumes on pull requests, and a USD 60 monthly cost budget that alerts by email; `FreshcastApi` looks up the existing `freshcast.site` hosted zone and is where the API's resources go (#32, #33). Every synth runs cdk-nag's AWS Solutions rules and CDK's CloudFormation validation and fails on a violation; every taggable resource in the app's stacks is tagged with `project` and `stage`. A new `infra-diff` CI job runs `cdk synth` and shows `cdk diff` on pull requests from this repository, signed in through GitHub OIDC with no stored AWS keys.
- `FreshcastApi` runs the API on ECS Fargate (#33, ADR-021): a VPC with public subnets only (no NAT gateway), an ALB serving `https://api.freshcast.site` with an ACM certificate (HTTP redirects to HTTPS), and one ARM64 task whose target group checks `/health/live`. Rolling deploys use the deployment circuit breaker with rollback and a 120s health-check grace period. The image is chosen by the `ImageTag` stack parameter, which also sets `APP_VERSION`. `DATABASE_URL` and `AUTH_SECRET` come from Secrets Manager when a task starts; the task role can read only `freshcast/anthropic-api-key`. Not deployed yet.
- API deploys on `main` (#34, ADR-020 D5): a new `deploy-api` CI job pushes the API image tagged with the commit SHA, tags it `production-<sha>`, runs `cdk deploy FreshcastApi`, and fails unless `/health/live` reports the new commit and `/health/ready` returns 200. It runs when the API, `packages/*`, `infra/`, dependencies or `ci.yml` change, after the API's tests and image smoke test pass. It signs in through GitHub OIDC as `freshcast-github-api-deploy`, a new `FreshcastAccount` role that trusts only the `production` GitHub environment. `FreshcastAccount` and `FreshcastShared` stay deployed by hand.
- `apps/api` (`@freshcast/api`): the NestJS API scaffold for the backend migration (ADR-020), not deployed yet. Environment variables are validated with Zod at startup, so a missing or invalid value stops the API with a message naming it. Includes a `SecretsService` port of the env→Secrets Manager resolver (ADR-018) and a `PrismaService` that checks the database at startup and closes its pool on shutdown. `pnpm dev` now also starts the API on port 4000.
- `@freshcast/db` exports `createPrismaAdapter()`, used by both `createPrismaClient()` and the API.
- API responses, errors and logging in `apps/api`, following ADR-023: resources are returned unwrapped, paginated lists are `{ items, meta }`, and a global exception filter returns RFC 9457 Problem Details (`application/problem+json` with a `code` extension; unexpected errors become a generic `500 INTERNAL_ERROR`). `nestjs-pino` writes JSON logs with the web app's fields, one `request completed` line per request and an `x-request-id` on every response. API tests now include HTTP-level tests (Supertest, SWC-compiled).
- `@freshcast/shared` exports `problemDetailsSchema`, `pageSchema()` and their types for the NestJS API; `@Public()` in `apps/api` marks routes the upcoming auth guard will skip.
- Health endpoints in `apps/api` (ADR-023 §7): `GET /health/live` (process up, with version and uptime; for the ALB, not logged) and `GET /health/ready` (database ping via `@nestjs/terminus`; `503 SERVICE_UNAVAILABLE` Problem Details when it fails). Both are public. `@freshcast/shared` exports their response schemas; `ApiException` accepts Problem Details `extensions`; the optional `APP_VERSION` variable sets the reported version.
- OpenAPI docs and request validation in `apps/api` (#27): Swagger UI at `/docs` and the OpenAPI 3.1 document at `/docs/json`, generated from Zod DTOs with `nestjs-zod` and `@nestjs/swagger`. A global pipe validates every body, query and path parameter against its DTO, returning `400 VALIDATION_ERROR` Problem Details with field messages instead of a 500. `@ZodResponse` validates and documents success responses and strips undeclared fields. `@freshcast/shared` exports `PROBLEM_CODES`, the API's error codes with their meanings; `ApiException` only accepts these codes.
- Session authentication in `apps/api` (#29, ADR-020 D3 step 1): a global `SessionGuard` decrypts the App's Auth.js session cookie with `AUTH_SECRET` (now required by the API) and loads the user and their business, so every route needs a session unless it is marked `@Public()`. Handlers get the business from `@CurrentBusiness()` (ADR-008) or the user from `@CurrentUser()`. Missing, invalid or expired sessions get `401 UNAUTHORIZED`, and users who haven't finished onboarding get `403 BUSINESS_REQUIRED`, a new code in `PROBLEM_CODES`. The OpenAPI document declares the session cookie as its security scheme.
- Rate limiting in `apps/api` (#30, ADR-023 §9): `RateLimitGuard` on `@nestjs/throttler` counts requests per route, per business when signed in, per user before onboarding and per client IP otherwise. A single global `RequestGuard` runs the session check and then the rate limiter; requests rejected with `401` are counted too. The client IP is the one the App's proxy sends with the shared `PROXY_SECRET`, or else the ALB's `X-Forwarded-For` entry. Every route allows 120 requests a minute; `@RateLimit("costly")` sets 30 an hour for Claude and OCR routes, over a sliding window. Over the limit, the API answers `429 RATE_LIMITED` Problem Details with a `Retry-After` header. Counts live in memory, which holds while the API runs one task.
- e2e test harness for `apps/api` (#31): `pnpm --filter @freshcast/api test:e2e` boots the full `AppModule` with Supertest against a throwaway Postgres (`e2e:up`, Docker), migrated with `prisma migrate deploy`. Fixtures seed two businesses with real Auth.js session cookies; the first tests cover the health probes and business isolation: a session resolves to its own business, another business's IDs return 404 and its rows stay unchanged, and deleted or not-yet-onboarded users get 401 and 403. A new `api-e2e` CI job runs them. Unit tests now only match `src/**/*.test.ts`.
- Component tests for the web app: a `component` Vitest project (jsdom, React Testing Library, jest-dom matchers) runs `*.test.tsx` files beside the existing Node `unit` project, so `pnpm test` and CI run both. `renderWithProviders` wraps components in next-intl and TanStack Query. First tests cover the bottom nav, `BigNumber` and the forgot-password form.
- MSW mocks for the web app's component tests: handlers for every Legacy API endpoint the App calls, in its `{ data, meta }` envelope, with an onboarded business (two weeks of sales) and an empty business as fixtures. Request bodies are checked against the `@freshcast/shared` schemas, fixtures are typed by the hooks that read them, and an unmocked request fails the test. The handlers are ready to reuse in Storybook and Playwright.
- Storybook 10 for the web app (`@storybook/nextjs-vite`), with stories for every component in `components/ui` and `components/shared`. Stories get the App's fonts, providers, a signed-in session and the MSW handlers; the MSW worker is served only by Storybook, not the App. Two Vitest projects run every story in headless Chromium, in the light and dark Appearance, through `pnpm test:storybook` and a new `storybook` CI job. The a11y addon reports accessibility violations without failing the run for now.
- Playwright journeys for the web app (`apps/web/e2e/`): log in, log a sale, the dashboard and history, at a mobile and a desktop viewport in the light and dark Appearance, each compared with a committed screenshot. They run against a production build with real Auth.js and a throwaway Postgres seeded with one owner; the browser's API calls are answered by the MSW handlers (`@msw/playwright`) with the clock pinned to the fixture date. Chromium runs in Playwright's Docker image (`e2e/compose.yml`) locally and in the new `e2e` CI job, so screenshots match across machines. `pnpm test:e2e:update` regenerates the baselines.
- The bottom nav marks the active tab with `aria-current="page"` for screen readers.
- A required PR body format: `.github/pull_request_template.md` (Summary, Evidence, Merge Danger), checked by a new `PR body` workflow that re-runs when the description is edited. A Claude Code `PreToolUse` hook (`scripts/check-pr-body.mjs`) blocks `gh pr create` and `gh pr edit --body` until the session has loaded the `mattpocock-skills:pr` skill, and blocks if it can't read the transcript. The project settings enable the `mattpocock-skills` plugin.
- `ui/*` branch type for frontend presentation-only changes, limited to the paths in `.github/ui-paths` by a Claude Code `PreToolUse` hook and a new CI `scope-guard` job (`scripts/check-ui-scope.mjs`).
- The migration switchboard (#35, ADR-023 §3): `apps/web/src/lib/api-switchboard.ts` lists the `/api/*` paths the App forwards to the API, as `beforeFiles` rewrites to the new `API_URL` (required for production builds, allowlisted in `amplify.yml`, and part of the App's Turborepo build hash). The first entry sends `/api/health/live` and `/api/health/ready` to the API's health endpoints, and `proxy.ts` lets them through without a session.

### Changed
- Button follows Figma (#234): its variants are `primary`, `secondary`, `outline`, `gray`, `none` and `destructive`, with no aliases (`default` became `primary`; the old grey `secondary` became `gray`; `ghost`, `link` and `inverse` are gone), and its sizes are Figma's `xs`, `sm`, `md` and `lg` (32, 40, 44 and 56px) in the Button type scale. A disabled button uses the disabled surface instead of fading. Buttons and text fields show focus as an outline with an offset in Border focus (ADR-024 §5), and text fields have an edge that reaches 3:1.
- Icons come from Tabler (`@tabler/icons-react`), as in Figma, instead of Lucide.
- The new Brand (#98, ADR-024): the App takes the Figma design system's green palette, Noto Sans, type scale and corner radii, in the light and dark Appearance. `packages/brand/brand.css` holds Figma's raw scales and semantic roles (Text, Surface, Border, Icon, Button, NavBar), the derived error, focus, pressed and data roles, and the kept highlight and inverse roles. The last old token names move to their Figma roles. Inline font sizes use the type scale, and `cn()` knows the type and radius scales. Where a Figma colour misses 4.5:1, the next shade on its scale is used and marked as a deviation in `brand.css`. Charts use the data roles, and a sales drop shows a downward icon in the bad-news colour. Destructive buttons are solid red, as in Figma. The bottom nav uses the NavBar roles, and the PWA theme colour follows the new page surface.
- The App's Home screen now uses the API (#39 switch): the switchboard sends `/api/dashboard` to `GET /dashboard`. `useDashboard` reads the API's `Dashboard` from `@freshcast/shared` through `apiRequest()`, and the dashboard cards and forecast detail read its fields: the forecast `trend` arrives as a number and the App adds the sign and `%`, Week-ahead weekdays come from each date, and "updated" on the Insights card is `insightsGeneratedAt`. The dashboard page reads the Business through `getMyBusiness()` instead of Prisma. The MSW dashboard fixtures and handler answer in the API's contract. The Legacy dashboard route stays for rollback until the delete step.
- Accessibility is enforced (#98, ADR-024 §4): the Storybook a11y check fails the run, and a unit test checks the Brand's token pairs for contrast in both Appearances.
- The App's Sales parsing goes to the API (#38 switch): the switchboard's three exact Sales entries become one `/api/sales/:path*` entry, so `/api/sales/parse` reaches `POST /sales/parse`. `useParseSales` reads the unwrapped response and Problem Details through `apiRequest`, and the MSW handler answers in the API's contract. The Legacy parse route stays until the delete step.
- Sales now use the API (#37, ADR-023): the switchboard sends `/api/sales`, `/api/sales/export` and `/api/sales/:id` to the API's `/sales` endpoints, while `/api/sales/parse` stays on the Legacy API until #38. `use-sales.ts` reads the list's `{ items, meta }` page and delete's 204 through `apiRequest()`, and saving a date after the Business's today now shows the API's message (`422 DATE_IN_FUTURE`). The sales MSW handlers answer in the API's contract. The Legacy routes stay for rollback until the delete step.
- Account delete in Settings now uses the API (#36, ADR-023): the switchboard sends `/api/account` to the API's `DELETE /me`, and the settings page calls it through `apiRequest()` and signs the Vendor out after the 204. The Demo account's refusal now shows the API's message (`422 DEMO_ACCOUNT_PROTECTED`). The Legacy route stays for rollback until the delete step.
- Onboarding and the settings page now use the API (#36, ADR-023): the switchboard sends `/api/business` to the API's `/me/business`, so the wizard's `POST` creates the Business there and shows the API's field message for duplicate Product names. The onboarding and settings pages read the Business with `GET /me/business` from the server through a new `serverApiRequest()` in `apps/web`, which forwards only the Auth.js session cookies to `API_URL`; settings still reads `emailVerified` from the database (#46). The Legacy route stays for rollback until the delete step.
- The App now manages Products through the API (#36, ADR-023): the switchboard sends `/api/products` and `/api/products/:id` to the API's `/products` endpoints, and `PATCH` takes the Product ID in the path. A new `apiRequest()` client in `apps/web` reads the API's unwrapped resources and Problem Details next to the Legacy `apiFetch()`. The products MSW handlers answer in the API's contract, with a new `problem()` helper. The Legacy route stays for rollback until the delete step.
- `GET /api/health` is served by the API instead of the App (#35): use `/api/health/live` (process up, with version and uptime) or `/api/health/ready` (`503` when the database is down). The Legacy route, which always answered 200 and reported `lastInsightGeneration`, is deleted, so an anonymous `GET /api/health` now gets the proxy's `401`: point uptime monitors at `/api/health/ready`.
- `next-auth` is pinned to `5.0.0-beta.30` instead of `^5.0.0-beta.30`, and the API uses the same `@auth/core` (`0.41.0`), because the API depends on Auth.js's cookie format until Stage 6 (ADR-023 §10). A test fails if the two drift apart.
- The Log screen's free-text tab is now "In your words" instead of "Speak or type", and onboarding no longer says logging can be spoken: the App has no voice input.
- The API's startup database check retries with exponential backoff (5 attempts, about 55s at worst) before stopping the process, and each new database connection now times out after 5s (`createPrismaAdapter()` accepts `connectionTimeoutMillis`).
- The `ui/*` scope guard is harder to get around: CI judges a branch with `main`'s copy of the script and allowlist, a `pull_request_target` workflow (`scope-guard-main`) runs it even if a pull request edits `ci.yml`, and it now rejects server actions, any `route.*` or `actions.*` file, scripts in `public/`, the guard's own files, and changed lines that touch auth, Prisma, S3, the session or redirects. The Claude Code hook fails closed, resolves symlinks and blocks edits in other checkouts of the repo. Dot folders such as `public/.well-known` are no longer blocked by mistake.
- CI runs only the jobs a pull request's changes affect: `check` for any change but docs, `storybook` and `e2e` for `apps/web`, `api-e2e` for `apps/api`, and every job for `packages/*`, dependencies, CI config or any unsorted file. A docs-only pull request runs only `scope-guard` and `pr-body`. Pushes to `main` still run everything, and `api-e2e` is now a required check.
- `ui/*` branches may now change component tests (`*.test.tsx`), stories (`*.stories.tsx`), Playwright journeys and their screenshot baselines, so a UI change ships its own tests and updated screenshots. Test config, the MSW handlers and Playwright's setup stay out of scope.

- Every colour in the web app comes from a semantic token in `globals.css` (#96), ahead of the new Brand and the dark Appearance. Components use the shadcn tokens (`background`, `card`, `foreground`, `muted`, `primary`, `destructive`, `border`, `chart-1`–`chart-5`) plus Freshcast's own (`soft-foreground`, `faint-foreground`, `primary-strong`, `highlight`, `success`, `warning`, `inverse`), and the palette utilities (`bg-cream`, `text-ink`, `bg-terra` and the rest) are gone. Each token has a dark value, so the App now renders consistently under the `dark` class; the light Appearance is unchanged. Badge variants `olive`, `gold` and `ink` are now `success`, `warning` and `inverse` (the unused `plum` is removed), and the Button's `dark` variant is `inverse`. The viewport and manifest theme colours now share one value, the page background.
- The web app's colour tokens now use Figma's semantic role names (#200, ADR-024), so `bg-card` is `bg-surface-container-layer-1`, `text-muted-foreground` is `text-text-body`, `border-border` is `border-border-primary`, and so on. The shadcn names are gone, with no aliases. Where a token served as both a background and text, the utility now picks the role (`bg-button-surface-primary`, `text-text-action`). Six tokens that share a Figma role with a token of a different value (`soft-foreground`, `primary-strong`, `success-foreground`, `warning-foreground`, `inverse-foreground`, `inverse-success`) keep their names until the new Brand (#98). Charts use new `data-bar`, `data-highlight` and `data-track` roles, so the weekly chart, Top this week, the Insight stripes and the forecast chart's past bars turn grey, with one highlighted bar. The Settings icon tiles and Product accents turn neutral. The unused `card-foreground`, `popover`, `secondary`, `accent`, `input`, `highlight-foreground`, `sidebar-*` and `chart-*` tokens are removed. Values are otherwise unchanged.

### Removed
- The Legacy `POST /api/sales/parse` route (#38 delete): the App's Sales parsing has gone to the API's `POST /sales/parse` since the switch. The web copies of the rule-based parser, product matcher, Claude parser and its prompt are deleted with their tests and the Legacy characterisation suite; the cases stay in `apps/api/test/sales-parse.cases.ts`. The `lib/unit-normalizer.ts` re-export is deleted, and its test moved to the API. This finishes #38.
- The Legacy `GET` and `POST /api/sales`, `GET` and `DELETE /api/sales/[id]` and `GET /api/sales/export` routes (#37): the App's `/api/sales`, `/api/sales/export` and `/api/sales/:id` paths have gone to the API's `/sales` endpoints since the switch. The Legacy export's characterisation suite goes with its route, and the API's e2e suite keeps the shared cases. The unused `apiFetchWithMeta()` client, the `PaginationMeta` type and the `apps/web` `sanitize.ts` re-export go too. `POST /api/sales/parse` stays on the Legacy API until #38. This finishes #37.
- The Legacy `DELETE /api/account` route (#36): the App's `/api/account` path has gone to the API's `DELETE /me` since the switch, and its `docs/API.md` section is removed. This finishes #36: products, business and onboarding, and account delete all run on the API.
- The Legacy `GET`, `POST` and `PATCH /api/business` route (#36): the App has called the API's `/me/business` since the switch, so the route was kept only for rollback. Its `GET` and `PATCH` had no App caller, so `weeklyEmailEnabled` can now be changed only in the database. `@freshcast/shared` drops `createBusinessSchema` and `updateBusinessSchema`; `createBusinessBodySchema` now stands alone.
- The Legacy `GET`, `POST` and `PATCH /api/products` route (#36): the App has called the API's `/products` endpoints since the switch, so the route was kept only for rollback. `@freshcast/shared` drops `updateProductSchema`, the Legacy PATCH body with the ID in it; the API keeps `updateProductBodySchema`.
- The unused `SalesEntry.receiptKey` column (#193), the last step of the receipt photo removal below. The `drop_receipt_key_from_sales_entry` migration drops it; apply it in production only once the App and the API both run a build without `receiptKey`, or their reads of `SalesEntry` fail. The receipt images in `S3_RECEIPTS_BUCKET` are deleted or set to expire, since nothing links them to a Business any more.
- Receipt photo input, which had been switched off since v1.2.0. The App no longer has `POST /api/receipts/upload` or `POST /api/receipts/parse`, the Textract and S3 wrappers, the receipt parsers or the "From receipt" badge, and the API's env schema drops `RECEIPT_FALLBACK`. `POST /api/sales` no longer accepts `receiptKey`. The `SalesEntry.receiptKey` column stays, unused, until a later migration drops it (expand → switch → delete), because the Legacy API and the API share the database. Receipt images already in the `S3_RECEIPTS_BUCKET` bucket are not deleted by this change; empty the bucket or add a lifecycle rule before the column is dropped. `RECEIPT_UPLOAD_ENABLED`, `RECEIPT_FALLBACK` and `S3_RECEIPTS_BUCKET` are no longer read. ADR-019 is superseded.

### Fixed
- The chat send button has an accessible name, and a forecast's trend on the dashboard shows a drop in the bad-news colour rather than green (#98).
- Removed `PUT /api/sales/[id]` from the Legacy API (#110). It accepted product IDs from another business, and the App never called it; `DELETE` and `GET` on the same path are unchanged, and `PUT` now returns `405`. `@freshcast/shared` no longer exports `updateSalesItemsSchema`.
- The API now writes its startup logs when startup fails. Nest held them in a buffer that is only flushed once the server is listening, so a failed start, such as an unreachable database, exited without a log line.
- The log in, sign up and forgot-password forms show the App's own "Please enter a valid email" message for a malformed address such as `owner@`, instead of the browser's validation tooltip. Invalid fields are marked with `aria-invalid` and linked to their message, so screen readers announce it.

### Security
- Dependency updates that close 258 of the 265 open Dependabot alerts, including all 25 critical: `next` 16.2.1 → 16.4.5, `next-auth` beta.30 → beta.32, `@auth/core` 0.41.0 → 0.41.3, `@vitest/browser` and `vitest` → 4.1.12, plus `@sentry/nextjs`, `next-intl` and `@anthropic-ai/sdk`. The lockfile was refreshed and deduped, so transitive packages (hono, fast-uri, brace-expansion, cross-spawn and others) move to patched versions within their ranges. `pnpm-workspace.yaml` adds an `overrides` floor for `effect`, which `@prisma/config` pins to a vulnerable range. Seven low and medium alerts remain on `glob`, `minimatch` and `esbuild`, whose fixes are major versions their parents don't accept yet.

## v1.2.0 — 2026-10-07 — Monorepo, API Foundations & Cost Controls

This release prepares the codebase for a dedicated NestJS backend (ADR-020):
- **Monorepo:** the repo is now a pnpm + Turborepo workspace, with the web app in `apps/web` and shared `@freshcast/db` and `@freshcast/shared` packages.
- **API foundations:** a standard response envelope, request IDs and structured logs, and query indexes with a clean migration history.
- **Cost controls:** receipt OCR is off by default, with rate limits and an upload size cap.
- **Retired and paused:** the Vercel mirror is retired, and the never-delivered weekly email is paused pending a rebuild.

### Added
- Request IDs: every API response carries an `x-request-id` header (a valid incoming one is reused), and every log line written while handling the request includes it.
- One `request completed` log line per API request, with method, path, status and duration. Query strings and bodies aren't logged.

### Changed
- Retired the Vercel mirror deployment (ADR-020 D7): removed `vercel.json` (its cron never reached the route) and the Vercel demo link. AWS Amplify is the only host.
- The weekly summary email is paused and its Settings toggle hidden until the feature is rebuilt (#42). Emails were never delivered: scheduler requests were rejected by the session proxy, and the EventBridge connection was deauthorized. The legacy EventBridge rule has been removed.
- Zod request schemas, response-envelope types and the constants they use are consolidated in the `@freshcast/shared` workspace package (`packages/shared`), shared by API routes and forms. Schemas use the Zod 4 forms `z.iso.date()` and `z.flattenError()` (same validation and output).
- Prisma moved into the `@freshcast/db` workspace package (`packages/db`): schema, migrations, seed and a `createPrismaClient()` factory, compiled with `tsc` and built by Turborepo before the web app. Prisma commands now run as `pnpm --filter @freshcast/db <migrate:deploy|migrate:dev|migrate:status|seed>` and read `packages/db/.env`. Migration names are unchanged. Amplify builds skip nvm's default global packages.
- Repository is now a pnpm workspace with Turborepo: the Next.js app moved to `apps/web` (`@freshcast/web`), and root scripts (`pnpm dev`, `build`, `lint`, `typecheck`, `test`) run through Turborepo with caching. The web app's `.env` moved to `apps/web/.env`. Amplify builds use the monorepo format (`appRoot: apps/web`). After `next build`, a post-build step replaces Turbopack's `.next/node_modules` alias symlinks with real copies, because Amplify's flattened runtime layout broke them (the first attempt, #67, was reverted in #69).
- Package manager switched from npm to pnpm (pinned via `packageManager` and Corepack); `pnpm-lock.yaml` replaces `package-lock.json`. CI and Amplify builds use Node 24, and CI now also runs a production build. `node_modules` uses pnpm's hoisted (flat) layout, because Amplify's SSR runtime couldn't load the default symlinked layout and returned HTTP 500 from every route handler.
- Receipt photo upload and parsing are switched off by default behind `RECEIPT_UPLOAD_ENABLED`. When off, the upload button is hidden and both receipt endpoints return `503 FEATURE_DISABLED`. When on, each endpoint is limited to 20 requests per business per hour, and uploads are capped at 10 MB through the signed `Content-Length` of the upload URL.
- Database: added indexes for business-scoped sales queries, `SalesEntry (businessId, date)` and `SalesItem (salesEntryId)`.
- Database: a catch-up migration records schema changes previously applied with `db push`, so a database built from `prisma/migrations` now matches `schema.prisma`. Setup and schema changes use `prisma migrate` (README, CONTRIBUTING).
- All JSON API routes now return a standard envelope: `{ data, meta? }` on success, and the existing `{ error: { code, message, details? } }` on failure. `GET /api/products` returns the product array as `data`; `GET /api/sales` returns entries as `data` with pagination in `meta`. Frontend calls go through a shared `apiFetch` client helper. See `docs/API.md`.
- Production logs are single-line JSON (`level`, `timestamp`, `context`, `message`, `requestId`, `data`) for CloudWatch filtering; local dev keeps the colored format.

### Fixed
- The signup form now limits the name to 100 characters, matching the API, and shows a field message instead of a generic error.

## v1.1.0 — 2026-06-17 — Receipt OCR Hardening & Secrets Management

### Added
- Business-type-aware placeholder text in NL sales input
- Editable product names in sales confirmation screen
- Unit normalization on product creation and updates
- Receipt photo upload flow (presigned S3 upload + OCR parsing)
- Receipt-to-sales pipeline integration with confirmation review before save
- Sales history "From receipt" badge for OCR-origin entries
- Remove (×) button on unmatched items in the sales confirmation screen — every parsed row is now recoverable in one tap regardless of match status

### Changed
- Receipt parsing is now AI-only (per ADR-019). When the AI service is temporarily unavailable, the receipt path returns a clear error pointing the user to typing or manual entry, instead of falling back to the chat-style parser that produces unusable results on receipt OCR text. The rule-based parser continues to back the typed Log/NL tab where it was designed to work.
- Textract line joining now preserves layout (`\n`) instead of collapsing to commas, which is cleaner signal for the AI parser and avoids misleading tokenization.
- Receipt OCR now uses Amazon Textract `AnalyzeExpense` (the receipt/invoice-shaped API) instead of `DetectDocumentText` (raw line OCR). AWS now returns pre-structured line items with separate description, quantity, and price fields, so the AI parser only has to map descriptions to known products and resolve abbreviations — no more discovering line items in receipt noise. Accuracy improves and the prompt is materially smaller.
- Receipt parse responses now include the AWS-structured `lineItems` alongside the existing `parsed` items, for transparency and future reconciliation flows.

### Operator notes
- New optional env var `RECEIPT_FALLBACK=structured` opts into a receipt-shaped rule-based fallback when the LLM is unavailable. Off by default per ADR-019. Pending the broader feature-flag system in Phase 32.1.3.
- `AnalyzeExpense` is roughly 10× per-page cost of `DetectDocumentText` (still pennies per business per month at expected receipt volumes). Worth surfacing in CloudWatch once Phase 30.2 lands.
- **IAM:** the Amplify SSR Lambda execution role must grant `textract:AnalyzeExpense` (a different action from the `textract:DetectDocumentText` granted in Phase 29). If the policy was scoped to `DetectDocumentText` only, receipt parsing will fail in production with `AccessDeniedException`. Verify before next deploy.

### Security
- Removed all entries from `next.config.ts` `env` (per ADR-017). The field inlines values into the client JavaScript bundle regardless of `NEXT_PUBLIC_` semantics, which had been exposing server secrets in production builds.
- Routed Amplify Console env vars through `amplify.yml` into `.env.production` before `next build` so SSR can read them at runtime without inlining server values into the client.
- Added `import "server-only"` guards to lib modules that read secret env vars (`prisma`, `email`, `ses`, `claude`, `s3`, `aws-config`, `env`) so any future client-side import fails the build.
- Operators must rotate every secret previously listed in `next.config.ts` `env` (`AUTH_SECRET`, Neon DB password, `CRON_SECRET`, `RESEND_API_KEY`, `ANTHROPIC_API_KEY`); rotating `AUTH_SECRET` invalidates existing sessions.
- Migrated `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, and `CRON_SECRET` to **AWS Secrets Manager** with a hybrid env→SM resolver in `src/lib/secrets.ts` (per ADR-018). `DATABASE_URL` and `AUTH_SECRET` remain in `.env.production` due to documented framework constraints. Resolution is env-first so local dev continues to work without any AWS calls; the SM path becomes load-bearing once the env entries are pruned from the Amplify Console.
- Hardened `AUTH_URL` to be required at startup. The three auth routes (`signup`, `forgot-password`, `send-verification`) no longer fall back to `http://localhost:3000` if `AUTH_URL` is missing; they now fail loudly via `requireEnv("AUTH_URL")`. Prevents the silent failure mode where a missing env var would cause production password-reset emails to ship localhost links.

---

## v0.1.0 — MVP + Post-MVP

### Core Features
- Natural language sales input with LLM parser (Claude Haiku) and rule-based fallback
- Manual form input with product list and quantity steppers
- Dual-mode sales logging with confirmation screen
- Fuzzy product matching with inline product creation
- Multiple sales entries per day with date picker

### Dashboard & Intelligence
- Tomorrow's forecast with per-product sparklines and trend percentages
- Week rhythm chart with peak day highlight
- Top products with colored progress bars
- AI-generated insights with headline + description format
- Prediction progress bar (auto-hides at 30+ entries)
- Forecast detail drill-in with 14-day chart and prediction breakdown
- Holiday-aware predictions (AU-VIC public holidays)

### AI Integration
- LLM-powered NL sales parsing with ambiguous quantity detection
- LLM-powered insight generation with template fallback
- AI chat interface (floating bubble) for business questions
- Unit normalization across both parsers

### Auth & Onboarding
- Email/password authentication with JWT sessions
- Password reset flow with email delivery (Amazon SES primary, Resend fallback)
- Email verification (optional)
- 3-step onboarding with business type tiles and product setup

### Data & Export
- Sales history with date grouping and NL quote display
- CSV export of sales history
- Per-product analytics (daily average, week-over-week trend)
- Weekly summary email (opt-in, EventBridge scheduling with Vercel Cron fallback)

### Platform
- PWA support (installable, offline fallback)
- Editorial rebrand (warm cream/terracotta palette, serif headings)
- Mobile-first responsive design
- i18n architecture (externalized strings, next-intl)

### Security
- Rate limiting on auth, chat, and parse endpoints
- Demo account protection (undeletable, password unchangeable)
- Input sanitization on text fields
- Product ownership verification
- Atomic database transactions

### Developer Experience
- 52 unit tests (Vitest) covering parser, matcher, predictions, dates, rate limiter, holidays
- GitHub Actions CI (lint, type check, tests)
- Structured logging with color-coded levels
- 16 Architecture Decision Records
