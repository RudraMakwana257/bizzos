import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StartedPostgreSqlContainer } from '../../packages/database/node_modules/@testcontainers/postgresql/build/index.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPgPool,
  createTenantDb,
  runMigrations,
  withTenantTransaction,
} from '../../packages/database/src/index.js';
import { generateUuidV7 } from '../../packages/domain-kernel/src/index.js';

const THIS_DIR = dirname(fileURLToPath(import.meta.url));
const INIT_ROLES_SQL_PATH = resolve(
  THIS_DIR,
  '../../infrastructure/docker/postgres-init/01-init-roles.sql',
);
const requireFromDb = createRequire(resolve(THIS_DIR, '../../packages/database/package.json'));
const { PostgreSqlContainer } = requireFromDb(
  '@testcontainers/postgresql',
) as typeof import('../../packages/database/node_modules/@testcontainers/postgresql/build/index.js');

describe('PostgreSQL 17 single-tenant backup/restore isolation drill', () => {
  let container: StartedPostgreSqlContainer | undefined;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('bizzos_source')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();
  }, 300_000);

  afterAll(async () => {
    await container?.stop();
  });

  it('dumps and restores into a quarantined DB while preserving single-tenant isolation and source integrity', async () => {
    if (!container) {
      throw new Error('PostgreSQL container not started');
    }

    const host = container.getHost();
    const port = container.getPort();
    const sourceDbName = container.getDatabase();
    const quarantineDbName = 'bizzos_restore_quarantine';
    const initRolesSql = await readFile(INIT_ROLES_SQL_PATH, 'utf8');

    const tenantA = generateUuidV7();
    const tenantB = generateUuidV7();
    const entityA1 = generateUuidV7();
    const entityA2 = generateUuidV7();
    const entityB1 = generateUuidV7();

    const sourceAdminPool = createPgPool({
      host,
      port,
      database: sourceDbName,
      user: container.getUsername(),
      password: container.getPassword(),
    });

    try {
      await sourceAdminPool.query(initRolesSql);

      const sourceMigrationPool = createPgPool({
        host,
        port,
        database: sourceDbName,
        user: 'migration_owner',
        password: 'migration_owner_dev',
      });

      try {
        await runMigrations(sourceMigrationPool);
      } finally {
        await sourceMigrationPool.end();
      }

      const sourceRuntimePool = createPgPool({
        host,
        port,
        database: sourceDbName,
        user: 'business_runtime',
        password: 'business_runtime_dev',
      });

      try {
        const sourceDb = createTenantDb(sourceRuntimePool);
        await withTenantTransaction(sourceDb, tenantA, async (trx) => {
          await trx
            .insertInto('legal_entities')
            .values([
              {
                tenant_id: tenantA,
                id: entityA1,
                name: 'Tenant A Entity 1',
                country_code: 'IN',
                currency_code: 'INR',
                status: 'active',
              },
              {
                tenant_id: tenantA,
                id: entityA2,
                name: 'Tenant A Entity 2',
                country_code: 'IN',
                currency_code: 'INR',
                status: 'active',
              },
            ])
            .execute();
        });

        await withTenantTransaction(sourceDb, tenantB, async (trx) => {
          await trx
            .insertInto('legal_entities')
            .values({
              tenant_id: tenantB,
              id: entityB1,
              name: 'Tenant B Entity 1',
              country_code: 'US',
              currency_code: 'USD',
              status: 'active',
            })
            .execute();
        });
      } finally {
        await sourceRuntimePool.end();
      }

      // Create quarantined restore database and initialize non-privileged roles.
      await sourceAdminPool.query(`CREATE DATABASE ${quarantineDbName}`);

      const quarantineAdminPool = createPgPool({
        host,
        port,
        database: quarantineDbName,
        user: container.getUsername(),
        password: container.getPassword(),
      });

      try {
        await quarantineAdminPool.query(initRolesSql);
      } finally {
        await quarantineAdminPool.end();
      }

      // Dump source database (preserving ownership and runtime grants) and restore into quarantined DB.
      const dumpAndRestore = await container.exec([
        'sh',
        '-c',
        `pg_dump -U postgres -d ${sourceDbName} | psql -U postgres -d ${quarantineDbName} -v ON_ERROR_STOP=1`,
      ]);
      expect(dumpAndRestore.exitCode).toBe(0);

      // Isolate Tenant A in the quarantined restore DB by removing non-target tenant rows as restore operator.
      const quarantinePurgePool = createPgPool({
        host,
        port,
        database: quarantineDbName,
        user: container.getUsername(),
        password: container.getPassword(),
      });
      try {
        await quarantinePurgePool.query('DELETE FROM legal_entities WHERE tenant_id <> $1', [
          tenantA,
        ]);
      } finally {
        await quarantinePurgePool.end();
      }

      // Verify restored Tenant A rows and zero Tenant B visibility via business_runtime (RLS).
      const quarantineRuntimePool = createPgPool({
        host,
        port,
        database: quarantineDbName,
        user: 'business_runtime',
        password: 'business_runtime_dev',
      });
      try {
        const qDb = createTenantDb(quarantineRuntimePool);
        const restoredA = await withTenantTransaction(qDb, tenantA, (trx) =>
          trx.selectFrom('legal_entities').select(['id', 'name']).execute(),
        );
        expect(restoredA).toHaveLength(2);

        const restoredB = await withTenantTransaction(qDb, tenantB, (trx) =>
          trx.selectFrom('legal_entities').select(['id']).execute(),
        );
        expect(restoredB).toHaveLength(0);
      } finally {
        await quarantineRuntimePool.end();
      }

      // Verify source database Tenant B remains untouched.
      const verifySourcePool = createPgPool({
        host,
        port,
        database: sourceDbName,
        user: 'business_runtime',
        password: 'business_runtime_dev',
      });
      try {
        const sDb = createTenantDb(verifySourcePool);
        const sourceB = await withTenantTransaction(sDb, tenantB, (trx) =>
          trx.selectFrom('legal_entities').select(['id', 'name']).execute(),
        );
        expect(sourceB).toHaveLength(1);
        expect(sourceB[0]?.name).toBe('Tenant B Entity 1');
      } finally {
        await verifySourcePool.end();
      }
    } finally {
      await sourceAdminPool.end();
    }
  }, 120_000);
});
