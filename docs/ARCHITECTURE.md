# Freshcast — Architecture

## 1. Document Overview

How Freshcast fits together as it is today: the system's shape, the conventions every endpoint and query follows, the service algorithms, security and deployment. It records what the code can't say on its own. Endpoint contracts are in the API's OpenAPI document (`/docs`), the remaining Legacy routes in the [Legacy API reference](./API.md), the reasons behind decisions in the [ADRs](./adr/README.md), and step-by-step procedures in [CONTRIBUTING](../CONTRIBUTING.md).

---

## 2. System Architecture

```
Browser (PWA) ── HTTPS ──▶ apps/web: Next.js SSR on AWS Amplify (freshcast.site)
                             │  pages (RSC), Auth.js sign-in, Legacy API routes
                             │  /api/* paths in the migration switchboard (§5) are rewritten ─┐
                             │                                                                 ▼
                             │                     apps/api: NestJS on ECS Fargate (api.freshcast.site)
                             │                             │
                             ▼                             ▼
                    PostgreSQL (Neon) ◀────────────────────┘
                    Claude Haiku (NL parsing, Insights, chat; fallbacks: rule-based parser, templates)
                    AWS: SES (Resend fallback), Secrets Manager, CloudWatch logs
```

- **Workspace:** a pnpm workspace built with Turborepo. `apps/web` (the App), `apps/api` (the API), `packages/brand`, `packages/db` (Prisma schema, migrations, `createPrismaClient()`), `packages/shared` (Zod schemas, response types, `PROBLEM_CODES`), and `infra` (the API's AWS CDK app). Each package's `CLAUDE.md` holds its conventions.
- **Migration:** the API is replacing the Legacy API route by route (ADR-020, ADR-023). The browser keeps calling same-origin `/api/...`; the switchboard (§5) decides which side answers.

---

## 3. Data Model

The schema is `packages/db/prisma/schema.prisma`. The decisions behind it:

- **`@db.Date`** for sales dates: a calendar date in the Business's timezone, no time component (ADR-013)
- **Business isolation:** every data table has a `businessId` foreign key (Sales items through their Sales entry); in the API the scoped Prisma client adds it to every query (§4, ADR-025)
- **Multiple entries per day:** no unique constraint on `(businessId, date)` for SalesEntry (ADR-014)
- **Insight dedup:** `@@unique([businessId, date, type])` on DailyInsight prevents duplicates
- **Cascade deletes:** SalesItem cascades from SalesEntry; all business data cascades from Business
- **Query indexes:** `SalesEntry (businessId, date)` serves the business-scoped date-range queries behind the dashboard, history, export, analytics, predictions, insights, chat and weekly email. `SalesItem (salesEntryId)` serves loading items for those entries. `Product` lookups by `businessId` use the `(businessId, name)` unique index. `DailyInsight` and `DemandForecast` have their own `(businessId, date)` indexes. Not indexed, on purpose: `SalesItem.productId` (only checked when a product row is deleted) and `Account`/`Session.userId` (unused with JWT sessions).
- **Migrations:** every schema change is a Prisma migration; how to make and apply one is in [CONTRIBUTING](../CONTRIBUTING.md#database-schema-changes).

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

### Session in the API

Until Stage 6, the API doesn't sign anyone in. It reads the App's Auth.js session cookie, which reaches it through the App's `/api/*` proxy because the cookie is host-only.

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

`src/database/unscoped-uses.test.ts` holds the same list and fails when another file injects `PrismaService` or builds a Prisma client. Add a row to both when a job that works across businesses lands, such as the Weekly summary. The e2e tests in `apps/api/test/` use `PrismaService` to seed and empty their database.

### Rate Limiting

**Legacy API.** In-memory sliding window rate limiter (`apps/web/src/lib/rate-limit.ts`):
- Signup: 10 per IP per hour
- Forgot password: 3 per email per hour (silently drops excess to prevent enumeration)

**NestJS API** (`apps/api/src/rate-limit`, ADR-023 §9). `@nestjs/throttler` behind `RateLimitGuard`:
- **One global guard.** `RequestGuard` (`src/guards/`) is the only `APP_GUARD`. It runs `SessionGuard` and then `RateLimitGuard`, so the order doesn't depend on module imports.
- **Keyed by business** when signed in, by user before onboarding, and by client IP otherwise. Requests `SessionGuard` rejects are counted too, by client IP; over the limit they get `429` instead of `401`.
- **Per-route limits sized to cost**: `standard` (120 per minute) on every route, and `@RateLimit("costly")` (30 per hour) on routes that can call Claude on every request; a route that stores and reuses Claude's result, such as `GET /dashboard`, keeps `standard`. Each route keeps its own count. Health routes use `@SkipThrottle()`.
- **Sliding window** (`blockDuration: 0`): a request over the limit is refused until the oldest counted request expires, and refused requests aren't counted.
- **Client IP**: requests through the App's `/api/*` proxy reach the ALB from the App's servers, so the proxy sends the browser's IP in `X-Freshcast-Client-IP` with `PROXY_SECRET` in `X-Freshcast-Proxy-Secret`. The API uses that IP only when the secret matches. Otherwise `trust proxy` is set to one hop, so the IP comes from the entry the ALB appends to `X-Forwarded-For`.
- **Responses** carry `X-RateLimit-Limit`/`-Remaining`/`-Reset`. Over the limit: `429 RATE_LIMITED` Problem Details with `Retry-After` in seconds.
- **In-memory storage** is correct only while the service runs one ECS task; with more, each task allows the full limit. A shared Redis store comes with the second task (ADR-020 D8).


## 5. API Contracts

Endpoint-level contracts are in the API's OpenAPI document (Swagger UI at `/docs`, JSON at `/docs/json`), generated from the code. This section records the conventions every endpoint follows.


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

During the migration (ADR-023 §3), the browser keeps calling same-origin `/api/...`, and the App forwards switched paths to the API. The list lives in `apps/web/src/lib/api-switchboard.ts`, and `next.config.ts` turns it into `beforeFiles` rewrites to `API_URL`:

| App path | API path | Slice |
|---|---|---|
| `/api/health/:path*` | `/health/:path*` (`live`, `ready`) | #35 |
| `/api/products/:path*` | `/products`, `/products/:id` | #36 |
| `/api/business` | `/me/business` | #36 |
| `/api/account` | `/me` (`DELETE`) | #36 |
| `/api/sales/*` | `/sales/*` (list, save, delete, export; `parse` since #38) | #37, #38 |
| `/api/dashboard` | `/dashboard` | #39 |

- **Switch:** a slice adds its entry in the same App deploy that moves its callers. `beforeFiles` rewrites run before the filesystem, so the entry wins over a Legacy route that still exists.
- **Rollback:** revert the entry while the Legacy route still exists.
- **Delete:** remove the Legacy route once the App no longer calls it.
- **Fixed at build time.** Next.js reads rewrites during `next build`, so a new `API_URL` takes effect only when the App is built again. A production build without `API_URL` fails.
- **Order.** `proxy.ts` runs before the rewrites. Request headers it sets, such as `x-request-id`, reach the API, and its session check applies to switched paths unless they are public (see Route Protection).
- **Page reads.** Rewrites only serve the browser, so Server Components call the API directly through `serverApiRequest()` in `apps/web/src/lib/server-api.ts`: `API_URL` plus the API path, with only the request's Auth.js session cookies forwarded. `getMyBusiness()` reads `GET /me/business`, returns `null` for `403 BUSINESS_REQUIRED`, and is cached per request so a layout and its page share one call. `(app)` pages and their layout get their data from loaders in `apps/web/src/lib/loaders/`, which own the sign-in and onboarding redirects, so a page only renders and switching the remaining reads to the API (#43) touches only the loaders.


### Request logging

Every API request produces one `request completed` log line with `method`, `path`, `status`, `durationMs` and the request ID. It's logged at `info`, `warn` (4xx) or `error` (5xx).

- **`apps/web/src/proxy.ts`** assigns the request ID for `/api/*`. It reuses a well-formed incoming `x-request-id` (letters, digits, `.`, `_`, `-`, up to 128 characters) or generates a UUID. It passes the ID to the route as a request header and returns it on the response. Requests the proxy rejects (401) are logged there with `handledBy: "proxy"`.
- **`withRequestLogging`** (`apps/web/src/lib/request-logging.ts`) wraps every route handler export. It runs the handler inside a request context, so any `logger` call made while handling the request is tagged with the same ID. It times the request and writes the summary line. An unhandled error is logged and returned as the standard 500 envelope.
- **Not logged:** query strings and request/response bodies, which can contain tokens or personal data. Only the path is logged.
- **Format:** in production (`NODE_ENV=production`) each line is a single JSON object, `{ level, timestamp, context, message, requestId?, data? }`, so CloudWatch can filter on fields (e.g. `$.data.status >= 500`). Local development keeps the colored format, with a short `[req:xxxxxxxx]` tag.

**The API.** The same request-ID rule and log format, provided by global framework components instead of per-route wrappers. Responses follow ADR-023 rather than the Legacy envelope:
- **Responses are unwrapped.** A controller's return value is the response body. Paginated lists return `paginated(items, meta)`, which is `{ items, meta: { total, limit, offset } }`. Deletes use `@HttpCode(204)`.
- **`ApiExceptionFilter`** turns every error into RFC 9457 Problem Details (`application/problem+json`): `{ type, title, status, detail, code, errors? }`. Throw `ApiException(code, detail, status, { title?, errors?, extensions? })` for expected errors; `code` must be a key of `PROBLEM_CODES` in `@freshcast/shared`, which the OpenAPI docs list, and `extensions` adds extra members to the problem. They're logged at `warn` (4xx) or `error` (5xx). Nest's own HTTP errors map by status (404 → `NOT_FOUND`, 400 → `VALIDATION_ERROR`, ...). Anything else is logged with its stack and returned as `500 INTERNAL_ERROR`.
- **Validation** (`ZodRequestPipe`, ADR-020 D4). Every `@Body()`, `@Query()` and `@Param()` is typed with a DTO made by `createZodDto(schema)` from nestjs-zod, usually from a schema in `@freshcast/shared`. Invalid input returns `400 VALIDATION_ERROR` with `errors` keyed by field path (`"items.0.quantity"`), or by source (`"body"`) for the whole input. An input typed as a primitive, such as `@Param("id") id: string`, fails with a 500, so nothing reaches a handler unvalidated. Custom parameter decorators are skipped.
- **Response schemas.** `@ZodResponse({ status, type: SomeDto })` declares a route's success response: the return value is parsed with the schema (unknown fields are stripped, so internal fields can't leak), TypeScript checks the handler's return type against it, and it appears in the docs. A response that breaks its schema is logged and returned as `500 INTERNAL_ERROR`. `@ApiProblemResponse(status, description, type?)` documents an error response as `application/problem+json`. The filter, pipe and serializer are registered together as `HTTP_PIPELINE` in `src/common/http-pipeline.ts`.
- **OpenAPI** (`src/openapi/`). Swagger UI at `/docs` and the OpenAPI 3.1 document at `/docs/json`, generated from the DTOs and decorators with `@nestjs/swagger` and nestjs-zod's `cleanupOpenApiDoc()`. Public in every environment. Every route documents a Problem Details 500, and the `ProblemDetailsDto` schema lists every `code`.
- **Authentication** (`src/auth/`, see §4). A global `SessionGuard` requires a valid session on every route; `@Public()` on a route or controller opts out, and in OpenAPI gives it an empty security requirement.
- **`nestjs-pino`** (`src/logging/logging.module.ts`) assigns the request ID, writes the `request completed` line and tags every log line with `requestId` through AsyncLocalStorage. Only the request ID, and once `SessionGuard` accepts a session the `businessId`, are bound to log lines, never request headers. Development uses `pino-pretty`. Errors use pino's `err` field (`type`, `message`, `stack`).
- **Health** (`src/health/`, ADR-023 §7). `GET /health/live` returns `{ status, version, uptimeSeconds }` and never touches a dependency; the ALB checks it, so a database outage doesn't make ECS replace healthy tasks. It isn't logged. `GET /health/ready` pings the database through `@nestjs/terminus` (3s timeout) and returns `{ status, checks }`, or `503 SERVICE_UNAVAILABLE` Problem Details with each check's status; the deploy pipeline and monitoring use it. Both are `@Public()`. `version` is `APP_VERSION` (the git SHA in deploys) or the `package.json` version.
- **Startup database check.** `PrismaService` runs `SELECT 1` before the API listens, retrying 5 times with exponential backoff (2s to 16s, 5s connection timeout, about 55s at worst). A brief outage or Neon cold start is ridden out; a database that stays unreachable, such as a wrong `DATABASE_URL`, stops the task so the deploy fails and ECS rolls back.


## 6. Core Services

### 6.1 Sales Parser (ADR-003, ADR-011)

Two parsers with automatic fallback, in the API's `src/sales/`; `POST /sales/parse` runs them and nothing is saved until the Vendor confirms.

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

**Rule-Based Parser** (`rule-based-parser.ts`) — Fallback when Claude gives no usable reply
- Tokenizes by commas and "and"
- Extracts quantity (number), unit (word-boundary regex), product name (remainder)
- Fuzzy matches against product catalog via `product-matcher.ts`
- Handles: "a dozen" → 12, "half kg" → 0.5, duplicate merging
- Unit regex uses word boundaries to avoid matching inside product names

**Product Matcher** (`product-matcher.ts`)
- Priority: exact → normalized (strip plural) → substring → Levenshtein (≤2) → unmatched

### 6.2 Prediction Engine (ADR-006, ADR-015)

`forecast-model.ts` in the API's `src/forecasts/`: statistical demand prediction with holiday awareness. The Legacy weekly email keeps its own copy in `services/prediction-engine.ts` until #42.

**Algorithm:** Weighted blend of weekday pattern (60%) + recent trend (40%), then holiday multiplier applied.
- Weekday signal: average of last 4 same-weekday occurrences
- Recent signal: average of last 7 days
- Holiday multiplier: closed (0.3), low (0.6), pre-holiday (1.2), post-holiday (1.1)
- Confidence: based on data volume (5/15/30 thresholds) adjusted by coefficient of variation
- Minimum: 5 sales entries before predictions activate
- Time horizons: next day + next 7 days
- Region-based holiday data from `holidays.ts`

### 6.3 Insight Generator (ADR-005, ADR-011)

`src/insights/` in the API: LLM-powered with template fallback.

**LLM mode:** Sends aggregated analytics data to Claude, asks for 3-5 natural language insights as JSON. Cached in DB with `generationMethod: "llm"`.

**Template mode (fallback):** 5 insight types:
- TREND: per-product week-over-week change (≥10%)
- COMPARISON: overall week-over-week total
- TOP_PRODUCTS: top 3 concentration percentage
- SUMMARY: weekly aggregate stats
- SUMMARY: strongest/weakest weekday

**Caching:** Generated once per business per day. `@@unique([businessId, date, type])` prevents duplicates. `skipDuplicates: true` on insert handles concurrent requests.

### 6.4 Chat Context Builder (ADR-012)

`services/chat-context.ts` — Queries all relevant business data and formats as structured text for Claude.

Includes: today's sales, weekly totals by product, previous week comparison, weekday patterns, product list. Sent as the user message alongside the conversation history.

### 6.5 Weekly Summary Email

`services/weekly-email.ts` composes a per-business weekly digest (last week's totals + week-ahead forecast) and sends via `lib/email.ts` (SES primary, Resend fallback). Triggered by `POST /api/email/weekly-summary`, which fans out across every business with `weeklyEmailEnabled: true`.

**Status: not operational (paused).** No scheduler invokes the route, and the Settings toggle is hidden until the feature is rebuilt.
- Planned redesign ([#42](https://github.com/Hollin-A/freshcast/issues/42)): EventBridge Scheduler (hourly, IAM-authorized, defined in code) → SQS (one message per business, with a dead-letter queue and alarm) → a NestJS worker. Each business is sent at its local Monday 07:00, guarded by a unique `(businessId, isoWeek)` sent record so retries can't double-send.

The route never throws on per-business failure; it logs and continues, returning a `{ sent, failed, total }` summary so a single bad recipient doesn't block the rest.

### 6.6 Date Utilities (ADR-013)

All date logic uses the Business's timezone. The Legacy API's helpers in `apps/web/src/lib/dates.ts` are frozen (ADR-023 §4); the API uses `apps/api/src/calendar/`:

- **`Clock`** is the only place the API reads "now". `CalendarModule` provides `SystemClock`; tests replace it with a `FixedClock` (`overrideProvider(Clock)`, or `createE2eApp({ clock })`), so the global clock, session expiry and log timestamps stay real. A lint rule rejects `new Date()` and `Date.now()` elsewhere in `src/` (the logger's timestamp is the one exception, disabled on its line). It catches reading "now", not `new Date(value)`, so review still watches for dates formatted from a `Date`.
- **`BusinessDate`** is a branded `YYYY-MM-DD` string with `parse`, `is`, `addDays`, `daysOf(window)` (every date of a `DateWindow`), `weekday` (0 = Sunday), `compare`, and `toDbDate`/`fromDbDate` for Prisma's `@db.Date` (UTC midnight). Data access code converts explicitly; there is no Prisma extension for it.
- **`BusinessCalendar.forBusiness({ timezone })`** reads the Clock once and returns a `CalendarSnapshot`: `today`, `tomorrow` (the Next-day forecast date), `weekAhead()` (the 7 dates starting tomorrow), `isFuture(date)`, `trailing(days, { weeksBack })` and `daysOf(window)`. Windows are inclusive `{ from, to }`; `trailing(7)` is 6 days ago through today, and `trailing(7, { weeksBack: 1 })` the week before. Call it once per request and pass the snapshot down, so "today" can't change mid-request.
- `BusinessCalendar` is a singleton, so services that inject it stay singletons. An unknown timezone throws a `RangeError` (a 500) rather than falling back to UTC. Timezones are checked when the Business is created (`Intl.DateTimeFormat`), so a bad one is a data bug.

### 6.7 LLM module (API)

The Legacy services above call Claude through `apps/web/src/lib/claude.ts`, which returns `null` for every failure. The API's features call it through `apps/api/src/llm/` instead:

- **`LlmService.generate({ feature, system, messages, schema?, maxTokens })`** is the port. It returns `{ ok: true, value, usage }` or `{ ok: false, reason }`, where `reason` is `unconfigured` (no API key), `upstream` (the API failed or the deadline passed), `invalid_output` (an empty reply, not JSON, or JSON that breaks `schema`), `refused` (`stop_reason: "refusal"`) or `disabled` (the feature's kill switch is off, so Claude isn't called). Expected failures are never thrown. Messages are text only.
- **Kill switches** ([ADR-026](adr/026-feature-flags-and-kill-switches.md)). Each `LlmFeature` maps to a `*_ENABLED` env var in `llm.config.ts`, so a new feature needs a switch to typecheck. At boot the API logs one `Kill switches off` warning naming each switch that is off. A `disabled` call logs `llm.call` at `info`, with no tokens. Health checks ignore the switches. [CONTRIBUTING](../CONTRIBUTING.md#turn-off-a-dependency) has the procedure.
- **Output checking keeps Legacy behaviour (ADR-023 §2).** With a `schema`, the JSON is read from the first code fence or the whole reply (`json-output.ts`) and checked with `safeParse`; the schema must be no stricter than the Legacy caller was. Without one (Chat) the value is the reply text.
- **Deadline.** Each call gets 20s, retries included, so a fallback runs well before the ALB's 60s idle timeout. The SDK retries up to twice, and its timeout applies to each attempt, so retries only fit after fast failures (429, 5xx, a dropped connection). `LlmService` aborts the call when the 20s pass and returns `upstream`, even if the adapter ignores the abort.
- **`llm.call` log line.** One per call, at `info` on success or `disabled` and `warn` on any other failure: `data: { feature, model, outcome, inputTokens, outputTokens, latencyMs }` (tokens are `null` when no reply came back), plus `businessId` from the request context. The prompt and reply are never logged.
- **Adapters.** `LlmAdapter` is the injection token. `AnthropicAdapter` is the only file that imports `@anthropic-ai/sdk` (a lint rule enforces it). It resolves `ANTHROPIC_API_KEY` once at startup through `SecretsService`; without a key the API still starts, logs one warning and every call returns `unconfigured`. `FakeLlmAdapter` is the scripted test double (see [Testing](TESTING.md#api-tests)).
- **Config** (`llm.config.ts`): the model (`claude-haiku-4-5-20251001`, the Legacy snapshot), the deadline, the retry count and each feature's kill switch.
- **Feature modules own the rest.** Each imports `LlmModule` and owns its prompt, schema and fallback, and returns how its result was made (`parseMethod` or `generationMethod`), so a controller makes one call. The fallbacks stay as they are: Natural language falls back to the rule-based parser; Insights to templates; Chat answers 503 Problem Details (`FEATURE_DISABLED` when its switch is off, `SERVICE_UNAVAILABLE` otherwise).

### 6.8 Sales history (API)

The Legacy API totals Sales items separately in each service. The API has one read path in `apps/api/src/sales-history/`, and each slice that moves uses it and deletes its Legacy copy.

- **`SalesHistory.read(window)`** takes a `DateWindow` from `BusinessCalendar` (both ends included, for example `trailing(7)`) and returns `{ byProduct, byDay, byProductByDay }`. `byDay` and each Product's `daily` have one number for every day of the window, 0 when nothing sold. Products appear in the order they're first seen. To compare two weeks, call it twice in parallel; weekday totals come from `byDay` with `BusinessDate.weekday`.
- **One query, through the scoped client.** A single `salesEntry.findMany` selects only the date, each Sales item's Product, quantity and unit, and the Product's name and default unit. The Business comes from the scoped client (ADR-025), never from an argument. No `groupBy` (it can't group Sales items by their entry's date) and no raw SQL (it would skip the scope).
- **Totalling is a pure function** (`sales-totals.ts`), unit tested without a database.
- **Kept from the Legacy API (ADR-023 §2):** quantities are not rounded (each caller rounds as its Legacy copy did), a Product's unit is the first one seen (the Sales item's unit, else the Product's default unit), and quantities in different units are added together. Rows are read in date and creation order, so "first seen" is the same on every read.
- **Not here:** the paginated Sales list and CSV export, and the Forecast readiness count and 60-day per-entry read, which `Forecaster` makes itself.

---

## 7. Frontend Architecture

- **State:** React Query for server state, react-hook-form + Zod for forms, local state for chat (ephemeral, last 8 messages). No global store.
- **i18n:** `next-intl`; strings live in `apps/web/src/messages/en.json`. Adding a language means a new `messages/{locale}.json` and an entry in `apps/web/src/i18n/request.ts`.
- **PWA:** `apps/web/src/app/manifest.ts`, and a network-first service worker (`public/sw.js`) with an offline fallback page.

---

## 8. Security

- Passwords: bcrypt cost factor 12
- Sessions: JWT via Auth.js (30-day expiry, the Auth.js default, renewed as it's used). The NestJS API verifies the same cookie (§4)
- CSRF: Auth.js built-in
- Rate limiting: in-memory sliding window on auth endpoints (signup 10/IP/hr, forgot-password 3/email/hr), and AI chat (20/hr). The API limits Sales parsing to 30/hr per Business (`@RateLimit("costly")`, §4)
- Input validation: Zod schemas on all API inputs
- Input sanitization: `sanitizeText()` in `@freshcast/shared` (`packages/shared/src/text.ts`) strips HTML tags from user-facing text (business name, Product names, a Sales entry's `rawInput`)
- SQL injection: Prisma parameterized queries
- XSS: React default escaping + sanitization above
- Data isolation: every query scoped to `businessId` from session; in the API, enforced by the scoped Prisma client ([§4](#business-isolation-in-the-api), ADR-025)
- Product ownership: verified before creating SalesItems (in the API, by the scoped client on every write that stores a `productId`)
- Timezone validation: IANA string validated server-side via `Intl.DateTimeFormat`
- Atomic operations: sales updates wrapped in `$transaction`
- Tokens: email verification tokens expire after 24 hours, password reset tokens after 1 hour; reset tokens are deleted atomically before the password update
- Email enumeration: `forgot-password` always returns the same success message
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
| AWS Secrets Manager | Vendor API keys + cron secret (3 secrets) | ~$0.40/month/secret + per-call charges |
| Resend | Fallback email delivery | Free tier (3000/month) |
| Sentry | Error tracking | Free developer tier |

---

## 10. Environment Variables

Locally, the App reads `apps/web/.env`, the API reads `apps/api/.env` and Prisma commands read `packages/db/.env`. Each committed `.env.example` lists its variables, says which are required and what happens when an optional one is unset; the API validates its own at startup (`apps/api/src/config/env.schema.ts`). Two rules span packages: `AUTH_SECRET` must be the same in the App and the API, and `API_URL` is read at build time, so changing it needs a rebuild.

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

Each setting's reason is a comment beside it; this section maps where things are defined and the rules that span files. Procedures (preview branches, rollback, migrations, `cdk deploy`, rotating secrets) are in [CONTRIBUTING](../CONTRIBUTING.md).

### 11.1 Where it's defined

| What | Defined in | Deployed by |
|---|---|---|
| Task graph | `turbo.json` | n/a |
| CI and the API deploy | `.github/workflows/ci.yml` | n/a |
| The App | `amplify.yml`, `apps/web/scripts/materialize-next-aliases.mjs` | Amplify, on every merge to `main` |
| The App's post-deploy smoke check | `.github/workflows/smoke-web.yml` | n/a |
| Issues for failed runs on `main` | `.github/workflows/main-failure-alert.yml` | n/a |
| The API image | `apps/api/Dockerfile` | CI's `deploy-api` job |
| `FreshcastApi`: VPC, ALB, ECS Fargate service, `api.` record | `infra/lib/api-stack.ts`, `infra/lib/config.ts` | CI's `deploy-api` job; by hand only as break-glass |
| `FreshcastShared`: the `freshcast-api` ECR repository | `infra/lib/shared-stack.ts` | By hand, after its pull request merges |
| `FreshcastAccount`: GitHub OIDC, CI's roles, the cost budget | `infra/lib/account-stack.ts` | By hand, so CI can't change its own permissions |

Outside code: the Amplify App and its environment variables, the `freshcast.site` hosted zone (registered at Namecheap, delegated to Route 53, shared with Amplify), the Secrets Manager secrets, the `/freshcast/budget-alert-email` SSM parameter, and the ruleset on `main`. Stacks reference them and never create them.

`turbo.json` can't hold comments: `envMode: loose` passes the full environment to tasks, `.env*` files are build inputs, and `synth` and the API's `test:e2e` are uncached because their results depend on AWS and a database.

### 11.2 CI and branch rules

- **Jobs filter, the trigger doesn't.** A `changes` job sorts a pull request's files into areas and each job runs only for its area. A skipped job counts as passing for a required check, which a workflow that never starts wouldn't. Markdown-only pull requests run just `scope-guard` and `pr-body`.
- **Required on `main`** (repository ruleset, not in code): `check`, `storybook`, `e2e`, `api-e2e`, `scope-guard` and `pr-body`. Force-pushes and branch deletion are blocked. `scope-guard` also runs as `scope-guard-main` from `main`'s workflow, so a pull request that edits `ci.yml` can't skip it ([CONTRIBUTING](../CONTRIBUTING.md#ui-only-branches)).
- **No AWS keys in CI.** GitHub OIDC gives each job a short-lived token. `infra-diff` assumes a read-only role that trusts only this repository's pull requests; `deploy-api` assumes the deploy role, which trusts only the `production` GitHub environment, limited to `main`.
- **Merge rights are the control.** `cdk deploy` acts through the bootstrap's CloudFormation execution role, which has `AdministratorAccess` by default, so nothing in IAM limits the deploy role to `FreshcastApi`. Narrowing it is [#176](https://github.com/Hollin-A/freshcast/issues/176).

### 11.3 AWS Amplify (production)

- **The SSR runtime doesn't get Amplify's environment variables.** `amplify.yml` writes an allowlist into `apps/web/.env.production` at build time (§10, ADR-017). A new variable the App reads at runtime must be added to that allowlist.
- **`node_modules` is hoisted** (`nodeLinker: hoisted`, mirrored in `.npmrc`): Amplify's SSR runtime can't load pnpm's symlinked layout.
- **Turbopack's alias symlinks break** when Amplify flattens the app root, so `materialize-next-aliases.mjs` replaces them with copies after `next build`. Recheck it on Next.js upgrades.
- **`appRoot: apps/web`** must match the `AMPLIFY_MONOREPO_APP_ROOT` variable in the Amplify console.
- **Every deploy is smoke-checked, because CI can't reproduce this runtime.** The App sends the commit it was built from as `X-Freshcast-Version` (`APP_VERSION`, set in `amplify.yml`). On each push to `main`, `smoke-web` waits up to 25 minutes for the App at the `APP_URL` repository variable to serve that commit, then checks that `/login`, `/api/auth/csrf` (a route handler that loads Prisma) and `/api/health/live` return 200. A failed run opens a `main-failing` issue (`main-failure-alert`), as a failed CI run on `main` does; a newer push cancels the wait.

### 11.4 The API in AWS

```text
https://api.freshcast.site ─▶ ALB :443 (ACM certificate; :80 redirects to :443)
                                │  health check GET /health/live
                                ▼
                          Fargate task (ARM64, public IP, no NAT gateway)
                                │
                                ▼
                          Neon · ECR · Secrets Manager · Claude
```

One AWS account in `ap-southeast-2`, one task, rolling deploys with the circuit breaker on. A push to `main` that changes the API, the packages it builds from, `infra/`, dependencies or `ci.yml` deploys it: `deploy-api` pushes the image built and smoke-tested in the same run, then deploys only if its commit is still the tip of `main`, and fails unless `/health/live` reports the new SHA and `/health/ready` returns 200.

- **Build once, deploy many.** Each commit's image is built once and tagged with its SHA; tags are immutable. The deploy adds `production-<sha>`, which the ECR lifecycle rule keeps, so rollbacks can't expire.
- **`ImageTag` is a stack parameter.** Only the deploy passes it, so `cdk diff` on a pull request never shows an image change.
- **Liveness and readiness differ.** The ALB checks `/health/live`, so a database outage doesn't make ECS replace healthy tasks; the deploy check also needs `/health/ready`.
- **Nothing runs migrations.** Not the build, the image or the deploy; applying one is a deliberate step ([CONTRIBUTING](../CONTRIBUTING.md#database-schema-changes)).
- **Secrets are created by hand and referenced by complete ARN** (name plus Secrets Manager's 6-character suffix, in `config.ts`). ECS reads them only when a task starts, so a changed value needs a forced new deployment.
- **Synth never calls AWS.** Lookups are committed in `infra/cdk.context.json`, and every synth runs cdk-nag and CloudFormation validation. Acknowledge a finding only on its construct, with its reason.
- **Tags:** `project=freshcast` and `stage` on every taggable resource, for cost tracking.
- **Staging** is deferred (ADR-021 §4): it will be a second entry in `config.apiEnvironments` and a second `FreshcastApi` stack.
