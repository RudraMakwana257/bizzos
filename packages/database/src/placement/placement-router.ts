import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool, type PoolConfig } from 'pg';
import type { ControlDatabase, TenantDatabase } from '../types/index.js';

export class PlacementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlacementError';
  }
}

export class PlacementNotFoundError extends PlacementError {
  constructor(tenantId: string) {
    super(`No placement record found for tenant "${tenantId}"`);
    this.name = 'PlacementNotFoundError';
  }
}

export class PlacementInactiveError extends PlacementError {
  constructor(tenantId: string, state: string) {
    super(`Placement for tenant "${tenantId}" is not ACTIVE (state: ${state})`);
    this.name = 'PlacementInactiveError';
  }
}

export class PlacementRefNotConfiguredError extends PlacementError {
  constructor(databaseRef: string) {
    super(`Database ref "${databaseRef}" is not configured in placement pool registry`);
    this.name = 'PlacementRefNotConfiguredError';
  }
}

export interface PlacementResolution {
  readonly tenantId: string;
  readonly homeRegion: string;
  readonly cellId: string;
  readonly databaseRef: string;
  readonly isolationTier: 'shared' | 'dedicated';
  readonly placementEpoch: string;
  readonly schemaVersion: string;
  readonly state:
    | 'PROVISIONING'
    | 'ACTIVE'
    | 'QUIESCING'
    | 'COPYING'
    | 'VALIDATING'
    | 'CUTOVER'
    | 'ROLLBACK';
}

export type DatabaseRefResolver = (databaseRef: string) => PoolConfig | undefined;

export interface PlacementPoolRegistryOptions {
  resolveDatabaseRef: DatabaseRefResolver;
  maxPools?: number;
  maxConnectionsPerPool?: number;
  idleTimeoutMillis?: number;
}

interface PoolEntry {
  pool: Pool;
  db: Kysely<TenantDatabase>;
}

/**
 * Bounded connection pool registry keyed by `database_ref` secret locator.
 * Evicts the least-recently-used pool when `maxPools` capacity is reached.
 */
export class PlacementPoolRegistry {
  private readonly resolveDatabaseRef: DatabaseRefResolver;
  private readonly maxPools: number;
  private readonly maxConnectionsPerPool: number;
  private readonly idleTimeoutMillis: number;
  private readonly entries = new Map<string, PoolEntry>();

  constructor(options: PlacementPoolRegistryOptions) {
    this.resolveDatabaseRef = options.resolveDatabaseRef;
    this.maxPools = options.maxPools ?? 16;
    this.maxConnectionsPerPool = options.maxConnectionsPerPool ?? 10;
    this.idleTimeoutMillis = options.idleTimeoutMillis ?? 30_000;
  }

  getOrCreate(databaseRef: string): { pool: Pool; db: Kysely<TenantDatabase> } {
    const existing = this.entries.get(databaseRef);
    if (existing) {
      // Refresh LRU position.
      this.entries.delete(databaseRef);
      this.entries.set(databaseRef, existing);
      return existing;
    }

    const config = this.resolveDatabaseRef(databaseRef);
    if (!config) {
      throw new PlacementRefNotConfiguredError(databaseRef);
    }

    if (this.entries.size >= this.maxPools) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = this.entries.get(oldestKey);
        this.entries.delete(oldestKey);
        if (oldest) {
          void oldest.db.destroy();
        }
      }
    }

    const pool = new Pool({
      max: this.maxConnectionsPerPool,
      idleTimeoutMillis: this.idleTimeoutMillis,
      ...config,
    });
    const db = new Kysely<TenantDatabase>({
      dialect: new PostgresDialect({ pool }),
    });
    const entry: PoolEntry = { pool, db };
    this.entries.set(databaseRef, entry);
    return entry;
  }

  get size(): number {
    return this.entries.size;
  }

  async destroyAll(): Promise<void> {
    const all = Array.from(this.entries.values());
    this.entries.clear();
    await Promise.all(all.map((entry) => entry.db.destroy()));
  }
}

export class PlacementRouter {
  private readonly controlDb: Kysely<ControlDatabase>;
  private readonly poolRegistry: PlacementPoolRegistry;

  constructor(options: {
    controlDb: Kysely<ControlDatabase>;
    poolRegistry: PlacementPoolRegistry;
  }) {
    this.controlDb = options.controlDb;
    this.poolRegistry = options.poolRegistry;
  }

  async resolveActivePlacement(tenantId: string): Promise<PlacementResolution> {
    if (!UUID_V7_REGEX.test(tenantId)) {
      throw new PlacementError(`Invalid tenant UUIDv7: "${tenantId}"`);
    }

    const row = await this.controlDb
      .selectFrom('tenant_placements')
      .select([
        'tenant_id',
        'home_region',
        'cell_id',
        'database_ref',
        'isolation_tier',
        'placement_epoch',
        'schema_version',
        'state',
      ])
      .where('tenant_id', '=', tenantId)
      .executeTakeFirst();

    if (!row) {
      throw new PlacementNotFoundError(tenantId);
    }
    if (row.state !== 'ACTIVE') {
      throw new PlacementInactiveError(tenantId, row.state);
    }

    return {
      tenantId: row.tenant_id,
      homeRegion: row.home_region,
      cellId: row.cell_id,
      databaseRef: row.database_ref,
      isolationTier: row.isolation_tier,
      placementEpoch: row.placement_epoch,
      schemaVersion: row.schema_version,
      state: row.state,
    };
  }

  async getTenantConnection(tenantId: string): Promise<{
    placement: PlacementResolution;
    pool: Pool;
    db: Kysely<TenantDatabase>;
  }> {
    const placement = await this.resolveActivePlacement(tenantId);
    const { pool, db } = this.poolRegistry.getOrCreate(placement.databaseRef);
    return { placement, pool, db };
  }
}
