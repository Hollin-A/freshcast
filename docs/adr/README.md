# Architecture Decision Records (ADRs) — Freshcast

This directory contains the architectural decisions made for Freshcast.

## Index

| ADR | Title | Status |
|-----|-------|--------|
| [001](001-authentication-strategy.md) | Authentication Strategy | Accepted |
| [002](002-sales-input-dual-mode.md) | Dual-Mode Sales Input (NL + Manual Form) | Accepted |
| [003](003-rule-based-nl-parser.md) | Rule-Based Natural Language Parser for MVP | Superseded by ADR-011 |
| [004](004-quantity-only-tracking.md) | Quantity-Only Tracking (No Pricing in MVP) | Accepted |
| [005](005-batch-processing-over-realtime.md) | Daily Batch Processing Over Real-Time Insights | Accepted |
| [006](006-demand-prediction-approach.md) | Statistical Demand Prediction (No ML in MVP) | Accepted |
| [007](007-tech-stack.md) | Technical Stack Selection | Partially superseded by ADR-020 |
| [008](008-data-isolation-privacy.md) | Business Data Isolation & Privacy Model | Accepted (implementation approach superseded by ADR-025) |
| [009](009-localization-architecture.md) | Localization-Ready Architecture from Day One | Accepted |
| [010](010-ai-chat-deferred.md) | AI Chat Feature Deferred to Future Phase | Superseded by ADR-012 |
| [011](011-llm-integration-claude.md) | LLM Integration with Claude Haiku | Accepted |
| [012](012-ai-chat-implemented.md) | AI Chat Interface Implemented | Accepted |
| [013](013-timezone-aware-dates.md) | Timezone-Aware Date Handling | Accepted |
| [014](014-multiple-daily-entries.md) | Multiple Sales Entries Per Day | Accepted |
| [015](015-holiday-aware-predictions.md) | Holiday-Aware Demand Predictions | Accepted |
| [016](016-editorial-rebrand.md) | Editorial Rebrand — Warm Palette & Serif Typography | Superseded by ADR-024 |
| [017](017-next-config-no-env.md) | No Runtime Env in `next.config` (Amplify SSR via `.env.production`) | Accepted |
| [018](018-secrets-manager.md) | Secrets in AWS Secrets Manager (Hybrid Resolver) | Accepted |
| [019](019-receipt-ocr-hardening.md) | Receipt OCR Hardening — LLM-Only Fallback & AnalyzeExpense Migration | Superseded (feature removed) |
| [020](020-dedicated-nestjs-backend.md) | Dedicated NestJS Backend (Incremental Migration from Next.js API Routes) | Accepted (D5/D9 refined by ADR-021; parity and Stage 5 superseded by ADR-023) |
| [021](021-api-hosting-and-infrastructure-as-code.md) | API Hosting on ECS Fargate, Infrastructure as Code with AWS CDK | Accepted |
| [022](022-app-and-landing-site-domains.md) | App on `app.freshcast.site`, Landing Site at the Root Domain | Accepted |
| [023](023-api-contract-owned-by-nestjs.md) | API Contract Owned by the NestJS API | Accepted (the status for a turned-off feature in §6 superseded by ADR-026) |
| [024](024-brand-and-appearance.md) | The Brand from the Figma Design System, with Light and Dark Appearance | Accepted |
| [025](025-business-scoping-through-a-scoped-prisma-client.md) | Business Scoping Through a Scoped Prisma Client | Accepted |
| [026](026-feature-flags-and-kill-switches.md) | Feature Flags and Kill Switches | Accepted |

## Format

Each ADR follows the standard format:
- **Status** — Accepted, Superseded, or Deprecated
- **Date** — When the decision was made
- **Context** — What prompted the decision
- **Decision** — What was decided
- **Rationale** — Why this option was chosen
- **Consequences** — Trade-offs and implications
