import { describe, expect, it } from 'vitest';
import {
  createLegalEntityRequestSchema,
  createOperationalUnitRequestSchema,
  createRoleRequestSchema,
  inviteMemberRequestSchema,
  moduleActivationPlanRequestSchema,
  oidcPkceCallbackRequestSchema,
  oidcPkceStartRequestSchema,
  onboardingRecommendationRequestSchema,
} from '@bizzos/contracts';
import {
  computeOnboardingRecommendations,
  FIXTURE_LEGAL_ENTITIES,
  FIXTURE_TENANTS,
  resolveModuleDependencies,
} from '../src/components/fixtures';
import {
  logoutAndPurgeAllCaches,
  switchTenantAndPurgeCache,
  TenantScopedCache,
} from '../src/components/workspace-cache';

describe('P2P-T05 workspace cache isolation & purge', () => {
  it('purges previous tenant cache entries on tenant switch', () => {
    const cache = new TenantScopedCache();
    const tenantA = FIXTURE_TENANTS[0]?.tenantId ?? 'tenant-a';
    const tenantB = FIXTURE_TENANTS[1]?.tenantId ?? 'tenant-b';

    cache.set(tenantA, 'orders:list', [{ id: 'ord-1' }]);
    cache.set(tenantA, 'org:members', [{ id: 'mem-1' }]);
    expect(cache.sizeForTenant(tenantA)).toBe(2);

    const result = switchTenantAndPurgeCache(cache, tenantA, tenantB);
    expect(result.activeTenantId).toBe(tenantB);
    expect(result.purgedEntries).toBe(2);
    expect(cache.hasTenant(tenantA)).toBe(false);
    expect(cache.get(tenantA, 'orders:list')).toBeUndefined();
  });

  it('purges all tenant-scoped client cache entries on logout', () => {
    const cache = new TenantScopedCache();
    const tenantA = FIXTURE_TENANTS[0]?.tenantId ?? 'tenant-a';
    const tenantB = FIXTURE_TENANTS[1]?.tenantId ?? 'tenant-b';

    cache.set(tenantA, 'k1', 'v1');
    cache.set(tenantB, 'k2', 'v2');
    expect(cache.totalEntries()).toBe(2);

    const purged = logoutAndPurgeAllCaches(cache);
    expect(purged).toBe(2);
    expect(cache.totalEntries()).toBe(0);
  });
});

describe('P2P-T05 onboarding dependency preview & contracts', () => {
  it('resolves transitive module dependencies for MOD-006 (POS)', () => {
    const resolved = resolveModuleDependencies(['MOD-006']);
    expect(resolved).toEqual(expect.arrayContaining(['MOD-001', 'MOD-003', 'MOD-007', 'MOD-008', 'MOD-006']));
  });

  it('validates onboarding recommendation and activation plan schemas', () => {
    const recReq = onboardingRecommendationRequestSchema.safeParse({
      businessCategory: 'Retail & Distribution',
      scale: 'small',
      salesChannels: ['pos', 'online'],
      needs: [],
    });
    expect(recReq.success).toBe(true);

    const recs = computeOnboardingRecommendations({
      scale: 'small',
      salesChannels: ['pos', 'online'],
    });
    expect(recs.some((r) => r.moduleId === 'MOD-006' && r.recommended)).toBe(true);

    const plan = moduleActivationPlanRequestSchema.safeParse({
      activate: resolveModuleDependencies(['MOD-006']),
      disable: ['MOD-002'],
      uiMode: 'professional',
    });
    expect(plan.success).toBe(true);
  });
});

describe('P2P-T05 auth and org/role form validation', () => {
  it('validates OIDC PKCE start and callback payloads', () => {
    const startOk = oidcPkceStartRequestSchema.safeParse({
      provider: 'google-workspace',
      audience: 'workspace',
      redirectUri: 'https://app.example.com/callback',
      codeChallenge: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
      codeChallengeMethod: 'S256',
    });
    expect(startOk.success).toBe(true);

    const callbackOk = oidcPkceCallbackRequestSchema.safeParse({
      code: 'sample-auth-code-0193a8b2',
      state: 'state-0193a8b2-1000-7000',
      codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
    });
    expect(callbackOk.success).toBe(true);
  });

  it('validates invite, operational unit, legal entity, and custom role forms', () => {
    expect(
      inviteMemberRequestSchema.safeParse({ email: 'not-an-email', roleKey: 'cashier' }).success,
    ).toBe(false);
    expect(
      inviteMemberRequestSchema.safeParse({ email: 'cfo@acme.example', roleKey: 'finance_manager' })
        .success,
    ).toBe(true);

    const legalEntityId = FIXTURE_LEGAL_ENTITIES[0]?.id ?? '';
    expect(
      createOperationalUnitRequestSchema.safeParse({
        legalEntityId,
        name: 'Surat Branch',
        unitType: 'branch',
      }).success,
    ).toBe(true);

    expect(
      createLegalEntityRequestSchema.safeParse({
        name: 'Acme Exports LLP',
        countryCode: 'india',
        currencyCode: 'INR',
      }).success,
    ).toBe(false);
    expect(
      createLegalEntityRequestSchema.safeParse({
        name: 'Acme Exports LLP',
        countryCode: 'IN',
        currencyCode: 'INR',
      }).success,
    ).toBe(true);

    expect(
      createRoleRequestSchema.safeParse({
        roleKey: 'Invalid Key!',
        name: 'Auditor',
        permissions: ['inventory:read'],
      }).success,
    ).toBe(false);
    expect(
      createRoleRequestSchema.safeParse({
        roleKey: 'inventory_auditor',
        name: 'Inventory Auditor',
        permissions: ['inventory:read'],
      }).success,
    ).toBe(true);
  });
});
