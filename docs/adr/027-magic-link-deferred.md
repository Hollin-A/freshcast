# ADR-027: Magic Link Deferred (Recorded Retroactively)

## Status
Accepted — partially supersedes [ADR-001](001-authentication-strategy.md) (magic link for MVP)

## Date
2026-05-01 (recorded 2026-12-13)

## Context

ADR-001, as merged on 2026-03-29, chose email/password with an optional magic link for MVP, and made the magic link the password reset mechanism. On 2026-05-01, commit `5eeaec4` deferred the magic link but did so by rewriting ADR-001's Decision and Rationale in place, so no ADR recorded the change or its date (#270). This ADR records it after the fact. ADR-001's current text already describes the deferral.

## Decision

Magic link (passwordless sign-in) is deferred to a future phase. MVP authentication is email/password, with a token-based password reset and optional email verification.

## Rationale

- Magic link is valuable but not needed to validate the core loop of logging Sales and forecasting prep, so deferring it keeps the MVP scope focused.
- A token-based password reset is a familiar recovery path and doesn't bring in passwordless sign-in during MVP.

## Consequences

- Password reset is its own flow instead of reusing the magic link.
- Adding a magic link later is an additive change to sign-in.
