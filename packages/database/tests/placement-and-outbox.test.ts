import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Kysely } from 'kysely';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  acquireIdempotencyKey,
  claimOutboxBatch,
  completeIdempotencyKey,
  type ControlDatabase,
  createControlDb,
  createPgPool,
  IdempotencyConflictError,
  insertOutboxEvent,
  markOutboxPublished,
  PlacementInactiveError,
  PlacementPoolRegistry,
  PlacementRouter,
  runMigrations,
  StalePlacementEpochError,
  TenantFencedError,
  withFencedTenantTransaction,
} from '../src/index.js';

const INIT_ROLES_SQL_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../infrastructure/docker/postgres-init/01-init-roles.sql',
);

describe('Placement router, epoch fence & outbox repository', () => {
  let container: StartedPostgreSqlContainer | undefined;
  let adminPool: Pool | undefined;
  let controlRuntimePool: Pool | undefined;
  let controlDb: Kysely<ControlDatabase> | undefined;
  let poolRegistry: PlacementPoolRegistry | undefined;
  let router: PlacementRouter | undefined;

  const tenantA = generateUuidV7();
  const tenantB = generateUuidV7();

  function requireControlDb(): Kysely<ControlDatabase> {
    if (!controlDb) throw new Error('controlDb not initialized');
    return controlDb;
  }

  function requireRouter(): PlacementRouter {
    if (!router) throw new Error('router not initialized');
    return router;
  }

  function requireRegistry(): PlacementPoolRegistry {
    if (!poolRegistry) throw new Error('poolRegistry not initialized');
    return poolRegistry;
  }

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('bizzos_control')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();

    const host = container.getHost();
    const port = container.getPort();
    const adminUser = container.getUsername();
    const adminPassword = container.getPassword();
    const initRolesSql = await readFile(INIT_ROLES_SQL_PATH, 'utf8');

    adminPool = createPgPool({
      host,
      port,
      database: 'bizzos_control',
      user: adminUser,
      password: adminPassword,
    });
    await adminPool.query(initRolesSql);
    await adminPool.query('CREATE DATABASE bizzos_db1 OWNER migration_owner');
    await adminPool.query('CREATE DATABASE bizzos_db2 OWNER migration_owner');

    for (const dbName of ['bizzos_control', 'bizzos_db1', 'bizzos_db2']) {
      const dbAdmin = createPgPool({
        host,
        port,
        database: dbName,
        user: adminUser,
        password: adminPassword,
      });
      await dbAdmin.query(initRolesSql);
      await dbAdmin.end();

      const migPool = createPgPool({
        host,
        port,
        database: dbName,
        user: 'migration_owner',
        password: 'migration_owner_dev',
      });
      await runMigrations(migPool);
      await migPool.end();
    }

    controlRuntimePool = createPgPool({
      host,
      port,
      database: 'bizzos_control',
      user: 'control_runtime',
      password: 'control_runtime_dev',
    });
    controlDb = createControlDb(controlRuntimePool);

    poolRegistry = new PlacementPoolRegistry({
      maxPools: 4,
      maxConnectionsPerPool: 5,
      resolveDatabaseRef: (databaseRef) => {
        if (databaseRef === 'db1') {
          return {
            host,
            port,
            database: 'bizzos_db1',
            user: 'business_runtime',
            password: 'business_runtime_dev',
          };
        }
        if (databaseRef === 'db2') {
          return {
            host,
            port,
            database: 'bizzos_db2',
            user: 'business_runtime',
            password: 'business_runtime_dev',
          };
        }
        return undefined;
      },
    });

    router = new PlacementRouter({ controlDb, poolRegistry });

    // Register Tenant A on db1 and Tenant B on db2 in control plane.
    await controlDb
      .insertInto('tenants')
      .values([
        {
          id: tenantA,
          slug: 'tenant-a',
          name: 'Tenant A',
          legal_country_code: 'IN',
          default_currency: 'INR',
          timezone: 'Asia/Kolkata',
          status: 'active',
        },
        {
          id: tenantB,
          slug: 'tenant-b',
          name: 'Tenant B',
          legal_country_code: 'US',
          default_currency: 'USD',
          timezone: 'America/New_York',
          status: 'active',
        },
      ])
      .execute();

    await controlDb
      .insertInto('tenant_placements')
      .values([
        {
          tenant_id: tenantA,
          home_region: 'ap-south-1',
          cell_id: 'cell-1',
          database_ref: 'db1',
          isolation_tier: 'shared',
          placement_epoch: '1',
          schema_version: '20261214000200',
          state: 'ACTIVE',
        },
        {
          tenant_id: tenantB,
          home_region: 'us-east-1',
          cell_id: 'cell-2',
          database_ref: 'db2',
          isolation_tier: 'dedicated',
          placement_epoch: '1',
          schema_version: '20261214000200',
          state: 'ACTIVE',
        },
      ])
      .execute();

    // Seed tenant_placement_fence in db1 (Tenant A) and db2 (Tenant B) under business_runtime + RLS.
    for (const [dbName, tenantId, cellId] of [
      ['bizzos_db1', tenantA, 'cell-1'],
      ['bizzos_db2', tenantB, 'cell-2'],
    ] as const) {
      const seedPool = createPgPool({
        host,
        port,
        database: dbName,
        user: 'business_runtime',
        password: 'business_runtime_dev',
      });
      const client = await seedPool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
        await client.query(
          'INSERT INTO tenant_placement_fence (tenant_id, cell_id, placement_epoch, fenced) VALUES ($1, $2, 1, false)',
          [tenantId, cellId],
        );
        await client.query('COMMIT');
      } finally {
        client.release();
        await seedPool.end();
      }
    }
  }, 300_000);

  afterAll(async () => {
    if (poolRegistry) await poolRegistry.destroyAll();
    if (controlDb) await controlDb.destroy();
    if (adminPool) await adminPool.end();
    if (container) await container.stop();
  }, 60_000);

  it('T-FND-003: routes Tenant A to DB1 and Tenant B to DB2 with epoch and fence enforcement', async () => {
    const connA = await requireRouter().getTenantConnection(tenantA);
    const connB = await requireRouter().getTenantConnection(tenantB);

    expect(connA.placement.databaseRef).toBe('db1');
    expect(connB.placement.databaseRef).toBe('db2');
    expect(requireRegistry().size).toBe(2);

    const entityAId = generateUuidV7();
    const entityBId = generateUuidV7();

    await withFencedTenantTransaction(
      connA.db,
      {
        tenantId: tenantA,
        placementEpoch: connA.placement.placementEpoch,
        expectedCellId: connA.placement.cellId,
      },
      async (trx) => {
        await trx
          .insertInto('legal_entities')
          .values({
            tenant_id: tenantA,
            id: entityAId,
            name: 'DB1 Entity A',
            country_code: 'IN',
            currency_code: 'INR',
            tax_id: null,
            status: 'active',
          })
          .execute();
      },
    );

    await withFencedTenantTransaction(
      connB.db,
      {
        tenantId: tenantB,
        placementEpoch: connB.placement.placementEpoch,
        expectedCellId: connB.placement.cellId,
      },
      async (trx) => {
        await trx
          .insertInto('legal_entities')
          .values({
            tenant_id: tenantB,
            id: entityBId,
            name: 'DB2 Entity B',
            country_code: 'US',
            currency_code: 'USD',
            tax_id: null,
            status: 'active',
          })
          .execute();
      },
    );

    // Tenant A's row does not exist in DB2, and Tenant B's row does not exist in DB1.
    const db1CheckForB = await withFencedTenantTransaction(
      connA.db,
      { tenantId: tenantA, placementEpoch: '1' },
      async (trx) => trx.selectFrom('legal_entities').select(['id']).execute(),
    );
    expect(db1CheckForB.map((r) => r.id)).toEqual([entityAId]);

    // Stale placement_epoch (0 vs 1) fails closed.
    await expect(
      withFencedTenantTransaction(
        connA.db,
        { tenantId: tenantA, placementEpoch: '0' },
        async (trx) => trx.selectFrom('legal_entities').select(['id']).execute(),
      ),
    ).rejects.toThrow(StalePlacementEpochError);

    // Fenced tenant fails closed.
    await withFencedTenantTransaction(
      connB.db,
      { tenantId: tenantB, placementEpoch: '1' },
      async (trx) => {
        await trx
          .updateTable('tenant_placement_fence')
          .set({ fenced: true })
          .where('tenant_id', '=', tenantB)
          .execute();
      },
    );

    await expect(
      withFencedTenantTransaction(
        connB.db,
        { tenantId: tenantB, placementEpoch: '1' },
        async (trx) => trx.selectFrom('legal_entities').select(['id']).execute(),
      ),
    ).rejects.toThrow(TenantFencedError);

    // Non-ACTIVE placement state in control plane fails closed.
    await requireControlDb()
      .updateTable('tenant_placements')
      .set({ state: 'QUIESCING' })
      .where('tenant_id', '=', tenantB)
      .execute();

    await expect(requireRouter().resolveActivePlacement(tenantB)).rejects.toThrow(
      PlacementInactiveError,
    );
  });

  it('T-FND-005: enforces idempotency replay/conflict and transactional outbox claim/publish', async () => {
    const connA = await requireRouter().getTenantConnection(tenantA);
    const idempotencyKey = 'idem-order-finalize-001';
    const expiresAt = new Date(Date.now() + 3_600_000);
    const eventId = generateUuidV7();
    const aggregateId = generateUuidV7();

    // 1. First execution acquires key and inserts outbox event atomically.
    const first = await withFencedTenantTransaction(
      connA.db,
      { tenantId: tenantA, placementEpoch: connA.placement.placementEpoch },
      async (trx) => {
        const acq = await acquireIdempotencyKey(trx, {
          tenantId: tenantA,
          operation: 'sales.order.finalize',
          idempotencyKey,
          requestHash: 'sha256:aaa',
          expiresAt,
        });
        expect(acq.outcome).toBe('acquired');

        await insertOutboxEvent(trx, {
          tenantId: tenantA,
          eventId,
          type: 'sales.order.finalized.v1',
          schemaVersion: 1,
          placementEpoch: connA.placement.placementEpoch,
          aggregateType: 'sales_order',
          aggregateId,
          aggregateVersion: 1,
          occurredAt: new Date(),
          correlationId: 'corr-outbox-1',
          producer: 'api',
          payload: { orderId: aggregateId },
        });

        await completeIdempotencyKey(trx, {
          tenantId: tenantA,
          operation: 'sales.order.finalize',
          idempotencyKey,
          responseStatus: 201,
          responseBody: { orderId: aggregateId },
        });

        return acq;
      },
    );
    expect(first.outcome).toBe('acquired');

    // 2. Same key + same hash replays stored response.
    const replay = await withFencedTenantTransaction(
      connA.db,
      { tenantId: tenantA, placementEpoch: connA.placement.placementEpoch },
      async (trx) =>
        acquireIdempotencyKey(trx, {
          tenantId: tenantA,
          operation: 'sales.order.finalize',
          idempotencyKey,
          requestHash: 'sha256:aaa',
          expiresAt,
        }),
    );
    expect(replay).toEqual({
      outcome: 'replay',
      responseStatus: 201,
      responseBody: { orderId: aggregateId },
    });

    // 3. Same key + different hash throws IdempotencyConflictError.
    await expect(
      withFencedTenantTransaction(
        connA.db,
        { tenantId: tenantA, placementEpoch: connA.placement.placementEpoch },
        async (trx) =>
          acquireIdempotencyKey(trx, {
            tenantId: tenantA,
            operation: 'sales.order.finalize',
            idempotencyKey,
            requestHash: 'sha256:bbb',
            expiresAt,
          }),
      ),
    ).rejects.toThrow(IdempotencyConflictError);

    // 4. Outbox claim (FOR UPDATE SKIP LOCKED) and publish transition.
    const claimed = await withFencedTenantTransaction(
      connA.db,
      { tenantId: tenantA, placementEpoch: connA.placement.placementEpoch },
      async (trx) => {
        const batch = await claimOutboxBatch(trx, { limit: 10 });
        expect(batch).toHaveLength(1);
        const row = batch[0];
        expect(row?.event_id).toBe(eventId);
        if (row) {
          await markOutboxPublished(trx, { tenantId: tenantA, seqId: row.seq_id });
        }
        return batch;
      },
    );
    expect(claimed).toHaveLength(1);

    // No pending events remain after publish.
    const remaining = await withFencedTenantTransaction(
      connA.db,
      { tenantId: tenantA, placementEpoch: connA.placement.placementEpoch },
      async (trx) => claimOutboxBatch(trx, { limit: 10 }),
    );
    expect(remaining).toEqual([]);
  });
});
