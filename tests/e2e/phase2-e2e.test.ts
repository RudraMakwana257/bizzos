import { describe, expect, it } from 'vitest';
import {
  applyTenantLifecycleAction,
  applyTrialExtension,
  createAuditedJitGrant,
  FIXTURE_ADMIN_TENANTS,
  isJitGrantActive,
} from '../../apps/web/src/app/(admin)/admin/model';
import {
  evaluateRestrictedAccess,
  evaluateTrialIndependence,
} from '../../apps/web/src/app/(billing)/billing/model';
import {
  logoutAndPurgeAllCaches,
  switchTenantAndPurgeCache,
  TenantScopedCache,
} from '../../apps/web/src/components/workspace-cache';

describe('Phase 2 E2E: revocation, trial independence, restricted access, tenant isolation & admin audit', () => {
  it('1. Revocation: revoked JIT support grant is immediately denied', () => {
    const tenantId = FIXTURE_ADMIN_TENANTS[0]?.tenantId ?? '';
    const issuedAt = new Date('2026-12-17T12:00:00.000Z');
    const { grant } = createAuditedJitGrant(
      {
        caseId: 'CASE-E2E-1',
        tenantId,
        scope: 'trial_adjust',
        durationMinutes: 60,
        reason: 'E2E revocation verification test',
      },
      'sec-operator@bizzos.internal',
      issuedAt,
    );

    expect(isJitGrantActive(grant, new Date('2026-12-17T12:10:00.000Z'))).toBe(true);
    const revokedGrant = { ...grant, revokedAt: '2026-12-17T12:11:00.000Z' };
    expect(isJitGrantActive(revokedGrant, new Date('2026-12-17T12:12:00.000Z'))).toBe(false);
  });

  it('2. Trial independence (T-FND-007): website expiry does not restrict active platform, and inverse', () => {
    const webExpiredPlatformPaid = evaluateTrialIndependence(
      { status: 'ACTIVE_PAID' },
      { status: 'EXPIRED' },
    );
    expect(webExpiredPlatformPaid.platform.restricted).toBe(false);
    expect(webExpiredPlatformPaid.website.restricted).toBe(true);

    const platformExpiredWebPaid = evaluateTrialIndependence(
      { status: 'RESTRICTED' },
      { status: 'ACTIVE_PAID' },
    );
    expect(platformExpiredWebPaid.platform.restricted).toBe(true);
    expect(platformExpiredWebPaid.website.restricted).toBe(false);
  });

  it('3. Restricted access: blocks gated mutations while allowing billing reactivation and settlement', () => {
    const policy = evaluateRestrictedAccess('RESTRICTED');
    expect(policy.restricted).toBe(true);
    expect(policy.blockedActions).toEqual(
      expect.arrayContaining(['create_records', 'publish_site', 'add_users']),
    );
    expect(policy.allowedActions).toEqual(
      expect.arrayContaining(['settle_open_orders', 'manage_billing']),
    );
  });

  it('4. Tenant isolation: switching tenants and logging out purge prior tenant client cache', () => {
    const cache = new TenantScopedCache();
    const tenantA = FIXTURE_ADMIN_TENANTS[0]?.tenantId ?? 'tenant-a';
    const tenantB = FIXTURE_ADMIN_TENANTS[1]?.tenantId ?? 'tenant-b';

    cache.set(tenantA, 'billing:snapshot', { status: 'ACTIVE_PAID' });
    cache.set(tenantA, 'admin:notes', 'sensitive-tenant-a');

    const switchRes = switchTenantAndPurgeCache(cache, tenantA, tenantB);
    expect(switchRes.purgedEntries).toBe(2);
    expect(cache.hasTenant(tenantA)).toBe(false);

    cache.set(tenantB, 'billing:snapshot', { status: 'TRIALING' });
    expect(logoutAndPurgeAllCaches(cache)).toBe(1);
    expect(cache.totalEntries()).toBe(0);
  });

  it('5. Audited JIT admin actions (SEC-07): all trial & lifecycle mutations emit immutable audit entries', () => {
    const tenant = FIXTURE_ADMIN_TENANTS[1];
    expect(tenant).toBeDefined();
    if (!tenant) return;

    const { tenant: extended, audit: trialAudit } = applyTrialExtension(
      tenant,
      {
        tenantId: tenant.tenantId,
        productKind: 'platform',
        extensionDays: 30,
        reason: 'Enterprise pilot extension',
      },
      'ops-lead@bizzos.internal',
    );
    expect(trialAudit.tenantId).toBe(tenant.tenantId);
    expect(trialAudit.reason).toBe('Enterprise pilot extension');

    const { tenant: migrated, audit: migrationAudit } = applyTenantLifecycleAction(
      extended,
      {
        tenantId: tenant.tenantId,
        action: 'migrate_placement',
        targetShard: 'shard-eu-west-1',
        reason: 'Regional residency migration',
      },
      'ops-lead@bizzos.internal',
    );
    expect(migrated.shardKey).toBe('shard-eu-west-1');
    expect(migrationAudit.action).toBe('tenant:migrate_placement');
  });
});
