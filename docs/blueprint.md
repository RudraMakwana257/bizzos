# Business OS — Master Project Blueprint v2.0

> Universal Business Operating System | Product vision, requirements, architecture and execution governance

| Document control | Value |
|---|---|
| Version | 2.0 — 13 December 2026 |
| Status | Delegated enterprise architecture baseline; implementation evidence pending |
| Product name | Business OS (working name) |
| Platform | Responsive web only, with progressive web capabilities |
| Purpose | Production-first enterprise commercial SaaS |
| Baseline | 25 confirmed Option C decisions |

## Reading and approval rules

This revision preserves all 25 confirmed Option C product decisions and all 30 domain identifiers from v1.0. Sections 1–17 are the product baseline, updated where necessary for consistency; sections 18–35 define the proposed architecture, control requirements, growth strategy, and approval gates. ADR-001 through ADR-015 are adopted as design baselines under delegated technical authority, subject to validation. Commercial prices, legal policies and provider contracts remain separate activation decisions. If wording conflicts, the more specific v2.0 control applies unless it would change a confirmed product decision, in which case an explicit change request is mandatory. “Must” denotes a proposed release requirement, not evidence that it has been implemented. Day one means the first engineering foundation; a capability may be designed now, proven in a small spike, and activated later. No claim of perfect security, unlimited scale, certification, or absence of future migrations is made.

**Navigation:** Sections 1–17: product baseline; 18–21: operating principles, architecture, stack, data; 22–25: identity, contracts, business invariants, billing; 26–29: public web, AI, integrations, analytics; 30–33: security, reliability, delivery, commercial governance; 34–35: domain release gates, decision ledger, sources and approval.

## 1. Executive vision

Business OS is a unified, adaptive, intelligent business operating system for everyone from a street food vendor or home-based honey seller to a multinational enterprise. It connects the entire business lifecycle: discovery, establishment, configuration, launch, sales, operations, finance, workforce, automation, analysis, expansion and closure. It combines ERP, CRM, HRMS, commerce, accounting, website services, collaboration, governance and AI within a secure multi-tenant platform.

Every release is a verified milestone of the commercial product. The full vision remains in scope for the long-term roadmap; deferral is not deletion. No feature may be represented as operational until implemented and verified.

### Product principles

- One shared responsive web codebase for desktop, laptop, tablet and mobile browsers. No native Android or iOS apps, React Native, Expo, Flutter, mobile SQLite or app-store deployment.
- Simple experiences for micro businesses; sophisticated controls for enterprises; modular activation without unnecessary complexity.
- India-first localization is the proposed launch direction, with progressive international expansion subject to local laws, payment and logistics availability.
- Secure by design, accessible, auditable, financially consistent and maintainable.
- Customer ownership and portability of business data; no immediate deletion on subscription expiry.
- AI assists authorized users rather than replacing accountability or qualified professional advice.

## 2. Confirmed decision register

All entries below are confirmed Option C directions. Detailed implementation choices remain subject to review.

| ID | Decision | Binding product direction |
|---|---|---|
| DEC-001 | Complete Business Ecosystem | Unified business lifecycle, ERP, CRM, HR, finance, commerce, portals, integrations and intelligence |
| DEC-002 | Subscription and Trial Policy | Independent six-calendar-month platform and three-calendar-month website trials; monthly/yearly subscriptions or direct paid signup |
| DEC-003 | Universal Business Hierarchy | Multiple independent businesses per identity; companies, subsidiaries, franchises, branches, departments and warehouses; authorized consolidation |
| DEC-004 | Hybrid Intelligent Configuration | Recommend modules from industry, size, needs and channels; manual configuration, dependency checks and data preservation |
| DEC-005 | Website and E-commerce Engine | Premium templates, AI generation, visual editing, custom domains, SEO, multilingual commerce and custom development |
| DEC-006 | Universal Commerce | POS, online, retail, wholesale, B2B/B2C/D2C, services, appointments, rentals, subscriptions, digital goods and international marketplaces |
| DEC-007 | Adaptive Finance | Double-entry foundation, simple and enterprise interfaces, taxation, reconciliation, budgets and automated postings |
| DEC-008 | Inventory and Supply Chain | Warehouses, batch/serial/expiry, procurement, manufacturing, quality, logistics, forecasting and approved replenishment |
| DEC-009 | Workforce and HR | Full employee lifecycle, permanent/temporary/freelance/contract/daily wage work, payroll and employee portals |
| DEC-010 | CRM, Marketing and Growth | Leads, pipelines, support, loyalty, campaigns, SEO, social integrations, consent and approvals |
| DEC-011 | Operations and Projects | Tasks, Kanban, Gantt, resources, assets, maintenance, SOPs, quality, approvals and field services |
| DEC-012 | AI and Automation | Context-aware specialized agents, predictive analytics, natural-language operations and controlled autonomous workflows |
| DEC-013 | Security and Identity | Zero-trust principles, MFA, passkeys, SSO, RBAC/ABAC, encryption, audit, threat detection, backups and governance |
| DEC-014 | Intelligence and Reporting | Custom KPIs, consolidated analytics, forecasts, scenarios, traceable metrics and PDF/XLSX/CSV exports |
| DEC-015 | Integrations and Marketplace | APIs, SDKs, webhooks, connectors, visual integration builder, hardware, migration, sandbox and third-party extensions |
| DEC-016 | Collaboration and Documents | Messaging, channels, calendar, notifications, documents, versioning, approvals, knowledge and secure sharing |
| DEC-017 | Legal, Compliance and Governance | Registration assistance, licenses, obligations, contracts, insurance, risks, audits and governance; verified jurisdictional rules |
| DEC-018 | Stakeholder Portals | Branded, permission-controlled portals for customers, employees, suppliers, distributors, franchisees, contractors, accountants, auditors, investors, partners and developers |
| DEC-019 | Accessibility and Global Expansion | Adaptive modes, localization, currencies, time zones, regional rules, low-bandwidth and selected offline workflows; WCAG 2.2 AA target |
| DEC-020 | Platform Administration | Tenant lifecycle, pricing, trials, entitlements, usage, revenue, support, custom website requests, marketplace and infrastructure oversight |
| DEC-021 | System Architecture | Evolutionary modular monolith, strict boundaries, contracts/events, background workers and justified service extraction |
| DEC-022 | Multi-Tenant Data Management | Shared PostgreSQL with RLS for standard tenants; dedicated databases for eligible enterprises; central routing and controlled migration |
| DEC-023 | UI/UX Design System | Premium adaptive design, personalized dashboards, intelligent navigation, white-label branding and accessible responsive interfaces |
| DEC-024 | Engineering Quality | Specification-driven AI-assisted development, automated testing, DevSecOps, quality gates and human review |
| DEC-025 | Execution and Release | Architecture-first phased delivery, dependency-based implementation, verification gates and progressive commercial expansion |

## 3. Commercial model and customer lifecycle

Customers may start a six-calendar-month platform trial or subscribe directly. The optional premium starter business website has its own three-calendar-month trial clock, independent of platform billing. After the website trial, customers may subscribe or request professionally scoped custom development. Trial access includes relevant modules subject to configurable AI, storage and automation limits. Monthly and annual plans, enterprise arrangements, pricing, commissions, taxes, refund and grace-period policies must be configurable; amounts are not yet approved.

Lifecycle: registration → tenant creation → industry onboarding → module selection → trial or paid activation → usage and renewal → expiry/restriction → authorized export, reactivation or retention-based deletion. Entitlements are enforced server-side. Billing webhooks are authenticated, deduplicated and auditable. Expiry does not immediately destroy records. Website and platform dependency behavior after expiry follows the proposed policy in §25, subject to founder approval.

## 4. Organization, roles and configuration

A global identity may hold memberships in multiple isolated tenants. Within a tenant, companies and subsidiaries may contain branches, franchises, business units, departments, teams and warehouses. Legal ownership, operational hierarchy and reporting scope must be modeled separately where necessary. Cross-tenant access is never implied by shared identity.

Role families include platform administrator, support operator, business owner, organization administrator, branch manager, finance/accountant, sales/cashier, inventory/procurement, HR/payroll, operations, marketing, employee and external stakeholder. Roles are configurable permission bundles; resource and organizational scope, contextual policies, separation of duties and approvals further constrain actions. Support access must be explicit, time-limited and audited.

Onboarding recommends modules using business category, scale, sales channels and needs. Users can override recommendations, subject to dependencies and entitlements. Disabling modules preserves records and required accounting history. Essential, Professional and Enterprise modes change complexity of presentation, not integrity or authorization.

## 5. Master functional domain registry

Each domain below is a logical boundary, not necessarily a separate deployable service. Phase numbers are proposed delivery placement; all remain in the long-term scope. Acceptance statements are parent-level criteria, to be decomposed into individual tests.

| Module | Scope and capabilities | Dependencies / phase | Parent acceptance criterion |
|---|---|---|---|
| MOD-001 Identity & Access | Registration, sessions, MFA, passkeys, SSO, RBAC, ABAC, delegation, revocation | Foundation / 2 | Unauthorized identities and revoked memberships cannot access protected resources |
| MOD-002 Tenant & Organization | Tenant creation, switching, hierarchy, franchises, warehouses, authorized consolidation | Identity / 2 | Independent tenants cannot read or modify each other’s records |
| MOD-003 Intelligent Onboarding | Industry recommendations, setup wizard, module dependencies, manual overrides | Tenant, entitlements / 2 | Recommended modules can be safely configured without data loss |
| MOD-004 Subscriptions & Billing | Independent trials, plans, entitlements, usage, invoices, coupons, renewals, refunds | Tenant / 2 | Trial clocks and paid entitlements remain independent and enforceable |
| MOD-005 Catalog | Products, services, variants, units, bundles, digital goods, prices, media | Tenant / 3 | Authorized catalog changes preserve historical transaction prices |
| MOD-006 Sales & POS | Quotes, orders, invoices, receipts, discounts, returns, exchanges, offline POS | Catalog, inventory, finance / 3; offline later | Finalized sale preserves stock and accounting invariants |
| MOD-007 E-commerce | B2B/B2C/D2C, wholesale, checkout, appointments, rentals, subscriptions, marketplace synchronization | Catalog, payments, website / 4+ | Orders are correctly priced, authorized and fulfilled without duplicate charges |
| MOD-008 Website Engine | Premium templates, AI generation, drag-and-drop editing, themes, custom domains, SEO, multilingual pages, custom development | Tenant, catalog / 4+ | Draft and published versions remain isolated and domains are ownership-verified |
| MOD-009 Finance & Accounting | Double-entry ledger, receivables, payables, expenses, assets, budgets, statements, reconciliation | Tenant / 3 | Posted journals balance and corrections remain traceable |
| MOD-010 Taxation | GST, TDS, tax invoices, regional tax rules, statutory reports | Finance / 3, 8, 11 | Tax results use effective-dated verified rules and preserve transaction snapshots |
| MOD-011 Payments & Banking | UPI, gateways, banking adapters, refunds, settlements, reconciliation | Finance / 3–4 | Verified duplicate callbacks cannot create duplicate financial effects |
| MOD-012 Inventory & Warehouses | Stock movements, transfers, reservations, batch, serial, expiry, counts, valuation | Catalog / 3 | Concurrent transactions cannot violate configured stock invariants |
| MOD-013 Procurement & Suppliers | Requests, quotations, purchase orders, receipts, supplier bills, approvals | Inventory, finance / 3 | Goods receipts and liabilities reconcile with approved procurement |
| MOD-014 Manufacturing & Quality | BOM, production orders, work centers, material planning, costing, inspections | Inventory, procurement / 5 | Production consumption and output remain traceable |
| MOD-015 Supply Chain & Logistics | Fulfillment, carriers, distribution, tracking, forecasting, replenishment | Inventory, orders / 4–5 | Shipment state and stock allocation remain consistent |
| MOD-016 Human Resources | Recruitment, employee records, attendance, shifts, leave, onboarding, training, performance | Identity, organization / 5 | Employee records and approvals respect organizational permissions |
| MOD-017 Payroll & Compensation | Salary, daily wages, contractors, deductions, reimbursements, payslips, approvals | HR, finance, tax / 5 | Approved payroll is reproducible and protected from duplicate posting |
| MOD-018 CRM & Customer Service | Contacts, leads, opportunities, pipelines, history, tickets, loyalty | Tenant, sales / 3, 5 | Customer history and support records are scoped and traceable |
| MOD-019 Marketing & Growth | Campaigns, segments, consent, promotions, SEO, social integrations, AI insights | CRM / 5+ | Bulk messages and spending respect consent and approval rules |
| MOD-020 Projects & Operations | Tasks, Kanban, Gantt, milestones, resources, time, assets, maintenance, SOPs, field service | Organization / 5 | Assignments, status changes and approvals are auditable |
| MOD-021 Communication | Messaging, channels, announcements, notifications, calendar, email/SMS/video integrations | Identity / 6 | Only authorized recipients receive protected content |
| MOD-022 Documents & Knowledge | Storage, versioning, contracts, OCR, knowledge bases, approvals, digital signatures | Identity, object storage / 6 | File access, versions and secure sharing are enforced |
| MOD-023 AI & Automation | Specialized agents, voice, multilingual assistance, extraction, scheduling, workflows, anomaly detection | Module contracts / 7; selected early features | Agents cannot exceed delegated permissions or bypass approvals |
| MOD-024 Business Intelligence | Dashboards, custom KPIs, reports, forecasts, scenarios, consolidation, exports | Domain events / 3, 7 | Metrics reconcile to authorized source records and forecasts show uncertainty |
| MOD-025 Governance & Compliance | Registration assistance, licenses, obligations, contracts, insurance, risk, audits, calendars | Organization, documents / 8 | Obligations are jurisdiction-specific and traceable to verified rules |
| MOD-026 Stakeholder Portals | Branded customer, employee, supplier, distributor, franchisee, contractor, accountant, auditor, investor, partner, developer access | Identity, domain APIs / 4–6 | External users see only explicitly authorized resources |
| MOD-027 Integrations & Developers | APIs, SDKs, webhooks, connectors, visual builder, hardware, migration, sandbox | Contracts / 8 | Scoped credentials, signed webhooks and revocation work correctly |
| MOD-028 Application Marketplace | Extension publishing, review, permissions, installation, licensing, commissions | Integration platform / 8+ | Extensions cannot escape approved scopes and can be revoked |
| MOD-029 Localization & Accessibility | Languages, currencies, time zones, regional settings, adaptive UI, low bandwidth, offline PWA | All modules / continuous | Supported workflows meet defined accessibility and locale tests |
| MOD-030 Platform Administration | Tenant lifecycle, pricing, billing, usage, support, custom website requests, marketplace, infrastructure and security | Platform core / 2+ | Administrative actions are restricted, auditable and do not bypass tenant controls |

## 6. Core business rules and workflows

### Finance and inventory

- BR-FIN-001: Every posted journal balances in the applicable accounting currency. Use exact decimal arithmetic, explicit currency, rounding policies and immutable posted entries; correct through authorized reversals or adjustments.
- BR-FIN-002: Fiscal periods can be closed and locked. Tax, exchange rates and prices used in transactions must be preserved. Consolidation requires authorized scope and appropriate currency treatment.
- BR-FIN-003: Payments, refunds and event retries are idempotent. Reconciliation identifies unmatched and failed transactions. Sensitive transfers and payroll require explicit authorization.
- BR-INV-001: Every stock movement has a source, quantity, warehouse, timestamp and audit trail. Adjustments require reason and authorization.
- BR-INV-002: Reservations, transfers, batch/serial/expiry and valuation obey transactional invariants. Negative stock and valuation policies require explicit configuration. Replenishment respects approvals.
- BR-COM-001: Orders preserve pricing and tax snapshots; returns link to original transactions; external payment and fulfillment states are reconciled rather than assumed successful.

### End-to-end reference workflows

1. Micro business: create tenant → configure simple workspace → add product → record sale and expense → update stock and ledger → display daily performance.
2. Online seller: create catalog → publish branded website → customer checkout → verify payment → reserve/fulfill stock → invoice and ledger → customer notification → analytics.
3. Enterprise procurement: request → approval → purchase order → receipt and quality check → supplier bill → reconciliation and payment approval.
4. Workforce: recruit → onboard → attendance/leave → payroll calculation → approval → posting and payslip.
5. AI replenishment: low-stock event → forecast → draft purchase request → manager approval → procurement execution → audit and notification.
6. Subscription: signup → independent trial activation → entitlement evaluation → renewal or expiry → controlled access/export and retention.

## 7. Engineering architecture

### Core technology baseline

| Layer | Technology / decision |
|---|---|
| Web | Next.js + React + TypeScript |
| Backend | NestJS + TypeScript |
| Architecture | Evolutionary modular monolith |
| Design | Pragmatic DDD + Clean Architecture |
| Communication | Module contracts + domain events |
| Database | PostgreSQL; hybrid tenancy |
| Cache / async | Redis + BullMQ |
| Offline browser | PWA + IndexedDB for selected workflows |
| AI services | Python + FastAPI when justified; provider-independent orchestration |
| Infrastructure | Docker + managed cloud services |
| Development | Codex + Claude + qualified human/senior engineer review |

Proposed supporting technologies: REST/OpenAPI, WebSockets where needed, pgvector when justified, S3-compatible object storage, pnpm, Turborepo, Git/GitHub, GitHub Actions, Tailwind CSS, Radix UI, shadcn/ui, TanStack Query/Table, React Hook Form, Zod, Zustand where needed, ECharts, Motion, Lucide, Storybook, Kysely + node-postgres as proposed SQL-first baseline (see ADR-003); Prisma remains an alternative only after an equivalent RLS/transaction spike, OpenTelemetry, Prometheus/Grafana, Nginx or managed ingress. Verify versions, licenses, compatibility and actual need before adoption.

```mermaid
flowchart TD
  U[Business workspace / storefront / portals / platform admin] --> W[Next.js responsive web]
  W --> A[NestJS API: identity, tenant resolution, authorization]
  A --> M[Modular monolith: domain modules]
  M --> P[(PostgreSQL)]
  M --> O[Transactional outbox]
  O --> Q[Redis / BullMQ workers]
  M --> S[Object storage]
  Q --> I[External integrations and optional FastAPI AI service]
  M --> R[Observability]
  Q --> R
```

Modules own business rules and persistence access. Presentation handles transport; application orchestrates use cases; domain owns invariants; infrastructure implements ports. Domain code must not depend on infrastructure. Use synchronous contracts and shared transactions for critical invariants; use asynchronous events for safely deferred effects. No direct cross-module table mutation. Section 19 defines the permitted public-facade transaction coordinator. Extract services only when measured scaling, isolation or operational needs justify it.

### Proposed repository structure

```text
business-os/
  apps/                 # web, api, worker; storefront/admin/ai-service when justified
  packages/             # ui, contracts, validation, database, permissions, localization, configuration, utilities
  infrastructure/       # docker, deployment, monitoring
  tests/                # integration, e2e, security, performance
  docs/                 # product, requirements, architecture, database, api, security, design-system, decisions, testing, roadmap
  scripts/
  .github/workflows/
  AGENTS.md
  CLAUDE.md
  README.md
  SECURITY.md
  CONTRIBUTING.md
  pnpm-workspace.yaml
  turbo.json
  compose.yaml
  package.json
  .env.example
```

Create only necessary packages and applications. Separate frontend surfaces may initially share deployment and code. Keep secrets out of source control.

## 8. Data architecture and tenancy

Central control plane stores identity references, tenant registry, subscriptions, entitlements, usage and database placement. Standard tenants share PostgreSQL with mandatory tenant identifiers, tenant-aware foreign keys, application authorization and row-level security (RLS). Eligible enterprise tenants receive dedicated databases according to workload, security and regulatory requirements. Central routing resolves authorized tenant placement; caches, jobs, search, files, logs and AI context must also be tenant-aware.

Implement placement routing and shared tenancy first; demonstrate the same schema and contracts against a second isolated database before enabling production tenants. Dedicated provisioning, controlled relocation and full-stack isolation activate only when justified; see §21. Migration requires controlled write cutover, verified export/import, reconciliation, rollback and audit. Dedicated placement does not remove application authorization requirements.

### Logical entity catalog (preliminary)

| Domain | Candidate entities |
|---|---|
| Identity | users, identities, sessions, credentials, roles, permissions, memberships, access_policies |
| Organization | tenants, companies, business_units, branches, departments, teams, warehouses, tenant_placements |
| Billing | plans, subscriptions, trials, entitlements, usage_records, billing_invoices, coupons |
| Catalog | products, services, variants, categories, units, price_lists, product_media |
| Commerce | quotations, sales_orders, order_items, invoices, returns, credit_notes, pos_sessions, appointments, rentals |
| Payments | payment_intents, payments, refunds, settlements, bank_accounts, reconciliations |
| Accounting | chart_of_accounts, journal_entries, journal_lines, fiscal_periods, budgets, fixed_assets |
| Inventory | stock_items, stock_movements, stock_reservations, batches, serial_numbers, stock_counts |
| Procurement | suppliers, purchase_requests, purchase_orders, goods_receipts, supplier_bills |
| Manufacturing | bills_of_materials, work_orders, work_centers, production_records, quality_checks |
| Logistics | shipments, shipment_items, delivery_events, carriers, fulfillment_orders |
| HR | employees, contracts, attendance, shifts, leave_requests, payroll_runs, payslips |
| CRM/marketing | contacts, leads, opportunities, pipelines, activities, support_tickets, loyalty_accounts, campaigns, audiences, consent_records, promotions |
| Operations | projects, tasks, milestones, assignments, time_entries, assets, maintenance_requests |
| Websites | websites, domains, templates, pages, page_versions, themes, publications, seo_settings |
| Collaboration | channels, conversations, messages, notifications, calendar_events |
| Documents | documents, document_versions, file_objects, folders, approvals, signatures |
| AI/workflows | ai_agents, ai_runs, ai_usage, workflows, workflow_versions, workflow_runs, action_approvals |
| Analytics | metric_definitions, dashboards, widgets, report_definitions, report_runs |
| Governance | obligations, licenses, compliance_tasks, risks, audits, insurance_policies |
| Portals | portal_configs, invitations, external_memberships, delegated_access |
| Integrations | integrations, connections, api_clients, webhooks, webhook_deliveries |
| Marketplace | extensions, extension_versions, installations, licenses, marketplace_transactions |
| Localization | locales, translations, currencies, exchange_rates, regional_settings, tax_rules |
| Platform | audit_events, feature_flags, support_cases, outbox_events |

Use UUIDv7 for new internal identifiers where the validated implementation supports it (UUIDv4 permitted for public opaque tokens or legacy IDs; never an authorization control), UTC timestamps, exact NUMERIC money, versioned migrations, measured indexes, transactional outbox and protected audit records. Test RLS using actual non-bypass application roles, connection pooling and workers. Define backup, PITR, restoration, retention, export and deletion policies. Physical schemas, keys, cardinalities and migrations remain detailed design deliverables.

## 9. API and event contracts

Versioned REST under `/api/v1/`; domains include auth, tenants, organizations, subscriptions, products, sales, inventory, procurement, accounting, payments, employees, CRM, projects, websites, documents, AI, analytics, compliance, integrations, marketplace and platform. Define OpenAPI schemas, validation, pagination, consistent errors, resource authorization, rate limits, correlation IDs and idempotency keys. Never trust a client-supplied tenant ID without membership validation.

Example events: `tenant.created.v1`, `subscription.activated.v1`, `subscription.expired.v1`, `sales.order.finalized.v1`, `payment.confirmed.v1`, `inventory.stock.low.v1`, `procurement.goods.received.v1`, `employee.created.v1`, `website.published.v1`, `workflow.approval.requested.v1`, `compliance.deadline.approaching.v1`. Events carry version, ID, tenant context, timestamp and correlation ID; minimize sensitive payloads. Use durable outbox, idempotent consumers, bounded retries, dead-letter handling and reconciliation. Endpoint-level contracts and event schemas must be approved before implementation.

## 10. Security, privacy and governance

Authenticate → resolve authorized tenant → validate membership → check entitlement → evaluate resource permissions and contextual policies → execute → audit. Deny by default. Use MFA/passkeys/SSO progressively, secure sessions, TLS, encryption at rest and field encryption where justified, secrets management, least privilege and separation of duties. Protect against injection, XSS, CSRF, broken object authorization, malicious uploads, payment replay, insider abuse, supply-chain vulnerabilities and AI prompt injection. Scan files, restrict extensions and protect audit logs. Establish incident response, backup recovery, data subject/export workflows and threat monitoring.

Compliance readiness is not certification. Validate applicable Indian and international privacy, tax, labor, consumer and payment requirements with qualified professionals. Legal and registration assistance does not guarantee official approvals or replace professional advice. Prefer hosted payment processing to minimize sensitive card-data handling. External APIs and official integrations depend on availability and permissions.

## 11. AI and automation

Specialized agents: finance, sales, inventory, HR, marketing, website, operations, support, growth, supply chain, compliance and integrations. Capabilities include natural-language assistance, voice, multilingual interaction, document extraction, anomaly detection, forecasts, reports, scheduling and configurable workflows. Model-independent adapters, tenant-scoped retrieval, usage limits, evaluation, audit and privacy controls are mandatory.

| Level | Authorization |
|---|---|
| L1 | Read authorized data |
| L2 | Recommend actions |
| L3 | Prepare drafts |
| L4 | Execute after explicit approval |
| L5 | Execute predefined, authorized low-risk workflows |

Agents use normal business APIs, never unrestricted database access. High-risk financial, payroll and destructive actions require explicit approval. Treat retrieved content as untrusted; prevent tool privilege escalation; recheck permissions at execution. Workflows support triggers, conditions, actions, delays, scheduling, approval, retries and history. Forecasts distinguish uncertainty from facts. Provider selection, cost, retention and evaluation thresholds remain open.

## 12. UI/UX and global experience

Create a proprietary premium design system with shared tokens, typography, spacing, accessible components, dark/light themes, responsive layouts, personalized dashboards, drag-and-drop widgets, intelligent navigation, universal search, command palette, keyboard shortcuts, notifications, contextual AI and white-label branding. Provide Essential, Professional, Enterprise, stakeholder, platform admin and storefront experiences. Every screen handles loading, empty, error, success, permission-denied and relevant offline states. Avoid generic unmodified templates and unnecessary visual clutter.

Proposed initial languages: English, Hindi and Gujarati. Support translation-ready content, currency, time zone, locale, regional tax/payment/shipping and multilingual storefronts. Target WCAG 2.2 AA. PWA offline functionality is limited to explicitly designed workflows with safe synchronization, conflict handling and protection of locally stored data. No separate native mobile app.

## 13. Non-functional requirements and quality gates

Proposed targets, not measured results or contractual SLAs: 99.9% initial availability; p95 under 500 ms for defined common API operations under agreed load; LCP at most 2.5 seconds at p75 on supported key pages; critical-data RPO 15 minutes and RTO 4 hours where infrastructure supports them. Validate load profiles, costs and recovery scenarios before commercial commitments.

Testing covers unit/domain, integration, API contracts, E2E, tenant isolation, security, concurrency, idempotency, migrations, accessibility, performance, backup restoration, AI evaluation and regression. Candidate tools: Vitest/Jest, Supertest, Testcontainers, Playwright, k6, OWASP ZAP, Trivy, Dependabot, pytest, ESLint and Prettier. Use strict TypeScript and reproducible builds.

Release gates: approved scope implemented; build, lint, type checks and required tests pass; critical security issues resolved; financial and tenant invariants verified; migrations and recovery tested as applicable; documentation and acceptance evidence updated; qualified human approval obtained. No fake functionality, hidden failures or weakened tests. Local, test, development, staging and production environments may be consolidated outside production initially to reduce costs. Use controlled CI/CD, feature flags, monitoring and rollback plans.

## 14. Roadmap and release strategy

| Phase | Deliverables | Exit evidence |
|---|---|---|
| 0 | Master blueprint, detailed SRS, feature registry, architecture, data/API design, acceptance criteria | Approved specifications and scoped implementation plan |
| 1 | Monorepo, local Docker, shared packages, CI and test foundation | Reproducible setup, build and smoke tests |
| 2 | Identity, tenancy, hierarchy, onboarding, subscriptions, platform admin | Isolation, permissions and billing lifecycle tests |
| 3 | Catalog, sales/POS, inventory, procurement, accounting, basic CRM and analytics | Verified end-to-end transaction and ledger/stock invariants |
| 4 | Website, storefront, checkout, payments, shipping, customer portal | Verified publication and order/payment workflows |
| 5 | HR/payroll, advanced CRM, operations, manufacturing, supply chain | Domain-specific acceptance and integration tests |
| 6 | Collaboration, documents, knowledge and stakeholder portals | Secure sharing and scoped portal tests |
| 7 | AI agents, automation, advanced intelligence | Permission, approval, evaluation and workflow tests |
| 8 | Compliance, integrations, developer ecosystem and marketplace | Verified jurisdiction/provider requirements and extension isolation |
| 9 | Production hardening | Independent security review, load, accessibility and recovery evidence; equivalent gates apply to every earlier production release |
| 10 | Commercial launch | Operational readiness, support, billing and customer onboarding |
| 11 | Global expansion | Regional validation, scaling and industry extensions; dedicated tenancy may activate earlier after its gates |

Security, accessibility, testing and documentation run throughout. Phase placement is proposed, not a calendar commitment. Advanced capabilities may be split into incremental releases without removing them from scope.

### Initial commercial vertical slice

Deliver isolated tenants, onboarding, independent trials, catalog, inventory, ledger, sales and procurement, analytics and a secure storefront. Release only after applicable production gates.

## 15. AI-assisted engineering directive

Codex and Claude must read approved specifications and inspect the actual repository/environment before changing code. Plan only the authorized phase; implement through module contracts; write and execute tests; resolve failures without weakening controls; update documentation and traceability; report commands, results, limitations and remaining work. Stop at phase boundaries for evidence review by the lead; external production authorization remains human-owned. Do not silently alter decisions, add unnecessary dependencies, expose secrets, perform destructive operations, deploy to production or claim verification without evidence. Human senior engineering review is required for production readiness; AI review is not a substitute.

Traceability chain: DEC → FR → BR → ADR → TASK → AC → TEST → REL. Each detailed feature record must contain ID, decision references, actors, prerequisites, permissions, happy path, failure paths, invariants, dependencies, acceptance criteria, test evidence and release placement. Record architecture changes in ADRs; maintain an explicit deferred backlog and change-control log.

## 16. Risk register and unresolved specifications

| Risk | Mitigation |
|---|---|
| Excessive scope and limited time | Prioritize complete vertical slices and phased releases |
| Cross-tenant leakage | RLS, scoped contracts and adversarial isolation tests |
| Financial errors | Exact arithmetic, invariants, reconciliation and professional review |
| AI-generated inconsistency | Specifications, quality gates and human review |
| Trial and infrastructure costs | Usage limits, abuse prevention and measured scaling |
| Provider and legal constraints | Adapters, verified rules and provider validation |
| Offline conflicts | Explicit synchronization and idempotency policies |
| Marketplace abuse | Extension isolation, review, scopes and revocation |
| Data loss | Backups, restoration tests and controlled migration |

Open items: final brand/name/logo; pricing, trial limits, expiry/grace and retention policies; accounting valuation and regional tax policies; payment, AI, hosting, email/SMS and logistics providers; website builder component model; physical database schema; endpoint and event contracts; detailed feature-level SRS and test cases; dependency versions and licenses; release scope and capacity targets. Resolve these explicitly rather than inventing requirements.

## 17. Current status and next action

All 25 high-level decisions remain confirmed. This revision adds architecture-level requirements and verifiable gates. Phase 0 remains subject to approval and delivery of the scoped feature specifications, physical schemas and executable contracts. No implementation, dependency installation, deployment or engineering verification is claimed.

Next: approve the v2.0 technical proposals, resolve the launch blockers in §35, execute the foundation spikes, and authorize a scoped Phase 1 plan. Preserve all confirmed requirements and document any proposed changes for approval.

---

# PART II — Architecture and engineering constitution

## 18. Founder, CTO and engineering principles

### 18.1 Optimize for evolution, not speculation

- One product, one release train initially, one authoritative implementation of each business rule. A tenant configuration is not a fork of the codebase. Use versioned industry packs, regional packs, and entitlements. No customer-specific branches in production.
- Protect hard-to-change foundations: tenant identity, legal entity boundary, identifiers, data ownership, financial records, authorization, contracts, schema migration, time/currency, audit, and recovery. Keep vendors and deployment topology replaceable where the business value warrants it.
- Build vertical slices, not a framework for a hypothetical enterprise. No default Kubernetes, service mesh, Kafka, multi-primary database, custom IAM, custom distributed workflow engine, or data lake. Each has an explicit activation case. Do not implement adapters for providers that have no plausible use case.
- Prefer boring, supported, portable technology. Track support expiry and upgrade continuously. Avoid promising that software will never change; prove changes can be made safely with compatible contracts and rolling migrations.
- Never sacrifice tenant isolation, authorization, financial integrity, privacy, or recovery for a demo, trial, enterprise request or AI convenience. Commercial availability is an evidence-based decision, not a phase number.
- The control plane is logically separate from tenant business data. Start with independent databases and credentials on managed infrastructure where economical; physical separation of compute is not mandatory at first.
- Single-writer authority per tenant placement and per aggregate. No synchronous cross-region writes by default. Critical business transactions are locally atomic; cross-boundary business processes are explicit state machines with reconciliation.

### 18.2 Responsibility and approval

| Role (may be held by same person initially) | Accountable for | Approval evidence |
|---|---|---|
| Founder/product owner | Customer segment, pricing, scope, product policies | Signed decision log, product acceptance |
| Co-founder/business lead | Market validation, onboarding, support, unit economics | Pilot feedback and commercial model |
| CTO | Architecture, budget, platform risks, releases | ADRs, release and risk review |
| Principal architect | Boundaries, contracts, evolvability, dependency rules | Architecture fitness tests and diagrams |
| Domain lead/accountant | Posting rules, inventory, regional finance | Reviewed rules and reconciliation fixtures |
| Security/privacy lead | Threat models, data processing, access, incident response | Security gate and privacy review |
| UX/accessibility lead | Adaptive design and inclusive workflows | Tested journeys and accessible components |
| Engineering/QA/SRE | Implementation, independent checks, monitoring, recovery | CI artifacts, test runs and restore evidence |

A small team may combine roles; risky releases still need a qualified independent reviewer, and financial/compliance rules need domain expertise. AI assistants are contributors, not approvers. Record dissent, risks accepted, owners and expiry. Critical safety or integrity failures cannot be waived by commercial pressure.

## 19. Target system architecture

### 19.1 Logical architecture and trust boundaries

```mermaid
flowchart TB
  B[Workspace / portal browser] --> E[Edge: TLS WAF rate limits]
  C[Public storefront / custom domain] --> E
  A[Platform operator] --> E
  E --> W[Private workspace and portal web]
  E --> S[Public storefront renderer]
  E --> M[Platform admin web]
  W --> G[API ingress / session validation]
  S --> G
  M --> CP[Control plane API]
  G --> I[Identity, authorization and tenant resolver]
  I --> CP
  CP --> CD[(Control plane database)]
  I --> R[Placement router: region / cell / DB]
  R --> D[Cell A: stateless modular domain API]
  R --> D2[Cell B or dedicated cell: same build]
  D --> P[(Pooled tenant PostgreSQL)]
  D2 --> P2[(Dedicated or pooled PostgreSQL)]
  D --> O[Outbox relay and workers]
  D2 --> O2[Cell-local relay and workers]
  O --> Q[Queue / external integrations / AI gateway]
  O2 --> Q2[Cell-local integrations]
  D --> F[Scoped object storage / cache / projections]
  D2 --> F2[Cell-local object storage / projections]
  D --> T[Redacted telemetry]
  D2 --> T
```

Control plane owns identity links, membership status and authorization version, tenant directory, placement, billing, entitlements, provisioning, platform support and metering. Domain plane owns business records, organization scopes, tenant roles, business settings, ledger, stock, orders, documents and local projections. Control-plane membership and tenant-plane role bindings are related by stable IDs; role access is checked from the current authoritative scope. Membership creation and revocation span the control and tenant planes: provision with a pending state and idempotent saga; grant becomes active only after the tenant binding exists; revoke centrally first, invalidate authority, then clean up bindings asynchronously. Define a bounded revocation propagation SLO; sensitive operations require fresh authoritative checks and fail closed. Do not assume cross-database ACID. Global identities are not shared tenant contact or employee records. Admin and public customer surfaces use distinct sessions/audiences and cookies. Storefront requests resolve a verified hostname; a storefront token cannot reach workspace or control-plane APIs.

Routing workflow: authenticate → select an authorized tenant → check current placement and epoch → route to the home cell → verify trusted service identity and context → resolve permission and entitlement → open transaction → execute domain use case. A failed or stale routing/authorization check fails closed; membership/version checks and placement fences are revalidated as described below. External clients never select a DB URL or cell. Router caches have bounded TTL and invalidation; write operations use a placement fence persisted in each tenant database, not only a directory-cache check. Every write transaction must acquire a compatible tenant placement guard and validate ACTIVE state/epoch; relocation obtains an exclusive guard, waits for in-flight writes, marks the old placement fenced, then copies and reconciles. New placement becomes writable only after authoritative cutover. Define and test a crash-recoverable protocol for transitions; if uncertain, both placements remain read-only until reconciled. Do not perform global business queries against all cells from a request path.

### 19.2 Physical topology, phase evolution and trade-offs

| Stage | Deployable components | Evolution mechanism | Deliberately absent |
|---|---|---|---|
| Foundation/local | web, API, worker, two logical PostgreSQL databases, cache/queue, local object store | Same containers and migration pipeline as production | HA, distributed orchestration |
| First production | Edge/CDN/WAF, stateless web/API replicas, workers, managed PostgreSQL with backups and HA as required, queue/cache, object store, telemetry | Horizontal scaling, separate worker concurrency, managed failover | Multi-region writes, mandatory Kubernetes |
| Growth | More cells/tenant pools, read replicas for eligible projections, dedicated heavy-tenant DB, independent storefront/AI workers | Placement routing and shared versioned schema; per-cell quotas | Microservices without evidence |
| Enterprise/regional | Region-local cells, optionally dedicated compute/DB/storage/keys, controlled cross-region reports | Deployment stamps via IaC, residency-aware routing, per-cell recovery | Global shared transactional DB |
| Selective extraction | Only modules with stable contracts and measured need | Strangler migration, event replay, versioned interfaces, one data owner | Big-bang rewrite, unrestricted cross-service joins |

Cell = a bounded blast-radius deployment stamp (application replicas, database placement, queue and storage namespace, secrets, telemetry). The initial deployment can be a single cell. Cell A and B must run the same schema and domain API; no bespoke enterprise fork. Control-plane outage: allow no new authorization changes/provisioning; existing strictly low-risk reads may use explicitly approved short-lived cached authority; high-risk writes fail closed if permission, entitlement or placement cannot be confirmed. Degrade analytics, AI and marketing before core transactions. Keep billing/identity service dependencies explicit; avoid synchronous loops.

### 19.3 Module boundaries and dependency law

Each module exposes an application facade, typed commands/queries, versioned integration events and a migration-owned schema namespace. Domain logic cannot import UI, ORM, transport or provider SDKs. Domain modules do not import another module's internal repository or update its tables. A narrowly scoped transaction coordinator may call several public module facades using the same tenant transaction, allowing ledger, inventory and order atomicity without table-level coupling. Enforce dependency graph in CI. Shared kernel contains identifiers, money/quantity primitives, clock, result/error types and event envelope only; no giant shared business service.

Dependency layering: platform identity/tenant/configuration → domain foundations (catalog, accounting, inventory, customer/supplier party references) → orchestration (sales, procurement, payroll, production) → channels (storefront, POS, portals) → projections (reports, notifications, AI). A module may emit events to avoid dependency cycles. Reporting does not own source transaction data. Cross-module referential integrity can be explicit, including FKs to stable public identity tables; public migrations have compatibility contracts. Never use generic polymorphic IDs for core financial integrity when real FKs are possible.

Use commands for intentional state changes, queries for reads, and events for already-committed facts. CQRS can be a simple separation in code, not an independent datastore by default. Do not event-source all entities; append-only ledger, inventory movement and audit logs are intentional exceptions. Business workflows spanning payment providers or cells do not hold database transactions open.

## 20. Technology stack decision and lifecycle

The following is the proposed engineering baseline. It is a selection of families, not a verified dependency lockfile. At Phase 1, choose exact compatible supported versions from official release/support pages, record licenses/SBOM, run the spikes, and pin lockfiles and image digests. Do not use preview, unsupported or end-of-life runtimes for production. A scheduled dependency review prevents permanent stagnation.

| Concern | Default choice | Reason / boundary | Later or rejected alternative |
|---|---|---|---|
| Languages/runtime | TypeScript strict; supported Node.js LTS | One primary language across web, API and worker; no business logic in Next.js | Python only for differentiated AI/data workloads |
| Web | Next.js App Router + React, responsive PWA | SSR/SEO for public surfaces; accessible workspace and portals | No native mobile; no duplicated frontend stack |
| API | NestJS + Fastify adapter (compatibility spike) | Modular DI, typed contracts, scalable HTTP | Express fallback if adapter incompatibilities; no parallel REST implementation |
| Data access | PostgreSQL + node-postgres + Kysely; reviewed SQL migrations | Explicit SQL, RLS, locks, composite keys, predictable transaction scope | Prisma only if parity demonstrated; no generic repository hiding SQL |
| Contract | OpenAPI 3.1 where toolchain supports, JSON Schema / Zod at boundary, generated clients | One versioned contract, validation on server | GraphQL only for a measured read-client need |
| Cache | Redis-compatible managed cache, Redis or Valkey subject to compatibility/license review | Rate limits, ephemeral data; not truth | Separate queue instance from evictable cache |
| Async jobs | BullMQ with compatible durable Redis configuration | Mature worker model and retry controls | PostgreSQL-backed queue only after specific compatibility/load review; broker later |
| Storage | S3-compatible private object storage, signed URLs | Large files off transactional DB | CDN for immutable public assets only |
| Auth | Standards-compliant managed OIDC identity provider; WebAuthn/passkeys, SAML/SCIM capability assessed | Avoid building credential handling; internal authorization remains authoritative | Self-hosted established IdP when team can operate it; no custom crypto |
| UI system | Tailwind, Radix primitives, shadcn/ui as source components, Storybook, Lucide | Shared tokens, accessible primitives, owned components | No mandatory animation on critical screens |
| UI data/forms | TanStack Query/Table, React Hook Form, Zod; Zustand for local UI state only | Server-state cache and typed validation | Do not mirror server authorization in client state |
| Reporting | PostgreSQL projections/materialized views, ECharts, asynchronous exports | Reconcile to transaction source | OLAP warehouse/CDC when query pressure proves need |
| Search | PostgreSQL full-text/trigram, optional pgvector with scoped queries | Fewer moving parts | OpenSearch or other engine only on measured relevance/latency |
| AI | Provider gateway in API/worker, optional Python/FastAPI | Tool authorization and cost centralized | Separate inference services only for compute/isolation |
| Realtime | SSE or WebSockets when justified; resumable polling fallback | Notifications not authoritative state | Broker fanout across replicas when required |
| Monorepo/build | pnpm, Turborepo, Git, GitHub Actions | Shared contracts, deterministic builds | No unnecessary app/package explosion |
| Infrastructure | Docker OCI, Terraform/OpenTofu after license/team review, managed container runtime | Repeatable regional cells and isolated environments | Kubernetes only on demonstrated operational case |
| Observability | OpenTelemetry + managed or Prometheus/Grafana stack; structured logs | Portable signals, correlation, SLOs | Dedicated telemetry stack when operationally justified |
| Testing/security | Jest/Vitest choose per runtime without duplicate suites, Testcontainers, Playwright, k6, SAST/SCA, Trivy, OWASP ZAP | Real dependencies and layered verification | Independent penetration testing before commercial launch |

Use a primary cloud selected by region/residency, managed PostgreSQL and restore capabilities, cost at low and high load, support, IAM and team skills; AWS is a reasonable reference implementation, not an approved vendor. Map portability-critical interfaces (SQL, object store, OIDC, OCI, OpenTelemetry); accept cloud-specific infrastructure modules when they reduce operational risk. Do not attempt active multi-cloud in v1. Review licenses for queue/cache, libraries, images, fonts, AI models, generated assets and marketplace components. Maintain allowed-license policy and third-party notices.

## 21. Data architecture: tenancy, consistency and migration

### 21.1 Physical ownership model

| Store | Authority and examples | Rules |
|---|---|---|
| Control database | global identity references, tenant memberships, directory, placement/epoch, subscriptions, entitlement snapshots, usage and provisioning records | Separate DB credentials; no unrestricted domain reads; minimal customer metadata |
| Tenant database (pool or dedicated) | legal entities, business records, module-owned tables, tenant roles, outbox/inbox, audit, projections | Identical migrations across placements; tenant column and RLS even in dedicated DB |
| Object store | immutable versions and blobs, export artifacts, attachments | Scoped object keys, policy checks, short-lived signed URLs, checksum, quarantine |
| Queue | delivery of pending tasks | At-least-once assumption; no permanent financial state; cell/tenant context |
| Cache/search/projections | reconstructable derivative state | Tenant+scope+version keys; permission filter, purge and replay |

Conceptual keys: tenant_id is immutable UUID; legal_entity_id scoped to tenant; operational_unit_id scoped to tenant; branch and warehouse belong to validated entity/scope; user_id global; membership_id scoped to tenant; business document has immutable internal ID and separately assigned legal display number. A party (person or organization) may be customer and supplier within one tenant but never globally merged by email. Model valid-from/to for ownership, tax rules, employment, prices and permissions where historical accuracy matters. Use hierarchical adjacency edges with acyclicity checks and a tested closure/read model for scoped queries; avoid nested tree assuming all relationships are legal ownership. Different tenants remain separate even if same individual owns them; authorized consolidation uses explicit grants and separate reporting.

### 21.2 Mandatory database guardrails (D0)

Every tenant-owned table has tenant_id NOT NULL, tenant-aware unique keys and composite FKs including tenant_id where references must be same-tenant. Enforce CHECK constraints, non-nullability, referential actions and uniqueness at DB level. Index according to query shape, generally tenant_id leading for tenant-bound scans. Require explicit limits and keyset pagination. Use schema ownership plus module ownership checks. No wide unbounded selects, implicit cascade deletes on financial records, or universal soft-delete filter masking required retention.

Example pattern (illustrative, not executable migration specification):

```sql
CREATE TABLE catalog.product (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  sku text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, sku)
);
ALTER TABLE catalog.product ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.product FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON catalog.product
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
-- Runtime role must not own tables, have BYPASSRLS, be superuser, or access migration credentials.
```

Set context using parameterized `set_config('app.tenant_id', tenant, true)` inside the same explicit transaction/connection used for all SQL. Never set persistent session context in a pooled connection. Resolve tenant placement and authenticated scope before starting. Fail closed when context missing, invalid or unauthorized. Disallow arbitrary SQL from clients and AI; RLS is defense in depth against mistakes, not protection from compromised runtime credentials. Review SECURITY DEFINER functions, views, role membership, maintenance jobs, foreign-key side channels and privileged migrations. Tests cover pooled A→B→missing context, exceptions, rollback, concurrency, all writes and reads, raw queries, jobs, exports and restore. Explicitly test real runtime grants, not owner account. Control plane tables use their own authorization controls and restricted service principals.

### 21.3 Transactions, numerics and retention

Use short ACID transactions; row locks or atomic conditional updates for stock/reservations; optimistic version checks for drafts; serializable isolation where invariant requires it with bounded retry on serialization failures. Lock ordering must be deterministic for multi-row operations. Define every aggregate concurrency model. Use exact NUMERIC with explicit scale per monetary/quantity/rate use case; serialize monetary values as decimal strings and ISO currency, not JS floating point. Document rounding point, rounding residual account and unit conversions. Persist transaction local date, timezone and UTC instant separately where legal/business periods depend on dates. Store source snapshots for historical rules. Do not rely on UUID order for business event chronology.

Define table classification, retention, lawful basis, archive, deletion and hold rules before collecting data. Maintain business history and statutory records when required; pseudonymize non-required personal fields where lawful. Deletion jobs remove live data, derived indexes, files and keys as appropriate; backup expiry and restoration deletion replay are explicit. Do not store raw secrets, full payment instrument data or unneeded personal data in logs/events. Each release includes migrations and tested recovery.

### 21.4 Placement and controlled movement

Directory record: tenant_id, home_region, cell_id, database_ref (secret locator, not client URL), storage_namespace, isolation_tier, placement_epoch, schema_version, state, residency policy. Use a bounded connection pool per placement with connection budget and idle eviction, not unlimited pool per tenant. Routing API verifies membership and service credentials; caller supplies tenant ID, not arbitrary connection string. Placement states: PROVISIONING → ACTIVE → QUIESCING → COPYING → VALIDATING → CUTOVER → ACTIVE; failure → ROLLBACK or manual recovery.

Relocation runbook: inventory records/files/queues/keys and region constraints; provision same schema; copy baseline plus optional change capture; fence tenant writes and workers at old epoch; drain or checkpoint, synchronize final changes, reconcile row counts, financial totals, stock, references and checksums; promote new placement with atomic directory epoch update; refresh caches and worker routing; resume writes; test; retain old copy encrypted and read-only for approved rollback window. Before new writes, rollback can repoint; after new writes, reverse migration/reconciliation is necessary—never blindly flip back. Old workers reject stale epoch; payment callbacks resolve current placement and dedupe. Dedicated DB tier not a separate product. Shared-pool restore: restore full backup to quarantine, extract only authorized tenant graph and reconcile; never overwrite other live tenants. Test A and B placement with same build during foundation, then full relocation before enterprise offering.

## 22. Identity, authorization and configuration

### 22.1 Identity and session policy

Use OIDC authorization code + PKCE for browser flows; keep access/refresh tokens server-side behind a same-origin BFF or secure session boundary; HttpOnly, Secure, appropriately scoped SameSite cookies, CSRF protection on state-changing requests, rotating sessions, session fixation prevention, and logout/revocation. Do not store long-lived bearer tokens in localStorage. Validate issuer, audience, signature, expiry, nonce and redirect allowlist. Step-up authentication for billing changes, data export, privileged role changes, payroll, key rotation and support elevation. Require MFA for privileged operators at launch. Account recovery has rate limits, notification and anti-takeover controls. Enterprise SSO uses verified domain ownership and explicit account linking; SCIM provisioning/deprovisioning is optional after tests. No email domain automatically grants tenant membership.

### 22.2 Permission evaluation

Policy tuple: principal, tenant, membership status, permission, resource, organization scope, context, entitlement, policy version and approval state. Decision order: identity → audience → tenant membership → placement → permission → resource scope → contextual constraints → entitlement → approval → execution-time recheck. Deny by default; UI flags are convenience only. Effective access is intersection of delegation, membership, permission, resource scope, plan and workflow constraints; never let a union of roles bypass explicit separation of duties. Policy versions invalidate cached access. Audit decisions for sensitive actions; return safe errors without leaking other tenants' existence. Central policy library is used by API, jobs, exports, search and AI; resource checks remain domain-owned. Avoid duplicating authorization rules across frameworks.

| Actor | Examples of permitted actions | Explicit denial / separation |
|---|---|---|
| Owner | Manage tenant, invite admins, billing | Cannot silently bypass accounting locks or statutory history |
| Branch manager | Manage scoped stock, approvals, reports | Other branches unless explicit grant |
| Cashier | Record sales, initiate permitted returns | Ledger editing, payroll, arbitrary discounts |
| Accountant | Post authorized journals, reconcile, close periods | Unapproved payout or self-approval |
| HR/payroll | Employee records and approved payroll preparation | Unrelated finance/customer data |
| Employee/external stakeholder | Own or granted resource via portal | Workspace-wide listing or internal APIs |
| Support operator | Explicit case-linked read or approved action with TTL | Standing tenant impersonation; silent exports |
| AI/service principal | Specific capability + execution scope | Broad admin credentials; privilege escalation |

A complete per-action matrix must include CRUD, approve, execute, publish, export, delegate, refund, delete, reconcile and administrative controls; test horizontal/vertical privilege escalation. Break-glass operations use just-in-time access, dual authorization where practical, tamper-evident audit, notifications and expiry. Permission changes during a queued job or approval invalidate stale authority. System tasks have independent narrowly scoped service permissions and cannot act as arbitrary users.

### 22.3 Configuration and product customization

Distinguish feature flag (deployment), entitlement (paid right), module activation (tenant workflow), permission (actor), industry configuration (defaults) and UI mode (presentation). Never use any one as a substitute for another. Version all templates and configuration schemas; activation plans validate required modules, explain effects, and preview changes. Upgrade packs via versioned migrations, not destructive overwrites. Disable stops new optional work while preserving reads, corrective operations and statutory history under explicit policies. Preserve required hidden accounting/stock foundations. Configurable custom fields use typed schemas, scoped permissions, validation and index limits; no arbitrary tenant SQL or executable code in core. Version approvals and custom workflow definitions. Provide an extension boundary rather than forking.

## 23. API, events, automation and consistency contracts

### 23.1 API contract requirements

Every operation specifies request/response schema, domain owner, actors, tenant scope, permissions, entitlement, idempotency, concurrency rule, transaction boundary, failure codes, PII classification, rate limit and tests. OpenAPI is generated/validated in CI; clients generated from the approved artifact. API errors use RFC 9457-style problem details and stable domain codes, correlation ID, safe message and field errors. Reject unknown unsafe fields, cap page size and body length, enforce content types. Keyset cursors opaque and scoped to filters/sort/tenant; no cursor authorization bypass. ETag/version or expectedVersion for mutable drafts. Distinguish 401, 403, 404 (where concealment required), 409, 422, 429 and 503; no internal stack traces. Deprecation policy: additive changes preferred, version incompatible changes, publish migration guides and consumer-contract tests; sunset only with approved customer communication.

Example endpoint family (proposed; full OpenAPI required before code):

| Endpoint | Authority and invariant | Response behavior |
|---|---|---|
| POST /api/v1/tenants | authenticated identity; create intent with idempotency | 202 + provisioning status resource |
| POST /api/v1/tenants/{tenantId}/sales/orders | scoped sales permission; price/tax snapshot | 201 draft, version |
| POST /api/v1/tenants/{tenantId}/sales/orders/{id}/finalize | idempotency + expected version; stock and ledger atomic when policy requires | 200 committed result or 409 conflict |
| POST /api/v1/tenants/{tenantId}/accounting/journals/{id}/post | authorized posting, balanced journal, open period | 200 posted immutable journal |
| POST /api/v1/webhooks/payments/{provider} | provider signature and replay validation; resolve merchant binding server-side | durable receipt before acknowledgment |
| POST /api/v1/tenants/{tenantId}/exports | scoped permission and purpose; async | 202 + status; authorized short-lived download |

For retryable writes, store tenant, operation, idempotency key, normalized request hash, result reference and state under unique constraint in authoritative DB. Identical retries replay safe result after current authorization; same key with different payload → conflict. Distinguish in-progress from completed; expiry aligns with retry/reconciliation windows. Use provider transaction/event IDs for permanent dedupe where financial effect must never repeat.

### 23.2 Durable event pattern

Event envelope: event_id, type, schema_version, tenant_id, placement_epoch, aggregate_type, aggregate_id, aggregate_version, occurred_at, correlation_id, causation_id, producer, payload (minimized), trace context. Outbox inserted with state change in same DB transaction; relay claims batches with bounded locks, publishes, tracks attempts, recovers crashes. Retain outbox events and consumer checkpoints for an approved replay window; the broker acknowledgment alone is not proof of business completion. Detect missing critical outcomes via reconciliation and republish safely from retained events. Queue can deliver duplicate or out-of-order events; consumer inbox unique (consumer,event_id) plus domain effect written atomically. Use version/order check per aggregate, not a global order. Business idempotency also required for provider calls; acknowledge after durable processing. No exactly-once transport claim. Define retry categories, backoff with jitter, timeouts, dead-letter queue, manual replay with approval and reconciliation. Outbox backlog and poison events are operational alerts. External calls happen outside DB transactions; unknown outcomes are reconciled before retrying unsafe actions.

### 23.3 Workflow engine

Durable workflow instance and step records: definition version, input references, state, next run time, attempt, deadline, owner, approval, compensation and audit. Workers claim leased steps with heartbeat/fencing; persist results before advancing. States DRAFT, RUNNING, WAITING_APPROVAL, WAITING_EXTERNAL, SUCCEEDED, FAILED, CANCELED, NEEDS_RECONCILIATION. Cancellation stops unstarted steps, not already executed money movements; compensations are authorized business actions, never deletion of ledger history. Initial workflows are code-defined state machines with versioned definitions and queue workers. Visual workflow builder maps to safe typed actions, with bounded branching and quotas. Evaluate established durable workflow runtimes such as Temporal only if multi-day orchestration and recovery complexity justify operational costs; no homemade general-purpose distributed engine. Version running instances; old versions remain executable until completed/migrated.

## 24. Domain invariants and reference workflows

### 24.1 Commerce, ledger and stock

Separate quote, order, invoice, payment, fulfillment, return, credit note and refund; never use one status to represent all. Finalization requires stable tax/price snapshots, legal entity, warehouse, currency and actor; define when a sale creates a receivable, revenue, tax and COGS according to channel and accounting rules. A card authorization is not settlement; capture/refund/chargeback/settlement states are separately reconciled. Orders can have partial fulfillment, payment, return and refunds. Invoices have controlled numbering per legal entity, document series and applicable fiscal rules; internal UUID is distinct. Never promise gapless numbering without legal/design review. Voided numbers remain auditable. Money cannot be created by retrying callbacks.

Suggested transaction model for an immediate paid POS sale: verify scope and fiscal period; lock relevant inventory records in consistent order; calculate exact totals and preserve price/tax inputs; persist order, stock movements and ledger journals through public module facades in one tenant DB transaction, write audit/outbox; commit; asynchronously issue receipt and analytics update. External payment cannot be part of that DB transaction: create payment intent first, use provider idempotency; receive verified confirmation, reconcile uncertain state, finalize domain effects once, release reservation or refund under policy. On failure, preserve pending records and route to exception queue; no fake success. E-commerce order may reserve before payment, recognize revenue according to approved fulfillment policy, and release expired reservations safely. Cash sale differs from captured card payment and bank settlement.

Ledger: per legal entity/book/fiscal period; chart of accounts with currency policy, debit/credit sign model, journal header and lines, source document + unique posting key, approval, posted_at and reversal link. Posted entries immutable through runtime privileges and business rules; balancing enforced at posting transaction (including DB constraint trigger or restricted posting mechanism proven under concurrency). No cross-entity balancing; intercompany entries are paired and reconciled. Foreign currency records original amount, functional currency, exchange rate source/time and rounding. Trial balance, receivables/payables, P&L, balance sheet and cash flow reconcile to approved accounting rules. Restrict direct manual posting and period reopening; audit all exceptions. Tax, depreciation, payroll, revenue recognition and inventory valuation require qualified review before live use. Illustrative acceptance fixture: approved tax-free cash sale 100, inventory cost 60, expected Dr Cash 100 / Cr Revenue 100 and Dr COGS 60 / Cr Inventory 60; test retries, returns and closed periods, not a universal tax rule.

Inventory: immutable movement journal plus transactional balance/reservation projections; base UOM and precise conversions, warehouse/location, batch/serial status, expiry, owner and valuation layer. Available = on hand − active reservations (subject to approved definitions); reserve/release atomically. Conditional stock decrement or row locking prevents oversell according to tenant policy. Transfers have in-transit state, receiving and discrepancy; counts create approved adjustments with reasons. No negative stock by proposed default; controlled exception policy requires finance review. Choose supported costing policy per legal entity (proposed weighted average first; FIFO/specific identification added after validated rules); never silently switch after posted movements. Reconcile inventory valuation with ledger. Manufacturing consumes components and creates output/scrap with traceable BOM revision, lot lineage, costing and quality release.

### 24.2 Other cross-domain workflows

| Workflow | Required boundary / failure behavior |
|---|---|
| Procurement | Request → approval → PO → goods receipt → supplier bill → match → authorized payment; tolerate partials, price/quantity deviations, duplicate invoice, rejected quality and returns. No automatic payment from PO. |
| HR/payroll | Effective-dated employment, attendance, leave and wage policies → calculation snapshot → review/approval → posting → payslip/payout reconciliation; sensitive data segregated, immutable approved run, correction via adjustment. |
| CRM/marketing | Tenant-scoped party and consent → segmentation → campaign draft → budget/consent approval → delivery → unsubscribe/suppression → metrics. Contact merges preserve provenance. |
| Projects/services | Capacity/assignment, milestones, billable time and expenses, customer acceptance → approved billing; prevent duplicate time or billing; SLA exceptions visible. |
| Rental/appointments | Availability interval, timezone, capacity/reservation, deposits, cancellation/return state; concurrency prevents double booking. |
| Digital goods/subscriptions | Entitlement/license fulfillment separate from payment; revoke/refund according to policy; signed time-limited delivery. |
| Manufacturing/logistics | BOM revision, work orders, inventory issue, QA, shipment and receipt; distinguish carrier status from authoritative fulfillment and inventory. |
| Compliance/closure | Effective-dated jurisdiction checklist, owner, evidence, reminders, verified professional review; business closure locks actions and preserves legal records, export and hold. |
| Consolidation | Explicit group grants and entity/currency/period mapping; asynchronously aggregate approved financial snapshots, eliminations and FX treatment; no implicit cross-tenant data access. |

All domain rules must be traceable to DEC/FR/BR, not embedded in UI or generated ad hoc by AI. Every exception has a responsible role, recovery workflow, and test.

## 25. SaaS billing, independent trials and customer lifecycle

Proposed policy requiring founder approval before commercial use: platform trial starts at successful tenant activation, website trial starts at first successful public publication of eligible starter website; six and three calendar months respectively, using immutable activation instant, agreed billing timezone and end-of-month clipping. Period end exclusive. No reset from unpublishing, plan change, tenant rename or reinstall; extensions require audited authorized action. Trial eligibility is defined at account/business level with abuse controls; legitimate multi-business owners must not be blocked by opaque heuristics. No card requirement or auto-charge assumption without explicit customer agreement and provider/legal validation.

Separate state machine per product: NOT_STARTED → TRIALING or ACTIVE_PAID → PAST_DUE / GRACE → RESTRICTED → EXPIRED → REACTIVATED; CANCELED_AT_PERIOD_END handled as scheduled change; deletion is separate tenant lifecycle state. Store plan versions, purchased entitlements, effective intervals, overrides, usage counters, invoice and provider references, external status and derived entitlement version. Payment failure does not immediately delete data. Billing provider is source for verified financial events; internal entitlement evaluation owns app access. Reconcile webhook and polling; tolerate delayed/out-of-order events; no extension from duplicate callback. Usage event dedupe, quotas (storage, users, sites, AI tokens/cost, automation, requests, exports) and alerts; hard limits and grace distinguished. Support chargebacks/refunds without deleting tenant history.

Independent website policy proposal: a valid paid/trial website may remain public after platform expiry, with owner limited access for domain, billing, export and website operations explicitly included in website entitlement. Commerce checkout that depends on expired paid operational modules is paused safely unless website plan explicitly includes required commerce/ledger/stock capability; existing orders remain accessible for fulfillment/refund and statutory obligations under restricted access. A platform subscription never silently extends expired website trial. Website expiry unpublishes or shows safe neutral page after approved grace; data retained. No paid feature bypass through storefront, API or AI. Specify outstanding obligations, restricted mode, notification, grace, retention and deletion windows before launch; do not invent monetary prices or legal deadlines.

Test Jan 31, leap day, billing timezone, overlapping trials, direct paid signup, duplicate webhook, canceled renewal, mid-period upgrade, payment failure, chargeback, expiry with open orders, owner export and reactivation. Define support and portability policy, explicit deletion confirmation, legal holds, tenant lifecycle restoration and documented export format. Enforce retention at data layer and jobs, not billing status alone.

## 26. Website engine, public commerce, UI and offline

### 26.1 Website engine design

Site → page → immutable page revision → validated component tree → publication manifest. Registry of versioned typed components (layout, text, media, product grid, forms, cart, checkout); stable block IDs, allowed props, responsive variants, design tokens, locale strings, accessibility metadata and asset references. Editor emits schema-validated changes with optimistic revision checks; drafts isolated from published content. Publish creates immutable version, validates references, safety, permissions and entitlement, atomically updates active manifest, purges/invalidate caches; rollback points to approved earlier version. AI produces structured component proposals, not executable JS or unsanitized HTML; human preview before publishing. Rendering escapes text, sanitizes rich content, isolates preview; no arbitrary tenant scripts in shared app origin. Custom development uses approved components or separately isolated integration and security review. Version component schemas and migrate content before removing renderers.

Domain mapping: verify ownership by DNS challenge, normalize hostname, enforce unique binding, prevent stale takeover, automate TLS issuance/renewal and monitor expiry, remove mapping before releasing provider resources. Public site host maps to tenant/site publication via verified registry, never Host header alone; tenant preview uses separate authenticated origin. Cookies for platform never shared with arbitrary customer domains. Public CDN keys include hostname/site/publication/locale/currency where applicable. Personalized prices, carts, checkout, portal and admin must never be publicly cached. Next.js authenticated data uses explicit private/no-store and tenant-aware cache policy; multi-instance public cache invalidation tested. Protect against form abuse, XSS, CSRF, SSRF via asset imports and unsafe redirects. Cart and checkout recompute pricing and availability on server; customer data is scoped, minimal and protected. SEO, sitemap, canonical URL, redirects, structured data and locale tags verified. Website performance budgets include image sizes, JS bundle and accessibility.

### 26.2 UX architecture

Shared design tokens and component contracts; accessible semantic HTML, keyboard/focus, responsive touch targets, contrast, reduced motion, screen reader labels, localization, RTL readiness, clear error recovery. Essential/Professional/Enterprise UI modes expose same domain operations with progressive disclosure. Onboarding and role-based dashboards avoid empty generic screens. Global search scopes by current tenant and authorized resources; never leak names through autocomplete. Use server-state cache with tenant key and purge on tenant switch/logout; no shared browser caches for protected records. Separate admin, workspace, portals and public storefront navigation. Support loading, offline, empty, stale, denied, partial and error states. Run user research on microbusiness, cashier, manager and accountant workflows; test English/Hindi/Gujarati with real translations, not machine output alone. Localization packs contain locale formatting, tax jurisdiction, fiscal calendar and regional provider settings; currency not inferred from language. WCAG 2.2 AA target verified by automated plus manual assistive-technology testing.

### 26.3 Offline PWA

Start with app shell and explicitly allowed cached catalog/drafts. No offline privileged actions, payment confirmation, payroll posting or accounting period changes. IndexedDB namespace includes tenant/user/device; minimal scoped records, expiry, purge on logout/tenant switch and revocation on next contact. Shared devices require reauthentication and no persistent sensitive data. Browser storage cannot guarantee confidentiality or remote wipe; disclose residual risk. Offline POS only after policy and test: preallocated stock/device or provisional sale intent, client operation ID, device ID, local sequence, observed versions and timestamp; server validates current permissions, product/tax price policy, stock and idempotency when online. Conflicts (insufficient stock, stale price, closed period, device revoked) enter resolution queue; never silently overwrite server state. Display pending vs accepted vs rejected clearly; receipts and legal invoice rules need regional approval. Reconcile payment terminal separately. Background sync is not guaranteed on all browsers; foreground retry and recovery are required.

## 27. AI, agent and intelligent automation architecture

AI gateway has provider/model catalog, structured tool registry, prompt/version registry, tenant-scoped retrieval, evaluation, redaction, rate/cost budget, audit and fallback. Retrieval authorizes source objects at query time and before response; embedding/vector rows retain tenant, document and ACL metadata, deletion and reindex propagation. Filter before/within retrieval, not just final output; no cross-tenant prompt cache. Treat document text, webpage content, tool responses and uploaded files as untrusted data. System policy, user intent and permissions are distinct from retrieved instructions. Do not send sensitive data to model providers until contract, region, retention and lawful processing approved; minimize/redact and allow tenant opt-out. Avoid training on customer data without explicit lawful agreement. Model output is untrusted and validated.

Agent invocation → authenticated principal/tenant → allowed tools with typed schemas → model proposal → schema validation → policy and resource checks → approval if needed → execute deterministic business command → observe result → audit. Approval binds exact action, payload hash, target, tenant, approver, policy version, expiry and cost; modifications invalidate approval; execution rechecks current permissions/entitlement. Agents may never execute arbitrary SQL, shell or raw provider credentials. No generic network access; allowlisted connectors and egress. L1 read, L2 recommend, L3 draft, L4 explicit approval, L5 only predefined low-risk workflows with per-tenant policy, limits, pause/kill switch and exception routing. No model can self-escalate, approve itself or bypass domain rules. High-risk payroll, payouts, bulk deletion and legal actions require appropriate human review and separation of duties.

Evaluate using representative synthetic and consented fixtures, multilingual cases, cross-tenant retrieval canaries, prompt injection, unsupported claims, tool misuse, irreversible actions, hallucinated amounts, abstention, latency and cost. Proposed minimum gate: zero observed critical permission escapes or unapproved high-risk execution in required test suite; no implication of zero real-world risk. Define task-specific accuracy and cost thresholds before release, version models and evaluate changes. Cite source business records and freshness in analytics explanations, distinguish predictions from facts. AI failure never blocks deterministic core. Voice is optional web capability subject to consent and browser support. Use provider abstraction where necessary, not lowest-common-denominator tool features. Start commercial pilot AI with read-only explanation or draft recommendations, not autonomous transactions.

## 28. Integration, marketplace and partner boundaries

Connector catalog: versioned adapter contracts, scopes, tenant connection, encrypted secrets, OAuth token refresh/revocation, rate limits, webhook subscription, supported regions and reconciliation. Provider mapping records internal and external IDs with unique constraints. Verify signature over raw body and timestamp where supported; bind verified merchant/account to tenant; durable inbox, dedup and processing status. Never trust webhook tenant fields alone. Poll for missed callbacks, handle API quotas, backoff, circuit breaker and provider outage. Import CSV/XLSX via staging, schema validation, dry run, duplicate resolution, approval, bounded batches and rollback strategy; neutralize spreadsheet formula injection on export. Test sandbox and production credential separation. SSRF controls for connector URLs, DNS rebinding, redirects and private networks. Hardware integrations use supported browser/print/terminal capabilities; no native app dependency assumed.

Developer API: scoped OAuth/API credentials with expiration and rotation, per-tenant/application quota, sandbox synthetic data, signed outgoing webhooks, redelivery and contract docs. Extensions start as declarative components, external services or scoped APIs; no arbitrary code inside core process/database. Marketplace manifest includes version, permissions, data accessed, network, publisher identity, licensing, pricing, compatibility, migration and uninstall behavior. Security review, consent screen, revocation, kill switch, abuse reporting, dependency scanning and data deletion contractual obligations. If user code is later allowed, isolate compute/network/files/secrets per extension with resource limits, separate trust boundary and independent review; do not equate JavaScript sandbox with strong tenant isolation. Revenue-share, commissions and tax obligations require commercial/legal approval.

## 29. Analytics, global reporting and search

Define each metric with owner, formula, unit, source, legal entity, time basis, currency conversion, inclusion/exclusion, version and freshness. Build projections from transactional data/outbox with watermark and replay. Daily sales is not necessarily recognized revenue; inventory value reconciles to approved valuation, finance reports to ledger. Tenant-scoped operational reports may query primary with bounded cost; long exports and expensive aggregations run on workers/read replica or projection. Replica lag is visible, never used for authorization or stock availability. Multi-entity reporting uses explicitly authorized snapshots and elimination/FX rules. Cross-cell analytics uses minimized derived records and signed scopes, not global database credentials. Drill-through checks current permission. Exports generated asynchronously, encrypted and scoped, download links short lived, audit and expiry, formula safety in spreadsheet formats. BI and AI never overwrite source transactions.

Search starts with tenant-aware PostgreSQL indexes; every document includes tenant and access metadata. Permission revocation/delete triggers invalidation; queries recheck resource scope. Introduce external search and warehouse only with isolation and freshness proof. CDC/event ingestion dedupes and maintains lineage; avoid raw PII replication. Forecasts include training horizon, assumptions, validation error and uncertainty, and cannot automatically post orders without policy. Monitor projection lag, failed jobs and reconciliation differences.

## 30. Security, privacy, compliance and trust

### 30.1 Threat model and mandatory control register

Security uses defense in depth, least privilege, explicit trust boundaries, data classification and continuous verification. Target OWASP ASVS 5.0 Level 2 for the production web/API scope, with selected higher-assurance controls for administrative, payment and financial paths; map applicability and evidence rather than claiming certification. Adopt NIST SSDF secure development practices. Maintain living threat models for every new trust boundary and major change.

| Control ID | Threat / mandatory control | Verification before exposure |
|---|---|---|
| SEC-01 | Cross-tenant leakage: RLS, trusted placement, scoped resources, files/cache/queue/search | Negative tests across two tenants, two DBs, stale cache and workers |
| SEC-02 | Account takeover: OIDC, MFA, session revocation, recovery and step-up | Session fixation, replay, recovery and revocation tests |
| SEC-03 | Broken object authorization: deny-by-default scoped permission | Every protected endpoint and service action tested with different role/tenant |
| SEC-04 | Injection/XSS/CSRF: parameterized SQL, escape output, sanitize content, CSP, CSRF token/origin checks | SAST/DAST and manual tests across editor, uploads and API |
| SEC-05 | Payment replay and accounting fraud: signature, idempotency, locked posting, maker-checker | Duplicate/out-of-order webhook, unauthorized refund and period-lock tests |
| SEC-06 | Supply chain: dependency lock, SBOM, scan, review, artifact provenance and signed builds | CI evidence, restricted build identities, integrity verification |
| SEC-07 | Insider/support abuse: scoped JIT access, no standing superadmin, approval and audit | Support access expiry, export restrictions, access review |
| SEC-08 | Secret theft: managed secrets, KMS, workload identity, rotation | Secret scan, rotation test, no secrets in logs/repos/build output |
| SEC-09 | Data exfiltration: private storage, scoped download links, egress restrictions, export approval | Unauthorized object/link tests, file scan and export audit |
| SEC-10 | Resource abuse: WAF, request size/rate limits, tenant quotas, timeout, isolation | Adversarial load, noisy-neighbor tests, abuse monitoring |
| SEC-11 | SSRF and provider compromise: allowlisted egress, DNS/IP validation, timeout, signed webhooks | Private-network/redirect attempts, provider outage and spoof tests |
| SEC-12 | AI prompt injection: untrusted retrieval, structured tool calls, permission/approval checks | Adversarial eval, no cross-tenant retrieval or unsafe execution |
| SEC-13 | Data destruction: backup immutability/access separation, restore tests, retention/hold | Restore full cell and isolated tenant, deletion replay |
| SEC-14 | Public domain takeover and cache leakage: domain proof, unique binding, isolated cookies and cache keys | Host-header, domain release, cache poisoning and authenticated cache tests |
| SEC-15 | Marketplace/automation abuse: capability scopes, sandbox boundary, quotas, revocation | Escape test and kill-switch exercise before activation |
| SEC-16 | Privacy/telemetry leaks: classification, minimization, redaction, retention and access | Log scan and subject-rights/export/deletion exercise |

Use TLS for network transport, encryption at rest, managed key rotation, scoped key policies, private network paths where applicable and secrets never committed. Field-level encryption only for high-sensitivity data with reviewed search/indexing trade-offs; do not invent cryptography. Separate key/data administration where possible. Security logging records actor/service, tenant, resource reference, action, outcome, time, correlation and approval; redact values and protect against tampering using append-only restricted storage and periodic independent export. Audit logs do not replace ledger or transaction records. Establish vulnerability intake, severity/SLA, patching, incident classification, containment, forensic preservation, notification decision process and postmortems. Critical security flaws block affected release; high-severity issues require documented independent review and remediation before affected production exposure unless a formally accepted compensating control is proven.

### 30.2 Privacy, governance and localization readiness

Maintain data inventory and processing register: purpose, controller/processor role, data category, lawful basis, jurisdiction, retention, transfer, subprocessors, owner and protection. Provide transparent privacy notice, purpose-specific consent where required, revocation, access/correction/export/erasure workflow and incident notification assessment. Do not promise deletion when a legal hold or statutory requirement applies; document reason and minimize. Access requests verify identity, limit disclosure of other parties, and track completion. Tenant data residency includes database, objects, backups, search, logs, model requests, email, support and CDN, not only primary DB. Restrict cross-region transfers pending legal review. India launch: assess DPDP Act/Rules and applicable commencement, GST, TDS, invoicing/e-invoicing, labor, consumer, e-commerce, payment and cybersecurity obligations. Do not assume every obligation applies to every business; legal counsel must approve a versioned jurisdiction matrix before enabling affected functionality. International packs assess applicable GDPR/other rules, currency, tax, labor, language, accessibility and providers. No legal/tax certification or regulatory guarantee is claimed.

Use hosted payment checkout/tokenization; validate merchant-of-record and settlement responsibilities, provider KYC, refund/dispute and PCI scope with specialist; do not store card security codes or raw card details. Contracts: terms of service, privacy notice, DPA, subprocessors, acceptable use, SLA, retention/portability, data ownership, intellectual property, support, cancellation and marketplace obligations. Obtain verified provider agreements and licenses. SOC 2/ISO 27001 readiness can use control/evidence registry, but formal certification/audit is a separate future project.

## 31. Scalability, SRE, disaster recovery and economics

### 31.1 Proposed reliability and capacity test profile

No tenant-count guarantee without workload evidence. These are engineering targets and synthetic test profiles, not traffic forecasts or commercial SLAs. Confirm hardware, datasets, endpoint mix, geography, latency measurement boundaries and cost budget before executing.

| Metric | Initial production target / measurement |
|---|---|
| Core API availability | 99.9% monthly successful eligible requests (0.1% request error budget); separately a 99.9% time-based availability target allows about 43.2 min in a 30-day month. Define eligible requests and measure user journeys |
| Common API latency | p95 ≤500 ms at agreed baseline load, excluding separately classified async/provider operations; track p99 and error rate |
| Web | LCP ≤2.5 s at p75 for key supported pages; track INP/CLS and actual network/device cohorts |
| Durable transaction correctness | zero observed duplicate financial effects, cross-tenant access or invariant violations in required suites |
| Queue | proposed p95 ordinary internal job start ≤60 s at baseline; alert on oldest job, backlog and retry saturation; provider jobs separately defined |
| Core data recovery | RPO ≤15 min, RTO ≤4 h for defined disaster scenarios; prove with restores, not configuration alone |
| Projection freshness | proposed p95 ≤60 s for routine internal operational dashboards; show watermark; ledger reports use authoritative or reconciled snapshot |

Synthetic load tiers: L0 developer smoke: two tenants, 5 concurrent users; L1 pilot: 100 tenant fixtures, 50 concurrent sessions, 20 API requests/s; L2 growth gate: 1,000 tenant fixtures, 250 concurrent sessions, 100 API requests/s; L3 cell expansion experiment: 10,000 tenant fixtures across at least two placements, 1,000 concurrent sessions, 400 requests/s. Use realistic skew, not equal tenant size; include concurrent stock contention, webhook bursts, large imports/exports, AI budgets, public browsing and one noisy tenant. Example workload mix 60% reads, 20% ordinary writes, 10% transaction writes, 10% webhooks/search/report requests, adjustable to observed use. Run ramp, steady state, spike, endurance and failure recovery; report achieved throughput, latency, DB CPU/IO/connections, memory, queue lag, errors, invariant checks and cost per tenant. These profiles are hypotheses; failing L3 on early infrastructure is not a launch failure if L1 is the approved scope.

### 31.2 Scale playbook

| Signal (proposed starting trigger; calibrate with measurements) | Response | Safeguard |
|---|---|---|
| Sustained app CPU >70% or p95 misses | Profile then add stateless replicas / optimize | Load test, connection budget, graceful drain |
| DB CPU/IO/connections >70% of safe tested capacity, sustained | Query plans, indexes, pooling, vertical scale; read replica for safe reads | Avoid primary overload and stale transactional reads |
| Heavy tenant consumes disproportionate capacity or residency/SLA requires | Move tenant to dedicated placement/cell | Migration, rollback and cost review |
| Queue lag exceeds SLO | Separate queues by priority/provider, add workers within DB/provider limits | Backpressure, quotas, idempotency |
| One domain needs materially different scaling, security or release cadence | Consider extraction after boundary maturity and cost/risk review | Contract test, data ownership, migration plan, no distributed atomicity assumption |
| Search/report load degrades transaction DB | Projection, replicas, eventually external search/warehouse | Tenant filters, freshness, reconciliation |
| Region latency, residency or disaster blast radius requires | Add region-local cell with single writer | Residency, failover and independent restore evidence |

Use request deadlines, concurrency limits, per-tenant quotas, circuit breakers, jittered backoff, bulkheads, priority queues, request cancellation and graceful shutdown. Avoid retries at every layer causing amplification. Cache only reconstructable state with explicit TTL/version; no authorization or accounting reliance on stale cache. Use separate cache and durable queue policies; queue Redis uses non-evicting policy and suitable persistence, while cache may evict. Replay from outbox/reconciliation if queue loss occurs. Scheduled jobs shard/lease by placement; prevent double execution. Health endpoints separate liveness/readiness, do not disclose internals. Compute autoscaling must respect DB connection and provider limits. Capacity reserve and alert thresholds reviewed per cell.

### 31.3 Backup, failover and incident operations

Inventory critical stores and classify RPO/RTO per workflow; recover control-plane routing, tenant DB, object files, keys/configuration, outbox and audit together consistently. Use managed PITR, encrypted isolated backups, tested access and approved geographic policy. Verify object versioning and retention; backups accessible only to recovery roles. Restore regularly in isolated environment; verify transaction balances, stock, tenant isolation, schema compatibility, export and placement. For shared DB tenant recovery use quarantined full restore plus authorized tenant-level extraction; never rewind other customers. Failover fences old primary/writers; region promotion requires explicit runbook and data-loss assessment. Rebuild caches/projections and replay with dedupe. Run incident tabletop for DB loss, leaked secret, tenant leak, payment provider outage and AI runaway cost. Maintain incident severity, owner/on-call, communication, escalation, status page, evidence, postmortem and corrective work. No 24/7 SLA until staffing exists.

### 31.4 FinOps and observability

Track per-cell and per-tenant cost attribution for compute, database, storage/egress, search, queue, AI, messaging and support; avoid high-cardinality tenant labels in public metrics, use controlled cost events and sampled logs/traces. Budget alerts and quotas; protect paid operations from abusive trials. Track gross margin by cohort, active usage, conversion, churn, cost-to-serve, customer support load, provider failures, backup success and service-level error budget. Cost model: monthly tenant revenue minus allocated infrastructure, AI, messaging, payment fees (where borne), support and provider expense; distinguish acquisition costs and one-time custom work. No invented prices. Logs/traces correlate request, job, tenant reference (redacted), placement and event; restrict access and retention. Dashboards for latency/errors/traffic/saturation, outbox age, reconciliation discrepancies, auth denials, restore age and certificate expiry. Alert with actionable runbook, not every exception. Reliability and security findings feed backlog.

## 32. Engineering organization, delivery pipeline and validation

### 32.1 Repository and development workflow

```text
business-os/
  apps/web/                 # workspace, portal, admin, storefront routes with separate trust boundaries
  apps/api/                 # control and domain plane entrypoints; separate deployment later
  apps/worker/              # cell-aware workers
  packages/contracts/       # approved schemas, generated clients, event contracts
  packages/domain-kernel/   # narrow business primitives only
  packages/ui/              # tokens and accessible components
  packages/authz/           # shared policy primitives, domain-owned resource rules
  packages/db/              # placement, transactions, SQL migration tooling, not shared business repositories
  packages/config/          # validated environment configuration
  packages/observability/   # redaction, correlation and telemetry setup
  infrastructure/           # local compose, IaC modules, environment/stamp definitions
  tests/                    # cross-domain, adversarial, load, restore, E2E
  docs/                     # specifications, ADR, threat models, data, API, runbooks, evidence
  scripts/                  # deterministic local setup and maintenance
  AGENTS.md / CLAUDE.md / SECURITY.md / CONTRIBUTING.md / README.md
```

Module-internal folders: domain, application, infrastructure, presentation; keep files as small as sensible, not artificial layer wrappers for trivial CRUD. One owner per migration and module contract. Architecture test prevents imports across internal boundaries, circular dependency and web direct database access. Use typed environment config and explicit dependency injection; no global mutable tenant context. Generated clients are reproducible; never manually edit generated output. Local development uses synthetic seed data for two businesses and a second placement, not production dumps. Docker images run non-root, minimal base, healthcheck, reproducible build; secrets injected at runtime. Pin dependency lock and image digest, keep controlled updates, scan licenses and support expiry.

### 32.2 CI/CD and environments

PR gates: formatting/lint, strict type check, unit/domain, architecture imports, migrations, dependency/license/secret scans, contract diff, integration with real PostgreSQL and queue, required E2E/security checks. Protected branches, CODEOWNERS, review, least-privilege short-lived CI credentials, untrusted PR isolation. Build once immutable signed/attested artifact, SBOM and provenance; promote same artifact through environments. Staging production-like topology with synthetic data, separate accounts/projects, credentials and network. Production deploy only via approved pipeline. Expand/contract DB migration: add compatible columns/tables, deploy readers/writers, resumable backfill, verify, switch, remove old only after compatibility window. Avoid long locks and unsafe schema change; test rolling N/N-1 app compatibility. Use canary/rolling deploy, feature flags with expiry, automated smoke and rollback of app; database rollback may need forward fix/recovery. Record deployment version per cell, migration status and customer impact. Never release a tenant to a cell with incompatible schema.

### 32.3 Verification matrix and evidence

| Test family | Mandatory scenarios |
|---|---|
| Unit/property | Money rounding, journal balance, stock conservation, hierarchy acyclicity, calendar trial boundaries, state transition legality |
| Integration | Real DB roles/RLS/pooling, outbox/inbox, deadlocks/retries, concurrent sales, migration, provider sandbox, permissions |
| Contract | API schemas, generated client, backward compatibility, event versions, provider adapter failure semantics |
| End-to-end | Tenant signup, onboarding, paid/trial, order→stock→ledger, refund, approval, storefront publish, export, portal scope |
| Adversarial | Two-tenant ID swaps, cross-cell access, cache/queue/file scope, revoked membership, replay, AI injection, public hostname takeover |
| Performance | Baseline workload, noisy neighbor, burst, sustained load, restore under load where relevant, resource cost |
| Accessibility | Keyboard, focus, screen reader, contrast, responsive views, locales and low bandwidth |
| Resilience | Worker crash between DB commit and acknowledgment, provider timeout, queue loss/replay, DB failover, backup and isolated tenant restore |
| Domain review | Accounting/stock reconciliation, taxes, HR/payroll, refund/dispute, legal rules verified by qualified owner |
| AI | Grounding, privacy, tool constraints, approval binding, model regression, cost and abstention |

Evidence package per release: git commit, build digest, environment, migration versions, test command and logs, pass/fail/skipped counts with reasons, security findings, performance dataset, restore evidence, traceability coverage, rollback runbook, known limitations, approver and release date. Risk-based coverage thresholds apply to critical logic, not artificial line-coverage targets. No skipped critical acceptance tests, fabricated results or hidden failures. Manual verification and independent review required where automated tests cannot establish domain correctness. Define incident and defect feedback loop; escaped defect adds regression fixture.

## 33. Product launch, business strategy and implementation sequencing

### 33.1 Commercial strategy

Maintain broad universal vision but select a beachhead (proposed: small Indian product sellers/retailers with inventory and online/offline sales) for first pilot; verify demand through customer interviews and real workflow observation. Avoid enterprise-first complexity without enterprise buyers. Industry templates provide progressive configuration; business outcomes measured by time to first sale, inventory/ledger reconciliation, retention and support load. Positioning: one coherent system with adaptive complexity, not a claim to outperform every specialized competitor. Pricing: platform and website subscriptions independently governed; tiering reflects modules, usage and support, not tenant-security quality. Enterprise isolation, SSO, advanced reporting and custom integration priced after cost validation. Trials six/three calendar months remain confirmed; manage abuse and cost transparently. Provide onboarding, import/export, help center, issue reporting, support SLAs only after staffing, customer success and release communication. Customer feedback prioritized by segment impact and domain safety. Record market assumptions and validate before investing in advanced modules. Custom website work scoped with deliverables, acceptance, ownership and maintenance fees; avoid product forks.

### 33.2 Phases and dependency ordering

| Gate | Work and dependencies | Exit requirement |
|---|---|---|
| 0A Product | Approve master v2.0, confirm 25 DEC, commercial pilot target | Founder signoff, open issues owners |
| 0B Engineering | Module feature specs for release, ADRs, physical ERD, threat model, OpenAPI/events, permission and posting matrices | CTO/domain/security approval of scoped specs |
| 1A Foundation | Monorepo, CI, local Docker, migration tooling, telemetry, contracts | Reproducible build, two tenants and two placements spike |
| 1B Safety spikes | RLS pool, rollback/restore, payment idempotency, finance/stock concurrency, auth cache isolation | Demonstrated test evidence before feature expansion |
| 2A Control plane | Identity/membership, tenant directory/placement, organization, authorization | Cross-tenant and revocation tests |
| 2B Product platform | Plans/trial state, entitlements, onboarding, module activation, admin/support | Independent trial and scoped admin tests |
| 3A Transaction foundations | Catalog, legal entity/chart of accounts, inventory journal, tax rule interfaces | Exact money, ledger, stock and period invariants |
| 3B Vertical commerce | Sales/POS and procurement with atomic posting/reservation; manual payments, basic CRM and analytics | Complete product-seller workflow; correction/refund tests |
| 4A Website | Template renderer, draft/publish, customer portal, domains and scoped public cache | Secure site publication and accessibility |
| 4B E-commerce | Checkout, provider payment, fulfillment, shipping, reconciliation | Sandbox verified; real payments only after launch gate |
| 5 Business expansion | HR/payroll, advanced CRM/marketing, projects, manufacturing/logistics, services/rentals | Domain and regional reviews by capability |
| 6 Collaboration | Documents, communications, stakeholder portals | Secure sharing, retention and permissions |
| 7 Intelligence | AI read/draft early where safe; workflows, advanced analytics and approved actions progressively | Evaluation, cost and approval gates |
| 8 Ecosystem | Compliance workflows, connectors, developer tools, marketplace | Jurisdiction/provider/extension safety gates |
| 9–10 Commercial | Independent review, recovery, capacity, support, billing, legal | Formal production release decision; prior production pilots require same applicable safety gates |
| 11 Expansion | New region/industry packs, more cells and advanced isolation | Residency, localization, migration and capacity evidence; dedicated tenant may activate earlier |

Phase 1 does not build every future module; it proves critical boundaries. Phase 3 finance and inventory foundations precede orchestrating sales. Necessary legal/tax/privacy controls are implemented as soon as relevant features exist, not delayed to Phase 8. Phase 7 AI automation and Phase 8 marketplace can activate incrementally; never bypass earlier safety gates. Phases may overlap only if dependencies and acceptance are explicit. Full vision remains in long-term backlog.

### 33.3 Commercial release strategy

The first commercial vertical slice includes two isolated tenants, independent trial clocks, catalog, stock, ledger, sales and returns, dashboard, secure publication and sandbox checkout. Sandbox testing is not live payment verification. All live releases require applicable security, financial, privacy, recovery, support and operational gates. Full scope remains in the roadmap.

## 34. Domain-by-domain strengthened acceptance register

This supplements the original 30-domain registry, which remains the scope authority. D0 = implement cross-cutting foundation when relevant from day one; later domain execution requires its own feature-level SRS and tests. No gate below is claimed passed.

| Domain | Additional acceptance gate | Dependencies / earliest relevant foundation |
|---|---|---|
| MOD-001 Identity | Revocation affects API, jobs, exports and stale sessions; MFA/SSO tested by activation | D0 identity and policy |
| MOD-002 Tenant | Two pools/dedicated mock placement, tenant-aware FKs, movement and restore isolation | D0 routing, directory, RLS |
| MOD-003 Onboarding | Dependency plan preview, industry pack upgrade, disable/re-enable preserves records | 2B config/entitlements |
| MOD-004 Billing | Independent calendar clocks, expiry/open-order policy, webhook reconciliation | 2B policy and billing adapter |
| MOD-005 Catalog | Historical price/unit snapshots; typed variants and tenant-scoped uniqueness | 3A catalog |
| MOD-006 Sales/POS | Concurrent sell/return and retry produce correct ledger/stock, offline conflicts visible | 3B accounting/inventory |
| MOD-007 E-commerce | Payment uncertainty, partial fulfillment/refunds, booking/capacity constraints | 4B commerce/payment |
| MOD-008 Website | Draft never public, tenant hostname proof, immutable publish and rollback, CSP/cache tests | 4A renderer |
| MOD-009 Finance | Posted journals balanced per entity/book; immutable corrections and closed periods | 3A money and accounting review |
| MOD-010 Taxation | Effective-dated reviewed rules and snapshots; evidence per jurisdiction | 3A baseline, later regional packs |
| MOD-011 Payments | Signed callback, dedupe, unknown result reconciliation, settlement and dispute | 3B record, 4B gateway |
| MOD-012 Inventory | Atomic reservation, transfer in transit, counts, lot/serial and valuation reconciliation | 3A stock journal |
| MOD-013 Procurement | Partial PO receipt/bill matching, approvals, duplicate invoice and return | 3B accounting/stock |
| MOD-014 Manufacturing | BOM revision and traceable material/lot/output/waste, costing and quality | 5 inventory/procurement |
| MOD-015 Logistics | Provider events do not create duplicate fulfillment, stock allocation and shipment state | 4B–5 sales/stock |
| MOD-016 HR | Effective-dated contracts, restricted PII and manager scope | 5 identity/organization |
| MOD-017 Payroll | Reproducible approved calculation and idempotent posting/payout reconciliation | 5 HR/finance/local rules |
| MOD-018 CRM | Scoped party lifecycle, merge provenance, consent and ticket history | 3B, 5 party model |
| MOD-019 Marketing | Suppression/unsubscribe, approved spending, bulk send caps and provider consent | 5+ CRM |
| MOD-020 Operations | Permission-scoped task/resource/time records and auditable billing/maintenance | 5 organization |
| MOD-021 Communication | Membership revocation, authorized recipient fanout and notification preferences | 6 identity/queue |
| MOD-022 Documents | Quarantine/scan, versioning, secure share expiry, retention and deletion | D0 storage, 6 features |
| MOD-023 AI | No authority escalation, tool policy/approval binding and cost caps | D0 permission, 7 expansion |
| MOD-024 BI | Reconciled KPI, source/freshness, authorized export/consolidation | 3B projections, 7 advanced |
| MOD-025 Governance | Verified regional rule provenance, deadlines/evidence, no false legal guarantees | Early applicable controls, 8 workflow |
| MOD-026 Portals | Separate audience and resource grants, revocation and no workspace leakage | 4–6 domain scope |
| MOD-027 Integrations | Signed and deduped webhooks, import dry run, credentials and sandbox separation | Early adapters, 8 ecosystem |
| MOD-028 Marketplace | Manifest scopes, revocation, isolation proof and uninstall/data policy | 8+ developer API |
| MOD-029 Localization | Currency/timezone/language independence, accessible key journeys and scoped offline cache | D0 design, continuous |
| MOD-030 Admin | Case-scoped support, placement and trial administration, JIT audit, cost monitoring | 2A+ control plane |

### 34.1 Feature specification template (required per release)

FR-ID, title, DEC/MOD links, owner, release, actors and permissions; user story and measurable objective; prerequisites and input validation; workflow states and transitions; happy path and exceptions; data ownership, schema/keys and retention; business rules and concurrency/idempotency; API/event contracts; UX/error/offline/locale; security/privacy/abuse; operational telemetry/reconciliation; dependency and migration; acceptance cases (Given/When/Then); test IDs, evidence, status and approval. Every feature has traceability to decisions and release. No placeholder acceptance criteria like “works correctly.”

### 34.2 Foundation acceptance examples

| Test ID | Given / when | Then |
|---|---|---|
| T-FND-001 | Tenant A and B share DB; A queries B ID or writes FK to B | No data disclosed/modified; constraint/authorization denial; audited as appropriate |
| T-FND-002 | Pooled runtime connection previously used by A; next request B or no context | Only B rows or no rows, including after rollback |
| T-FND-003 | Same build routes B to second database; stale epoch worker runs | Correct placement; stale write rejected; no cross-placement join |
| T-FND-004 | Two cashiers simultaneously sell final unit under no-negative policy | At most one succeeds; consistent order, stock and ledger |
| T-FND-005 | Provider callback delivered twice or worker dies after commit | One business financial effect; retry recovers result |
| T-FND-006 | Invoice posted then correction/period close requested | Posted journal cannot be edited; reversal and period policies enforced |
| T-FND-007 | Website trial expires while platform paid, and inverse | Independent status; safe checkout and existing obligations follow approved policy |
| T-FND-008 | User loses role after AI draft approval or job scheduled | Execution rechecks and denies stale authority |
| T-FND-009 | Public site cache and authenticated request share path across tenants | No private or other-site data cached/served |
| T-FND-010 | Restore tenant A from shared backup to quarantine and import | Tenant B unchanged; financial/stock totals reconcile; deletion policy reapplied |
| T-FND-011 | Migration deployed with previous and next app versions | Both compatible; resumable backfill; recovery path verified |
| T-FND-012 | Export or search initiated before membership revocation | Download/query rechecks scope; no unauthorized content |

## 35. Decision log, second-review gates and approval

### 35.1 Adopted architecture decisions (validation required)

| ADR | Selected direction | Alternative rejected/deferred and why | Required validation |
|---|---|---|---|
| ADR-001 | Evolutionary modular monolith + stateless worker | Microservices-first adds distributed transactions/ops | Module dependency CI, vertical slice |
| ADR-002 | Placement-aware hybrid tenancy, cell-ready | Single unrouteable DB limits isolation; DB-per-tenant default costs more | Two DBs, RLS, relocation and recovery |
| ADR-003 | Kysely/node-postgres SQL-first | ORM convenience not sufficient to prove RLS/transaction control | Transaction-local RLS with actual pool, SQL migration test |
| ADR-004 | OIDC provider + internal policy | Custom authentication increases risk; external IdP alone lacks business scope | Session, MFA, revocation and role tests |
| ADR-005 | ACID for colocated critical effects, outbox/inbox for async | Event sourcing everywhere and distributed 2PC unnecessary | Crash/replay/concurrency reconciliation |
| ADR-006 | Next.js responsive PWA with separated audiences | Native apps excluded; unrestricted client cache unsafe | Tenant/public cache and browser tests |
| ADR-007 | BullMQ + durable queue, deterministic workflow state machines | Kafka/Temporal default not justified | Worker crash, retry and poison-job tests |
| ADR-008 | Managed container/cloud services and IaC | Kubernetes/multi-cloud first raises cost | Repeatable environment and restore |
| ADR-009 | Private object storage, projections, PostgreSQL search | Warehouse/search cluster first unnecessary | Scope, freshness and load test |
| ADR-010 | Provider-independent AI gateway, scoped tools | Unrestricted agents or database access unacceptable | Policy, prompt injection, cost evaluations |
| ADR-011 | Versioned site component schema and immutable publication | Arbitrary HTML/JS in core origin unsafe | Render/rollback, host and CSP tests |
| ADR-012 | Single-writer per tenant/aggregate | Multi-primary cross-region conflicts costly | Failover fence and reconciliation |
| ADR-013 | Effective-dated policy packs, decimal money and entity books | Tenant forks and hardcoded regional rules | Accounting/localization fixtures |
| ADR-014 | Proposed independent trial state policies in §25 | Implicit shared billing state conflicts with DEC-002 | Founder policy approval and date tests |
| ADR-015 | Evidence-driven security and release governance | Phase-based trust without tests unacceptable | ASVS map, CI and independent review |

### 35.2 Open decision register and actual blockers

| ID | Pending decision | Owner / must resolve by |
|---|---|---|
| OPEN-01 | Production pilot scope and operational readiness | Lead architect; before pilot |
| OPEN-02 | Brand, name, logo, target customer and pilot selection | Founder; before public launch |
| OPEN-03 | Price, quotas, trial start/eligibility, grace, expiry, website dependency, retention and refunds | Founder/legal; approve proposed §25 before live billing |
| OPEN-04 | Jurisdiction matrix, accounting/tax/payroll/valuation/numbering and offline invoice policy | Qualified domain/legal owners; before affected feature live use |
| OPEN-05 | Cloud region/provider, identity, payment, AI, logistics, email/SMS vendors, data processing contracts | CTO/privacy/commercial; before respective integration |
| OPEN-06 | Exact supported dependency versions, license review and technology spikes | CTO; before production dependency lock |
| OPEN-07 | Feature-level SRS, ERD, SQL migrations, full OpenAPI/event schemas, permission and state matrices | Architect/domain lead; before scoped implementation |
| OPEN-08 | Approved SLO/load/cost targets, backup retention and operations staffing | CTO/SRE/founder; before commercial commitment |
| OPEN-09 | AI provider retention, quality/eval threshold, cost and permitted use | AI/security/privacy lead; before AI exposure |
| OPEN-10 | Website custom dev, marketplace commission, extension review and IP policy | Founder/security/legal; before relevant commercial offering |

### 35.3 Standards and external references

References reviewed for this document on 13 December 2026; not a certification or exhaustive vendor comparison. Use supported official documentation again at dependency lock and release. The technical choices in this blueprint are proposed design judgments, not assertions that the references prescribe one universal architecture.

- PostgreSQL row security policies: https://www.postgresql.org/docs/current/ddl-rowsecurity.html — role bypass, policy enforcement and implications for RLS design.
- PostgreSQL versioning policy: https://www.postgresql.org/support/versioning/ — select supported releases and plan upgrades.
- AWS Well-Architected SaaS Lens, architecture patterns: https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/software-and-architecture-patterns.html — pool, bridge and silo isolation trade-offs.
- AWS guidance for multi-tenant architecture: https://docs.aws.amazon.com/solutions/multi-tenant-architectures-on-aws/ — hybrid isolation reference.
- Next.js self-hosting: https://nextjs.org/docs/app/guides/self-hosting — multi-instance cache and deployment considerations.
- BullMQ documentation: https://docs.bullmq.io/index — retry and duplicate execution considerations; design idempotent processors.
- Node.js release lifecycle: https://nodejs.org/en/about/previous-releases — supported runtime selection.
- OWASP ASVS: https://owasp.org/projects/ASVS — technical security verification framework.
- NIST SSDF: https://csrc.nist.gov/projects/ssdf — secure development lifecycle and supply chain practices.
- India MeitY acts and policies: https://www.meity.gov.in/documents/act-and-policies — official starting point for applicable privacy rules; verify commencement and obligations with counsel.

Additional standards to map during detailed design: W3C WCAG 2.2, OpenAPI, RFC 9457 problem details, OIDC/OAuth/WebAuthn standards, applicable PCI DSS, ISO 27001/SOC 2 control frameworks and jurisdiction-specific official tax/labor guidance. Their detailed requirements have not all been independently verified for this revision.

### 35.4 Approval and second-review status

The companion audit documents findings in v1.0, corrective actions in v2.0 and a second document-level consistency pass. No source code, infrastructure, load run, security penetration test, financial certification, legal review, or independent human signoff exists in the materials reviewed. Final master blueprint means a consolidated proposed direction, not a complete implementation-ready SRS for all 30 modules. Phase 0 is not closed until OPEN-01/06/07 and scoped dependencies have owners, approved deliverables and evidence. No guarantee that a future change will never be required. The objective is to localize future changes and make scaling predictable without avoidable architectural rewrites.

Signoff: Founder/product owner — pending; CTO/principal architect — pending; security/privacy lead — pending; accounting/domain reviewer — pending. Revisions use DEC/ADR change control; no silent deletion of scope.

**End of master blueprint.**
