import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { type Kysely, sql, type Transaction } from 'kysely';
import type { TenantDatabase } from '../types/index.js';

export class TenantFencedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantFencedError';
  }
}

export class StalePlacementEpochError extends TenantFencedError {
  readonly expectedEpoch: string;
  readonly actualEpoch: string;

  constructor(expectedEpoch: string, actualEpoch: string) {
    super(`Stale placement epoch: expected ${expectedEpoch}, fence has ${actualEpoch}`);
    this.name = 'StalePlacementEpochError';
    this.expectedEpoch = expectedEpoch;
    this.actualEpoch = actualEpoch;
  }
}

export interface FencedTenantContext {
  readonly tenantId: string;
  readonly placementEpoch: string | bigint;
  readonly expectedCellId?: string;
}

/**
 * Executes a tenant-scoped transaction with transaction-local `app.tenant_id` and
 * `app.placement_epoch`, failing closed if the tenant is fenced or the epoch is stale.
 */
export async function withFencedTenantTransaction<T>(
  db: Kysely<TenantDatabase>,
  context: FencedTenantContext,
  fn: (trx: Transaction<TenantDatabase>) => Promise<T>,
): Promise<T> {
  if (!UUID_V7_REGEX.test(context.tenantId)) {
    throw new TenantFencedError(`Invalid tenant UUIDv7: "${context.tenantId}"`);
  }

  const expectedEpoch = BigInt(context.placementEpoch);

  return db.transaction().execute(async (trx) => {
    await sql`SELECT set_config('app.tenant_id', ${context.tenantId}, true)`.execute(trx);
    await sql`SELECT set_config('app.placement_epoch', ${expectedEpoch.toString()}, true)`.execute(
      trx,
    );

    const fence = await trx
      .selectFrom('tenant_placement_fence')
      .select(['cell_id', 'placement_epoch', 'fenced'])
      .where('tenant_id', '=', context.tenantId)
      .executeTakeFirst();

    if (!fence) {
      throw new TenantFencedError(
        `Missing tenant_placement_fence record for tenant "${context.tenantId}"`,
      );
    }
    if (fence.fenced) {
      throw new TenantFencedError(`Tenant "${context.tenantId}" is fenced`);
    }
    if (context.expectedCellId !== undefined && fence.cell_id !== context.expectedCellId) {
      throw new TenantFencedError(
        `Cell mismatch for tenant "${context.tenantId}": expected ${context.expectedCellId}, got ${fence.cell_id}`,
      );
    }
    if (BigInt(fence.placement_epoch) !== expectedEpoch) {
      throw new StalePlacementEpochError(expectedEpoch.toString(), fence.placement_epoch);
    }

    return fn(trx);
  });
}
