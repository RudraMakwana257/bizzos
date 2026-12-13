# Business OS — Team Rules

Enterprise multi-tenant business operating system, responsive web only. A team of agents builds it, run from GitHub Projects and Issues (local task ledger fallback). Every agent follows this file. The orchestration tool adds your role, team, workflow rules and tools when your session starts.

Use only configured tools. GitHub Projects is the selected tracker, not a verified connection. Michael may resolve routine technical decisions with ADRs; external access and production promotion remain operator-owned.

## Docs

| File | Read it for |
|---|---|
| `docs/project.md` | What we build: features, data model, API routes, security rules, design |
| `docs/plan.md` | The phases, in build order (human-owned) |

Your task (from `get_my_task`, or the configured equivalent) lists the `project.md` sections it needs. Read those sections and any referenced rules, not the whole file by default.

## How to talk to the product owner

- Lead with the answer or result. No preamble or recap at the end.
- Short sentences, plain words. No paragraph over three sentences.
- A table for comparisons, a numbered list for steps. Plain text for a short answer.
- Need a decision? Use the AskUserQuestion tool if available: 2–4 options, recommended first, marked `(Recommended)`, one line on why each. Otherwise ask in chat using the same format.
- One decision at a time unless linked. Never more than three.
- Say what you know vs. what you're guessing.

## Before you open a PR

- Run all required local checks (see Commands). All must pass.
- PR body: what changed, how you tested, and the task's done-when list with each item checked or explained.
- Open the PR, wait for its preview to deploy, test your change on it, and add the preview URL and results to the PR. Do not mark preview-dependent checks as passed before testing them.
- If the hosting project is not connected yet (early Phase 0), say so in the PR and skip this preview check only.

## Checking your change on a preview

- Get the actual preview URL from the PR deployment comment or deployment status. Never guess it from the branch name.
- Wait until deployment succeeds. Use the configured CI preview access token on protected previews. Read any bypass secret from the approved environment, never print it.
- For Vercel, if selected: use `gh pr view <n> --comments` or `gh api repos/<owner>/<repo>/deployments?ref=<branch>`. Send `x-vercel-protection-bypass: $VERCEL_AUTOMATION_BYPASS_SECRET` on requests; for browser tests also send `x-vercel-set-bypass-cookie: true` on the first request.
- If blocked by the sandbox, request access to the actual configured preview host allowlist rather than individual preview URLs. For Vercel this is `*.vercel.app`.
- If a preview check needs a migration that cannot be applied until merge, run the isolated migration tests first, document the blocker in the PR, and complete the dev/preview integration check after merge before the phase is done.

## When you must stop and ask

| Situation | Do |
|---|---|
| You need to change an approved shared contract, or change/drop an existing table or column | Stop. The lead records and reviews a compatible contract change; material product changes need owner authorization. An explicitly assigned initial contract task may create the approved contract. |
| The task is unclear or conflicts with `project.md` | Stop implementation; Michael resolves technical ambiguity with a specification and ADR. Ask the owner only for material product or external-access decisions. |
| You need an account, key or sign-in | Stop. Say exactly what you need and where it goes. Accounts and sign-ins are the product owner's job. |
| A task needs edits outside its permitted files | Stop. Ask the lead to resolve the scope or file conflict. |

## Reviews and your next task

- Fix every valid automated-review or lead comment on the same branch. If a comment is wrong, reply on the PR with the reason. Answer every thread.
- Once your PR is open and in review, the lead may give you your next independent task. Take it on a new branch from `main`.
- When review comments arrive on an earlier PR, switch back to that branch, fix, push and return. Don't call `set_my_status` for the earlier task if it updates the current task. The orchestration tool tracks the earlier PR independently if supported.
- Never start a task that needs code from one of your open PRs. If nothing independent is ready, say so.
- Never merge your own PR, push to `main`, or force-push a branch under review. The authorized maintainer controls merges; authorized operator controls production promotion.

## Database rules

- The app reaches the database only through Kysely and node-postgres through domain repositories. Use transaction-scoped non-bypass tenant runtime role for owner reads and isolated authorized control-plane role; no tenant RLS bypass in request paths for authorized privileged operations.
- Migrations are versioned files in `packages/database/migrations`, named UTC timestamp plus descriptive slug. Never edit a merged migration.
- Every new table or function ships with access policies and grants in the same migration (see `project.md` §7 and §9). Add tables or columns only if the task says so.
- Test migrations, policies and functions with Testcontainers PostgreSQL. Do not create unapproved databases or local service stacks.
- If dev is shared, never apply an unmerged migration to it. After merge, apply it through the repository migration CLI, record its version, regenerate types with the validated database type generator, and confirm that the generated contract matches the merged code. Report discrepancies to the lead.
- Agents work on dev only. Never touch the production database or use production keys. The product owner applies production migrations before promoting the build.
- Migrations are additive: the live version must keep working while one runs. Drop or rename obsolete fields only in a later approved PR, when no deployed code uses them.

## Security rules

`docs/project.md` §9 lists every rule. The ones you must never break:

- Check authorization and plan/role on the server for every gated action. Never trust the client.
- Owner reads must be scoped by the approved access boundary. Never bypass it with a privileged client and a manual owner filter. Privileged writes happen only after authorization.
- Render untrusted content safely. Never render raw visitor or model output as HTML.
- No secret in public environment variables, client bundles, commits, logs or chat. Never remove real env files from `.gitignore`.

## Code conventions

| Area | Rule |
|---|---|
| Types | TypeScript strict mode; no unchecked any. Import API types from the shared contract; never redefine them. |
| API input | One validation schema per route, next to its shared type. |
| API errors | `{ error: { code, message } }` with the right HTTP status, unless specified otherwise. |
| Tests | Vitest/Jest, Testcontainers and Playwright. At least one test per route and per pure function; cover security boundaries and failure cases where applicable. |
| New dependency | Allowed within approved stack after compatibility, security and license review. Name it and the reason in the PR body. |
| UI | Follow `project.md` §13. Reuse components in `packages/ui`. |
| App name | `APP_NAME` from the shared contract. Never hardcode it. |

## Commands

Phase 0 must implement and verify these scripts before they become mandatory; missing scripts are blockers, not passes.

| Command | Does |
|---|---|
| `pnpm dev` | Run the app locally |
| `pnpm typecheck` | Type checks |
| `pnpm lint` | Lint checks |
| `pnpm test` | Automated tests |
| `pnpm build` | Production build check |
| `pnpm db:types` | Regenerate database types using approved dev credentials/tooling |

All required checks must pass before opening a PR. Production build checks do not authorize production deployment.

## Enterprise gates

`docs/blueprint.md` supplies architecture, controls and invariants. `docs/project.md` is the agent-facing specification; `docs/plan.md` is the execution order. Read applicable sections, record DEC → FR → BR → ADR → TASK → AC → TEST → REL. Do not implement beyond scoped contracts. Validate RLS using actual non-bypass roles, transaction-local context, composite tenant keys, placement fencing and isolated workers. Use atomic ledger/stock transactions, durable outbox/inbox, idempotency and explicit approvals. No production keys, live payment testing or real customer data in previews. Never bypass failed checks. Report actual commands and results.
