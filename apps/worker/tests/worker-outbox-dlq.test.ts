import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EventEnvelopeV1 } from '@bizzos/contracts';
import {
  createPgPool,
  createTenantDb,
  insertOutboxEvent,
  runMigrations,
  withFencedTenantTransaction,
} from '@bizzos/database';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { GenericContainer, type StartedTestContainer } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoEvictionPolicy,
  createValkeyConnection,
  InboxConsumerWorker,
  OutboxRelay,
} from '../src/index.js';

const INIT_ROLES_SQL_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../infrastructure/docker/postgres-init/01-init-roles.sql',
);

async function waitForCondition(
  predicate: () => Promise<boolean>,
  timeoutMs = 15_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) {
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out after ${String(timeoutMs)}ms waiting for condition`);
}

describe('BullMQ Valkey worker, outbox relay & DLQ isolation', () => {
  let pgContainer: StartedPostgreSqlContainer | undefined;
  let valkeyContainer: StartedTestContainer | undefined;
  let adminPool: ReturnType<typeof createPgPool> | undefined;
  let migrationPool: ReturnType<typeof createPgPool> | undefined;
  let runtimePool: ReturnType<typeof createPgPool> | undefined;
  let tenantDb: ReturnType<typeof createTenantDb> | undefined;
  let valkeyConn: Redis | undefined;

  const tenantA = generateUuidV7();
  const tenantB = generateUuidV7();

  function db(): ReturnType<typeof createTenantDb> {
    if (!tenantDb) throw new Error('tenantDb not initialized');
    return tenantDb;
  }

  function redis(): Redis {
    if (!valkeyConn) throw new Error('valkeyConn not initialized');
    return valkeyConn;
  }

  beforeAll(async () => {
    pgContainer = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('bizzos_worker_test')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();

    valkeyContainer = await new GenericContainer('valkey/valkey:8-alpine')
      .withCommand(['valkey-server', '--maxmemory-policy', 'noeviction'])
      .withExposedPorts(6379)
      .start();

    const pgHost = pgContainer.getHost();
    const pgPort = pgContainer.getPort();
    const pgDb = pgContainer.getDatabase();

    adminPool = createPgPool({
      host: pgHost,
      port: pgPort,
      database: pgDb,
      user: pgContainer.getUsername(),
      password: pgContainer.getPassword(),
    });
    const initRolesSql = await readFile(INIT_ROLES_SQL_PATH, 'utf8');
    await adminPool.query(initRolesSql);

    migrationPool = createPgPool({
      host: pgHost,
      port: pgPort,
      database: pgDb,
      user: 'migration_owner',
      password: 'migration_owner_dev',
    });
    await runMigrations(migrationPool);

    runtimePool = createPgPool({
      host: pgHost,
      port: pgPort,
      database: pgDb,
      user: 'business_runtime',
      password: 'business_runtime_dev',
    });
    tenantDb = createTenantDb(runtimePool);

    for (const tenantId of [tenantA, tenantB]) {
      const client = await runtimePool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
        await client.query(
          "INSERT INTO tenant_placement_fence (tenant_id, cell_id, placement_epoch, fenced) VALUES ($1, 'cell-1', 1, false)",
          [tenantId],
        );
        await client.query('COMMIT');
      } finally {
        client.release();
      }
    }

    const valkeyUrl = `redis://${valkeyContainer.getHost()}:${String(valkeyContainer.getMappedPort(6379))}`;
    valkeyConn = createValkeyConnection(valkeyUrl);
    await assertNoEvictionPolicy(valkeyConn);
  }, 300_000);

  afterAll(async () => {
    if (valkeyConn) valkeyConn.disconnect();
    if (tenantDb) await tenantDb.destroy();
    if (migrationPool) await migrationPool.end();
    if (adminPool) await adminPool.end();
    await Promise.all([
      valkeyContainer ? valkeyContainer.stop() : Promise.resolve(),
      pgContainer ? pgContainer.stop() : Promise.resolve(),
    ]);
  }, 120_000);

  it('T-FND-005: deduplicates replayed/crashed jobs with zero duplicate inbox effects', async () => {
    const queueName = `events-replay-${generateUuidV7()}`;
    const queue = new Queue<EventEnvelopeV1>(queueName, { connection: redis() });
    const eventId = generateUuidV7();
    const aggregateId = generateUuidV7();
    let handlerCalls = 0;

    const consumer = new InboxConsumerWorker({
      queueName,
      consumerName: 'audit-projector',
      connection: redis(),
      resolveDb: () => db(),
      handler: async (trx, envelope) => {
        handlerCalls += 1;
        await trx
          .insertInto('audit_events')
          .values({
            tenant_id: envelope.tenant_id,
            event_id: generateUuidV7(),
            actor_id: 'worker',
            actor_type: 'service',
            action: envelope.type,
            resource_type: envelope.aggregate_type,
            resource_id: envelope.aggregate_id,
            outcome: 'allowed',
            correlation_id: envelope.correlation_id,
            metadata: { sourceEventId: envelope.event_id },
          })
          .execute();
      },
    });

    try {
      await withFencedTenantTransaction(
        db(),
        { tenantId: tenantA, placementEpoch: '1' },
        async (trx) => {
          await insertOutboxEvent(trx, {
            tenantId: tenantA,
            eventId,
            type: 'sales.order.finalized.v1',
            schemaVersion: 1,
            placementEpoch: '1',
            aggregateType: 'sales_order',
            aggregateId,
            aggregateVersion: 1,
            occurredAt: new Date(),
            correlationId: 'corr-replay-1',
            producer: 'api',
            payload: { orderId: aggregateId },
          });
        },
      );

      const relay = new OutboxRelay({ db: db(), queue });
      const relayedCount = await relay.relayTenantBatch({ tenantId: tenantA, placementEpoch: '1' });
      expect(relayedCount).toBe(1);

      await waitForCondition(async () => {
        const rows = await withFencedTenantTransaction(
          db(),
          { tenantId: tenantA, placementEpoch: '1' },
          async (trx) => trx.selectFrom('audit_events').select(['event_id']).execute(),
        );
        return rows.length === 1;
      });

      // Simulate worker crash between DB commit and ack / duplicate broker redelivery.
      await queue.add(
        'sales.order.finalized.v1',
        {
          event_id: eventId,
          type: 'sales.order.finalized.v1',
          schema_version: 1,
          tenant_id: tenantA,
          placement_epoch: 1,
          aggregate_type: 'sales_order',
          aggregate_id: aggregateId,
          aggregate_version: 1,
          occurred_at: new Date().toISOString(),
          correlation_id: 'corr-replay-1',
          producer: 'api',
          payload: { orderId: aggregateId },
        },
        { jobId: `redelivery-${generateUuidV7()}` },
      );

      await waitForCondition(async () => (await queue.getCompletedCount()) >= 2);

      const auditRows = await withFencedTenantTransaction(
        db(),
        { tenantId: tenantA, placementEpoch: '1' },
        async (trx) => trx.selectFrom('audit_events').select(['event_id']).execute(),
      );
      expect(auditRows).toHaveLength(1);
      expect(handlerCalls).toBe(1);
    } finally {
      await consumer.close();
      await queue.close();
    }
  });

  it('transitions poison jobs to DEAD_LETTER after retries without blocking healthy tenant jobs', async () => {
    const queueName = `events-dlq-${generateUuidV7()}`;
    const queue = new Queue<EventEnvelopeV1>(queueName, { connection: redis() });
    const poisonEventId = generateUuidV7();
    const healthyEventId = generateUuidV7();

    const consumer = new InboxConsumerWorker({
      queueName,
      consumerName: 'dlq-test-consumer',
      connection: redis(),
      concurrency: 2,
      resolveDb: () => db(),
      handler: async (trx, envelope) => {
        if (envelope.payload['poison'] === true) {
          throw new Error('simulated poison payload failure');
        }
        await trx
          .insertInto('audit_events')
          .values({
            tenant_id: envelope.tenant_id,
            event_id: generateUuidV7(),
            actor_id: 'worker',
            actor_type: 'service',
            action: envelope.type,
            resource_type: envelope.aggregate_type,
            resource_id: envelope.aggregate_id,
            outcome: 'allowed',
            correlation_id: envelope.correlation_id,
            metadata: { sourceEventId: envelope.event_id },
          })
          .execute();
      },
    });

    try {
      await withFencedTenantTransaction(
        db(),
        { tenantId: tenantA, placementEpoch: '1' },
        async (trx) => {
          await insertOutboxEvent(trx, {
            tenantId: tenantA,
            eventId: poisonEventId,
            type: 'tenant.poison.v1',
            schemaVersion: 1,
            placementEpoch: '1',
            aggregateType: 'test',
            aggregateId: generateUuidV7(),
            aggregateVersion: 1,
            occurredAt: new Date(),
            correlationId: 'corr-poison-1',
            producer: 'api',
            payload: { poison: true },
          });
        },
      );

      await withFencedTenantTransaction(
        db(),
        { tenantId: tenantB, placementEpoch: '1' },
        async (trx) => {
          await insertOutboxEvent(trx, {
            tenantId: tenantB,
            eventId: healthyEventId,
            type: 'tenant.healthy.v1',
            schemaVersion: 1,
            placementEpoch: '1',
            aggregateType: 'test',
            aggregateId: generateUuidV7(),
            aggregateVersion: 1,
            occurredAt: new Date(),
            correlationId: 'corr-healthy-1',
            producer: 'api',
            payload: { poison: false },
          });
        },
      );

      const relay = new OutboxRelay({
        db: db(),
        queue,
        maxAttempts: 3,
        backoffDelayMs: 50,
      });

      expect(await relay.relayTenantBatch({ tenantId: tenantA, placementEpoch: '1' })).toBe(1);
      expect(await relay.relayTenantBatch({ tenantId: tenantB, placementEpoch: '1' })).toBe(1);

      await waitForCondition(async () => {
        const dlqCount = await consumer.dlqQueue.getWaitingCount();
        const healthyRows = await withFencedTenantTransaction(
          db(),
          { tenantId: tenantB, placementEpoch: '1' },
          async (trx) => trx.selectFrom('audit_events').select(['event_id']).execute(),
        );
        return dlqCount === 1 && healthyRows.length === 1;
      }, 20_000);

      const dlqJobs = await consumer.dlqQueue.getWaiting();
      expect(dlqJobs).toHaveLength(1);
      expect(dlqJobs[0]?.data.status).toBe('DEAD_LETTER');
      expect(dlqJobs[0]?.data.attemptsMade).toBe(3);
      expect(dlqJobs[0]?.data.envelope.event_id).toBe(poisonEventId);
      expect(dlqJobs[0]?.data.errorMessage).toContain('simulated poison payload failure');
    } finally {
      await consumer.close();
      await queue.close();
    }
  });
});
