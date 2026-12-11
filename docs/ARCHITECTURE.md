# Freshcast — Architecture

## 1. Document Overview

This is the canonical technical reference for Freshcast: system architecture, data model, core service algorithms, frontend structure, security, and operational concerns. Endpoint-level request/response contracts live in the [API Reference](./API.md); the decisions behind the architecture are recorded in the [Architecture Decision Records](./adr/README.md).

---

## 2. System Architecture

### 2.1 High-Level Architecture

```
┌──────────────────────────────────────────────────────────┐
│ Client (Browser / PWA)                                   │
│ Next.js App Router · React 19 · Tailwind v4 · shadcn/ui  │
│ Forms validate with @freshcast/shared (Zod)              │
└──────────────────────────────────────────────────────────┘
                              │ HTTPS · freshcast.site
                              ▼
┌──────────────────────────────────────────────────────────┐
│ apps/web: Next.js SSR on AWS Amplify                     │
│                                                          │
│ proxy.ts        session check · request IDs              │
│ App Router      pages (SSR/RSC)                          │
│ API routes      REST, { data } / { error } envelope,     │
│                 withRequestLogging (JSON logs)           │
│ Auth.js v5      credentials, JWT sessions                │
│ Services        parsers · analytics · predictions ·      │
│                 insights · chat context · weekly email   │
│                                                          │
│ @freshcast/shared   Zod schemas, API types, constants    │
│ @freshcast/db       createPrismaClient() (Prisma + pg)   │
└──────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────┐
│ PostgreSQL (Neon, serverless)                            │
└──────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────┐
│ Claude API (Anthropic Haiku 4.5)                         │
│ Insights · NL parsing · chat                             │
│ Fallbacks: templates (insights), rule-based (NL)         │
└──────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────┐
│ AWS                                                      │
│ SES: auth emails (Resend fallback)                       │
│ Secrets Manager: Anthropic, Resend, cron secret          │
│ CloudWatch: request and application logs                 │
│ Weekly summary scheduling: paused, rebuild in #42        │
└──────────────────────────────────────────────────────────┘
```


### 2.2 Project Structure

The repo is a pnpm workspace built with Turborepo (ADR-020):

```
freshcast/
├── apps/
│   ├── web/                     # @freshcast/web: Next.js app (pages, API routes, services)
│   │   ├── src/                 # see the tree below
│   │   ├── scripts/             # materialize-next-aliases.mjs (post-build, see §11)
│   │   └── public/
│   └── api/                     # @freshcast/api: NestJS API (Stage 3 of ADR-020, not deployed yet)
│       ├── src/                 # main.ts, app.module.ts, auth/, calendar/, common/, config/, database/, health/, llm/, logging/, openapi/, rate-limit/, secrets/
│       ├── test/                # e2e tests against a throwaway Postgres (docs/TESTING.md)
│       └── Dockerfile           # production image, built from the repo root (§12.4)
├── packages/
│   ├── brand/                   # @freshcast/brand: brand.css, the Brand's tokens for the App and Landing site (ADR-024)
│   ├── db/                      # @freshcast/db: Prisma schema, migrations, seed, createPrismaClient()
│   │   ├── prisma/              # schema.prisma, migrations/, seed.ts
│   │   └── src/                 # client factory + generated client (gitignored)
│   └── shared/                  # @freshcast/shared: Zod schemas, response types, constants
│       └── src/schemas/         # auth, business, products, sales, chat, api
├── infra/                       # @freshcast/infra: AWS CDK app for the API's infrastructure (ADR-021, §12)
│   ├── bin/freshcast.ts         # CLI entry point
│   ├── lib/                     # stacks (account-stack, shared-stack, api-stack), app.ts, config.ts
│   ├── test/                    # template assertions (no AWS calls)
│   ├── cdk.json                 # app command, feature flags, account ID
│   └── cdk.context.json         # cached lookups (hosted zone), committed
├── docs/                        # ARCHITECTURE, API, TESTING, ADRs, agents/ (issue-tracker, triage and domain notes for agent skills)
├── scripts/                     # ui/ scope guard and PR body check, with their tests
├── .github/                     # CI workflows, ui-paths, PR template, CODEOWNERS
├── .claude/settings.json        # Claude Code hooks and plugins
├── CLAUDE.md                    # agent workflow rules; each package has its own CLAUDE.md
├── GLOSSARY.md                  # domain vocabulary
├── amplify.yml                  # Amplify monorepo build (appRoot: apps/web)
├── turbo.json                   # Turborepo task graph
└── pnpm-workspace.yaml          # workspace packages, allowBuilds, nodeLinker: hoisted
```

The web app's source tree (`apps/web/src/`):

```
src/
├── app/
│   ├── (auth)/                     # Public auth routes (no app shell)
│   │   ├── layout.tsx
│   │   ├── login/page.tsx
│   │   ├── signup/page.tsx
│   │   ├── forgot-password/page.tsx
│   │   └── reset-password/
│   │       ├── page.tsx
│   │       └── reset-password-form.tsx
│   ├── (app)/                      # Authenticated routes (with mobile nav)
│   │   ├── layout.tsx              # App shell with MobileNav
│   │   ├── error.tsx               # Error boundary
│   │   ├── loading.tsx             # Loading skeleton
│   │   ├── dashboard/
│   │   │   ├── page.tsx            # Server component (auth + data)
│   │   │   ├── dashboard-client.tsx # Client component (cards)
│   │   │   └── logout-button.tsx   # Settings link
│   │   ├── sales/
│   │   │   ├── page.tsx
│   │   │   ├── sales-input-client.tsx  # Dual-mode input
│   │   │   └── history/
│   │   │       ├── page.tsx
│   │   │       └── sales-history-client.tsx
│   │   ├── chat/
│   │   │   ├── page.tsx
│   │   │   └── chat-client.tsx
│   │   ├── products/
│   │   │   ├── page.tsx
│   │   │   └── products-client.tsx
│   │   ├── settings/
│   │   │   ├── page.tsx
│   │   │   └── settings-client.tsx
│   │   └── onboarding/
│   │       ├── page.tsx
│   │       └── onboarding-wizard.tsx
│   ├── api/
│   │   ├── auth/
│   │   │   ├── [...nextauth]/route.ts
│   │   │   ├── signup/route.ts
│   │   │   ├── forgot-password/route.ts
│   │   │   ├── reset-password/route.ts
│   │   │   ├── send-verification/route.ts
│   │   │   └── verify-email/route.ts
│   │   ├── dashboard/route.ts      # GET (aggregated)
│   │   ├── predictions/route.ts    # GET (?horizon=day|week)
│   │   ├── insights/route.ts       # GET
│   │   ├── chat/route.ts           # POST
│   │   ├── email/
│   │   │   └── weekly-summary/route.ts  # POST (bearer CRON_SECRET; currently not scheduled, see 6.6)
│   │   └── demo/route.ts           # POST (seed demo data)
│   ├── offline/page.tsx            # PWA offline fallback
│   ├── manifest.ts                 # PWA manifest
│   ├── global-error.tsx
│   ├── not-found.tsx
│   ├── layout.tsx                  # Root layout (providers, fonts, i18n)
│   ├── page.tsx                    # Redirect to /dashboard
│   └── globals.css                 # Tailwind, shadcn and base styles; imports @freshcast/brand
├── components/
│   ├── ui/                         # shadcn/ui (button, card, input, password-input, etc.)
│   ├── shared/
│   │   ├── mobile-nav.tsx          # Bottom tab bar (5 tabs)
│   │   └── sw-register.tsx         # Service worker registration
│   └── providers.tsx               # SessionProvider + NextIntl + QueryClient
├── lib/
│   ├── prisma.ts                   # Prisma client singleton (PrismaPg adapter)
│   ├── auth.ts                     # Auth.js config (Credentials, JWT)
│   ├── claude.ts                   # Claude API client (generateText, generateJSON)
│   ├── email.ts                    # SES-first email utility with Resend fallback
│   ├── ses.ts                      # AWS SES client (server-only)
│   ├── secrets.ts                  # Hybrid env→Secrets Manager resolver (ADR-018)
│   ├── aws-config.ts               # Shared AWS SDK runtime config (region + credentials)
│   ├── api-helpers.ts              # ok, errorResponse, getBusinessId, getBusinessContext
│   ├── api-client.ts               # Client fetch helper: apiFetch unwraps { data }, throws ApiRequestError
│   ├── api-switchboard.ts          # Migration switchboard: /api/* paths rewritten to the API
│   ├── server-api.ts               # Page reads from the API, forwarding the session cookie (server-only)
│   ├── request-context.ts          # Per-request context (request ID) via AsyncLocalStorage
│   ├── request-logging.ts          # withRequestLogging route wrapper (one log line per request)
│   ├── dates.ts                    # Timezone-aware date utilities
│   ├── logger.ts                   # Logger: JSON lines in production, colored text in dev; adds request ID
│   ├── rate-limit.ts               # In-memory rate limiter
│   ├── constants.ts                # Prediction and Insight thresholds
│   ├── env.ts                      # Environment variable validation
│   ├── query-client.ts             # React Query defaults
│   └── utils.ts                    # cn() utility (tailwind-merge)
├── prompts/
│   ├── chat.ts                     # AI chat system prompt
│   └── insights.ts                 # Insight generator system prompt
├── services/
│   ├── prediction-engine.ts        # Demand prediction (moving avg + weekday + holidays)
│   ├── insight-generator.ts        # LLM insights with template fallback
│   ├── analytics.ts                # Trend calculations, period comparisons
│   ├── chat-context.ts             # Business data context builder for AI chat
│   └── weekly-email.ts             # Weekly summary email composer + sender
├── data/
│   └── holidays.ts                 # Public holiday data by region (AU-VIC default)
├── hooks/
│   ├── use-sales.ts
│   ├── use-products.ts
│   ├── use-dashboard.ts
│   └── use-predictions.ts
├── i18n/
│   └── request.ts                  # next-intl request config
├── messages/
│   └── en.json                     # Externalized English strings (~150 keys)
├── types/
│   └── index.ts                    # NextAuth type extensions
└── proxy.ts                        # Route protection (replaces middleware in Next.js 16)
```


---

## 3. Data Model

The complete Prisma schema is in `packages/db/prisma/schema.prisma`, and the full field-by-field reference for every model lives in the [API Reference → Data Models](./API.md#data-models). This section records only the design decisions behind the schema:

- **Prisma v7** with `prisma-client` generator (ESM, Rust-free) and `PrismaPg` adapter
- **`@db.Date`** for sales dates — stores calendar date only, no time component
- **Business isolation** — every data table has `businessId` foreign key (Sales items through their Sales entry); all queries scoped, in the API by the scoped Prisma client (§4, ADR-025)
- **Multiple entries per day** — no unique constraint on `(businessId, date)` for SalesEntry
- **Insight dedup** — `@@unique([businessId, date, type])` on DailyInsight prevents duplicates
- **Cascade deletes** — SalesItem cascades from SalesEntry; all business data cascades from Business
- **Query indexes** — `SalesEntry (businessId, date)` serves the business-scoped date-range queries behind the dashboard, history, export, analytics, predictions, insights, chat and weekly email. `SalesItem (salesEntryId)` serves loading items for those entries. `Product` lookups by `businessId` use the `(businessId, name)` unique index. `DailyInsight` and `DemandForecast` have their own `(businessId, date)` indexes. Not indexed, on purpose: `SalesItem.productId` (only checked when a product row is deleted) and `Account`/`Session.userId` (unused with JWT sessions).
- **Migrations** — schema changes ship as Prisma migrations in `packages/db/prisma/migrations/` and are applied with `prisma migrate deploy`. `20261001000000_catch_up_schema_drift` records earlier changes that had been applied with `db push`; databases that already had them mark it as applied with `prisma migrate resolve --applied`. See [CONTRIBUTING](../CONTRIBUTING.md#database-schema-changes).

### Key Fields Added Post-MVP

| Model | Field | Purpose |
|-------|-------|---------|
| User | `isDemo` | Flags the seeded demo account; demo accounts are undeletable and password-immutable (Phase 23) |
| User | `image` | Reserved for future avatar support (currently unused) |
| Business | `timezone` | IANA timezone for date calculations (auto-detected from browser) |
| Business | `region` | Region code for holiday-aware predictions (default: AU-VIC) |
| Business | `weeklyEmailEnabled` | Opt-in flag, set only in the database since the Legacy `PATCH /api/business` was removed (#36); drives the recipient list of `POST /api/email/weekly-summary` |
| SalesEntry | `rawInput` | Original NL text for audit trail |
| DailyInsight | `generationMethod` | `"template"` or `"llm"` — tracks which method produced the insight |

---

## 4. Authentication

### Auth.js v5 Configuration

- **Provider:** Credentials (email/password)
- **Session strategy:** JWT (stateless)
- **Password hashing:** bcrypt (cost factor 12)
- **Adapter:** Prisma Adapter (stores users, accounts, sessions in PostgreSQL)

### Auth Flow

```
Sign Up:    POST /api/auth/signup → validate → hash password → create User → redirect to /onboarding
Login:      POST /api/auth/callback/credentials → verify password → issue JWT
Reset:      POST /api/auth/forgot-password → generate token → send email via SES (Resend fallback)
            POST /api/auth/reset-password → validate token → update password (atomic transaction)
```

### Route Protection

`apps/web/src/proxy.ts` (Next.js 16's replacement for middleware) protects all `/(app)/*` routes. Public routes: `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify`, and `/api/health/*`, which the [migration switchboard](#migration-switchboard) sends to the API's `@Public()` health endpoints. The proxy runs before `next.config` rewrites, so a switched route that must be anonymous has to be public here too.

### NestJS API (`apps/api`, ADR-020 D3 step 1)

Until Stage 6, the API doesn't sign anyone in. It reads the App's Auth.js session cookie, which reaches it through the App's `/api/*` proxy (#35) because the cookie is host-only.

- **`SessionCookieReader`** decrypts the cookie with `getToken()` from `@auth/core/jwt`, using `AUTH_SECRET` and the cookie name as the salt: `__Secure-authjs.session-token` when `NODE_ENV=production`, `authjs.session-token` otherwise. A missing, tampered or expired cookie (or one without the `id` claim) counts as no session.
- **`SessionGuard`** (run on every route by the global `RequestGuard`, see Rate Limiting) skips `@Public()` routes. Otherwise it loads the user with their business in one query, answers `401 UNAUTHORIZED` if there's no session or the user no longer exists, and attaches `{ userId, business }` to the request.
- **`SessionGuard`** also puts the user and business IDs in the request context (`nestjs-cls`), where the scoped Prisma client reads them (see below). It adds the business ID to the request's log context (`PinoLogger.assign`), so every line logged after the guard, such as `llm.call`, carries `businessId`.
- **`@CurrentBusiness()`** gives handlers `{ id, timezone, region }`; it answers `403 BUSINESS_REQUIRED` before onboarding. **`@CurrentUser()`** gives `{ id }` for the few routes that work without a business.
- **Pinned bridge** (ADR-023 §10): `next-auth` is pinned to an exact version, and `apps/api` depends on the exact `@auth/core` it uses. `src/auth/auth-bridge.test.ts` fails if they drift apart.

### Business isolation in the API

ADR-008's isolation is enforced in one place, `apps/api/src/database/` ([ADR-025](./adr/025-business-scoping-through-a-scoped-prisma-client.md)). Services inject the **scoped client** with `@InjectScopedPrisma()` and leave `businessId` out of `where`, except inside a compound unique key such as `businessId_date_type`, where Prisma needs it:

- `scoped-prisma.ts` is a Prisma client extension that applies `business-scope.ts`'s rules to every query: `businessId` added to `where` (through `salesEntry` for Sales items, and by `id` for the Business), set on creates, and never changed by updates.
- Nested writes are refused except a Sales entry's own items, whose data is checked the same way. Every `productId` a write stores, nested or not, must be the Business's, or the write answers `400 VALIDATION_ERROR`.
- `include` and `select` can't reach the auth tables, and the auth-table delegates aren't on the client.
- It reads the Business from the request context on each query, so it is one singleton rather than a request-scoped provider (which would make every provider that injects it request-scoped too).
- It fails closed: `403 BUSINESS_REQUIRED` before onboarding, and a 500 with no session (a `@Public()` route or a job).
- It exposes only the Business-owned delegates, `$transaction` and `$assertOwned()`; raw SQL and `$extends` throw, including on the transaction client.
- `$assertOwned("product", ids, field)` checks IDs from a request body up front, on the client or the transaction client, and answers `400 VALIDATION_ERROR` naming `field` and the unknown IDs.
- Prisma's types still require `businessId` on creates: pass `@CurrentBusiness().id`, and the client checks it matches.

Unscoped database access is allowed only in these files under `apps/api/src/`:

| File | Why |
|---|---|
| `account/account.service.ts` | Account delete: removes the User and the auth tables, which the scoped client can't reach, along with the Business. It takes the Vendor's ID from the session only |
| `auth/session.guard.ts` | Auth bridge: loads the user and their business before the Business is known |
| `business/onboarding.service.ts` | Onboarding: creates the Business, so there is none to scope to. It takes the Vendor's ID from the session only |
| `database/database.module.ts` | Provides `PrismaService` and builds the scoped client on it |
| `health/health.controller.ts` | Readiness check: `SELECT 1` |
| `database/prisma.service.ts` | The client itself; its startup check runs `SELECT 1` |

`src/database/unscoped-uses.test.ts` holds the same list and fails when another file injects `PrismaService` or builds a Prisma client. Add a row to both when a job that works across businesses lands, such as the Weekly summary (#42). The e2e tests in `apps/api/test/` use `PrismaService` to seed and empty their database.

### Rate Limiting

**Legacy API.** In-memory sliding window rate limiter (`apps/web/src/lib/rate-limit.ts`):
- Signup: 10 per IP per hour
- Forgot password: 3 per email per hour (silently drops excess to prevent enumeration)

**NestJS API** (`apps/api/src/rate-limit`, ADR-023 §9). `@nestjs/throttler` behind `RateLimitGuard`:
- **One global guard.** `RequestGuard` (`src/guards/`) is the only `APP_GUARD`. It runs `SessionGuard` and then `RateLimitGuard`, so the order doesn't depend on module imports.
- **Keyed by business** when signed in, by user before onboarding, and by client IP otherwise. Requests `SessionGuard` rejects are counted too, by client IP; over the limit they get `429` instead of `401`.
- **Per-route limits sized to cost**: `standard` (120 per minute) on every route, and `@RateLimit("costly")` (30 per hour) on routes that can call Claude on every request; a route that stores and reuses Claude's result, such as `GET /dashboard`, keeps `standard`. Each route keeps its own count. Health routes use `@SkipThrottle()`.
- **Sliding window** (`blockDuration: 0`): a request over the limit is refused until the oldest counted request expires, and refused requests aren't counted.
- **Client IP**: requests through the App's `/api/*` proxy (#35) reach the ALB from the App's servers, so the proxy sends the browser's IP in `X-Freshcast-Client-IP` with `PROXY_SECRET` in `X-Freshcast-Proxy-Secret`. The API uses that IP only when the secret matches. Otherwise `trust proxy` is set to one hop, so the IP comes from the entry the ALB appends to `X-Forwarded-For`.
- **Responses** carry `X-RateLimit-Limit`/`-Remaining`/`-Reset`. Over the limit: `429 RATE_LIMITED` Problem Details with `Retry-After` in seconds.
- **In-memory storage** is correct only while the service runs one ECS task; with more, each task allows the full limit. A shared Redis store comes with the second task (ADR-020 D8).

---

## 5. API Contracts

The full endpoint catalogue — request/response shapes, query parameters, status codes, and error bodies for every route — lives in the [API Reference](./API.md). This section records only the cross-cutting conventions every endpoint follows.

### Conventions

- Base path: `/api/*`
- Content type: `application/json` (except CSV export)
- Auth: all routes except auth endpoints require valid session
- Business scoping: `businessId` from session, never from request body
- Success format: `{ data, meta? }` (`meta` for pagination)
- Error format: `{ error: { code, message, details? } }`
- Request ID: every API response carries an `x-request-id` header (a valid incoming one is reused)
- Status codes: 200, 201, 400, 401, 404, 409, 422, 429, 500, 503

### Migration switchboard

During the migration (ADR-020 D2, ADR-023 §3), the browser keeps calling same-origin `/api/...`, and the App forwards switched paths to the API. The list lives in `apps/web/src/lib/api-switchboard.ts`, and `next.config.ts` turns it into `beforeFiles` rewrites to `API_URL`:

| App path | API path | Slice |
|---|---|---|
| `/api/health/:path*` | `/health/:path*` (`live`, `ready`) | #35 |
| `/api/products/:path*` | `/products`, `/products/:id` | #36 |
| `/api/business` | `/me/business` | #36 |
| `/api/account` | `/me` (`DELETE`) | #36 |
| `/api/sales/*` | `/sales/*` (list, save, delete, export; `parse` since #38) | #37, #38 |

- **Switch:** a slice adds its entry in the same App deploy that moves its callers. `beforeFiles` rewrites run before the filesystem, so the entry wins over a Legacy route that still exists.
- **Rollback:** revert the entry while the Legacy route still exists. #35 switched and deleted health in one change, because the App never called it, so its rollback is reverting that whole pull request (#189).
- **Delete:** remove the Legacy route once the App no longer calls it.
- **Fixed at build time.** Next.js reads rewrites during `next build`, so a new `API_URL` takes effect only when the App is built again. A production build without `API_URL` fails.
- **Order.** `proxy.ts` runs before the rewrites. Request headers it sets, such as `x-request-id`, reach the API, and its session check applies to switched paths unless they are public (see Route Protection).
- **Page reads.** Rewrites only serve the browser, so Server Components call the API directly through `serverApiRequest()` in `apps/web/src/lib/server-api.ts`: `API_URL` plus the API path, with only the request's Auth.js session cookies forwarded. `getMyBusiness()` reads `GET /me/business` and returns `null` for `403 BUSINESS_REQUIRED`; the onboarding and settings pages use it (#36).

### Request logging

Every API request produces one `request completed` log line with `method`, `path`, `status`, `durationMs` and the request ID. It's logged at `info`, `warn` (4xx) or `error` (5xx).

- **`apps/web/src/proxy.ts`** assigns the request ID for `/api/*`. It reuses a well-formed incoming `x-request-id` (letters, digits, `.`, `_`, `-`, up to 128 characters) or generates a UUID. It passes the ID to the route as a request header and returns it on the response. Requests the proxy rejects (401) are logged there with `handledBy: "proxy"`.
- **`withRequestLogging`** (`apps/web/src/lib/request-logging.ts`) wraps every route handler export. It runs the handler inside a request context, so any `logger` call made while handling the request is tagged with the same ID. It times the request and writes the summary line. An unhandled error is logged and returned as the standard 500 envelope.
- **Not logged:** query strings and request/response bodies, which can contain tokens or personal data. Only the path is logged.
- **Format:** in production (`NODE_ENV=production`) each line is a single JSON object, `{ level, timestamp, context, message, requestId?, data? }`, so CloudWatch can filter on fields (e.g. `$.data.status >= 500`). Local development keeps the colored format, with a short `[req:xxxxxxxx]` tag.

**NestJS API (`apps/api`, not deployed yet).** The same request-ID rule and log format, provided by global framework components instead of per-route wrappers. Responses follow ADR-023 rather than the Legacy envelope:
- **Responses are unwrapped.** A controller's return value is the response body. Paginated lists return `paginated(items, meta)`, which is `{ items, meta: { total, limit, offset } }`. Deletes use `@HttpCode(204)`.
- **`ApiExceptionFilter`** turns every error into RFC 9457 Problem Details (`application/problem+json`): `{ type, title, status, detail, code, errors? }`. Throw `ApiException(code, detail, status, { title?, errors?, extensions? })` for expected errors; `code` must be a key of `PROBLEM_CODES` in `@freshcast/shared`, which the OpenAPI docs list, and `extensions` adds extra members to the problem. They're logged at `warn` (4xx) or `error` (5xx). Nest's own HTTP errors map by status (404 → `NOT_FOUND`, 400 → `VALIDATION_ERROR`, ...). Anything else is logged with its stack and returned as `500 INTERNAL_ERROR`.
- **Validation** (`ZodRequestPipe`, ADR-020 D4). Every `@Body()`, `@Query()` and `@Param()` is typed with a DTO made by `createZodDto(schema)` from nestjs-zod, usually from a schema in `@freshcast/shared`. Invalid input returns `400 VALIDATION_ERROR` with `errors` keyed by field path (`"items.0.quantity"`), or by source (`"body"`) for the whole input. An input typed as a primitive, such as `@Param("id") id: string`, fails with a 500, so nothing reaches a handler unvalidated. Custom parameter decorators are skipped.
- **Response schemas.** `@ZodResponse({ status, type: SomeDto })` declares a route's success response: the return value is parsed with the schema (unknown fields are stripped, so internal fields can't leak), TypeScript checks the handler's return type against it, and it appears in the docs. A response that breaks its schema is logged and returned as `500 INTERNAL_ERROR`. `@ApiProblemResponse(status, description, type?)` documents an error response as `application/problem+json`. The filter, pipe and serializer are registered together as `HTTP_PIPELINE` in `src/common/http-pipeline.ts`.
- **OpenAPI** (`src/openapi/`). Swagger UI at `/docs` and the OpenAPI 3.1 document at `/docs/json`, generated from the DTOs and decorators with `@nestjs/swagger` and nestjs-zod's `cleanupOpenApiDoc()`. Public in every environment. Every route documents a Problem Details 500, and the `ProblemDetailsDto` schema lists every `code`.
- **Authentication** (`src/auth/`, see §4). A global `SessionGuard` requires a valid session on every route; `@Public()` on a route or controller opts out, and in OpenAPI gives it an empty security requirement.
- **`nestjs-pino`** (`src/logging/logging.module.ts`) assigns the request ID, writes the `request completed` line and tags every log line with `requestId` through AsyncLocalStorage. Only the request ID, and once `SessionGuard` accepts a session the `businessId`, are bound to log lines, never request headers. Development uses `pino-pretty`. Errors use pino's `err` field (`type`, `message`, `stack`).
- **Health** (`src/health/`, ADR-023 §7). `GET /health/live` returns `{ status, version, uptimeSeconds }` and never touches a dependency; the ALB checks it, so a database outage doesn't make ECS replace healthy tasks. It isn't logged. `GET /health/ready` pings the database through `@nestjs/terminus` (3s timeout) and returns `{ status, checks }`, or `503 SERVICE_UNAVAILABLE` Problem Details with each check's status; the deploy pipeline and monitoring use it. Both are `@Public()`. `version` is `APP_VERSION` (the git SHA in deploys) or the `package.json` version.
- **Account** (`src/account/`, #36). `DELETE /me` deletes the session's User with their Auth.js accounts and sessions and their Business with everything it owns, in one transaction, and answers 204; the session's cookie then gets `401`. It is unscoped (§4) and takes the Vendor's ID from the session only. Sales items and forecasts are deleted first, because their Product references are `ON DELETE RESTRICT`; the rest goes by cascade from the User. The Demo account (`User.isDemo`) gets `422 DEMO_ACCOUNT_PROTECTED`, where the Legacy route answered `403 FORBIDDEN`. The settings page calls it and signs the Vendor out after the 204.
- **Business** (`src/business/`, #36). `GET /me/business` returns the session's Business (`id`, `name`, `type`, `locale`, `timezone`, `region`) through the scoped client, which answers `403 BUSINESS_REQUIRED` before onboarding. `POST /me/business` is onboarding: it creates the Vendor's Business, marked onboarded, with its first Products (HTML stripped from names, units normalised) and returns it with 201. It is unscoped (§4) and takes the Vendor's ID from the session only. A Vendor who already has a Business gets `409 CONFLICT`, including the losers of concurrent requests. An unknown timezone and Product names that match once cleaned are `400 VALIDATION_ERROR`; the Legacy route answered 500 for the duplicates. Onboarding and the settings page use them.
- **Products** (`src/products/`, #36). `GET /products` lists the Business's active Products by name (`?active=false` includes inactive ones), each with `avgPerDay` and `trend` over the last 7 Business dates from Sales history (§6.10), rounded as the Legacy API rounds them. `POST /products` and `PATCH /products/:id` strip HTML from the name and normalise the unit (both helpers now live in `@freshcast/shared`; the Legacy PATCH didn't strip HTML), and PATCH changes only the fields sent; a duplicate name is `409 CONFLICT`, and another Business's ID is `404 NOT_FOUND`. Unset `defaultUnit`, `avgPerDay` and `trend` are omitted. The App's Products page uses them.
- **Sales** (`src/sales/`, #37). `POST /sales` saves a Sales entry with its Sales items and returns it with `201`; a date after the Business's today is `422 DATE_IN_FUTURE` (the Legacy API sent `400 VALIDATION_ERROR`), and a Product ID that isn't the Business's is `400` under `errors.items`. HTML is stripped from `rawInput`. `GET /sales` pages Sales entries newest first (`limit` 20 by default, at most 100); `GET /sales/export` downloads the Sales items as CSV, oldest first, with the Legacy API's columns and values. Both take `from` and `to` Business dates and default, as the Legacy API did, to the 30 days before today through today, where today is the Business's (the Legacy API used the server's date). The CSV's Time column is `createdAt` in UTC, as on Lambda, until #144. `DELETE /sales/:id` returns `204`, and another Business's ID is `404 NOT_FOUND`. The Sales log and history pages call them; Settings and history download the CSV from `/api/sales/export`.
- **Sales parsing** (`src/sales/`, #38). `POST /sales/parse` turns a Vendor's Natural language text into suggested Sales items, matched to the Business's active Products, and answers `200 { parsed, unmatched, parseMethod }`; nothing is saved. `SalesParseService` calls Claude once (§6.8, feature `natural_language`) with the Legacy prompt and user message, and maps the reply as the Legacy parser did (`llm-sales-parser.ts`). Every failure reason falls back to the rule-based parser (`rule-based-parser.ts`, with `product-matcher.ts`, moved unchanged), and `parseMethod` says which ran. One `Sales parsed` line logs the method, counts and any `fallbackReason`, never the text. The route is `@RateLimit("costly")`, 30 an hour per Business as on the Legacy API. A `status` other than `ambiguous` from Claude is now `ok`; the Legacy API passed it through. The Sales log page calls it through `/api/sales/parse`.
- **Dashboard** (`src/dashboard/`, `src/forecasts/`, `src/insights/`, #39). `GET /dashboard` is the Home screen in one read (ADR-023 §6): `totalEntries`, `today`, `week`, `topProducts`, `nextDayForecast` and `weekAheadForecast` (both omitted until 5 Sales entries), `insights` and `insightsGeneratedAt`. `DashboardService` builds it from Sales history (§6.9), `Forecaster` and `Insights`, with no queries of its own; numbers are raw and rounded only where the Legacy API rounded them, and the forecast `trend` is a number (`303`, not `"+303%"`). `Forecaster` moves the Legacy forecast model unchanged (`forecast-model.ts`, ADR-006; holiday multipliers from `holidays.ts`, ADR-015) and reads its own history, one point per Sales entry over the last 60 Business dates (`forecast-history.ts`), plus the all-time entry count for readiness. `Insights` is a read-through cache: today's stored Insights, or on the day's first read, the week's figures from Sales history (`week-figures.ts`), generated by `InsightGenerator` (Claude through §6.8, feature `insights`, with the Legacy prompt and mapping in `llm-insights.ts`; every failure reason falls back to `insight-templates.ts`) and stored with `skipDuplicates`, so only the first Insight of each type is kept, as before. One `Insights generated` line logs the method, count and any `fallbackReason`. Every window ends at the Business's today; the Legacy top Products, Insights and forecast reads had no upper bound, which only mattered for future-dated Sales entries the API refuses (`DATE_IN_FUTURE`). As on the Legacy API, a forecast or Insights failure is logged and the dashboard is sent without them. The route keeps the `standard` rate limit: the App reads it on every visit to Home, and Claude is called at most once a Business date. The App doesn't call it yet: the switch is a separate App deploy after the API ships.
- **Startup database check.** `PrismaService` runs `SELECT 1` before the API listens, retrying 5 times with exponential backoff (2s to 16s, 5s connection timeout, about 55s at worst). A brief outage or Neon cold start is ridden out; a database that stays unreachable, such as a wrong `DATABASE_URL`, stops the task so the deploy fails and ECS rolls back (#33).

---

## 6. Core Services

### 6.1 Sales Parser — Dual Mode (ADR-003, ADR-011)

Two parsers with automatic fallback:

The parsers live in the API's `src/sales/` since #38 ([§5](#5-api-contracts), Sales parsing); `POST /sales/parse` runs them.

**LLM Parser** (`llm-sales-parser.ts`) — Primary
- Sends raw text + product list to Claude Haiku
- System prompt instructs structured JSON extraction with exact unit strings
- Handles conversational input ("about two dozen eggs", "maybe 30 kilos of beef")
- Detects ambiguous quantities ("few", "some", "a couple") with clarification messages
- Returns `ParsedItem[]` with `parseMethod: "llm"`, `status: "ok" | "ambiguous"`, optional `clarification`

**Unit Normalization** (`normalizeUnit()` in `@freshcast/shared`)
- Maps 50+ unit variations to consistent values (e.g., "Litre", "L", "liter" → "liters")
- Applied to both LLM and rule-based parser output
- Ensures consistent units stored in database regardless of input format

**Date Selection**
- Date picker above the NL/manual tabs, defaults to today, max is today
- Users can log sales for any past date they missed
- Selected date shown on the confirmation screen before saving

**Rule-Based Parser** (`rule-based-parser.ts`) — Fallback when Claude gives no usable reply
- Tokenizes by commas and "and"
- Extracts quantity (number), unit (word-boundary regex), product name (remainder)
- Fuzzy matches against product catalog via `product-matcher.ts`
- Handles: "a dozen" → 12, "half kg" → 0.5, duplicate merging
- Unit regex uses word boundaries to avoid matching inside product names

**Product Matcher** (`product-matcher.ts`)
- Priority: exact → normalized (strip plural) → substring → Levenshtein (≤2) → unmatched

### 6.2 Prediction Engine (ADR-006, ADR-015)

`services/prediction-engine.ts` — Statistical demand prediction with holiday awareness.

**Algorithm:** Weighted blend of weekday pattern (60%) + recent trend (40%), then holiday multiplier applied.
- Weekday signal: average of last 4 same-weekday occurrences
- Recent signal: average of last 7 days
- Holiday multiplier: closed (0.3), low (0.6), pre-holiday (1.2), post-holiday (1.1)
- Confidence: based on data volume (5/15/30 thresholds) adjusted by coefficient of variation
- Minimum: 5 sales entries before predictions activate
- Time horizons: next day + next 7 days
- Region-based holiday data from `apps/web/src/data/holidays.ts`

### 6.3 Insight Generator (ADR-005, ADR-011)

`services/insight-generator.ts` — LLM-powered with template fallback.

**LLM mode:** Sends aggregated analytics data to Claude, asks for 3-5 natural language insights as JSON. Cached in DB with `generationMethod: "llm"`.

**Template mode (fallback):** 5 insight types:
- TREND: per-product week-over-week change (≥10%)
- COMPARISON: overall week-over-week total
- TOP_PRODUCTS: top 3 concentration percentage
- SUMMARY: weekly aggregate stats
- SUMMARY: strongest/weakest weekday

**Caching:** Generated once per business per day. `@@unique([businessId, date, type])` prevents duplicates. `skipDuplicates: true` on insert handles concurrent requests.

### 6.4 Analytics Service

`services/analytics.ts` — Shared utilities for dashboard, insights, and predictions.

- `getTodaySummary(businessId, timezone)` — aggregates across multiple daily entries
- `getWeekSummary(businessId, timezone)` — 7-day totals with week-over-week comparison
- `getTopProducts(businessId, timezone, limit)` — ranked by quantity

The API replaces these with Sales history (§6.9).

### 6.5 Chat Context Builder (ADR-012)

`services/chat-context.ts` — Queries all relevant business data and formats as structured text for Claude.

Includes: today's sales, weekly totals by product, previous week comparison, weekday patterns, product list. Sent as the user message alongside the conversation history.

### 6.6 Weekly Summary Email

`services/weekly-email.ts` composes a per-business weekly digest (last week's totals + week-ahead forecast) and sends via `lib/email.ts` (SES primary, Resend fallback). Triggered by `POST /api/email/weekly-summary`, which fans out across every business with `weeklyEmailEnabled: true`.

**Status: not operational (paused).** No scheduler invokes the route, and the Settings toggle is hidden until the feature is rebuilt.
- The route sits behind the session check in `apps/web/src/proxy.ts`, which rejects scheduler calls (no login cookie) before the route's own bearer check runs. Neither the EventBridge rule nor the Vercel Cron mirror ever reached it.
- The legacy EventBridge setup (a scheduled rule targeting an API destination, plus a connection holding `Authorization: Bearer <CRON_SECRET>`) had a deauthorized connection with a pre-rotation secret. It has been removed.
- Planned redesign (#42, Stage 4f): EventBridge Scheduler (hourly, IAM-authorized, defined in code) → SQS (one message per business, with a dead-letter queue and alarm) → a NestJS worker. Each business is sent at its local Monday 07:00, guarded by a unique `(businessId, isoWeek)` sent record so retries can't double-send.

The route never throws on per-business failure; it logs and continues, returning a `{ sent, failed, total }` summary so a single bad recipient doesn't block the rest.

### 6.7 Date Utilities (ADR-013)

`lib/dates.ts` — All date operations use the business timezone.

- `getLocalDateStr(timezone)` — current date in business timezone
- `getTodayUTC(timezone)` — UTC midnight Date for today in business timezone
- `getDaysAgoUTC(timezone, n)` — UTC midnight Date for N days ago
- `getDayOfWeekFromDate(date)` — parses YYYY-MM-DD directly to avoid JS Date timezone issues

These are frozen (ADR-023 §4) and go with #43. The API uses `apps/api/src/calendar/` instead:

- **`Clock`** is the only place the API reads "now". `CalendarModule` provides `SystemClock`; tests replace it with a `FixedClock` (`overrideProvider(Clock)`, or `createE2eApp({ clock })`), so the global clock, session expiry and log timestamps stay real. A lint rule rejects `new Date()` and `Date.now()` elsewhere in `src/` (the logger's timestamp is the one exception, disabled on its line). It catches reading "now", not `new Date(value)`, so review still watches for dates formatted from a `Date`.
- **`BusinessDate`** is a branded `YYYY-MM-DD` string with `parse`, `is`, `addDays`, `daysOf(window)` (every date of a `DateWindow`), `weekday` (0 = Sunday), `compare`, and `toDbDate`/`fromDbDate` for Prisma's `@db.Date` (UTC midnight). Data access code converts explicitly; there is no Prisma extension for it.
- **`BusinessCalendar.forBusiness({ timezone })`** reads the Clock once and returns a `CalendarSnapshot`: `today`, `tomorrow` (the Next-day forecast date), `weekAhead()` (the 7 dates starting tomorrow), `isFuture(date)`, `trailing(days, { weeksBack })` and `daysOf(window)`. Windows are inclusive `{ from, to }`; `trailing(7)` is 6 days ago through today, and `trailing(7, { weeksBack: 1 })` the week before. Call it once per request and pass the snapshot down, so "today" can't change mid-request.
- `BusinessCalendar` is a singleton, so services that inject it stay singletons. An unknown timezone throws a `RangeError` (a 500) rather than falling back to UTC. Timezones are checked when the Business is created (`Intl.DateTimeFormat` in the Legacy business route; the API's route must keep that check, #36), so a bad one is a data bug.

### 6.8 LLM module (API, #145)

The Legacy services above call Claude through `apps/web/src/lib/claude.ts`, which returns `null` for every failure. The API's features call it through `apps/api/src/llm/` instead:

- **`LlmService.generate({ feature, system, messages, schema?, maxTokens })`** is the port. It returns `{ ok: true, value, usage }` or `{ ok: false, reason }`, where `reason` is `unconfigured` (no API key), `upstream` (the API failed or the deadline passed), `invalid_output` (an empty reply, not JSON, or JSON that breaks `schema`) or `refused` (`stop_reason: "refusal"`). Expected failures are never thrown. Messages are text only; #63 adds images if its ADR picks vision.
- **Output checking keeps Legacy behaviour (ADR-023 §2).** With a `schema`, the JSON is read from the first code fence or the whole reply (`json-output.ts`) and checked with `safeParse`; the schema must be no stricter than the Legacy caller was. Without one (Chat) the value is the reply text. Structured outputs are #146.
- **Deadline.** Each call gets 20s, retries included, so a fallback runs well before the ALB's 60s idle timeout. The SDK retries up to twice, and its timeout applies to each attempt, so retries only fit after fast failures (429, 5xx, a dropped connection). `LlmService` aborts the call when the 20s pass and returns `upstream`, even if the adapter ignores the abort.
- **`llm.call` log line.** One per call, at `info` on success and `warn` on failure: `data: { feature, model, outcome, inputTokens, outputTokens, latencyMs }` (tokens are `null` when no reply came back), plus `businessId` from the request context. The prompt and reply are never logged. #137 adds the cost query on top.
- **Adapters.** `LlmAdapter` is the injection token. `AnthropicAdapter` is the only file that imports `@anthropic-ai/sdk` (a lint rule enforces it). It resolves `ANTHROPIC_API_KEY` once at startup through `SecretsService`; without a key the API still starts, logs one warning and every call returns `unconfigured`. `FakeLlmAdapter` is the scripted test double (see [Testing](TESTING.md#api-tests)).
- **Config** (`llm.config.ts`): the model (`claude-haiku-4-5-20251001`, the Legacy snapshot; the Haiku 5.5 evaluation is #147), the deadline and the retry count.
- **Feature modules own the rest.** Each imports `LlmModule` and owns its prompt, schema and fallback, and returns how its result was made (`parseMethod` or `generationMethod`), so a controller makes one call. The fallbacks stay as they are: Natural language falls back to the rule-based parser; Insights to templates; Chat answers 503 Problem Details.

### 6.9 Sales history (API, #162)

The Legacy API totals Sales items in seven places (four functions in `analytics.ts`, two reads in `insight-generator.ts`, one in `chat-context.ts`), each with its own query, loop and window edges. The API has one read path in `apps/api/src/sales-history/`; the products (#36), dashboard and Insights (#39), Chat (#41) and Weekly summary (#42) slices use it and delete their Legacy copies.

- **`SalesHistory.read(window)`** takes a `DateWindow` from `BusinessCalendar` (both ends included, for example `trailing(7)`) and returns `{ byProduct, byDay, byProductByDay }`. `byDay` and each Product's `daily` have one number for every day of the window, 0 when nothing sold. Products appear in the order they're first seen. To compare two weeks, call it twice in parallel; weekday totals come from `byDay` with `BusinessDate.weekday`.
- **One query, through the scoped client.** A single `salesEntry.findMany` selects only the date, each Sales item's Product, quantity and unit, and the Product's name and default unit. The Business comes from the scoped client (ADR-025), never from an argument. No `groupBy` (it can't group Sales items by their entry's date) and no raw SQL (it would skip the scope).
- **Totalling is a pure function** (`sales-totals.ts`), unit tested without a database.
- **Kept from the Legacy API (ADR-023 §2):** quantities are not rounded (each caller rounds as its Legacy copy did), a Product's unit is the first one seen (the Sales item's unit, else the Product's default unit), and quantities in different units are added together. Rows are read in date and creation order, so "first seen" is the same on every read.
- **Not here:** the paginated Sales list and CSV export (#37), and the Forecast readiness count and 60-day per-entry read, which `Forecaster` makes itself (#39).

---

## 7. Frontend Architecture

### 7.1 State Management

- **Server state:** React Query (TanStack Query v5)
- **Form state:** react-hook-form + Zod v4
- **Chat state:** local useState (ephemeral, last 8 messages)
- **No global store** — React Query cache is sufficient

### 7.2 Mobile Navigation

Bottom tab bar with 5 tabs:

| Tab | Icon | Route |
|-----|------|-------|
| Home | ⌂ | `/dashboard` |
| Log Sales | + | `/sales` |
| Ask AI | 💬 | `/chat` |
| History | ☰ | `/sales/history` |
| Products | ▤ | `/products` |

Settings accessible from dashboard header (⚙ Settings link).

### 7.3 Dashboard Components

- Prediction progress bar (4 tiers: 0–4 / 5–14 / 15–29 / 30+, auto-hides at 30+)
- Tomorrow's forecast card with holiday indicator
- Demand spike alert card (>30% above average)
- Today's summary, week trend with bar chart, top products, insights
- Weekly forecast with per-day breakdown

### 7.4 Auth Pages

- Show/hide password toggle (`PasswordInput` component)
- Email verification status in settings with resend option
- Branded splash screen on initial load (app icon, warm cream background)
- Per-page loading skeletons (dashboard, chat, settings, sales, products)

### 7.5 i18n

- Library: `next-intl` with Next.js 16 plugin
- ~150 translation keys in `apps/web/src/messages/en.json`
- 8 namespaces: common, auth, onboarding, dashboard, sales, products, predictions, nav
- Adding a language: create `apps/web/src/messages/{locale}.json`, update `apps/web/src/i18n/request.ts`

### 7.6 PWA

- `apps/web/src/app/manifest.ts` — app name, warm theme, standalone display, start URL `/dashboard`
- `public/sw.js` — network-first service worker with offline fallback
- `apps/web/src/app/offline/page.tsx` — "You're offline" page
- Icons: 192x192, 512x512, 512x512 maskable, apple-touch-icon

---

## 8. Security

- Passwords: bcrypt cost factor 12
- Sessions: JWT via Auth.js (30-day expiry, the Auth.js default, renewed as it's used). The NestJS API verifies the same cookie (§4)
- CSRF: Auth.js built-in
- Rate limiting: in-memory sliding window on auth endpoints (signup 10/IP/hr, forgot-password 3/email/hr), and AI chat (20/hr) per Phase 23. The API limits Sales parsing to 30/hr per Business (`@RateLimit("costly")`, #38)
- Input validation: Zod schemas on all API inputs
- Input sanitization: `sanitizeText()` in `@freshcast/shared` (`packages/shared/src/text.ts`) strips HTML tags from user-facing text (business name, Product names, a Sales entry's `rawInput`)
- SQL injection: Prisma parameterized queries
- XSS: React default escaping + sanitization above
- Data isolation: every query scoped to `businessId` from session; in the API, enforced by the scoped Prisma client ([§4](#business-isolation-in-the-api), ADR-025)
- Product ownership: verified before creating SalesItems (in the API, by the scoped client on every write that stores a `productId`)
- Timezone validation: IANA string validated server-side via `Intl.DateTimeFormat`
- Atomic operations: sales updates wrapped in `$transaction`
- Token security: password reset tokens deleted atomically before password update
- Server-only guards: every lib module that reads secrets carries `import "server-only"` so accidental client imports fail the build (per ADR-017)
- Cron auth: weekly summary route requires `Bearer <CRON_SECRET>` matching the value resolved by `getSecret()` (env→Secrets Manager)
- Demo account: undeletable and password-immutable (`User.isDemo`)

---

## 9. External Services

| Service | Purpose | Cost |
|---------|---------|------|
| Neon | PostgreSQL (serverless) | Free tier |
| AWS Amplify | Hosting + deployment (primary) | Free tier (build minutes + SSR Lambda invocations) |
| Anthropic (Claude Haiku 4.5) | NL parsing, insights, chat | ~$1-5/month at moderate usage |
| Amazon SES | Primary email delivery (auth + weekly summary) | Free tier (sandbox mode: verified recipients only) |
| Amazon EventBridge | Weekly summary scheduler (removed; rebuild planned in #42) | n/a |
| AWS Secrets Manager | Vendor API keys + cron secret (3 secrets) | ~$0.40/month/secret + per-call charges |
| Resend | Fallback email delivery | Free tier (3000/month) |
| Sentry | Error tracking (SDK initialization fix pending, #68) | Free developer tier |

---

## 10. Environment Variables

Locally, the web app reads `apps/web/.env`, the API reads `apps/api/.env` and Prisma commands read `packages/db/.env` (only `DATABASE_URL`). Each has a committed `.env.example` template to copy. In production, Amplify writes allowlisted variables to `apps/web/.env.production` at build time (see below).

### Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | Neon PostgreSQL connection string |
| `AUTH_SECRET` | Yes | Auth.js session encryption key. `apps/api` needs the same value to read the session cookie (at least 32 characters) |
| `PROXY_SECRET` | No | Shared by the App's `/api/*` proxy and `apps/api` (at least 32 characters). The proxy sends it with the browser's IP so the API rate-limits anonymous requests per browser. Unset in `apps/api`: the client IP header is ignored |
| `AUTH_URL` | Yes | Application URL (e.g., `https://freshcast.site`) |
| `API_URL` | Yes (production builds) | The API's origin (`https://api.freshcast.site`), the destination of the [migration switchboard](#migration-switchboard) rewrites and of page reads. Read at build time for the rewrites (part of the Turborepo build hash) and at runtime by `server-api.ts`, through `.env.production` on Amplify. Defaults to `http://localhost:4000` outside production builds |
| `ANTHROPIC_API_KEY` | No | Claude API key (LLM features degrade gracefully without it) |
| `APP_AWS_REGION` | No | Preferred AWS region variable (use when `AWS_*` is reserved by hosting platform) |
| `APP_AWS_ACCESS_KEY_ID` | No | Preferred AWS access key variable |
| `APP_AWS_SECRET_ACCESS_KEY` | No | Preferred AWS secret key variable |
| `AWS_REGION` | No | Backward-compatible fallback region variable |
| `AWS_ACCESS_KEY_ID` | No | Backward-compatible fallback access key variable |
| `AWS_SECRET_ACCESS_KEY` | No | Backward-compatible fallback secret key variable |
| `SES_FROM_EMAIL` | No | Verified sender email for SES |
| `RESEND_API_KEY` | No | Fallback provider API key (used when SES is unavailable) |
| `CRON_SECRET` | No | Shared secret for invoking cron-triggered routes (e.g. weekly summary) |
| `NEXT_PUBLIC_SENTRY_DSN` | No | Sentry DSN — intentionally exposed to the browser; the only `NEXT_PUBLIC_*` value in the app |

### Loading mechanism (Amplify SSR)

Per **ADR-017**, no environment variables are listed under `next.config.ts` `env` — that field inlines literals into the JavaScript bundle regardless of `NEXT_PUBLIC_` semantics, which historically leaked server secrets into the browser.

Amplify Hosting injects Console env vars into the **build container** but does not propagate them to the **SSR Lambda**. To bridge the gap, `amplify.yml` writes the relevant Console vars into `.env.production` immediately before `next build`, where Next.js's native `.env` loader picks them up for both the build and the SSR runtime. Server-only vars stay server-side; only `NEXT_PUBLIC_*` cross into the client bundle.

Server-only modules that read secret env vars (`apps/web/src/lib/{prisma,env,email,ses,claude,aws-config,secrets}.ts`) carry an `import "server-only"` guard so that any future client-side import fails the build instead of silently leaking values into a client chunk.

### Secrets Manager (hybrid resolver)

Per **ADR-018**, three secrets are sourced from **AWS Secrets Manager** at runtime via `apps/web/src/lib/secrets.ts`:

| SM secret ID | Reads as env | Consumer |
|---|---|---|
| `freshcast/anthropic-api-key` | `ANTHROPIC_API_KEY` | `apps/web/src/lib/claude.ts`; in the API, `apps/api/src/llm/anthropic.adapter.ts` (resolved once at startup) |
| `freshcast/resend-api-key` | `RESEND_API_KEY` | `apps/web/src/lib/email.ts` |
| `freshcast/cron-secret` | `CRON_SECRET` | `apps/web/src/app/api/email/weekly-summary/route.ts` |

Resolution order is **env first, SM second**: when the env var is set the resolver returns it without touching SM (used by local dev, preview branches, and as a manual rollback). When unset, SM is fetched once per warm Lambda container and cached for the rest of its lifetime. On SM error the resolver returns `null` so callers degrade gracefully (chat skipped, weekly-summary route returns 401 if no secret is resolved).

`DATABASE_URL` and `AUTH_SECRET` are explicit carve-outs and stay in `.env.production` due to Prisma's synchronous client construction and Auth.js's package-init env read, respectively. See ADR-018 for the full rationale and the cutover sequence (env entries are removed from Amplify Console + `amplify.yml` per-secret, after verifying each SM path works in production).

The Amplify SSR Lambda execution role has a least-privilege inline policy granting `secretsmanager:GetSecretValue` on those three specific secret ARNs only.

---

## 11. Build and Deployment

### 11.1 Workspace and task graph

The repo is a pnpm workspace (`apps/*`, `packages/*`, `infra`) with Turborepo (`turbo.json`). Root scripts run each task across all packages:

| Task | What runs | Order |
|---|---|---|
| `build` | `@freshcast/db`: `prisma generate && tsc` · `@freshcast/shared`: `tsc` · `@freshcast/web`: `next build && node scripts/materialize-next-aliases.mjs` · `@freshcast/api`: `nest build` | Dependencies first (`^build`) |
| `lint`, `typecheck`, `test`, `dev` | Per package | After dependencies are built |
| `synth` (`@freshcast/infra#synth`) | `cdk synth` in `infra` only: the CloudFormation templates for the API's infrastructure (§12), uncached because the result depends on AWS credentials and cached lookups | Nothing to build first |
| `@freshcast/api#test:e2e` | The API's e2e tests, uncached. Scoped to the API, so `turbo run test:e2e` doesn't start the web app's Playwright journeys (run those with `pnpm --filter @freshcast/web test:e2e`) | After dependencies are built |

- **Compiled packages:** both packages compile to `dist/`, with `exports` pointing types at `apps/web/src/` and runtime at `dist/`.
- **Caching:** Turborepo caches task outputs (`.next/**`, `dist/**`, and the generated Prisma client), so unchanged packages are skipped.
- **Environment mode:** `envMode: loose` passes the full environment to tasks, as plain `next build` did. `.env*` files count as build inputs.

### 11.2 CI and branch rules

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and push to `main`: frozen `pnpm install`, then `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` with placeholder env values. The build checks that env vars exist when routes load but never connects to the database.

The `api-e2e` job starts a throwaway Postgres (`apps/api/test/compose.yml`), applies the migrations and runs the API's e2e tests (`turbo run test:e2e --filter=@freshcast/api`). They boot the full `AppModule` with Supertest and check that a session can't read or change another business's rows. The `e2e` and `storybook` jobs run the web app's Playwright journeys and story tests.

The `api-image` job builds the API's production image (§12.4) on an ARM64 runner, starts it against an unmigrated throwaway Postgres and checks `/health/live` and `/health/ready`. Nothing is pushed.

The `infra-diff` job runs on pull requests from this repository only (GitHub gives forks no OIDC token, so their pull requests skip it). It runs `cdk synth` without AWS credentials, then signs in through GitHub OIDC as a read-only role and prints `cdk diff` for every stack to the log and the job summary (§12.3).

On a pull request, a `changes` job (`dorny/paths-filter`) first sorts the changed files into areas, and each job runs only when its area changed: `check` for any change but docs, `storybook` and `e2e` for `apps/web`, `api-e2e` and `api-image` for `apps/api`, `infra-diff` for `infra`. Changes to `packages/*`, dependencies, Turborepo or CI config, or any file outside the known areas run every job. Docs here are Markdown files anywhere (except the PR template, which the `check` tests read), plus `docs/`, `LICENSE`, `.claude/` and `.vscode/`, so a docs-only pull request runs only `scope-guard` and `pr-body`. A skipped job counts as passing for a required check, which is why the filter sits on the jobs and not on the workflow's trigger. If `changes` fails, every job runs. Pushes to `main` run every job except `infra-diff`, which is for pull requests only, and then `deploy-api` when the API or its stack changed (§12.3).

A second job, `scope-guard`, runs `main`'s copy of `scripts/check-ui-scope.mjs` against `main`'s `.github/ui-paths`: on `ui/*` branches it fails the pull request if any changed path falls outside the list, if an allowed file gains a `"use server"` directive, or if a changed line touches auth, Prisma, S3, the session or a redirect; it passes immediately on every other branch. `scope-guard.yml` runs the same check as `scope-guard-main` through `pull_request_target`, and both are required checks, so a pull request that edits `ci.yml` can't skip it. The same script backs a fail-closed Claude Code `PreToolUse` hook (`.claude/settings.json`) that blocks out-of-scope edits on `ui/*` branches as they happen. See [CONTRIBUTING](../CONTRIBUTING.md#ui-only-branches).

A repository ruleset protects `main`: changes arrive through pull requests, the CI `check`, `storybook`, `e2e`, `api-e2e` and `scope-guard` jobs and the `pr-body` check must pass (or be skipped because their area didn't change, or for `pr-body`, because Dependabot opened the pull request), and force-pushes and branch deletion are blocked.

### 11.3 AWS Amplify (production)

`amplify.yml` uses Amplify's monorepo format:
- **`appRoot: apps/web`.** The Amplify environment variable `AMPLIFY_MONOREPO_APP_ROOT=apps/web` (all branches) must match it.
- **`buildPath: /`,** so the workspace installs and builds from the repo root.
- **Node 24** via `nvm install 24 --skip-default-packages`, then `corepack enable` and `pnpm install --frozen-lockfile`.
- **Hoisted `node_modules`** (`nodeLinker: hoisted`, mirrored in `.npmrc`). Amplify's SSR runtime can't load pnpm's default symlinked layout.
- **Allowlisted env vars** are written to `apps/web/.env.production` before the build (ADR-017).
- **Build:** `pnpm turbo run build --filter=@freshcast/web`; artifacts come from `apps/web/.next`.

**Post-build alias step:** Turbopack externalizes some packages (`@prisma/client`, `pg`, OpenTelemetry hooks) through hashed alias symlinks in `.next/node_modules`, with relative targets sized for the `apps/web` depth. Amplify deploys the app root flattened to `/var/task`, which breaks those links: in #67, every route using these packages failed to load. `scripts/materialize-next-aliases.mjs` replaces the links with real copies, and the build fails if any remain. Recheck it on Next.js upgrades.

### 11.4 Preview branches

Changes to the build, package layout or deployment config are deployed to an **Amplify preview branch** before merging, because local runs don't reproduce Amplify's runtime layout:
1. **Connect the feature branch** in Amplify. It gets its own URL, `https://<branch>.<app-id>.amplifyapp.com`.
2. **Set branch-only overrides:** `DATABASE_URL` points at a **dev Neon branch** (never production data), and `AUTH_URL` is the preview URL.
3. **Turn on access control** (a password) for the branch.
4. **Verify:** the `/api/auth/*` endpoints return JSON, then a logged-in click-through.
5. **After merging,** disconnect the preview branch.

Ordinary code changes don't need a preview; CI covers them.

### 11.5 Rollback and migrations

- **Rollback:** Amplify's "Redeploy this version" **rebuilds** that commit with the current environment variables. A commit from before the monorepo needs `AMPLIFY_MONOREPO_APP_ROOT` removed first.
- **Production migrations** are a separate, deliberate step, never part of the build: `pnpm --filter @freshcast/db migrate:deploy`, with the production `DATABASE_URL` set for that command only. Schema changes go through migrations, never `db push` (see CONTRIBUTING).

---

## 12. Infrastructure

The API's AWS infrastructure is defined in code with AWS CDK (TypeScript) in the `infra/` package (`@freshcast/infra`), per ADR-021. CloudFormation deploys it, keeping the state and rolling back failed updates. Nothing for the API is created in the console. The Amplify App and its DNS records, and the existing Secrets Manager secrets, stay outside CDK; stacks reference them and never recreate them.

### 12.1 Stacks

All stacks deploy to one account in the AWS Region `ap-southeast-2`. The account ID is committed in `infra/cdk.json` (`freshcast:awsAccountId`) so `synth` works without AWS credentials.

| Stack | Contents | Deployed by |
|---|---|---|
| `FreshcastAccount` | GitHub's OIDC provider; `freshcast-github-cdk-diff`, the read-only role CI assumes on pull requests; `freshcast-github-api-deploy`, the role CI's deploy job assumes on `main` (§12.3); the account's monthly cost budget (USD 60, email alerts at 80% spent and at 100% forecast). Termination protection is on. | Hand, once, with admin credentials (CI can't create the role it signs in with); later changes through pull requests, then deployed by hand after they merge. CI never deploys it, so CI can't change its own permissions. |
| `FreshcastShared` | Resources every API environment shares: the `freshcast-api` ECR repository (§12.4). CI builds each commit's image once and every environment runs that same image. Termination protection is on, and the repository is retained if the stack is deleted. | Hand, with admin credentials, after a pull request that changes it merges |
| `FreshcastApi` | One API environment (§12.5): a VPC, the ALB with its certificate, the ECS Fargate service and the `api.freshcast.site` record. Looks up the `freshcast.site` hosted zone. | CI's `deploy-api` job on a push to `main` (§12.3); by hand only as break-glass |

- **DNS:** `freshcast.site` is registered at Namecheap and delegated to a Route 53 hosted zone that Amplify also uses. CDK looks the zone up (`HostedZone.fromLookup`) and owns only the records it creates.
- **Cached lookups:** lookup results are stored in `infra/cdk.context.json`, which is committed. CI synthesizes before it signs in to AWS, so a lookup missing from that file fails the job instead of calling AWS.
- **Budget alert address:** the repository is public, so the email address lives in the SSM parameter `/freshcast/budget-alert-email`, which CloudFormation reads at deploy time.
- **Tags:** every taggable resource in the app's stacks carries `project=freshcast` and `stage` (`account`, `shared` or `production`) for cost tracking. The `CDKToolkit` stack comes from `cdk bootstrap`, outside the app, and isn't tagged.
- **Staging:** deferred to the start of Stage 4 (ADR-021 §4). `ApiStack` takes one entry of `config.apiEnvironments` (stage, subdomain, secret names), so staging will be a second entry and a second `FreshcastApi` stack from the same code.

### 12.2 Validation

Every synth (CLI and tests) runs CDK's built-in CloudFormation validation and cdk-nag's AWS Solutions rules, and fails on any violation. Acknowledge a finding only on the construct it applies to, with `Validations.of(construct).acknowledge({ id, reason })`. The tests in `infra/test` assert on the synthesized templates with cached lookup values, so `pnpm test` never calls AWS.

### 12.3 CI access

CI holds no AWS keys. GitHub OIDC gives each job a short-lived token, and the `FreshcastAccount` stack's diff role trusts only tokens for this repository's pull requests (`repo:Hollin-A/freshcast:pull_request`). That role may only assume the CDK bootstrap stack's lookup role, which has read-only access; `cdk diff --method template` reads the deployed templates through it. Pull requests from forks get no token and skip the job. The role ARN is the `AWS_CDK_DIFF_ROLE_ARN` repository variable. CONTRIBUTING covers bootstrapping and running `cdk diff` locally.

The `deploy-api` job deploys the API on a push to `main` (#34, ADR-020 D5):

1. **When:** a `deploy-changes` job filters the push against the commit before it. It deploys when `apps/api`, `packages/*`, `infra/`, the root package files, `pnpm-lock.yaml`, `turbo.json` or `ci.yml` changed (Markdown excluded). It also waits for `check`, `api-e2e` and `api-image` to pass, and is skipped while the `AWS_DEPLOY_ROLE_ARN` repository variable is unset.
2. **Sign-in:** the job runs in the GitHub `production` environment, whose deployment branches are `main` only. The deploy role `freshcast-github-api-deploy` trusts only tokens for that environment (`repo:Hollin-A/freshcast:environment:production`). It may assume the CDK bootstrap's deploy and file-publishing roles, push to and read the `freshcast-api` repository, and get an ECR login token.
3. **Image:** it pushes the image tagged with the commit SHA, built from the layers `api-image` cached in the same run, so the pushed image is the one that was smoke-tested. A re-run skips the push, because tags are immutable. It then adds the `production-<sha>` tag (§12.4).
4. **Deploy:** if the commit is no longer the tip of `main`, the job skips the deploy and succeeds, so a slow run for an older push can't overwrite a newer one. Otherwise it runs `cdk deploy FreshcastApi --exclusively --parameters ImageTag=<sha>`. CloudFormation waits for the ECS service to be stable, and the circuit breaker rolls back tasks that can't start, so a failed rollout fails the job.
5. **Check:** it fails unless `/health/live` reports the new SHA and `/health/ready` returns 200 within about five minutes.

A `deploy-production` concurrency group runs one deploy at a time; a newer one waits instead of stopping one halfway, and replaces any older run still waiting. The job never runs migrations ([CONTRIBUTING](../CONTRIBUTING.md#infrastructure-aws-cdk)).

**Privilege:** `cdk deploy` makes changes through the bootstrap's CloudFormation execution role, which has `AdministratorAccess` by default. So the deploy role can, through CloudFormation, change almost anything in the account. Nothing in IAM limits it to `FreshcastApi`; the workflow names that stack. The control is who can merge to `main`: the ruleset on `main` (§11.2) and the `production` environment's branch rule. Narrowing the execution policy is #176.

### 12.4 API image

`apps/api/Dockerfile` builds the image Fargate runs, for ARM64 (ADR-021). It has three stages:

1. **prune:** `turbo prune @freshcast/api --docker` writes a partial monorepo with only the API, `@freshcast/db`, `@freshcast/shared` and a lockfile trimmed to match, so changes to the App's dependencies don't invalidate the install cache.
2. **build:** installs from the pruned manifests, builds the API and its workspace dependencies (including `prisma generate`), then `pnpm deploy --prod` copies the API with its production dependencies, at the lockfile's versions, and the workspace packages' built `dist/`.
3. **runtime:** `node:24-alpine`, with its Alpine packages upgraded at build time (security fixes reach Alpine before the base image is rebuilt; CI rebuilds this stage without cache so the upgrade always runs), and `tini` as PID 1, so ECS's SIGTERM reaches Node and the shutdown hooks run. It runs `node dist/main.js` as the non-root `node` user on port 4000.

The image holds no secrets or config: `DATABASE_URL`, `AUTH_SECRET` and the rest come from the environment when it starts (ADR-018). It doesn't run migrations. `@prisma/client` declares the Prisma CLI and TypeScript as peer dependencies, so they ship in the image although nothing runs them.

Images go to the `freshcast-api` ECR repository in `FreshcastShared`:

- **Immutable tags:** an image's tag is its git SHA, so a tag always names the same image, and a push that reuses one fails with `ImageTagAlreadyExistsException`. The deploy job skips the push when the tag already exists, so a re-run of the same commit works (§12.3).
- **Scan on push:** ECR's free basic scanning checks each image for known CVEs.
- **Lifecycle:** untagged images (failed or replaced pushes) expire after 1 day. Every deploy tags the image it runs `production-<sha>` (the `deploy-api` job does; a deploy by hand must too, see [CONTRIBUTING](../CONTRIBUTING.md#infrastructure-aws-cdk)), and the last 10 images with that tag are kept however many newer images are pushed, so the running image and its rollbacks can't expire. Of the other images, the last 10 are kept.
- **Retained:** deleting the stack leaves the repository and its images.

### 12.5 API service

`FreshcastApi` runs the API on ECS Fargate behind an Application Load Balancer (ADR-021 §1, #33):

```text
https://api.freshcast.site ─▶ ALB :443 (ACM certificate; :80 redirects to :443)
                                │  target group: HTTP :4000, health check GET /health/live
                                ▼
                          Fargate task (ARM64, 0.25 vCPU, 512 MiB, public IP)
                                │  outbound through the internet gateway
                                ▼
                          Neon · ECR · Secrets Manager · Claude
```

- **Network:** a VPC with two public subnets (`ap-southeast-2a`, `-2b`; an ALB needs two) and no NAT gateway (ADR-020 D5). The task has a public IP so it can reach ECR, Secrets Manager and Neon, but its security group admits only the ALB, on port 4000. VPC flow logs go to CloudWatch Logs for a month.
- **Health:** the target group checks `/health/live`, never `/health/ready`, so a database outage doesn't make ECS replace healthy tasks (ADR-023 §7). The grace period is 120s, longer than the API's startup database retries (about 55s at worst).
- **Deploys:** rolling, one task. ECS starts the new task, waits for it to pass the health check, then stops the old one (minimum 100%, maximum 200%). The deployment circuit breaker rolls back a deploy whose tasks can't start; a bad `DATABASE_URL`, for example, makes the startup database check exit the process.
- **Image:** the stack parameter `ImageTag` (a git SHA) picks the `freshcast-api` image, and `APP_VERSION` is set to the same value so `/health/live` reports it. CDK owns the tag: a deploy passes `--parameters ImageTag=<sha>` (§12.3), and a deploy without it keeps the previous value, so `cdk diff` on a pull request never shows an image change. The parameter has no default.
- **Secrets:** created by hand in Secrets Manager and only referenced by CDK (ADR-021).
  - Execution role (ECS, when a task starts): `freshcast/database-url` and `freshcast/auth-secret`, injected as `DATABASE_URL` and `AUTH_SECRET`. `AUTH_SECRET` must equal the App's (ADR-023 §10).
  - Task role (the API, while it runs): `freshcast/anthropic-api-key`, read by `SecretsService` (ADR-018). Nothing else: SES permissions come with #42 and #46.
  - ECS reads secrets only when a task starts, so a changed value needs new tasks: `aws ecs update-service --force-new-deployment` ([CONTRIBUTING](../CONTRIBUTING.md#infrastructure-aws-cdk)). `cdk deploy` with an unchanged template starts none.
  - Stacks reference each secret by its complete ARN: `config.apiEnvironments` holds the name with the 6-character suffix Secrets Manager adds (`freshcast/auth-secret-pZBxRx`). A name alone isn't safe as an ARN: Secrets Manager reads one ending in a hyphen and 6 characters as complete, so `freshcast/auth-secret` would mean a secret called `freshcast/auth`. Changing a value keeps the suffix; recreating a secret changes it, and `config.ts` must follow.
- **Logs:** the container writes to a log group named by CloudFormation (the stack's `LogGroupName` output; 30 days, retained if the stack is deleted). A fixed name would make a recreated stack fail, because the retained group would already exist.
- **Acknowledged cdk-nag findings:** open ingress on the ALB (a public API, 443 and a redirect on 80), no ALB access logs and no Container Insights (the API logs every request with its ID; both add cost; revisit with Stage 7 hardening), plain environment variables (only port and version; Fargate sets `AWS_REGION` itself), and `ecr:GetAuthorizationToken` on `*` (it has no resource-level permissions).
