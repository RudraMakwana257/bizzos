import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely';
import { Pool, type PoolConfig } from 'pg';
import type { ControlDatabase, TenantDatabase } from './types/index.js';

export function createPgPool(config: PoolConfig): Pool {
  return new Pool({
    max: 10,
    idleTimeoutMillis: 30_000,
    ...config,
  });
}

export function createControlDb(pool: Pool): Kysely<ControlDatabase> {
  return new Kysely<ControlDatabase>({
    dialect: new PostgresDialect({ pool }),
  });
}

export function createTenantDb(pool: Pool): Kysely<TenantDatabase> {
  return new Kysely<TenantDatabase>({
    dialect: new PostgresDialect({ pool }),
  });
}

/**
 * Executes a tenant-scoped operation inside an explicit transaction after setting
 * transaction-local `app.tenant_id` via `set_config(..., true)`. Fails closed on invalid tenant ID.
 */
export async function withTenantTransaction<T>(
  db: Kysely<TenantDatabase>,
  tenantId: string,
  fn: (trx: Transaction<TenantDatabase>) => Promise<T>,
): Promise<T> {
  if (!UUID_V7_REGEX.test(tenantId)) {
    throw new Error(`Invalid tenant UUIDv7: "${tenantId}"`);
  }

  return db.transaction().execute(async (trx) => {
    await sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`.execute(trx);
    return fn(trx);
  });
}
