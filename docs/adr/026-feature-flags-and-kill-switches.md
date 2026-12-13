# ADR-026: Feature Flags and Kill Switches

## Status
Accepted.

## Date
2026-12-12

## Context

Freshcast has had no feature flags since Receipt photo input was removed (#191). ADR-019's single env knob, and the flag scaffold it promised, went with that feature. The API calls Claude for three features: Natural language parsing, Insights and Chat. If Claude has an outage or its cost spikes, turning any of them off takes a code change and a deploy.

There was also no convention for when to add a flag, where it lives, or when it is removed. Chat moves to the API next (#41), so the convention has to exist before that slice can adopt it (#173).

## Decision

### 1. Two kinds of flag, and nothing else

- **Kill switches** turn off a paid or external dependency. They are permanent: they stay after the incident, ready for the next one.
- **Release flags** hide a feature whose work spans several PRs. Each one names an owner and a removal date, and is deleted once the feature ships.

Freshcast doesn't use a flag per feature, percentage rollouts, A/B experiments or per-Vendor targeting.

### 2. Kill switches are API env vars

- Every feature that calls a paid or external dependency has its own switch. There is no switch for a whole dependency.
- A switch is named `<DEPENDENCY>_<FEATURE>_ENABLED`, for example `LLM_CHAT_ENABLED`.
- Switches are defined in the API's env schema (`apps/api/src/config/env.schema.ts`), which is the list of switches. They are parsed with `z.stringbool()`, so only `true` and `false` are accepted, and any other value stops the API at boot. (`z.coerce.boolean()` would read `"false"` as true.)
- An unset switch means the feature is on in every environment. Production sets a switch only when it needs flipping, through the per-environment config in the CDK stack.
- The App doesn't read switches. It learns a feature is off from the API's response, so switches aren't shared through `@freshcast/shared`.
- **Adding a switch that follows these rules needs no ADR.** Changing the rules does.

### 3. The switch is checked where the dependency is called

The module that wraps a dependency checks the calling feature's switch before calling it. For Claude, that's `LlmService.generate()`, which returns `{ ok: false, reason: "disabled" }`, the same way it returns every other expected failure ([Architecture §6.7](../ARCHITECTURE.md#67-llm-module-api)). What the Vendor gets depends on the feature:

- **A feature with a fallback uses it silently.** The Vendor gets an answer with no notice that the switch is off. For example, Natural language falls back to the rule-based parser, with the App's hint to check quantities (#266), and Insights fall back to the templates.
- **A feature without a fallback answers `503` with the problem code `FEATURE_DISABLED`,** which is separate from `SERVICE_UNAVAILABLE`. The App can then say the feature is turned off instead of asking the Vendor to try again in a moment. Chat is the first of these (#41).

### 4. Seeing a switch that's off

- At boot, the API logs one warning naming each switch that is off.
- Each call a switch stops still writes the `llm.call` log line, with `outcome: "disabled"` and no tokens.
- Health and readiness checks ignore the switches, because a feature turned off on purpose is not a fault.

### 5. Release flags: the rules now, the code with the first one

No feature needs a release flag yet. The first one adds the code, following these rules:
- It is defined beside the kill switches and defaults to off.
- Its definition names an owner and a removal date.
- A test fails once the removal date has passed.

Removing a release flag is a reviewed PR, like any other change.

## Rationale

- **Env vars over runtime config.** Flipping a switch means a CDK deploy that rolls out new ECS tasks, which takes minutes. With today's number of Vendors, minutes is acceptable. Runtime config (AppConfig, SSM or a database table) would bring the flip down to seconds, but it adds infrastructure, IAM rules and a new way for the API to fail. For cost spikes, a spend limit on the Anthropic side acts faster than either option.
- **The check sits where the dependency is called, not on each route.** A guard on each route would block the whole request, so features with a fallback would fail instead of using it. Checking in the wrapping module reuses the fallbacks each feature already has, and a feature can't skip the check: every call to Claude, for example, goes through `generate()`.
- **A separate code for "turned off".** `SERVICE_UNAVAILABLE` tells the client to try again soon. A switch may stay off for days, so the App needs to tell the two apart.
- **One switch per feature, no switch per dependency.** Turning off every switch for a dependency is a single deploy anyway, and a dependency-wide switch would be a second way to express the same state.

## Consequences

- Turning a feature off or back on is a deploy. `CONTRIBUTING.md` has the procedure.
- When Natural language or Insights are switched off, the only signs are the logs, the parse hint (#266) and plainer template Insights.
- New paid or external dependencies follow the same pattern when they move to the API. SES gets its switch when email moves (#42, #214).
- The Legacy API has no switches. Its Chat route is replaced by #41.

### When to revisit

Move to runtime config, or to a flag service, when any of these happens:
- A flip has to happen faster than a deploy during a real incident.
- Per-Vendor targeting is needed, such as a beta, or one Vendor whose data breaks the parser.
- There are enough Vendors that staged rollouts matter.
- More than one release flag is live at once.

## Alternatives Considered

- **Runtime config read on each request** (AWS AppConfig, an SSM parameter or a `feature_flags` table). Faster to flip, but rejected for now for the reasons above. These are the first options to look at when a revisit trigger fires.
- **A flag service** (LaunchDarkly, Unleash). It does more than two kinds of flag need, and it adds another vendor to depend on.
- **Guards on each route.** Rejected because they block the fallbacks (see Rationale).
- **Reusing `SERVICE_UNAVAILABLE` for Chat.** Rejected because the App would keep asking the Vendor to try again in a moment.

## References

- [ADR-011: LLM Integration with Claude Haiku](011-llm-integration-claude.md)
- [ADR-003: Rule-Based Natural Language Parser for MVP](003-rule-based-nl-parser.md)
- [ADR-019: Receipt OCR Hardening](019-receipt-ocr-hardening.md) (the env knob this replaces as a convention)
- [ADR-021: API Hosting on ECS Fargate, Infrastructure as Code with AWS CDK](021-api-hosting-and-infrastructure-as-code.md)
- [ADR-023: API Contract Owned by the NestJS API](023-api-contract-owned-by-nestjs.md) (this replaces its §6 rule that a disabled feature is a 404)
- #173 (this decision), #41 (Chat), #137 (LLM token and cost tracking), #266 (parse hint)
