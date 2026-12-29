import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Kysely } from 'kysely';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPgPool,
  createTenantDb,
  runMigrations,
  type TenantDatabase,
  withTenantTransaction,
} from '../src/index.js';

const INIT_ROLES_SQL_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../infrastructure/docker/postgres-init/01-init-roles.sql',
);

describe('PostgreSQL 17 RLS isolation & pooled connection safety', () => {
  let container: StartedPostgreSqlContainer | undefined;
  let adminPool: Pool | undefined;
  let migrationPool: Pool | undefined;
  let runtimePool: Pool | undefined;
  let tenantDb: Kysely<TenantDatabase> | undefined;

  function db(): Kysely<TenantDatabase> {
    if (!tenantDb) {
      throw new Error('tenantDb not initialized');
    }
    return tenantDb;
  }

  function pool(): Pool {
    if (!runtimePool) {
      throw new Error('runtimePool not initialized');
    }
    return runtimePool;
  }

  const tenantA = generateUuidV7();
  const tenantB = generateUuidV7();
  const entityA = generateUuidV7();
  const entityB = generateUuidV7();

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('bizzos_test')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();

    const host = container.getHost();
    const port = container.getPort();
    const database = container.getDatabase();

    adminPool = createPgPool({
      host,
      port,
      database,
      user: container.getUsername(),
      password: container.getPassword(),
    });

    const initRolesSql = await readFile(INIT_ROLES_SQL_PATH, 'utf8');
    await adminPool.query(initRolesSql);

    migrationPool = createPgPool({
      host,
      port,
      database,
      user: 'migration_owner',
      password: 'migration_owner_dev',
    });

    const firstRun = await runMigrations(migrationPool);
    expect(firstRun.applied).toEqual([
      '20261214000100_control_plane_core.sql',
      '20261214000200_tenant_plane_core.sql',
      '20261216000100_control_plane_identity_billing.sql',
      '20261216000200_tenant_plane_rbac_org_modules.sql',
      '20261218000100_tenant_plane_commerce_ledger_stock.sql',
      '20261218000200_tenant_plane_website_checkout.sql',
      '20261219000100_tenant_plane_hr_mfg_ops.sql',
      '20261229000100_tenant_plane_collaboration_portals.sql',
    ]);

    const secondRun = await runMigrations(migrationPool);
    expect(secondRun.applied).toEqual([]);
    expect(secondRun.skipped).toEqual(firstRun.applied);

    // Single-connection pool enforces connection reuse across sequential operations (T-FND-002).
    runtimePool = createPgPool({
      host,
      port,
      database,
      user: 'business_runtime',
      password: 'business_runtime_dev',
      max: 1,
    });

    tenantDb = createTenantDb(runtimePool);

    // Seed baseline rows for Tenant A and Tenant B under their own RLS contexts.
    await withTenantTransaction(tenantDb, tenantA, async (trx) => {
      await trx
        .insertInto('legal_entities')
        .values({
          tenant_id: tenantA,
          id: entityA,
          name: 'Tenant A Corp',
          country_code: 'IN',
          currency_code: 'INR',
          tax_id: '27AAACA1234A1Z5',
          status: 'active',
        })
        .execute();
    });

    await withTenantTransaction(tenantDb, tenantB, async (trx) => {
      await trx
        .insertInto('legal_entities')
        .values({
          tenant_id: tenantB,
          id: entityB,
          name: 'Tenant B Ltd',
          country_code: 'US',
          currency_code: 'USD',
          tax_id: null,
          status: 'active',
        })
        .execute();
    });
  }, 300_000);

  afterAll(async () => {
    if (tenantDb) await tenantDb.destroy();
    if (migrationPool) await migrationPool.end();
    if (adminPool) await adminPool.end();
    if (container) await container.stop();
  }, 120_000);

  it('T-FND-001: fails closed on cross-tenant queries, writes, and composite FK attempts', async () => {
    // Tenant B cannot read Tenant A's legal entity.
    const tenantBEntities = await withTenantTransaction(db(), tenantB, async (trx) =>
      trx.selectFrom('legal_entities').selectAll().execute(),
    );
    expect(tenantBEntities.map((e) => e.id)).toEqual([entityB]);

    // Tenant B cannot insert a row claiming Tenant A's tenant_id.
    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('legal_entities')
          .values({
            tenant_id: tenantA,
            id: generateUuidV7(),
            name: 'Spoofed A',
            country_code: 'IN',
            currency_code: 'INR',
            tax_id: null,
            status: 'active',
          })
          .execute();
      }),
    ).rejects.toThrow(/row-level security/i);

    // Tenant B cannot reference Tenant A's legal_entity_id via composite FK (tenant_id, legal_entity_id).
    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('operational_units')
          .values({
            tenant_id: tenantB,
            id: generateUuidV7(),
            legal_entity_id: entityA,
            name: 'Cross-Tenant Branch',
            unit_type: 'branch',
            status: 'active',
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);

    // business_runtime has no access to control-plane tables.
    await expect(pool().query('SELECT id FROM tenants')).rejects.toThrow(/permission denied/i);
  });

  it('T-FND-002: pooled business_runtime connection reuse (A -> B -> missing context -> rollback) leaks zero rows', async () => {
    // 1. Tenant A context on pooled connection
    const rowsA = await withTenantTransaction(db(), tenantA, async (trx) =>
      trx.selectFrom('legal_entities').select(['id', 'tenant_id']).execute(),
    );
    expect(rowsA).toEqual([{ id: entityA, tenant_id: tenantA }]);

    // 2. Tenant B context on the same pooled connection
    const rowsB = await withTenantTransaction(db(), tenantB, async (trx) =>
      trx.selectFrom('legal_entities').select(['id', 'tenant_id']).execute(),
    );
    expect(rowsB).toEqual([{ id: entityB, tenant_id: tenantB }]);

    // 3. Missing app.tenant_id context on the same pooled connection returns 0 rows and rejects writes
    const rowsMissingContext = await db().selectFrom('legal_entities').selectAll().execute();
    expect(rowsMissingContext).toEqual([]);

    await expect(
      db()
        .insertInto('legal_entities')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          name: 'Unscoped Write',
          country_code: 'IN',
          currency_code: 'INR',
          tax_id: null,
          status: 'active',
        })
        .execute(),
    ).rejects.toThrow(/row-level security/i);

    // 4. Rolled-back transaction on Tenant A leaks zero rows to subsequent queries
    const rolledBackId = generateUuidV7();
    await expect(
      withTenantTransaction(db(), tenantA, async (trx) => {
        await trx
          .insertInto('legal_entities')
          .values({
            tenant_id: tenantA,
            id: rolledBackId,
            name: 'Rolled Back Entity',
            country_code: 'IN',
            currency_code: 'INR',
            tax_id: null,
            status: 'active',
          })
          .execute();
        throw new Error('simulated_failure');
      }),
    ).rejects.toThrow('simulated_failure');

    const rowsAAfterRollback = await withTenantTransaction(db(), tenantA, async (trx) =>
      trx.selectFrom('legal_entities').select(['id']).execute(),
    );
    expect(rowsAAfterRollback.map((r) => r.id)).toEqual([entityA]);

    const rowsBAfterRollback = await withTenantTransaction(db(), tenantB, async (trx) =>
      trx.selectFrom('legal_entities').select(['id']).execute(),
    );
    expect(rowsBAfterRollback.map((r) => r.id)).toEqual([entityB]);

    const missingAfterRollback = await db().selectFrom('legal_entities').selectAll().execute();
    expect(missingAfterRollback).toEqual([]);
  });

  it('enforces FORCE RLS isolation and composite FKs on all Phase 2 tenant tables and denies control-plane access', async () => {
    const roleA = generateUuidV7();
    const permA = generateUuidV7();
    const roleB = generateUuidV7();
    const permB = generateUuidV7();
    const unitA1 = generateUuidV7();
    const unitA2 = generateUuidV7();
    const unitB1 = generateUuidV7();

    await withTenantTransaction(db(), tenantA, async (trx) => {
      await trx
        .insertInto('roles')
        .values({ tenant_id: tenantA, id: roleA, role_key: 'owner', name: 'Owner' })
        .execute();
      await trx
        .insertInto('permissions')
        .values({
          tenant_id: tenantA,
          id: permA,
          permission_key: 'billing:manage',
          module_id: 'MOD-004',
        })
        .execute();
      await trx
        .insertInto('role_permissions')
        .values({ tenant_id: tenantA, role_id: roleA, permission_id: permA })
        .execute();
      await trx
        .insertInto('operational_units')
        .values([
          {
            tenant_id: tenantA,
            id: unitA1,
            legal_entity_id: entityA,
            name: 'HQ A',
            unit_type: 'branch',
            status: 'active',
          },
          {
            tenant_id: tenantA,
            id: unitA2,
            legal_entity_id: entityA,
            name: 'Warehouse A',
            unit_type: 'warehouse',
            status: 'active',
          },
        ])
        .execute();
      await trx
        .insertInto('org_edges')
        .values({
          tenant_id: tenantA,
          parent_unit_id: unitA1,
          child_unit_id: unitA2,
          relationship_type: 'operational',
        })
        .execute();
      await trx
        .insertInto('org_closure')
        .values({
          tenant_id: tenantA,
          ancestor_unit_id: unitA1,
          descendant_unit_id: unitA2,
          depth: 1,
          relationship_type: 'operational',
        })
        .execute();
      await trx
        .insertInto('delegations')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          delegator_membership_id: generateUuidV7(),
          delegate_membership_id: generateUuidV7(),
          org_unit_id: unitA1,
          permissions: JSON.stringify(['billing:manage']),
          reason: 'Holiday coverage',
          status: 'active',
          valid_from: new Date(),
          valid_to: new Date(Date.now() + 3_600_000),
          revoked_at: null,
        })
        .execute();
      await trx
        .insertInto('module_activations')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          module_id: 'MOD-001',
          status: 'active',
          ui_mode: 'essential',
          activated_by_actor_id: null,
          activated_at: new Date(),
          disabled_at: null,
        })
        .execute();
    });

    await withTenantTransaction(db(), tenantB, async (trx) => {
      await trx
        .insertInto('roles')
        .values({ tenant_id: tenantB, id: roleB, role_key: 'owner', name: 'Owner B' })
        .execute();
      await trx
        .insertInto('permissions')
        .values({
          tenant_id: tenantB,
          id: permB,
          permission_key: 'billing:manage',
          module_id: 'MOD-004',
        })
        .execute();
      await trx
        .insertInto('operational_units')
        .values({
          tenant_id: tenantB,
          id: unitB1,
          legal_entity_id: entityB,
          name: 'HQ B',
          unit_type: 'branch',
          status: 'active',
        })
        .execute();
    });

    // Tenant B sees zero rows from Tenant A across all Phase 2 tables.
    await withTenantTransaction(db(), tenantB, async (trx) => {
      expect((await trx.selectFrom('roles').select('id').execute()).map((r) => r.id)).toEqual([
        roleB,
      ]);
      expect((await trx.selectFrom('permissions').select('id').execute()).map((p) => p.id)).toEqual([
        permB,
      ]);
      expect(await trx.selectFrom('role_permissions').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('delegations').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('org_edges').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('org_closure').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('module_activations').selectAll().execute()).toEqual([]);
    });

    // Cross-tenant composite FKs fail closed.
    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('role_permissions')
          .values({ tenant_id: tenantB, role_id: roleB, permission_id: permA })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('org_closure')
          .values({
            tenant_id: tenantB,
            ancestor_unit_id: unitB1,
            descendant_unit_id: unitA2,
            depth: 1,
            relationship_type: 'operational',
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);

    // Unscoped connection without app.tenant_id sees 0 rows on Phase 2 tenant tables.
    expect(await db().selectFrom('roles').selectAll().execute()).toEqual([]);
    expect(await db().selectFrom('module_activations').selectAll().execute()).toEqual([]);

    // business_runtime is denied access to all new control-plane tables.
    for (const table of [
      'oidc_auth_states',
      'sessions',
      'mfa_enrollments',
      'step_up_challenges',
      'trials',
      'subscriptions',
      'entitlements',
      'usage_records',
      'billing_events',
    ]) {
      await expect(pool().query(`SELECT id FROM ${table}`)).rejects.toThrow(/permission denied/i);
    }
  });

  it('enforces FORCE RLS, composite FKs, and journal balance trigger across all Phase 3 tenant tables', async () => {
    const phase3Tables = [
      'units',
      'products',
      'product_variants',
      'price_lists',
      'price_list_items',
      'tax_rules',
      'chart_of_accounts',
      'fiscal_periods',
      'journal_entries',
      'journal_lines',
      'stock_items',
      'stock_movements',
      'stock_reservations',
      'crm_parties',
      'crm_leads',
      'crm_tickets',
      'sales_orders',
      'sales_order_items',
      'invoices',
      'sales_returns',
      'manual_payments',
      'suppliers',
      'purchase_orders',
      'purchase_order_items',
      'goods_receipts',
      'supplier_bills',
    ];

    if (!adminPool) {
      throw new Error('adminPool not initialized');
    }
    const rlsRes = await adminPool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ANY($1::text[])`,
      [phase3Tables],
    );
    expect(rlsRes.rows).toHaveLength(phase3Tables.length);
    for (const row of rlsRes.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }

    const unitA = generateUuidV7();
    const productA = generateUuidV7();
    const cashAcctA = generateUuidV7();
    const revAcctA = generateUuidV7();
    const periodA = generateUuidV7();
    const balancedEntryA = generateUuidV7();
    const whA = generateUuidV7();

    await withTenantTransaction(db(), tenantA, async (trx) => {
      await trx
        .insertInto('units')
        .values({ tenant_id: tenantA, id: unitA, code: 'PCS', name: 'Pieces' })
        .execute();
      await trx
        .insertInto('products')
        .values({
          tenant_id: tenantA,
          id: productA,
          sku: 'SKU-A-1',
          name: 'Product A',
          product_type: 'goods',
          base_unit_id: unitA,
          default_price: '100.000000',
          currency_code: 'INR',
          tax_category_code: null,
        })
        .execute();
      await trx
        .insertInto('operational_units')
        .values({
          tenant_id: tenantA,
          id: whA,
          legal_entity_id: entityA,
          name: 'WH A',
          unit_type: 'warehouse',
          status: 'active',
        })
        .execute();
      await trx
        .insertInto('stock_items')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          warehouse_unit_id: whA,
          product_id: productA,
          variant_id: null,
          on_hand: '10.000000',
          reserved: '0.000000',
          avg_unit_cost: '60.000000',
        })
        .execute();
      await trx
        .insertInto('chart_of_accounts')
        .values([
          {
            tenant_id: tenantA,
            id: cashAcctA,
            legal_entity_id: entityA,
            code: '1000',
            name: 'Cash',
            account_type: 'asset',
            currency_code: 'INR',
          },
          {
            tenant_id: tenantA,
            id: revAcctA,
            legal_entity_id: entityA,
            code: '4000',
            name: 'Revenue',
            account_type: 'revenue',
            currency_code: 'INR',
          },
        ])
        .execute();
      await trx
        .insertInto('fiscal_periods')
        .values({
          tenant_id: tenantA,
          id: periodA,
          legal_entity_id: entityA,
          period_key: '2026-12',
          starts_on: new Date('2026-12-01'),
          ends_on: new Date('2026-12-31'),
        })
        .execute();
      await trx
        .insertInto('journal_entries')
        .values({
          tenant_id: tenantA,
          id: balancedEntryA,
          legal_entity_id: entityA,
          fiscal_period_id: periodA,
          entry_date: new Date('2026-12-18'),
          source_type: 'sale',
          source_id: generateUuidV7(),
          posting_key: 'sale-bal-1',
          memo: 'Balanced sale',
          status: 'posted',
          reversed_by_entry_id: null,
          posted_at: new Date(),
        })
        .execute();
      await trx
        .insertInto('journal_lines')
        .values([
          {
            tenant_id: tenantA,
            id: generateUuidV7(),
            journal_entry_id: balancedEntryA,
            account_id: cashAcctA,
            line_no: 1,
            debit: '100.000000',
            credit: '0.000000',
            currency_code: 'INR',
            memo: null,
          },
          {
            tenant_id: tenantA,
            id: generateUuidV7(),
            journal_entry_id: balancedEntryA,
            account_id: revAcctA,
            line_no: 2,
            debit: '0.000000',
            credit: '100.000000',
            currency_code: 'INR',
            memo: null,
          },
        ])
        .execute();
    });

    // Unbalanced posted journal entry is rejected at COMMIT by DB constraint trigger.
    const unbalancedId = generateUuidV7();
    await expect(
      withTenantTransaction(db(), tenantA, async (trx) => {
        await trx
          .insertInto('journal_entries')
          .values({
            tenant_id: tenantA,
            id: unbalancedId,
            legal_entity_id: entityA,
            fiscal_period_id: periodA,
            entry_date: new Date('2026-12-18'),
            source_type: 'sale',
            source_id: generateUuidV7(),
            posting_key: 'sale-unbal-1',
            memo: 'Unbalanced sale',
            status: 'posted',
            reversed_by_entry_id: null,
            posted_at: new Date(),
          })
          .execute();
        await trx
          .insertInto('journal_lines')
          .values([
            {
              tenant_id: tenantA,
              id: generateUuidV7(),
              journal_entry_id: unbalancedId,
              account_id: cashAcctA,
              line_no: 1,
              debit: '100.000000',
              credit: '0.000000',
              currency_code: 'INR',
              memo: null,
            },
            {
              tenant_id: tenantA,
              id: generateUuidV7(),
              journal_entry_id: unbalancedId,
              account_id: revAcctA,
              line_no: 2,
              debit: '0.000000',
              credit: '90.000000',
              currency_code: 'INR',
              memo: null,
            },
          ])
          .execute();
      }),
    ).rejects.toThrow(/does not balance/i);

    // Tenant B sees 0 rows across Phase 3 tables and cannot reference Tenant A's unit via composite FK.
    await withTenantTransaction(db(), tenantB, async (trx) => {
      expect(await trx.selectFrom('products').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('journal_entries').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('stock_items').selectAll().execute()).toEqual([]);
    });

    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('products')
          .values({
            tenant_id: tenantB,
            id: generateUuidV7(),
            sku: 'SKU-B-X',
            name: 'Cross-Tenant Unit FK',
            product_type: 'goods',
            base_unit_id: unitA,
            default_price: '50.000000',
            currency_code: 'USD',
            tax_category_code: null,
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);
  });

  it('enforces FORCE RLS and composite FKs across all Phase 4 website/checkout/fulfillment tables', async () => {
    const phase4Tables = [
      'websites',
      'website_domains',
      'website_pages',
      'website_page_revisions',
      'website_publications',
      'ecommerce_carts',
      'ecommerce_orders',
      'payment_intents',
      'payment_webhooks',
      'fulfillments',
      'customer_portal_sessions',
    ];

    if (!adminPool) {
      throw new Error('adminPool not initialized');
    }
    const rlsRes = await adminPool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ANY($1::text[])`,
      [phase4Tables],
    );
    expect(rlsRes.rows).toHaveLength(phase4Tables.length);
    for (const row of rlsRes.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }

    const siteA = generateUuidV7();
    const orderA = generateUuidV7();
    await withTenantTransaction(db(), tenantA, async (trx) => {
      await trx
        .insertInto('websites')
        .values({
          tenant_id: tenantA,
          id: siteA,
          name: 'Store A',
          slug: 'store-a',
          active_publication_id: null,
        })
        .execute();
      await trx
        .insertInto('website_domains')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          website_id: siteA,
          hostname: 'store-a.example.com',
          verification_token: 'tok-a',
          verified_at: null,
        })
        .execute();
      await trx
        .insertInto('ecommerce_orders')
        .values({
          tenant_id: tenantA,
          id: orderA,
          website_id: siteA,
          cart_id: null,
          legal_entity_id: entityA,
          order_number: 'WEB-001',
          customer_email: 'buyer@example.com',
          shipping_address: { city: 'Mumbai' },
          currency_code: 'INR',
          subtotal_amount: '100.000000',
          total_amount: '100.000000',
          idempotency_key: 'web-ord-a-1',
        })
        .execute();
    });

    // Tenant B sees zero rows from Tenant A and cannot link a payment_intent to Tenant A's order.
    await withTenantTransaction(db(), tenantB, async (trx) => {
      expect(await trx.selectFrom('websites').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('ecommerce_orders').selectAll().execute()).toEqual([]);
    });

    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('payment_intents')
          .values({
            tenant_id: tenantB,
            id: generateUuidV7(),
            ecommerce_order_id: orderA,
            provider: 'mock_gateway',
            external_intent_id: 'pi_cross_1',
            amount: '100.000000',
            currency_code: 'INR',
            idempotency_key: 'pi-cross-1',
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);
  });

  it('enforces FORCE RLS and composite FKs across all Phase 5 HR/payroll, manufacturing, logistics, ops & marketing tables', async () => {
    const phase5Tables = [
      'employees',
      'employment_contracts',
      'attendance_records',
      'leave_requests',
      'payroll_runs',
      'payslips',
      'bills_of_materials',
      'work_orders',
      'quality_checks',
      'carrier_shipments',
      'projects',
      'project_tasks',
      'time_entries',
      'marketing_campaigns',
      'consent_records',
    ];

    if (!adminPool) {
      throw new Error('adminPool not initialized');
    }
    const rlsRes = await adminPool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ANY($1::text[])`,
      [phase5Tables],
    );
    expect(rlsRes.rows).toHaveLength(phase5Tables.length);
    for (const row of rlsRes.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }

    const empA = generateUuidV7();
    const projectA = generateUuidV7();
    await withTenantTransaction(db(), tenantA, async (trx) => {
      await trx
        .insertInto('employees')
        .values({
          tenant_id: tenantA,
          id: empA,
          legal_entity_id: entityA,
          operational_unit_id: null,
          manager_employee_id: null,
          user_id: null,
          employee_code: 'EMP-A-001',
          full_name: 'Alice TenantA',
          work_email: 'alice@tenanta.example.com',
          restricted_pii_ref: null,
          hired_at: '2026-01-01',
          terminated_at: null,
        })
        .execute();
      await trx
        .insertInto('employment_contracts')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          employee_id: empA,
          employment_type: 'salaried',
          base_rate: '5000.000000',
          currency_code: 'USD',
          pay_frequency: 'monthly',
          effective_from: '2026-01-01',
          effective_to: null,
        })
        .execute();
      await trx
        .insertInto('projects')
        .values({
          tenant_id: tenantA,
          id: projectA,
          legal_entity_id: entityA,
          operational_unit_id: null,
          customer_party_id: null,
          code: 'PRJ-A-1',
          name: 'Tenant A Rollout',
          start_date: '2026-12-01',
          due_date: null,
        })
        .execute();
      await trx
        .insertInto('marketing_campaigns')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          legal_entity_id: entityA,
          name: 'Launch Blast',
          channel: 'email',
          budget_amount: '250.000000',
          currency_code: 'USD',
          send_cap: 1000,
          approved_by_user_id: null,
          scheduled_at: null,
        })
        .execute();
    });

    // Tenant B sees zero rows from Tenant A and cannot reference Tenant A's employee or project via composite FK.
    await withTenantTransaction(db(), tenantB, async (trx) => {
      expect(await trx.selectFrom('employees').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('employment_contracts').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('projects').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('marketing_campaigns').selectAll().execute()).toEqual([]);
    });

    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('time_entries')
          .values({
            tenant_id: tenantB,
            id: generateUuidV7(),
            project_id: projectA,
            task_id: null,
            employee_id: empA,
            work_date: '2026-12-19',
            hours: '4.000000',
            description: null,
            approved_by_user_id: null,
            approved_at: null,
            idempotency_key: 'cross-tenant-te-1',
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);
  });
});
