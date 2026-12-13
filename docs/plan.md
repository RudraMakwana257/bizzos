# Plan — Business OS

The authoritative execution sequence. No artificial deadline or resource-driven scope deletion. Each phase has one GitHub Projects board if connected, with GitHub issues for tasks and PR links. If unavailable, use a local task ledger `docs/task-ledger.md`; never claim a board exists. Michael owns task planning; Jim and Dwight own distinct lanes. Phase 0 uses one lane. Tasks require IDs, dependencies, allowed paths, exact contracts, failure tests and evidence. No dependent work on unmerged code. No phase advancement without merged code and passing gates. Actual external credentials and production promotion require authorized operators.

## Phase 0 — Engineering preparation

**Goal:** Scoped SRS, ADR validation, versions/licenses, threat model, initial ERD/OpenAPI, permission matrix, repository and CI scaffold.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Single lane: specification and scaffold | §3, §9, §10, §11, §14 |
| B | Not applicable | §3, §9, §10, §11, §14 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Reproducible setup and build; approved scoped contracts; preview if connected; unresolved provider integrations recorded.

## Phase 1 — Foundation and safety spikes

**Goal:** Prove architectural boundaries.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Database routing, RLS, migrations, transactions, outbox | §3, §4, §7, §8, §9, §10, §15 |
| B | CI, web shell, telemetry, integration harness | §3, §4, §7, §8, §9, §10, §15 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Two tenants and two placements; concurrency, replay, restore and isolation tests pass.

## Phase 2 — Platform core

**Goal:** Identity, organization, entitlements and onboarding.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | OIDC, tenant registry, permissions, trial state machines | §1, §5, §6, §7, §9, §13 |
| B | Workspace, onboarding, admin and billing UX | §1, §5, §6, §7, §9, §13 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Revocation, trial independence, restricted access, tenant isolation and admin tests pass.

## Phase 3 — Transaction foundations and vertical commerce

**Goal:** Catalog, accounting, stock, POS, procurement and basic CRM.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Ledger, stock, catalog, tax, payments and procurement contracts | §2, §6, §7, §8, §17 |
| B | Sales/POS, CRM, dashboards and accessible transaction UI | §2, §6, §7, §8, §17 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Sale, return, procurement and manual payment reconcile; balanced journals; concurrent stock tests pass.

## Phase 4 — Website and commerce

**Goal:** Secure publishing, checkout and fulfillment.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Domain ownership, renderer, payment and fulfillment services | §6, §8, §9, §13, §17 |
| B | Builder, storefront and customer portal | §6, §8, §9, §13, §17 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Publication isolation, rollback, checkout sandbox, duplicate webhook and fulfillment tests pass.

## Phase 5 — Business expansion

**Goal:** HR/payroll, manufacturing, logistics, CRM, marketing and operations.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | HR/payroll and manufacturing domain services | §6, §7, §9, §17 |
| B | Operations, advanced CRM and corresponding UI; split contracts first | §6, §7, §9, §17 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Domain rules, regional validation, approvals and financial integration pass.

## Phase 6 — Collaboration

**Goal:** Documents, communications and stakeholder portals.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Storage, permissions, versioning and communications | §6, §7, §9, §13 |
| B | Portal UX, sharing and collaboration | §6, §7, §9, §13 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Scoped sharing, revocation, upload scanning and retention tests pass.

## Phase 7 — Intelligence

**Goal:** AI agents, workflows and analytics.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | AI gateway, workflow execution, approval and audit | §6, §9, §15, §16 |
| B | Assistant UX, analytics and evaluation fixtures | §6, §9, §15, §16 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Permission escapes absent in defined tests; approval binding, cost limits and evaluation gates pass.

## Phase 8 — Ecosystem

**Goal:** Compliance, integrations and marketplace.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Connector contracts, scopes, sandbox and extension isolation | §6, §8, §9, §16 |
| B | Compliance, developer portal and marketplace UX | §6, §8, §9, §16 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Verified regional rules, credential revocation and extension isolation tests pass.

## Phase 9 — Production hardening

**Goal:** Security, recovery and operational readiness.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Adversarial tests, migration, load, recovery | §4, §9, §13, §15 |
| B | Accessibility, end-to-end tests, observability and runbooks | §4, §9, §13, §15 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Independent security review and applicable legal/financial review; restore, load and acceptance evidence.

## Phase 10 — Commercial launch

**Goal:** Controlled release.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Staging verification, payment reconciliation and rollout preparation | §4, §5, §9, §15 |
| B | Customer onboarding, support and operational monitoring | §4, §5, §9, §15 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Authorized operator promotes release; production smoke and rollback readiness verified.

## Phase 11 — Expansion

**Goal:** Regional cells, dedicated tenancy and industry extensions.

**Keys needed:** Only scoped nonproduction credentials for applicable services in project.md §11; operator provisions them when required.

| Lane | Includes | project.md |
|---|---|---|
| A | Placement fencing, migration and residency | §6, §7, §9, §15, §16 |
| B | Localization, enterprise workflows and regional integration tests | §6, §7, §9, §15, §16 |

**Parallel-work rule:** Michael assigns disjoint file paths; canonical contract and migrations have one owner at a time. Use approved fixtures until prerequisites merge.

**Done when:** Per-region compliance, migration reconciliation, capacity and recovery gates pass.
