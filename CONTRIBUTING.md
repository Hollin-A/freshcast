# Contributing to Freshcast

Thanks for contributing. This guide keeps changes reviewable and docs consistent.

## Branching

Create a branch from `main` before starting:

```bash
git checkout main
git pull
git checkout -b feat/short-description
```

Branch naming:

- `feat/{short-description}` for features
- `fix/{short-description}` for bug fixes
- `refactor/{short-description}` for restructuring without behavior change
- `chore/{short-description}` for tooling, config and maintenance
- `docs/{short-description}` for docs-only changes
- `ui/{short-description}` for frontend presentation-only changes

Use kebab-case and keep branch names short.

### UI-only branches

A `ui/` branch may only change the frontend presentation files listed in [`.github/ui-paths`](.github/ui-paths): styles, components, pages and layouts, copy and static assets, the Brand's tokens in `packages/brand/brand.css` and its source SVGs, plus the tests that ship with them: component tests (`*.test.tsx`), stories (`*.stories.tsx`), Playwright journeys (`apps/web/e2e/journeys/`) and their screenshot baselines. Test config, the MSW handlers and Playwright's setup files stay out, so a UI change can't alter what the tests run against. Route handlers, `services/`, `lib/`, `proxy.ts`, the service worker, `apps/api`, the rest of `packages/*` (including `packages/brand/package.json`), dependencies and config are out of scope, so UI work can't reach the backend while the migration is in progress. Commits still use the usual types, such as `feat(web):`, `fix(web):` or `style(web):`.

On top of the path list, the guard rejects a `ui/` change that:

- adds a server action (a `"use server"` directive), a route handler (`route.*`) or an `actions.*` file
- adds, removes or edits a line in an allowed file that imports or calls `@/lib/auth` or `@/lib/prisma`, reads `session`, or calls `redirect(`. Pages and layouts in `(app)` still load their own data, so these lines are how a UI change could reach the backend. The check works line by line: it catches imports, calls and the auth gate, not every line of a multi-line query.
- adds scripts to `public/` or changes `sw-register.tsx`, since a service worker controls caching of API responses
- touches the guard itself (`.github/`, `scripts/`, `.claude/`), whatever `.github/ui-paths` says

The guard runs in three places, all through `scripts/check-ui-scope.mjs`:

- **Claude Code:** a `PreToolUse` hook in `.claude/settings.json` blocks edits outside the scope on `ui/` branches. It fails closed: if the hook itself errors, the edit is blocked. It resolves symlinks, and blocks edits that land in another checkout of the repo; files outside every checkout (scratch space, memory) are allowed. It does nothing on other branches, and it can't see shell commands.
- **CI, `scope-guard` (`ci.yml`):** fails a `ui/` pull request that goes outside the scope, including through shell commands the hook can't see. It runs `main`'s copy of the script, which reads `main`'s `.github/ui-paths`, so a `ui/` branch can't loosen the rules that judge it.
- **CI, `scope-guard-main` (`scope-guard.yml`):** the same check through `pull_request_target`, so it runs the workflow as it is on `main` even if a pull request edits `ci.yml`. It never checks out or runs the pull request's code; it only reads file names, diffs and contents through git. Both CI jobs are required checks on `main`; on other branches `scope-guard-main` is skipped, which counts as passing.

Run it locally with `node scripts/check-ui-scope.mjs`, and its tests with `node --test scripts/check-ui-scope.test.mjs`. If a UI change turns out to need anything outside the scope, it isn't UI-only: rename the branch to `feat/` or `fix/`. Widen `.github/ui-paths` through its own PR, not from a `ui/` branch. `.github/CODEOWNERS` assigns the guard's files to the owner.

## Commit style

Freshcast uses conventional commits:

- `feat: ...`
- `fix: ...`
- `docs: ...`
- `refactor: ...`
- `chore: ...`
- `style: ...`
- `test: ...`

Rules:

- Lowercase subject line
- Imperative mood (for example: "add parser fallback")
- Keep subject under 72 characters
- Group related work into one logical commit

## Pull requests

PRs should be small and focused. The body follows [`.github/pull_request_template.md`](.github/pull_request_template.md), the template of the `mattpocock-skills:pr` skill:

- **Summary**: the smallest view that makes the change clear (a diagram, diff sketch, call tree or pseudocode)
- **Evidence**: before and after for each claim (a screenshot, command output or test run)
- **Merge Danger**: **Door** (one-way or two-way) and **Blast Radius** (one word)

The `PR body` workflow fails a PR whose body is missing a section, leaves one empty, or gives a Door other than one-way or two-way. It runs again when you edit the description, and it is skipped for pull requests Dependabot opens, which can't follow the template. In Claude Code, a `PreToolUse` hook (`scripts/check-pr-body.mjs`) blocks `gh pr create` and `gh pr edit --body` until the session has loaded the skill, and also blocks if it can't read the session transcript. The project settings enable the `mattpocock-skills` plugin so the skill is available.

Recommended checklist:

- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] `pnpm build`
- [ ] Manual smoke test for affected user flow
- [ ] For changes to the build, package layout or deployment config: verified on an Amplify preview branch (see [Preview branches](#preview-branches))

## Documentation sync requirements

When code changes behavior, update matching docs in the same PR.

Docs record what the code can't: decisions, conventions, gotchas that span files, and procedures. Don't restate file trees, schemas, environment variable lists or config; link to the file instead. Describe the system as it is now and leave history to the CHANGELOG and the ADRs.

| File | Update when |
|---|---|
| `README.md` | The pitch, setup, scope or doc links change |
| `docs/ARCHITECTURE.md` | The system's structure, a cross-cutting convention, an algorithm or the security model changes |
| `docs/API.md` | A Legacy route is deleted: remove its entry, and delete the file with the last one |
| `CONTRIBUTING.md` | A procedure changes (branching, PRs, migrations, deploys, secrets, rollback) |
| A comment beside the setting | The reason behind a CI, Docker, Amplify or CDK setting changes |
| `docs/adr/` | A decision is hard to reverse, surprising without context, and the result of a real trade-off |
| `CHANGELOG.md` | User-visible shipped behavior changes |
| `GLOSSARY.md` | A domain term is added, renamed or sharpened |
| `docs/TESTING.md` | Test tooling, fixtures or how a kind of test is written changes |
| `CLAUDE.md` (root or package) | A workflow rule or a package convention changes |

ADR rule:

- Add a new ADR for a significant decision. Take the next free number; a gap left by a number reserved for another issue is fine, but never reuse a number. Add the ADR's row to the index in [`docs/adr/README.md`](docs/adr/README.md).
- A merged ADR is a record and isn't rewritten. When a decision changes, write a new ADR, then in the old one change only its Status and add an italic note that links to the new ADR, such as `*Partially superseded by [ADR-027](027-magic-link-deferred.md): …*`. Blank lines are the only other change allowed.
- Typo, link and redaction fixes to a merged ADR are the exception: they need the `adr-amend` label on the pull request.

The ADR guard (`scripts/check-adr-immutability.mjs`) enforces this in two places:

- **Claude Code:** a `PreToolUse` hook in `.claude/settings.json` asks for confirmation before an edit to an ADR on `main` that goes beyond the Status and superseded-by notes. It asks rather than blocks, and it can't see shell commands.
- **CI, `adr-guard` (`adr-guard.yml`):** fails a pull request that edits a merged ADR beyond those changes, deletes or renames one, reuses a number, or leaves a new ADR out of the index. It runs through `pull_request_target`, so a pull request can't edit the check that judges it, and it is skipped when the pull request has the `adr-amend` label.

Run it locally with `node scripts/check-adr-immutability.mjs`, and its tests with `node --test scripts/check-adr-immutability.test.mjs`.

## Workspace

This is a pnpm workspace built with Turborepo; [Architecture §2](docs/ARCHITECTURE.md#2-system-architecture) shows the layout, and each package's `CLAUDE.md` holds its conventions.

Run tasks from the repo root: `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck` and `pnpm test` run the task in every package through Turborepo, which caches results and skips unchanged packages. To target one package: `pnpm --filter @freshcast/web <script>`.

The `infra` package holds the API's AWS infrastructure as CDK code. See [Infrastructure](#infrastructure-aws-cdk) below.

### API image

The API's production image is built from the repo root ([Architecture §11.4](docs/ARCHITECTURE.md#114-the-api-in-aws)). To build it and run it against the e2e Postgres:

```bash
docker build -f apps/api/Dockerfile -t freshcast-api .
pnpm --filter @freshcast/api e2e:up
docker run --rm -p 4000:4000 \
  -e DATABASE_URL=postgresql://e2e:e2e@host.docker.internal:54330/freshcast_api_e2e \
  -e AUTH_SECRET=<at least 32 characters> \
  freshcast-api
curl localhost:4000/health/ready
```

CI's `api-image` job does the same on every pull request that touches the API.

## Testing

[docs/TESTING.md](docs/TESTING.md) covers every kind of test: unit and component tests, stories, Playwright journeys and screenshot baselines, the API's e2e tests, and the infrastructure tests.

## Package manager

This repo uses **pnpm**; the version is pinned in `package.json` (`packageManager`). Run `corepack enable` once and Corepack provides that version. Don't use npm or yarn: they ignore `pnpm-lock.yaml`.

- Dependencies whose install scripts may run are listed under `allowBuilds` in `pnpm-workspace.yaml`. If a new dependency needs its install script (for example to download a native binary), add it there deliberately.
- pnpm is strict: code can only import packages declared in its own `package.json`, so add missing dependencies explicitly instead of relying on transitive ones.
- `nodeLinker: hoisted` in `pnpm-workspace.yaml` (mirrored as `node-linker=hoisted` in `.npmrc`, which Amplify reads) keeps `node_modules` flat (npm-style). Amplify Hosting's SSR runtime can't load pnpm's default symlinked layout, so don't remove it without testing a deployment.

## Database schema changes

Schema changes go through Prisma migrations. Don't use `prisma db push` against shared databases; it changes the schema without recording a migration, and the migrations folder drifts from the real database.

1. Edit `packages/db/prisma/schema.prisma`.
2. Run `pnpm --filter @freshcast/db migrate:dev --name <short_description>` against your development database (`packages/db/.env`). It creates a migration in `packages/db/prisma/migrations/` and applies it.
   - It needs a temporary shadow database. If your database role can't create one, set `shadowDatabaseUrl` in `packages/db/prisma.config.ts` to a spare empty database, such as another Neon branch.
3. Commit the schema and the migration together.
4. Production applies migrations with `pnpm --filter @freshcast/db migrate:deploy` (with the production `DATABASE_URL` set for that command only). Applying to production is a separate, deliberate step, not part of the build.

## Infrastructure (AWS CDK)

The API's AWS resources are defined in `infra/` and change only through pull requests ([Architecture §11.4](docs/ARCHITECTURE.md#114-the-api-in-aws)). Don't create or edit them in the console.

### AWS access on your machine

Use IAM Identity Center (AWS's single sign-on) with a `freshcast` CLI profile. Don't use the root user or long-lived access keys.

```bash
aws configure sso                      # once: start URL, ap-southeast-2, AdministratorAccess, profile "freshcast"
aws sso login --profile freshcast      # when the session expires
aws sts get-caller-identity --profile freshcast
```

### Day to day

```bash
pnpm --filter @freshcast/infra test                              # template assertions, no AWS calls
pnpm synth                                                       # CloudFormation templates in infra/cdk.out
pnpm --filter @freshcast/infra diff --profile freshcast          # compare with what is deployed
```

- **CI:** a pull request that touches `infra/`, `packages/*`, dependencies, Turborepo or CI config, or any file outside the known areas, runs `cdk synth` and shows the same diff in its `infra-diff` job (log and job summary). Read it before you merge. Pull requests from forks skip the job, because GitHub gives them no OIDC token.
- **New lookups:** if a change adds a lookup (`fromLookup`), run `pnpm --filter @freshcast/infra synth --profile freshcast` once and commit the updated `infra/cdk.context.json`. CI synthesizes before it signs in to AWS, so a missing entry fails the job.
- **Validation:** cdk-nag and CDK's CloudFormation validation fail synth on any violation. Fix the finding, or acknowledge it on the construct it applies to with `Validations.of(construct).acknowledge({ id, reason })`.
- **Deploys:** a push to `main` that changes the API, `packages/*`, `infra/`, dependencies or `ci.yml` deploys `FreshcastApi` through CI's `deploy-api` job ([Architecture §11.4](docs/ARCHITECTURE.md#114-the-api-in-aws)). It pushes the image, tags it `production-<sha>`, runs `cdk deploy FreshcastApi`, and fails unless `/health/live` reports the new commit and `/health/ready` returns 200. It deploys only while its commit is still the tip of `main`, so a slow run for an older push can't overwrite a newer deploy. To redeploy the tip, re-run the job; to roll back, revert on `main`.
- **Stacks deployed by hand:** CI never deploys `FreshcastAccount` (it holds the roles CI signs in with) or `FreshcastShared` (the image repository). After a pull request that changes them merges, deploy them by hand, and only with the owner's go-ahead.
- **Database migrations** are not part of the deploy. Apply an additive migration by hand before the code that needs it merges, and remove old columns in a later change (expand → switch → delete), because the Legacy API and the API share the database.
- **Deploying the API by hand** (break-glass, when CI can't): tag the image `production-<sha>` first. The ECR lifecycle rule protects only images with that tag, so an image without it expires after 10 more pushes, and ECS then can't start a replacement task.
  ```bash
  sha=<git-sha>
  manifest_field() { aws ecr batch-get-image --repository-name freshcast-api --image-ids imageTag=$sha --query "images[0].$1" --output text --profile freshcast --region ap-southeast-2; }
  aws ecr put-image --repository-name freshcast-api --image-tag production-$sha --image-manifest "$(manifest_field imageManifest)" --image-manifest-media-type "$(manifest_field imageManifestMediaType)" --profile freshcast --region ap-southeast-2
  pnpm --filter @freshcast/infra cdk deploy FreshcastShared --profile freshcast
  pnpm --filter @freshcast/infra cdk deploy FreshcastApi --parameters ImageTag=$sha --profile freshcast
  ```
  `ImageTag` must name an image that is already in the `freshcast-api` repository. Later deploys of `FreshcastApi` without `--parameters` keep the image that runs.
- **Changed secret values:** ECS reads secrets only when a task starts, and `cdk deploy` with an unchanged template starts none. After changing a secret's value, start new tasks (the names are the `FreshcastApi` stack's `ClusterName` and `ServiceName` outputs):
  ```bash
  aws ecs update-service --cluster <ClusterName> --service <ServiceName> --force-new-deployment --profile freshcast --region ap-southeast-2
  ```
  Recreating a secret changes its suffix instead: update `config.apiEnvironments` and deploy.

### Turn off a dependency

Each feature that calls a paid or external dependency, such as Claude, has a kill switch ([ADR-026](docs/adr/026-feature-flags-and-kill-switches.md)). The API's env schema (`apps/api/src/config/env.schema.ts`) lists them. A feature that has a fallback uses it, and one that has none answers `503 FEATURE_DISABLED`.

1. In `infra/lib/config.ts`, add the switch to the environment's `killSwitches`, for example `{ LLM_CHAT_ENABLED: "false" }`.
2. Merge it to `main`, and CI's `deploy-api` job rolls out new tasks. If CI can't wait, deploy the stack by hand with the owner's go-ahead: `pnpm --filter @freshcast/infra cdk deploy FreshcastApi --profile freshcast` (without `--parameters`, the running image stays).
3. Check that the API's log group has a `Kill switches off` warning that names the switch. Calls to that feature then log `llm.call` with `outcome: "disabled"`.

To turn the feature back on, remove the entry and deploy again. Locally, set the switch in `apps/api/.env`.

### One-time setup (already done once per account)

1. Bootstrap CDK for the account and AWS Region, then turn on termination protection for the `CDKToolkit` stack:
   ```bash
   pnpm --filter @freshcast/infra cdk bootstrap aws://<account-id>/ap-southeast-2 --profile freshcast
   aws cloudformation update-termination-protection --enable-termination-protection --stack-name CDKToolkit --profile freshcast --region ap-southeast-2
   ```
2. Store the budget alert address, which stays out of the public repo:
   ```bash
   aws ssm put-parameter --name /freshcast/budget-alert-email --type String --value <email> --profile freshcast --region ap-southeast-2
   ```
3. Put the account ID in `infra/cdk.json` (`"freshcast:awsAccountId"` under `context`), run `pnpm --filter @freshcast/infra synth --profile freshcast` to cache the hosted zone lookup, and commit both `cdk.json` and `cdk.context.json`.
4. Deploy the account stack. CI can't create the role it signs in with, so this first deploy is done by hand:
   ```bash
   pnpm --filter @freshcast/infra cdk deploy FreshcastAccount --profile freshcast
   ```
5. Set the stack's outputs as repository variables in GitHub (Settings → Secrets and variables → Actions → Variables): `CdkDiffRoleArn` as `AWS_CDK_DIFF_ROLE_ARN`, and `ApiDeployRoleArn` as `AWS_DEPLOY_ROLE_ARN`. The `deploy-api` job is skipped while `AWS_DEPLOY_ROLE_ARN` is unset. Once the variable and the `production` environment (step 6) exist, open the latest `main` run and choose **Re-run all jobs**: `deploy-api` shows as skipped, not failed, so **Re-run failed jobs** doesn't pick it up.
6. Create the `production` environment in GitHub (Settings → Environments) and set its deployment branches to `main` only. The deploy role trusts only tokens for that environment, so this rule is what keeps other branches from deploying.
7. Create the API's secrets in Secrets Manager, as plain strings with no trailing newline. CDK never creates them, and references each by its complete ARN (see the comment on `apiEnvironments` in `infra/lib/config.ts`):
   - `freshcast/database-url`: the production Neon pooled connection string, ending in `?sslmode=require` (read by ECS at task start)
   - `freshcast/auth-secret`: the same value as the App's `AUTH_SECRET` (read by ECS at task start)
   - `freshcast/anthropic-api-key`: the Claude API key (read by the API itself)
   ```bash
   f=$(mktemp); read -rs "v?Value: "; echo; printf '%s' "$v" > "$f"; unset v   # zsh; paste the value at the prompt
   aws secretsmanager create-secret --name <name> --secret-string "file://$f" --tags Key=project,Value=freshcast --profile freshcast --region ap-southeast-2
   rm -P "$f"
   ```
   Then put each secret's name with its suffix (the end of its ARN, for example `freshcast/auth-secret-pZBxRx`) in `config.apiEnvironments` in `infra/lib/config.ts`: the first two under `secrets.startup`, the API key under `secrets.runtime`. A bare name doesn't work: Secrets Manager would read its last hyphen and 6 characters as a suffix.

## Versioning and releases

Freshcast uses [semantic versioning](https://semver.org/). All workspace packages (root, `apps/*`, `packages/*`, `infra`) share one version, which the health endpoint reports.

1. Changes accumulate under **Unreleased** in `CHANGELOG.md`, updated in the PR that ships them.
2. **To release:** a PR bumps every `package.json` to the new version and renames "Unreleased" to `vX.Y.Z — <date> — <title>` (with a fresh empty "Unreleased" above it).
3. **After it merges,** tag the merge commit `vX.Y.Z` on `main` and publish a GitHub Release, using the CHANGELOG section as its notes.

## Merge flow

`main` is protected: changes land through pull requests, and the required CI checks must pass before merging (see [Architecture §11.2](docs/ARCHITECTURE.md#112-ci-and-branch-rules)). Jobs whose area a pull request doesn't change are skipped, which counts as passing. Merge on GitHub, then update your local copy:

```bash
git checkout main
git pull
git branch -d <your-branch>
```

Merges to `main` deploy the App to production through AWS Amplify (see [Deploying the App](#deploying-the-app)).

## Deploying the App

Amplify builds and deploys every merge to `main` ([Architecture §11.3](docs/ARCHITECTURE.md#113-aws-amplify-production)). The `smoke-web` workflow then waits for the App to serve the new commit and checks that its pages and route handlers load. It runs only while the `APP_URL` repository variable holds the App's origin (now `https://freshcast.site`; `https://app.freshcast.site` after the domain cutover, #107). The API deploys through CI (see [Infrastructure](#infrastructure-aws-cdk)), and production migrations are a separate step (see [Database schema changes](#database-schema-changes)).

When CI or `smoke-web` fails on a push to `main`, the `main-failure-alert` workflow opens an issue titled "main is failing: <workflow>", labelled `main-failing` and assigned to the repository owner, with links to the run and its failed jobs. Another failure of the same workflow comments on that issue, and its next successful run on `main` closes it, so an open `main-failing` issue means `main` or production needs attention. Fix forward or roll back as below rather than closing the issue by hand.

### Preview branches

Changes to the build, package layout or deployment config are deployed to an **Amplify preview branch** before merging, because local runs don't reproduce Amplify's runtime layout:

1. **Connect the feature branch** in Amplify. It gets its own URL, `https://<branch>.<app-id>.amplifyapp.com`.
2. **Set branch-only overrides:** `DATABASE_URL` points at a **dev Neon branch** (never production data), and `AUTH_URL` is the preview URL.
3. **Turn on access control** (a password) for the branch.
4. **Verify:** the `/api/auth/*` endpoints return JSON, then a logged-in click-through.
5. **After merging,** disconnect the preview branch.

Ordinary code changes don't need a preview; CI covers them.

### Rollback

Amplify's "Redeploy this version" **rebuilds** that commit with the current environment variables. A commit from before the monorepo needs `AMPLIFY_MONOREPO_APP_ROOT` removed first.

When `smoke-web` fails, its error says which kind of failure it was:

- **"never served `<sha>`":** the Amplify build or deploy for that commit failed, and the previous deploy is still live. Read the Amplify build log, fix the cause, and push again.
- **"`<path>` returned `<status>`":** the commit is live and broken. Redeploy the last good version in Amplify, then revert or fix on `main`. Pushing the fix runs the check again.

