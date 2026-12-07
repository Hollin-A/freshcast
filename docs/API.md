# Freshcast API Documentation

> **This document describes the Legacy API**, the Next.js route handlers in `apps/web/src/app/api`. They are being replaced by the NestJS API, which follows the conventions in [ADR-023](adr/023-api-contract-owned-by-nestjs.md) and is documented by its OpenAPI document as endpoints ship. A route stays documented here until its Legacy handler is deleted. The `/api/*` paths the App already forwards to the API are listed in the migration switchboard ([Architecture §5](ARCHITECTURE.md#migration-switchboard)).

All API routes are prefixed with `/api`. Authenticated routes require a valid JWT session (via NextAuth.js).

## Response format

Every JSON route returns a standard envelope.

**Success:** the payload is in `data`. List endpoints may add `meta` (for example, pagination).

```json
{ "data": { }, "meta": { } }
```

**Error:**

```json
{ "error": { "code": "ERROR_CODE", "message": "Human-readable message", "details": {} } }
```

**The response examples in this document show the value of `data`.** Where a response has `meta`, it's shown separately.

Routes that don't return JSON are excluded from the envelope:
- `GET /api/auth/verify-email` redirects.
- `/api/auth/[...nextauth]` responses are controlled by Auth.js.

The client helper `apiFetch` (`apps/web/src/lib/api-client.ts`) unwraps `data` and throws `ApiRequestError` (with `status`, `code` and `details`) for error responses.

---

## Table of Contents

- [Response format](#response-format)
- [Authentication](#authentication)
- [Sales](#sales)
- [Analytics & Insights](#analytics--insights)
- [AI Chat](#ai-chat)
- [Email (Cron)](#email-cron)
- [Demo Data](#demo-data)
- [Data Models](#data-models)
- [Security Notes](#security-notes)

---

## Authentication

### `POST /api/auth/signup`

Creates a new user account and sends a verification email.

**Auth required:** No  
**Rate limit:** 10 requests per IP per hour

**Request body:**
```json
{
  "name": "string (1–100 chars)",
  "email": "valid email",
  "password": "string (min 8 chars)"
}
```

**Response `201`:**
```json
{ "message": "Account created successfully" }
```

**Error codes:** `RATE_LIMITED` (429), `VALIDATION_ERROR` (400), `CONFLICT` (409 — email already in use), `INTERNAL_ERROR` (500)

---

### `GET /api/auth/verify-email`

Verifies a user's email address using a token sent in the welcome email.

**Auth required:** No

**Query params:**
| Param | Type | Description |
|-------|------|-------------|
| `token` | string | Verification token |
| `email` | string | User's email address |

**Response:** Redirects to `/settings?verified=true`

**Error codes:** `VALIDATION_ERROR` (400 — invalid or expired token), `INTERNAL_ERROR` (500)

---

### `POST /api/auth/send-verification`

Resends the email verification link to the authenticated user.

**Auth required:** Yes

**Request body:** None

**Response `200`:**
```json
{ "message": "Verification email sent" }
```

**Error codes:** `UNAUTHORIZED` (401), `INTERNAL_ERROR` (500)

---

### `POST /api/auth/forgot-password`

Sends a password reset link. Always returns success to prevent email enumeration.

**Auth required:** No  
**Rate limit:** 3 requests per email per hour

**Request body:**
```json
{ "email": "valid email" }
```

**Response `200`:**
```json
{ "message": "If an account exists, a reset link has been sent." }
```

**Error codes:** `VALIDATION_ERROR` (400), `INTERNAL_ERROR` (500)

---

### `POST /api/auth/reset-password`

Resets the user's password using a valid reset token (1-hour expiry).

**Auth required:** No

**Request body:**
```json
{
  "email": "valid email",
  "token": "reset token",
  "password": "string (min 8 chars)"
}
```

**Response `200`:**
```json
{ "message": "Password reset successfully. You can now log in." }
```

**Error codes:** `VALIDATION_ERROR` (400 — invalid/expired token), `INTERNAL_ERROR` (500)

---

### `GET /POST /api/auth/[...nextauth]`

NextAuth.js catch-all handler. Manages sign-in, sign-out, and session callbacks.

- **Strategy:** JWT
- **Provider:** Credentials (email + bcrypt password)
- **Session shape:** `{ user: { id, email, name } }`

---

## Sales

> Every App `/api/sales` path, `parse` included, goes to the API's `/sales` endpoints through the [migration switchboard](ARCHITECTURE.md#migration-switchboard) (#37, #38); their contract is in the API's OpenAPI document (`/docs`). `POST /sales/parse` takes the same body and returns the same fields without the `{ data }` envelope, and its errors are Problem Details. The Legacy route below is no longer reached, and #38's delete step removes it.

### `POST /api/sales/parse`

Parses a Vendor's Natural language text into suggested Sales items, matched to the Business's active Products. Claude parses first; if it has no API key, fails or gives no list, the rule-based parser does. Nothing is saved.

**Auth required:** Yes. **Rate limit:** 30 an hour per Business.

**Request body:**
```json
{ "text": "string (1–1000 chars)" }
```

**Response `200`:**
```json
{
  "data": {
    "parsed": [
      {
        "rawText": "12kg tomatoes",
        "product": "Tomatoes",
        "productId": "string | null",
        "quantity": 12,
        "unit": "kg",
        "matched": true,
        "status": "ok | ambiguous",
        "clarification": "string (only with ambiguous)"
      }
    ],
    "unmatched": ["string"],
    "parseMethod": "llm | rule-based"
  }
}
```

`status` and `clarification` come only from Claude. A line that matched no Product has `productId: null` and its name in `unmatched`.

**Error codes:** `UNAUTHORIZED` (401), `VALIDATION_ERROR` (400), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500)

---

## Analytics & Insights

### `GET /api/dashboard`

Returns all data needed to render the main dashboard in a single request.

**Auth required:** Yes

**Response `200`:**
```json
{
  "hasAnySales": true,
  "totalEntries": 42,
  "todaySummary": { ... },
  "weekSummary": { ... },
  "topProducts": [ { "productId": "...", "name": "...", "totalQuantity": 120 } ],
  "forecast": {
    "predictions": [...],
    "dataPoints": 14,
    "holiday": null
  },
  "weeklyForecast": { ... },
  "insights": [...],
  "lastUpdated": "ISO timestamp"
}
```

Data is aggregated in parallel from sales, forecast, and insight services.

**Error codes:** `UNAUTHORIZED` (401), `INTERNAL_ERROR` (500)

---

### `GET /api/insights`

Returns or generates AI-powered daily insights for the business (TREND, COMPARISON, TOP_PRODUCTS, SUMMARY types).

**Auth required:** Yes

**Response `200`:**
```json
{
  "date": "YYYY-MM-DD",
  "insights": [...],
  "generatedAt": "ISO timestamp"
}
```

**Error codes:** `UNAUTHORIZED` (401), `INTERNAL_ERROR` (500)

---

### `GET /api/predictions`

Returns demand forecasts for the next day or week.

**Auth required:** Yes  
**Minimum data required:** 5 days of sales history

**Query params:**
| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `horizon` | `"day" \| "week"` | `"day"` | Forecast horizon |

**Response `200` (horizon=day):**
```json
{
  "forecastDate": "YYYY-MM-DD",
  "predictions": [
    { "productId": "string", "predictedQuantity": 15, "confidence": 0.82 }
  ],
  "dataPoints": 14,
  "generatedAt": "ISO timestamp"
}
```

**Response `200` (horizon=week):**
```json
{
  "weekStart": "YYYY-MM-DD",
  "weekEnd": "YYYY-MM-DD",
  "predictions": [...],
  "generatedAt": "ISO timestamp"
}
```

**Error codes:** `UNAUTHORIZED` (401), `INSUFFICIENT_DATA` (422 — fewer than 5 days of data), `VALIDATION_ERROR` (400 — invalid horizon), `INTERNAL_ERROR` (500)

---

## AI Chat

### `POST /api/chat`

Sends a message to the Freshcast AI assistant. The assistant answers questions about the business's own sales data.

**Auth required:** Yes

**Request body:**
```json
{
  "message": "string (1–500 chars)",
  "history": [
    { "role": "user | assistant", "content": "string" }
  ]
}
```

Up to 10 prior messages may be included in `history`.

**Response `200`:**
```json
{ "response": "AI-generated text response" }
```

**Behaviour:** Powered by Claude. The system prompt restricts the model to answering only from provided sales context, keeps answers concise (2–3 sentences), uses specific numbers, and frames predictions as guidance rather than certainty. Max response: 512 tokens.

**Error codes:** `UNAUTHORIZED` (401), `VALIDATION_ERROR` (400), `SERVICE_UNAVAILABLE` (503 — Claude API unavailable), `INTERNAL_ERROR` (500)

---

## Email (Cron)

### `POST /api/email/weekly-summary`

Triggers weekly summary emails for every business with `weeklyEmailEnabled: true`.

**Status:** not currently invoked. No scheduler is configured, and requests without a login session are rejected by `apps/web/src/proxy.ts` before reaching the route. The feature is being rebuilt on a scheduled job queue (#42).

**Auth required:** No session — instead, a shared secret is required when one is configured.

**Authorization:**
- If a `CRON_SECRET` is resolvable (env first, then AWS Secrets Manager `freshcast/cron-secret`), the request must include `Authorization: Bearer <CRON_SECRET>`. Requests without a matching bearer token are rejected with 401.
- If no `CRON_SECRET` is configured (e.g. local dev), the route accepts the request without auth.

**Request body:** None

**Response `200`:**
```json
{
  "sent": 4,
  "failed": 0,
  "total": 4
}
```

`sent` and `failed` partition the businesses that were processed; `total` is the number of businesses with `weeklyEmailEnabled: true`. Per-business send results are logged via the structured logger but not returned in the response.

**Error codes:** `UNAUTHORIZED` (401 — invalid bearer token), `INTERNAL_ERROR` (500)

---

## Demo Data

### `POST /api/demo`

Populates the account with 14 days of realistic sample sales data. Only available on empty accounts.

**Auth required:** Yes

**Request body:** None

**Response `201`:**
```json
{ "message": "Demo data loaded. Your dashboard is ready." }
```

**Sample data includes:** Eggs, Minced beef, Chicken breast, Milk, Bread — with day-of-week multipliers and random variation.

**Error codes:** `UNAUTHORIZED` (401), `CONFLICT` (409 — sales data already exists), `INTERNAL_ERROR` (500)

---

## Data Models

### User
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | CUID |
| `email` | string | Unique |
| `emailVerified` | datetime? | Null until verified via `GET /api/auth/verify-email` |
| `passwordHash` | string? | bcrypt, 12 rounds. Nullable to support OAuth providers in future. |
| `name` | string? | |
| `image` | string? | Reserved for future avatar support |
| `isDemo` | boolean | `true` for the seeded demo account; demo accounts are undeletable and password-immutable (see Phase 23) |
| `createdAt` | datetime | |
| `updatedAt` | datetime | |

### Business
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | CUID |
| `name` | string | |
| `type` | enum | See business types below |
| `locale` | string | e.g. `"en"`, default `"en"` |
| `timezone` | string | IANA timezone, default `"UTC"`, validated server-side via `Intl.DateTimeFormat` |
| `region` | string | Default `"AU-VIC"`. Drives holiday-aware predictions (`apps/web/src/data/holidays.ts`). |
| `weeklyEmailEnabled` | boolean | Default `false`. No endpoint sets it since the Legacy `PATCH /api/business` was removed (#36). Drives `POST /api/email/weekly-summary` recipient list. |
| `onboarded` | boolean | Default `false`; set to `true` when onboarding completes |
| `userId` | string | Unique FK → User (one business per user) |
| `createdAt` | datetime | |
| `updatedAt` | datetime | |

**Business types:** `RETAIL_VENDOR`, `BUTCHER`, `PRODUCE_SELLER`, `MARKET_STALL`, `GROCERY`, `CAFE`, `TAKEAWAY`, `OTHER`

### Product
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | CUID |
| `name` | string | Unique per business |
| `defaultUnit` | string? | e.g. `"kg"`, `"units"` |
| `isActive` | boolean | |
| `businessId` | string | FK → Business |

### SalesEntry
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | CUID |
| `date` | date | Local business date (`@db.Date`, no time component) |
| `inputMethod` | enum | `NATURAL_LANGUAGE \| MANUAL` |
| `rawInput` | string? | Original NL text — kept for audit |
| `businessId` | string | FK → Business |
| `createdAt` | datetime | |
| `updatedAt` | datetime | |

Note: there is intentionally **no** unique constraint on `(businessId, date)` — businesses log multiple entries per day (morning + afternoon, etc.) per ADR-014.

### SalesItem
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | CUID |
| `quantity` | float | Positive |
| `unit` | string? | |
| `salesEntryId` | string | FK → SalesEntry |
| `productId` | string | FK → Product |

### DailyInsight
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | CUID |
| `date` | date | |
| `type` | enum | `TREND \| COMPARISON \| TOP_PRODUCTS \| SUMMARY` |
| `content` | string | Insight text shown on the dashboard |
| `metadata` | JSON? | Supporting data (e.g. percentage change, product references) |
| `generationMethod` | string | `"template"` or `"llm"` — tracks whether the LLM or the template fallback produced the row. Default `"template"`. |
| `businessId` | string | FK → Business |
| `createdAt` | datetime | |

Indexed on `(businessId, date)`; uniquely constrained on `(businessId, date, type)` to prevent duplicate inserts on concurrent requests.

### DemandForecast
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | CUID |
| `forecastDate` | date | |
| `predictedQuantity` | float | |
| `confidence` | float | 0–1 |
| `generatedAt` | datetime | |
| `businessId` | string | FK → Business |
| `productId` | string | FK → Product |

Indexed on `(businessId, forecastDate)`; uniquely constrained on `(businessId, productId, forecastDate)`.

---

## Security Notes

| Concern | Implementation |
|---------|----------------|
| Authentication | JWT via NextAuth.js; all protected routes call `auth()` |
| Password storage | bcrypt (12 salt rounds) |
| Data isolation | Every route resolves `businessId` from the session and verifies ownership |
| Email verification | Tokens expire after 24 hours; deleted on use |
| Password reset | Tokens expire after 1 hour; all reset tokens cleared atomically on use |
| Rate limiting | In-memory sliding window — signup (10/hr/IP), password reset (3/hr/email) |
| Email enumeration | `forgot-password` always returns the same success message |
| Cascade deletes | Business deletion cascades to all child records via Prisma schema |
