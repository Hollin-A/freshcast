# ADR-024: The Brand from the Figma Design System, with Light and Dark Appearance

## Status
Accepted. Supersedes [ADR-016](016-editorial-rebrand.md).

## Date
2026-12-05

## Context

ADR-016 gave the App a warm editorial look with serif headings, in light only. It copied its colours into the ADR, and they went stale as the tokens changed.

A designer has since delivered a design system in Figma ([FRESHCAST](https://www.figma.com/design/NLd7lL8wwtFGGDOL9xN6Ga/FRESHCAST), Design System page). It has a green Brand colour, Noto Sans, raw colour scales, and semantic roles (`Text`, `Surface`, `Border`, `Icon`, `Button`, `NavBar`) with Light and Dark modes. The App's screens exist in both modes in Figma. The auth screens exist in light only, and there are no desktop layouts yet.

PR #129 moved every component onto semantic tokens, so switching the Brand mostly changes values. The decisions below were made on the wayfinder map "new Brand — from the Figma design system to ADR-024" (#158). Each one links the ticket that holds its detail.

This ADR records decisions and reasons. **Values live in Figma and in `packages/brand/brand.css`, never here.**

## Decision

### 1. Figma is the spec ([#180](https://github.com/Hollin-A/freshcast/issues/180#issuecomment-7405976351))

- Colour, type, spacing, radius and component styling follow Figma by default.
- **Figma's semantic role names are the token names.** shadcn's names (`background`, `card`, `popover`, `muted`, …) are retired, with no aliases. `components/ui/` and screens use the Figma utilities. A component added later with `npx shadcn add` has its classes rewritten as it's added.
- **CSS names keep the full path**, in lowercase with slashes and spaces turned into hyphens: `Surface/page` → `--surface-page`, `Button/Surface/Primary` → `--button-surface-primary`, `Container-Layer 1` → `--container-layer-1`, `Body/Medium` → `--text-body-md`. Repeated words like `text-text-body` are accepted, because dropping the category prefix makes names collide.
- Figma's misspellings are corrected in code (`Border/Seperator` → `--border-separator`), and the designer is asked to fix them in Figma. A spelling fix is not a deviation.
- Figma names apply to tokens only. Existing components keep their code names and are matched to Figma screen by screen. A new component takes Figma's name when Figma gives it a proper one.
- **An App token that Figma doesn't have** goes through these steps in order: **map** it to the closest Figma role, then **keep** it only if a screen in the final design needs it, built from Figma's scales with no new raw values, and otherwise **drop** it.
- **Deviations** are decided in the issue that builds them, never up front. Each one goes in that issue's "Deviations from Figma" section (what Figma says, what we do instead, and why). A deviation that changes a Brand value also gets a one-line comment next to the token in `brand.css`. This ADR keeps no list of deviations.

The old-to-new mapping is in the [appendix](#appendix-token-mapping).

### 2. Token storage ([#150](https://github.com/Hollin-A/freshcast/issues/150#issuecomment-7239784595))

- Brand tokens live in **one hand-written CSS file, `packages/brand/brand.css`**, imported by the App and the Landing site. There is no build step and no generator.
- It holds raw colour scales, semantic roles in a light block and a dark block (pointing at the scales with `var()`), the type scale, the radius scale, the data roles, and the `@theme inline` mapping to Tailwind utilities. Spacing is left out because Tailwind's 4px steps already match Figma.
- Each app keeps `@import "tailwindcss"`, the shadcn import and font loading through `next/font`. The package holds no font families.
- Source logo and icon SVGs live in `packages/brand`. Each app generates its own sizes into its own `public/`.
- **Figma is the design reference and `brand.css` is canonical for code.** A Figma change arrives as a PR that edits `brand.css` on a `ui/` branch. The Figma Starter seat has no Variables API, so there is no automated sync.
- `.github/ui-paths` covers `packages/brand/brand.css` and the source SVGs, but not the package's `package.json` or exports.
- The file stays easy to convert for a Mobile app. Nothing is built for one until "Mobile app — whether, how and when" (#149) decides to build it.

### 3. Appearance ([#181](https://github.com/Hollin-A/freshcast/issues/181#issuecomment-7407489524))

- **Choices:** System, Light or Dark, with **System as the default**. On System the App follows `prefers-color-scheme` live, including changes mid-session.
- **Storage:** per device in `localStorage`. Nothing is stored on the server or the Vendor's account.
- **Mechanism:** no `next-themes`. A small inline script in the root layout works out light or dark before first paint, so there's no flash. It sets `color-scheme`, updates the `theme-color` meta tag (the browser's media query can't see a manual choice), and listens for system changes while on System. The Toaster reads the same source.
- **Selector:** `<html data-appearance="light|dark">`, holding the light or dark that was worked out, never "system". `brand.css`'s dark block and `@custom-variant dark` target it, so `dark:` utilities keep working. Storybook uses its data-attribute toggle.
- **Landing site:** follows `prefers-color-scheme` through CSS alone, with no control and no script. It's on a separate domain (ADR-022), so the App's stored choice can't reach it.
- **Auth screens** follow the Appearance like every other screen. Figma has them in light only, so their dark versions come from the dark roles and are recorded as deviations in the issues that build them.

### 4. Accessibility bar ([#182](https://github.com/Hollin-A/freshcast/issues/182#issuecomment-7410117769))

- **WCAG 2.2 AA in both Appearances.** For colour this is the same as 2.1 AA. 2.2 adds the 24×24px minimum target size.
- **Text contrast** is checked by the Storybook a11y addon (axe), which runs every story in both Appearances.
- **Non-text contrast** (data, focus and border roles) isn't checked by axe. A unit test reads `brand.css` and checks a declared list of colour pairs in both Appearances: 4.5:1 for text roles, 3:1 for data, focus and border roles.
- **When it blocks:** the a11y addon's `test` setting moves from `"todo"` to `"error"`, and the token-pair test lands, in the same PR that applies the new Brand. The Brand ships already enforced.
- **Exceptions** are allowed for one story or one rule only, with a comment linking an open issue. Never for every story at once.
- **When a Figma value fails,** the App uses the nearest passing shade from the same Figma scale, records it as a deviation, and tells the designer. Large text (24px, or 18.66px bold) needs 3:1.

### 5. Roles Figma doesn't cover ([#183](https://github.com/Hollin-A/freshcast/issues/183#issuecomment-7434717172))

- **Derived roles** are built from Figma's raw scales, never from new raw values, and named with the full-path rule. Each carries a `/* derived, not in Figma */` comment in `brand.css`, and the list goes to the designer as a request to add them to Figma. When Figma defines one, its values replace ours, and that isn't a deviation.
- **Error:** `--text-error`, `--surface-error` and `--border-error` take the same steps from the red scale that success and warning take from theirs.
- **Focus:** one role, `--border-focus`, equal to the text field's Active border, drawn by every control as a `focus-visible` outline with an offset, so focus never changes the layout.
- **Pressed:** each Figma button variant gets a pressed role one shade darker than its hover (e.g. `--button-surface-primary-pressed`), for tap feedback on touch screens where hover never fires.
- **Data:** four roles in both Appearances, `--data-bar`, `--data-highlight`, `--data-track` and `--data-surface-inverse`. There is no categorical palette, because the designs use grey plus one highlight.
- **Colour means good or bad news for the Vendor, and the icon shows the direction of change.** A sales rise is good news and a drop is bad news. The two disagree only for a future metric where a drop is good news.

### 6. Type and radius

- **Noto Sans** replaces the current sans and serif families. The monospace family has no Figma equivalent and is removed.
- The Figma type scale (Display, Title, Body, Label and Button, each in large, medium and small with a line height) becomes tokens, replacing inline sizes like `text-[26px]`.
- The single `--radius` with multipliers becomes Figma's corner radius scale.

## Rationale

- **Figma as the spec, with no aliases:** one vocabulary across the designer, the App, the Landing site and a future Mobile app. Aliases would keep two names for every colour forever.
- **Deviations recorded where they're built:** they're decided with the screen in front of us, and the ADR doesn't go stale the way ADR-016's copied values did.
- **Hand-written CSS:** a build step, a generator and a drift check would serve a Mobile app that isn't committed, and `ui/` branches couldn't touch generated files.
- **A small inline script over `next-themes`:** the App needs a data attribute, `color-scheme` and `theme-color` set together before paint, and the script is a few lines with no dependency.
- **Enforcing accessibility in the Brand PR:** turning checks on later means fixing failures that have already shipped.
- **Derived roles from Figma's scales:** they look like they belong to the design system, and the designer can adopt or replace them without a code redesign.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Keep shadcn names, alias Figma names onto them | Two names per colour; new code would pick either |
| TS or JSON tokens with generated CSS, or Style Dictionary | Build step and generator for an uncommitted Mobile app; `ui/` branches can't edit generated output |
| Automated Figma sync, or a Tokens Studio export | Needs an Enterprise plan, or the designer adopting a plugin |
| `next-themes` | Class or attribute only; doesn't update `theme-color`; a dependency for a few lines |
| Storing the Appearance on the Vendor's account | Needs an API change; the choice is reasonably per device |
| A categorical chart palette | The designs use grey plus one highlight; five colours would go unused |
| Listing deviations in this ADR | Goes stale; deviations belong with the screens that cause them |

## Consequences

- **Sequencing:** (1) a `chore/` issue extracts today's values into `packages/brand/brand.css` unchanged and moves the dark selector to `data-appearance`, with the light and dark baselines unchanged; (2) a `refactor/` issue renames shadcn tokens to Figma roles, with the baselines unchanged except for the icon tiles and product accents, which turn neutral; (3) "Apply the new Brand" (#98) is then a values-only change on a `ui/` branch, together with the a11y enforcement.
- Every screen build issue, and #98, carries a "Deviations from Figma" section.
- `apps/web/CLAUDE.md` gains the rule that components added with `npx shadcn add` have their classes rewritten to Figma roles.
- The designer receives the list of derived and kept roles and the misspelled Figma names.
- Screenshots in the README and docs need updating after #98.
- Logo and icon redesign (#100) and desktop layouts are out of this ADR. They follow these rules when their designs arrive.

## Appendix: token mapping

How each App token moves in the rename refactor. **Map** = an existing Figma role. **Derived** = section 5. **Kept** = no Figma role, but a screen in the final design needs it, so it's built from Figma's raw scales, marked `/* derived, not in Figma */`, and sent to the designer with the derived roles. **Collision** = two old tokens with different values meet in one Figma role.

Where a token is used both as a background and as text, the utility decides the role (e.g. `bg-primary` → `--button-surface-primary`, `text-primary` → `--text-action`).

**Collisions:** the refactor can't give one role two values, and it must leave the baselines unchanged. So a token marked *collision* keeps its old name in the refactor, and #98 moves it to its Figma role when the values change anyway.

| App token | Becomes | Kind |
|---|---|---|
| `background` | `--surface-page` | Map |
| `foreground`, `popover-foreground` | `--text-headings` | Map |
| `soft-foreground`, `accent-foreground` | `--text-headings` | Map, collision |
| `muted-foreground` | `--text-body` | Map |
| `faint-foreground` | `--text-labels` | Map |
| `card` | `--surface-container-layer-1` | Map |
| `popover` | `--surface-modal` | Map |
| `muted`, `accent` | `--surface-container-layer-3` | Map |
| `primary` (background) | `--button-surface-primary` | Map |
| `primary` (text, icon) | `--text-action` | Map |
| `primary` (border) | `--border-secondary` | Map |
| `primary-foreground` | `--text-on-action` | Map |
| `primary-strong` (background) | `--button-surface-primary-hover` | Map |
| `primary-strong` (text) | `--text-action` | Map, collision |
| `border` | `--border-primary` | Map |
| `input` | `--border-primary` | Map, collision (dark only) |
| `ring` | `--border-focus` | Derived |
| `destructive` (background) | `--button-surface-destructive` | Map (Figma's destructive buttons use the red scale directly) |
| `destructive` (text, border) | `--text-error`, `--border-error` | Derived |
| `success` | `--text-success`, `--surface-success` by utility | Map |
| `success-foreground` | `--text-success` | Map, collision |
| `warning` | `--text-warning`, `--surface-warning` by utility | Map (Figma's `Text/warnings` respelled) |
| `warning-foreground` | `--text-warning` | Map, collision |
| `highlight` | `--text-highlight` | Kept (the orange figures in Tomorrow's Picks use Figma's orange scale directly) |
| `inverse`, `inverse-raised` | `--surface-inverse`, `--surface-inverse-raised` | Kept (the Tomorrow's Picks card uses Figma's green scale directly) |
| `inverse-foreground` | `--text-on-action` | Map, collision |
| `inverse-success` | `--text-success` | Map, collision |
| `chart-1`–`chart-5` (charts) | `--data-bar`, `--data-highlight`, `--data-track` | Derived |
| `chart-1`–`chart-5` (icon tiles, product accents) | `--surface-container-layer-3` | Map. The only expected baseline changes in the refactor; the Settings and Products build issues decide whether these keep colour |
| `card-foreground`, `secondary`, `secondary-foreground`, `highlight-foreground`, `sidebar-*` | — | Dropped (unused) |
| `--radius` and its multipliers | Figma's corner radius scale (`--radius-sm`, …, `--radius-round`) | Map |
| `font-sans`, `font-serif`, `font-heading` | Noto Sans | Map |
| `font-mono` | — | Dropped |

New Figma roles with no old token (for example `Text/information`, the `NavBar` roles, `Icon/primary`, `Button/Surface/Secondary`, `Button/Surface/Gray`) arrive with #98 or with the screen that first uses them.
