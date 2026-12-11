# Freshcast Legacy API Reference

> **This document describes the Legacy API**, the Next.js route handlers in `apps/web/src/app/api` that haven't moved to the NestJS API yet. The API's own contract is its OpenAPI document (`/docs`). A route's entry is deleted with its Legacy handler, and this file with the last one. The `/api/*` paths the App already forwards to the API are in the [migration switchboard](ARCHITECTURE.md#migration-switchboard).

All routes are prefixed with `/api`, need a valid Auth.js session unless noted, and return the Legacy envelope described in [Architecture §5](ARCHITECTURE.md#conventions): `{ data, meta? }` on success, `{ error: { code, message, details? } }` on failure. **The response examples below show the value of `data`**; where a response has `meta`, it's shown separately. `GET /api/auth/verify-email` (a redirect) and `/api/auth/[...nextauth]` (controlled by Auth.js) don't use the envelope. Data models are in `packages/db/prisma/schema.prisma`.

## Table of Contents

- [Authentication](#authentication)
- [Analytics & Insights](#analytics--insights)
- [AI Chat](#ai-chat)
- [Email (Cron)](#email-cron)
- [Demo Data](#demo-data)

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
