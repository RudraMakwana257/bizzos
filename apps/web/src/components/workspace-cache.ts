/**
 * Client-side tenant-scoped cache store.
 * Enforces §26.2: every cached entry is keyed by tenantId and purged on tenant switch or logout.
 */
export class TenantScopedCache {
  private readonly store = new Map<string, Map<string, unknown>>();

  set(tenantId: string, key: string, value: unknown): void {
    let bucket = this.store.get(tenantId);
    if (!bucket) {
      bucket = new Map<string, unknown>();
      this.store.set(tenantId, bucket);
    }
    bucket.set(key, value);
  }

  get(tenantId: string, key: string): unknown {
    return this.store.get(tenantId)?.get(key);
  }

  hasTenant(tenantId: string): boolean {
    return (this.store.get(tenantId)?.size ?? 0) > 0;
  }

  sizeForTenant(tenantId: string): number {
    return this.store.get(tenantId)?.size ?? 0;
  }

  totalEntries(): number {
    let count = 0;
    for (const bucket of this.store.values()) {
      count += bucket.size;
    }
    return count;
  }

  /** Purge all cached entries for a specific tenant (e.g., when switching away). */
  purgeTenant(tenantId: string): number {
    const existing = this.store.get(tenantId)?.size ?? 0;
    this.store.delete(tenantId);
    return existing;
  }

  /** Purge every tenant's client cache (e.g., on logout or session revocation). */
  purgeAll(): number {
    const total = this.totalEntries();
    this.store.clear();
    return total;
  }
}

export interface WorkspaceSwitchResult {
  readonly previousTenantId: string | null;
  readonly activeTenantId: string;
  readonly purgedEntries: number;
}

/**
 * Switch active tenant workspace and purge all client cache entries belonging to other tenants.
 */
export function switchTenantAndPurgeCache(
  cache: TenantScopedCache,
  previousTenantId: string | null,
  nextTenantId: string,
): WorkspaceSwitchResult {
  let purgedEntries = 0;
  if (previousTenantId && previousTenantId !== nextTenantId) {
    purgedEntries = cache.purgeTenant(previousTenantId);
  }
  return {
    previousTenantId,
    activeTenantId: nextTenantId,
    purgedEntries,
  };
}

/**
 * Logout and purge all tenant-scoped client cache entries.
 */
export function logoutAndPurgeAllCaches(cache: TenantScopedCache): number {
  return cache.purgeAll();
}
