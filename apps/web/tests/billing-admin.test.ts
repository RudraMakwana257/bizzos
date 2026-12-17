import { describe, expect, it } from 'vitest';
import { subscriptionRecordSchema, trialRecordSchema } from '@bizzos/contracts';
import {
  applyTenantLifecycleAction,
  applyTrialExtension,
  createAuditedJitGrant,
  FIXTURE_ADMIN_TENANTS,
  isJitGrantActive,
  jitSupportRequestSchema,
} from '../src/app/(admin)/admin/model';
import {
  evaluateRestrictedAccess,
  evaluateTrialIndependence,
  FIXTURE_SUBSCRIPTIONS,
  FIXTURE_TRIALS,
} from '../src/app/(billing)/billing/model';

describe('P2P-T06 billing & trial independence', () => {
  it('validates fixture trial and subscription records against @bizzos/contracts', () => {
    for (const trial of FIXTURE_TRIALS) {
      expect(trialRecordSchema.safeParse(trial).success).toBe(true);
    }
    for (const sub of FIXTURE_SUBSCRIPTIONS) {
      expect(subscriptionRecordSchema.safeParse(sub).success).toBe(true);
    }
  });

  it('keeps platform and website trial clocks independent (T-FND-007)', () => {
    const case1 = evaluateTrialIndependence({ status: 'ACTIVE_PAID' }, { status: 'RESTRICTED' });
    expect(case1.platform.restricted).toBe(false);
    expect(case1.website.restricted).toBe(true);

    const case2 = evaluateTrialIndependence({ status: 'EXPIRED' }, { status: 'ACTIVE_PAID' });
    expect(case2.platform.restricted).toBe(true);
    expect(case2.website.restricted).toBe(false);
  });

  it('gates mutations in restricted mode while preserving billing recovery', () => {
    const restricted = evaluateRestrictedAccess('RESTRICTED');
    expect(restricted.restricted).toBe(true);
    expect(restricted.blockedActions).toContain('publish_site');
    expect(restricted.allowedActions).toContain('manage_billing');

    const active = evaluateRestrictedAccess('ACTIVE_PAID');
    expect(active.restricted).toBe(false);
    expect(active.blockedActions).toEqual([]);
  });
});

describe('P2P-T06 platform admin JIT & lifecycle controls', () => {
  it('enforces case-scoped JIT support bounds and expiry (SEC-07)', () => {
    const tenantId = FIXTURE_ADMIN_TENANTS[0]?.tenantId ?? '';
    expect(
      jitSupportRequestSchema.safeParse({
        caseId: 'AB',
        tenantId,
        scope: 'read_diagnostics',
        durationMinutes: 30,
        reason: 'Too short case id',
      }).success,
    ).toBe(false);

    const now = new Date('2026-12-17T10:00:00.000Z');
    const { grant, audit } = createAuditedJitGrant(
      {
        caseId: 'CASE-9001',
        tenantId,
        scope: 'read_diagnostics',
        durationMinutes: 30,
        reason: 'Investigating webhook reconciliation lag for tenant',
      },
      'ops-admin@bizzos.internal',
      now,
    );

    expect(audit.caseId).toBe('CASE-9001');
    expect(audit.action).toBe('jit_grant:read_diagnostics');
    expect(isJitGrantActive(grant, new Date('2026-12-17T10:15:00.000Z'))).toBe(true);
    expect(isJitGrantActive(grant, new Date('2026-12-17T10:31:00.000Z'))).toBe(false);
  });

  it('extends platform and website trials independently and audits lifecycle actions', () => {
    const tenant = FIXTURE_ADMIN_TENANTS[0];
    expect(tenant).toBeDefined();
    if (!tenant) return;

    const ext = applyTrialExtension(
      tenant,
      {
        tenantId: tenant.tenantId,
        productKind: 'website',
        extensionDays: 14,
        reason: 'Approved launch extension',
      },
      'ops-admin@bizzos.internal',
    );
    expect(ext.tenant.websiteTrialEndsAt).not.toBe(tenant.websiteTrialEndsAt);
    expect(ext.tenant.platformTrialEndsAt).toBe(tenant.platformTrialEndsAt);
    expect(ext.audit.action).toBe('trial_extend:website:+14d');

    const suspended = applyTenantLifecycleAction(
      ext.tenant,
      {
        tenantId: tenant.tenantId,
        action: 'suspend',
        reason: 'Abuse hold',
      },
      'ops-admin@bizzos.internal',
    );
    expect(suspended.tenant.lifecycleStatus).toBe('suspended');
    expect(suspended.audit.action).toBe('tenant:suspend');
  });
});
