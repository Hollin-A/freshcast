# apps/web: the App and the Legacy API

## Next.js 16

This is Next.js 16, and its APIs, conventions and file layout differ from your training data (for example, `proxy.ts` replaces middleware). Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/` and follow its deprecation notices.

## Conventions

- Env lives in `apps/web/.env`; `src/lib/env.ts` validates the required values. Add every new variable to `.env.example`. The exception to `env.ts` is `API_URL`, which `next.config.ts` reads at build time: `resolveApiUrl()` in `src/lib/api-switchboard.ts` checks it, because `next.config.ts` can't import the `server-only` env module.
- Modules in `src/lib` that reach the database, AWS, Claude or secrets import `server-only`.
- `(app)` pages and `(app)/layout.tsx` get their data from a loader in `src/lib/loaders/`, which owns the sign-in and onboarding redirects and returns only the props the page renders. Pages don't import `auth` or `prisma`, so `ui/*` branches can change them without touching data access.
- Legacy API routes return the `{ data }` / `{ error }` envelope through `ok()` and `errorResponse()` in `src/lib/api-helpers.ts`, and scope every query to the Business from `getBusinessId()` (ADR-008).
- A migration slice switches a domain to the API by adding entries to `src/lib/api-switchboard.ts`, and makes them public in `src/proxy.ts` only if the API route is `@Public()` ([Architecture §5](../../docs/ARCHITECTURE.md#migration-switchboard)).
- User-facing strings live in `src/messages/en.json` (next-intl).
- Colours come from the semantic tokens in `packages/brand/brand.css` (ADR-024), so both Appearances render. `src/app/globals.css` imports it and keeps only Tailwind, the shadcn import and `@layer base`.
- Type and radius come from the Brand's scales too: sizes such as `text-body-md` or `text-title-lg` rather than `text-[15px]`, and Figma's radius steps (`rounded-xxs`, `-xs`, `-sm`, `-md`, `-lg`, `-2xl`, `-4xl`, `-round`, plus `rounded-full`). There is no `rounded-xl` or `rounded-3xl`, and no serif or mono family. A tinted surface uses its solid role (`bg-surface-success`), never an opacity suffix on a full-strength colour.
- Tokens use Figma's role names (`bg-surface-container-layer-1`, `text-text-body`, `border-border-primary`), never shadcn's (`bg-card`, `text-muted-foreground`, `border-border`). Pick the role by what the utility paints: `bg-button-surface-primary` for a button, `text-text-action` for an action's text. A component added with `npx shadcn add` has its colour classes rewritten to Figma roles as it's added.
- Icons come from `@tabler/icons-react`, the set Figma uses, at the sizes the component sets (`[&_svg]` selectors in `components/ui`). An icon next to text is `aria-hidden`; an icon-only control gets an `aria-label` (`IconButton` requires one).
- Controls show focus with `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus` (ADR-024 §5), never a ring.
- The logo, app icons, favicon and iOS launch screens are generated from `packages/brand/logo/*.svg` by `pnpm --filter @freshcast/web brand:assets`; edit the source SVG, run it, and commit the output. Don't edit the generated files in `public/` or `src/app/favicon.ico` by hand.
- Keep the post-build `scripts/materialize-next-aliases.mjs` step; Amplify needs it ([Architecture §11.3](../../docs/ARCHITECTURE.md#113-aws-amplify-production)).

## Tests

Write component tests, stories and journeys as described in [docs/TESTING.md](../../docs/TESTING.md).
