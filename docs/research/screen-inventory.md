# Screen inventory: Figma screens vs the App's routes and API

Research for the wayfinder ticket "Screen inventory: Figma screens vs the App's routes and API" (map: "Adopt the designer's Brand and Appearance"). Facts only; what to build, change or drop is decided by the next ticket.

Read on 2026-11-29 from `main` at `dc463b4`.

## Sources

- **Figma:** the designer's file "FRESHCAST", page "UI Designs" (node `148:35`), read-only through the Figma MCP server: one `get_metadata` of the page (frame names, ids, sizes) and one screenshot per section (`216:17631` Light mode, `216:17429` On-boarding, `296:4029` Forget password, `296:4506` Sign-Up Email Verify flow, plus the loose frame `216:21269`). The Dark mode section (`334:9097`) was read from metadata only; its frames carry the same names as the Light mode ones. Frames are referred to by node id; open them as `https://www.figma.com/design/NLd7lL8wwtFGGDOL9xN6Ga/?node-id=<id with - for :>`. Figma comments were not read.
- **App routes:** `apps/web/src/app` (Next.js App Router), and the components they render (`apps/web/src/components/shared/*`).
- **Legacy API:** route handlers in `apps/web/src/app/api`, documented in [docs/API.md](../API.md).
- **API (NestJS):** `apps/api/src`. Its only controller today is `HealthController` (`apps/api/src/health/health.controller.ts`: `GET /health/live`, `GET /health/ready`). **No domain endpoint is served by the API yet**, so every "existing endpoint" below is a Legacy API route; [ADR-020](../adr/020-dedicated-nestjs-backend.md) Stage 4 ports them (4a business/products/account, 4b sales, 4c dashboard/predictions/insights, 4d receipts, 4e chat, 4f weekly email/demo) and Stage 6 moves auth.
- **Data model:** `packages/db/prisma/schema.prisma`.

## Figma page structure

All designs are phone width (393). There are no desktop designs.

| Section (node) | Frames | Appearance |
|---|---|---|
| On-boarding (`216:17429`) | 9 | light only |
| Sign-Up Email Verify flow (`296:4506`) | 6 | light only |
| Forget password (`296:4029`) | 8 screens + 2 flow labels (`296:4030`, `296:4032`: "Flow 1 – OTP", "Flow 2 – Reset link") | light only |
| Light mode (`216:17631`) | 23 | light |
| Dark mode (`334:9097`) | 22 | dark |
| (no section) `216:21269` "iPhone 16 - 2" | 1 | grey wireframe |

Dark mode has a counterpart for every Light mode frame except "History-empty" (`383:62734`). Dark "Log-by product-Add new" (`328:27952`) is the counterpart of light `323:7377`.

## Inventory

Screens are grouped with their states (sheets, active, empty). "Dark" lists the Dark mode counterpart.

### In-App screens

| Figma screen (light / dark nodes) | App route | Match notes |
|---|---|---|
| Home `216:17632` / `325:13657`; empty states `363:9630` / `363:9798`, `363:9517` / `363:9774` | `/dashboard` (`/` redirects here) | Partial. Both have the Next-day forecast with Copy and Share, the week's sales chart with change vs last week, top products, and Insights ("Freshcast Noticed"). Figma adds a greeting with the Vendor's name and Business name, a "Top moving / Slow moving" toggle, and an empty-forecast state with "Add product". The App adds Forecast readiness, a "today" status card, holiday labels, a per-Product forecast sheet, and a "load demo data" button on the empty dashboard. |
| Log by voice or text `216:17776`, active `216:17866` / `324:9102`, `324:9274` | `/sales`, "In your words" tab | Partial. Natural language and date picker match. Figma adds a microphone (voice dictation, recording state); the App has no voice capture. |
| Log by products `216:17811`, add-product sheet `323:7377` / `324:9142`, `328:27952` | `/sales`, "By product" tab | Match (Manual form). Figma adds product search, −/+ steppers and a unit dropdown in the add sheet. |
| Log review `216:18192`, edit field `298:4617`, edit date `298:5052` / `328:31451`, `328:32308`, `328:31737` | `/sales`, review step | Partial. Both review parsed Sales items before saving. Figma shows it as a sheet with item count, per-item edit (product name, unit, quantity), remove, a "New" badge for a Product not in the catalogue, a corrected-name strikethrough, date edit, and a note that tomorrow's forecast refreshes. The App rejects saving until new Products are added ("Please add all new products before saving"). |
| History `216:17900`, period filter `216:17943`, empty `383:62734` / `324:9313`, `324:9355` | `/sales/history` | Partial. Both list Sales entries grouped by Business date, with export. Figma adds a period picker, an entry count, "Export results" for the filtered period, entry time, collapsed items ("+4 More") and a per-entry "⋮" menu (its contents are not designed). The App has inline delete and exports the default range. |
| Products `216:18034`, search `216:18128`, add sheet `323:8199`, delete confirm `216:18063`, empty `363:9417` / `324:9493`, `324:9653`, `324:9527`, `324:9573`, `363:9306` | `/products` | Match. Both show avg per day and trend per Product, add, and remove. Figma separates search from "Add product" (sheet), uses a "⋮" menu, and confirms deletion; the App has one "Add product or search" input with inline edit and "×". |
| Products info page `298:6003` / `328:29882` | **missing** | See [Missing screens](#missing-screens). Closest App equivalent: the per-Product forecast sheet on `/dashboard` (`ForecastDetail`). |
| Settings `325:15708` / `325:14379` | `/settings` | Partial. Same rows: Business name, Timezone, Holiday region, Language, Export sales as CSV, Delete all data. Figma's rows have chevrons (editable) and add Theme (the Appearance setting) and a profile card linking to Settings-profile. The App's rows are read-only and it adds an email-verification banner and Log out (Figma has no Log out). |
| Settings-profile `298:5392` / `324:9456` | **missing** | See [Missing screens](#missing-screens). |
| Chat initial `216:18094`, ongoing `216:18116` / `324:9609`, `324:9636` | Chat bubble overlay on every `(app)` page (`components/shared/chat-bubble.tsx`); also `/chat` | Match. Figma's Chat is full screen with a close button, opened from a floating button on every screen, with a privacy note and suggestion chips ("Slowest day?", "What sold best?", …). The App has no suggestion chips. |

### Auth and onboarding screens

| Figma screen (nodes) | App route | Match notes |
|---|---|---|
| Loading screen `216:17430` | **missing** | Logo splash. The App has route loading states (`app/loading.tsx`) and the PWA manifest, no designed splash. |
| Initial (welcome) `216:17440` | **missing** | "Log in" / "Create an Account" landing. The App sends signed-out visitors to `/login`. |
| Log in `216:17498`; with social sign-in `285:4273` | `/login` | Match for email and password. `285:4273` adds "or sign in with" Apple and Google. |
| Account create step 1 `216:17461`; with social sign-in `285:3299` | `/signup` | Match (name, email, password). `285:3299` adds Apple and Google. |
| Account create step 2 `216:17531`; "other" input `335:9756` | `/onboarding` step 1 | Partial. Business name plus "What do you sell" (optional) with tiles Bakery, Caffe, Produce, Fruits, Vegetable, Butcher, Grocer, Other and a free-text field for Other. The App's type is required and uses the `BusinessType` enum (`RETAIL_VENDOR`, `BUTCHER`, `PRODUCE_SELLER`, `MARKET_STALL`, `GROCERY`, `CAFE`, `TAKEAWAY`, `OTHER`), with no free text. |
| Account create step 3 `216:17577` | `/onboarding` step 3 | Match ("You're all set" with how it works). |
| Forgot password, Flow 2 – Reset link: add email `296:3886`, link sent `296:3697`, link sent with resend timer `340:10280`, reset `296:3951` | `/forgot-password`, `/reset-password` | Match. Figma adds a resend countdown. |
| Forgot password, Flow 1 – OTP: add email `294:3390`, verify OTP `295:3553`, OTP with timer `340:10332`, reset `296:3772` | **missing** | See [Missing screens](#missing-screens). |
| Sign-up email verify: step 1 without password `296:4054`, check inbox `296:4167`, with timer `340:10220`, create password `296:4340`, business `336:9999`, all set `336:10051` | **missing** (check inbox, create password); business and all-set duplicate `/onboarding` | See [Missing screens](#missing-screens). |

### Not a screen

- `216:21269` "iPhone 16 - 2": a grey wireframe of Home outside any section, with placeholder text ("Label", "Store X", "Today Prepration", an "Annually" filter). It is an earlier layout of Home, not a separate screen.

## Missing screens

| Screen | Data shown | Actions | Served today? |
|---|---|---|---|
| **Loading screen** `216:17430` | Logo | none | No data. |
| **Initial (welcome)** `216:17440` | Headline, photo | Log in, Create an Account | No data. |
| **Products info page** `298:6003` | Product name and unit; Tomorrow's outlook (Forecast quantity and date); total sold; daily average; sales trend per weekday for last week | Back, edit, delete | Partly. Forecast and the past week per day: `GET /api/predictions?horizon=day` (`pastWeek` per Product). Daily average and trend: `GET /api/products` (`avgPerDay`, `trend`). Edit and delete: `PATCH /api/products` (`name`, `defaultUnit`, `isActive: false`; delete is a deactivation). **Not served:** total sold per Product, and any single per-Product read (`GET /api/products/:id` does not exist). Would be ported in ADR-020 Stage 4a/4c. |
| **Settings-profile** `298:5392` | Vendor's initial avatar, name, email | Edit avatar, edit name, Change password, Change email (shown greyed) | **No.** No endpoint updates the Vendor's name, uploads an avatar (`User.image` exists in the schema but nothing writes it), changes the password while signed in (only the token-based `POST /api/auth/reset-password`), or changes the email. These are account endpoints (ADR-020 Stage 4a account; password and email belong with auth, Stage 6). |
| **Forgot password, Flow 1 – OTP** `294:3390`, `295:3553`, `340:10332`, `296:3772` | Email; 4-digit code; resend countdown | Send OTP, verify OTP, set new password, back to login | **No.** `POST /api/auth/forgot-password` sends a reset link (rate limit 3 per email per hour) and `POST /api/auth/reset-password` takes `email` + link `token`. A code flow needs endpoints to issue and verify a short code. Auth is ported in ADR-020 Stage 6. |
| **Sign-up email verify: check inbox and create password** `296:4054`, `296:4167`, `340:10220`, `296:4340` | Name, email (step 1 has no password); "Check your inbox" with resend countdown; password and confirm with rules (8+ characters, letters and numbers) | Continue, resend link, set password, back to login | **No.** `POST /api/auth/signup` needs name, email and password in one call and then sends the link; `GET /api/auth/verify-email` redirects to `/settings?verified=true`; `POST /api/auth/send-verification` requires a signed-in session. Verifying before a password exists needs a signup start without a password, a signed-out resend, and a set-password-after-verify step. ADR-020 Stage 6. |

### Missing elements inside matched screens

These are not screens but have no App or API support today.

| Element | Where in Figma | Served today? |
|---|---|---|
| Voice dictation (microphone, recording) | Log by voice `216:17866` | No App support; no endpoint (speech capture could be client-side; nothing exists either way). |
| Slow-moving products | Home `216:17632` "Product movement" toggle | No. `GET /api/dashboard` returns `topProducts` from `getTopProducts` (`apps/web/src/services/analytics.ts`), the 5 highest-quantity Products over the last 7 days; there is no lowest-first list. |
| Editing Business name, Timezone, Holiday region, Language | Settings `325:15708` chevrons | No. `PATCH /api/business` accepts only `weeklyEmailEnabled` (`updateBusinessSchema`, `packages/shared/src/schemas/business.ts`); `GET /api/business` does not return `timezone` or `region`. |
| Theme (Appearance) setting | Settings `325:15708` | No. `globals.css` defines `.dark` tokens but nothing in the App applies them and no model field stores the choice. |
| Notifications bell and avatar in the app bar | Every in-App screen | No notifications model, route or endpoint. |
| Edit a saved Sales entry | History "⋮" menu (contents undesigned) | No. `GET` and `DELETE /api/sales/[id]` exist; there is no `PATCH`. |
| History period filter and filtered export | History `216:17943` | API yes (`GET /api/sales` and `GET /api/sales/export` take `from`/`to`; `meta.total` gives the count); the App has no period picker. |
| Saving a review with a new Product ("New" badge) | Log review `216:18192` | Two calls: `POST /api/products`, then `POST /api/sales` (which requires every `productId` to exist). No single endpoint does both. |
| Optional, free-text business type | Account create step 2 `335:9756` | No. `POST /api/business` requires `type` from the enum and at least one Product. |
| Apple and Google sign-in | `285:4273`, `285:3299`, `296:4054` | No. Auth.js is configured with the Credentials provider only (`apps/web/src/lib/auth.ts`); the `Account` table for OAuth exists in the schema. |

## App routes and features with no Figma screen

Routes:

- `/onboarding` step 2, "Your starter product list" (1–10 Products, required by `POST /api/business`). Figma's onboarding goes from business name straight to "You're all set".
- `/chat` as a standalone page. Figma designs Chat only as the full-screen view opened from the floating button; no in-App link to `/chat` was found.
- `/offline` (PWA offline fallback), `not-found`, `error` and `global-error`.

Features inside matched routes:

- Receipt photo Input method on `/sales` (behind `RECEIPT_UPLOAD_ENABLED`). Figma's Log screen has only "By Voice or Text" and "By Products".
- Forecast readiness progress, the "today" status card, holiday labels and the per-Product forecast sheet (with the Week-ahead forecast) on `/dashboard`.
- "Load demo data" on the empty `/dashboard` (`POST /api/demo`).
- Email-verification banner and Log out on `/settings`.
- Weekly summary opt-in: no Figma setting (the App's toggle is also paused).

## Signs the designs are still changing

- Alternative versions side by side, none marked final: two Log in frames (`216:17498` without and `285:4273` with social sign-in), two Account create step 1 frames (`216:17461`, `285:3299`), two password-reset flows (Flow 1 – OTP and Flow 2 – Reset link), and two sign-up orders (password at step 1 in On-boarding vs verify-email-first in `296:4506`).
- The sign-up email verify flow's business and all-set frames (`336:9999`, `336:10051`) repeat On-boarding's (`216:17531`, `216:17577`).
- The Home wireframe `216:21269` sits outside every section.
- The add-product unit field is a dropdown in the Log sheet (`323:7377`) and a text field in the Products sheet (`323:8199`).
- The History "⋮" and Products "⋮" menus have no designed open state.
- "Change email" in Settings-profile is greyed with no explanation.
- Placeholder copy and data: repeated and misspelled product names ("Appel", "Carrot" twice), two "Fri" columns in Home's week chart, "Ask form freshcast", inconsistent dates between screens, and empty-state frames named "Empty stare-product movement".
- The light-only auth and onboarding sections have no Dark mode counterparts, and "History-empty" has no dark counterpart.
- Dark mode frames differ in height from their light counterparts (for example Log review `328:31451` vs `216:18192`), so their contents differ in some detail.
