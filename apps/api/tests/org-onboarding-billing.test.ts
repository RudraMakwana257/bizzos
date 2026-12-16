import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  oidcPkceStartResponseSchema,
  onboardingRecommendationResponseSchema,
  sessionSummarySchema,
  trialRecordSchema,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import {
  BILLING_PROVIDER_ADAPTER,
  type MockBillingProviderAdapter,
} from '../src/billing/billing-provider.js';
import { BillingService } from '../src/billing/billing.service.js';
import { addCalendarMonthsClipped } from '../src/billing/trial-calendar.js';

function extractCookieValue(setCookieHeader: string | string[] | undefined, name: string): string {
  const headers = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  for (const h of headers) {
    const match = h.match(new RegExp(`(?:^|,)\\s*${name}=([^;]+)`));
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return '';
}

describe('@bizzos/api org hierarchy, onboarding & independent trials/billing', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let billingProvider: MockBillingProviderAdapter;
  let billingService: BillingService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    billingProvider = app.get(BILLING_PROVIDER_ADAPTER);
    billingService = app.get(BillingService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createAuthenticatedUser(code: string, subject: string) {
    const fastify = app.getHttpAdapter().getInstance();
    const verifier = randomBytes(32).toString('base64url');
    const challenge = computePkceS256Challenge(verifier);

    const startRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/start',
      payload: {
        provider: 'okta',
        audience: 'workspace',
        redirectUri: 'https://app.bizzos.example.com/auth/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      },
    });
    const startBody = oidcPkceStartResponseSchema.parse(startRes.json());
    oidc.registerAuthCode(code, {
      subject,
      email: `${subject}@acme.example.com`,
      displayName: subject,
      mfaVerified: true,
      issuer: 'https://idp.bizzos.example.com',
      audience: 'workspace',
      nonce: startBody.nonce,
    });

    const cbRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: { code, state: startBody.state, codeVerifier: verifier },
    });
    const summary = sessionSummarySchema.parse(cbRes.json());
    const sid = extractCookieValue(cbRes.headers['set-cookie'], 'bizzos_sid');
    const csrf = String(cbRes.headers['x-csrf-token']);
    return { summary, sid, csrf };
  }

  it('clips Jan 31, leap-day, and EOM calendar trials in billingTimezone', () => {
    // Non-leap year: Jan 31 2025 + 1m -> Feb 28 2025
    const jan31NonLeap = new Date('2025-01-31T10:00:00.000Z');
    const febNonLeap = addCalendarMonthsClipped(jan31NonLeap, 1, 'UTC');
    expect(febNonLeap.toISOString()).toBe('2025-02-28T10:00:00.000Z');

    // Leap year: Jan 31 2024 + 1m -> Feb 29 2024
    const jan31Leap = new Date('2024-01-31T10:00:00.000Z');
    const febLeap = addCalendarMonthsClipped(jan31Leap, 1, 'UTC');
    expect(febLeap.toISOString()).toBe('2024-02-29T10:00:00.000Z');

    // 6-month platform trial starting Aug 31 2023 in Asia/Kolkata -> Feb 29 2024 (leap day)
    const aug31 = new Date('2023-08-31T12:30:00.000Z');
    const sixMonths = addCalendarMonthsClipped(aug31, 6, 'Asia/Kolkata');
    expect(sixMonths.toISOString()).toBe('2024-02-29T12:30:00.000Z');

    // 3-month website trial starting Nov 30 2023 -> Feb 29 2024
    const nov30 = new Date('2023-11-30T08:00:00.000Z');
    const threeMonths = addCalendarMonthsClipped(nov30, 3, 'UTC');
    expect(threeMonths.toISOString()).toBe('2024-02-29T08:00:00.000Z');
  });

  it('supports tenant switching, org hierarchy acyclicity, and onboarding module preservation', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const owner = await createAuthenticatedUser('code-org-1', 'owner-org');
    const outsider = await createAuthenticatedUser('code-org-2', 'outsider-org');

    // Create tenant as owner
    const createTenantRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: { cookie: `bizzos_sid=${owner.sid}` },
      payload: {
        name: 'Acme Org Corp',
        slug: 'acme-org-corp',
        legalCountryCode: 'IN',
        defaultCurrency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });
    expect(createTenantRes.statusCode).toBe(202);
    const { tenantId } = createTenantRes.json<{ tenantId: string }>();

    // Outsider cannot switch to owner's tenant
    const outsiderSwitch = await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${outsider.sid}`, 'x-csrf-token': outsider.csrf },
    });
    expect(outsiderSwitch.statusCode).toBe(403);

    // Owner switches into tenant
    const ownerSwitch = await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
    });
    expect(ownerSwitch.statusCode).toBe(200);
    expect(sessionSummarySchema.parse(ownerSwitch.json()).activeTenantId).toBe(tenantId);

    // Create legal entity & 3 operational units: HQ -> Branch -> Warehouse
    const leRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/org/legal-entities',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { name: 'Acme India Pvt Ltd', countryCode: 'IN', currencyCode: 'INR' },
    });
    expect(leRes.statusCode).toBe(201);
    const { id: legalEntityId } = leRes.json<{ id: string }>();

    const hqRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/org/units',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { legalEntityId, name: 'HQ', unitType: 'branch' },
    });
    const hqId = hqRes.json<{ id: string }>().id;

    const branchRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/org/units',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { legalEntityId, name: 'West Branch', unitType: 'branch', parentUnitId: hqId },
    });
    const branchId = branchRes.json<{ id: string }>().id;

    const whRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/org/units',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: {
        legalEntityId,
        name: 'West Warehouse',
        unitType: 'warehouse',
        parentUnitId: branchId,
      },
    });
    const whId = whRes.json<{ id: string }>().id;

    // Indirect cycle (Warehouse -> HQ) is rejected with 409 CYCLE_DETECTED
    const cycleRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/org/edges',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { parentUnitId: whId, childUnitId: hqId, relationshipType: 'operational' },
    });
    expect(cycleRes.statusCode).toBe(409);

    // Closure query returns HQ (0), Branch (1), Warehouse (2)
    const descRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/org/units/${hqId}/descendants?relationshipType=operational`,
      headers: { cookie: `bizzos_sid=${owner.sid}` },
    });
    expect(descRes.statusCode).toBe(200);
    const descendants = descRes.json<{ descendants: Array<{ descendantUnitId: string; depth: number }> }>().descendants;
    expect(descendants.map((d) => d.depth)).toEqual([0, 1, 2]);

    // Activate platform trial so POS modules are entitled
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/billing/trials/activate',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { productKind: 'platform', billingTimezone: 'Asia/Kolkata' },
    });

    // Onboarding recommendation
    const recRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/onboarding/recommendations',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: {
        businessCategory: 'retail',
        scale: 'micro',
        salesChannels: ['pos'],
        needs: ['inventory', 'gst'],
      },
    });
    expect(recRes.statusCode).toBe(200);
    expect(onboardingRecommendationResponseSchema.parse(recRes.json()).suggestedUiMode).toBe(
      'essential',
    );

    // Activating MOD-006 without dependencies fails with 409
    const missingDeps = await fastify.inject({
      method: 'POST',
      url: '/api/v1/onboarding/modules/plan',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { activate: ['MOD-006'], disable: [], uiMode: 'essential' },
    });
    expect(missingDeps.statusCode).toBe(409);

    // Activating with dependencies succeeds, and disabling preserves record & configVersion
    const activateRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/onboarding/modules/plan',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: {
        activate: ['MOD-005', 'MOD-009', 'MOD-012', 'MOD-006'],
        disable: [],
        uiMode: 'essential',
      },
    });
    expect(activateRes.statusCode).toBe(200);

    const disableRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/onboarding/modules/plan',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { activate: [], disable: ['MOD-006'] },
    });
    expect(disableRes.statusCode).toBe(200);
    const mod6 = disableRes
      .json<{ modules: Array<{ moduleId: string; status: string; configVersion: number; activatedAt: string | null }> }>()
      .modules.find((m) => m.moduleId === 'MOD-006');
    expect(mod6?.status).toBe('disabled');
    expect(mod6?.configVersion).toBe(2);
    expect(mod6?.activatedAt).not.toBeNull();
  });

  it('enforces independent platform/website expiry (T-FND-007), no trial reset, and webhook dedupe', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const tenantId = generateUuidV7();

    // Activate platform trial (Jan 1 -> Jul 1) and website trial (May 1 -> Aug 1)
    const pTrial = billingService.activateTrial({
      tenantId,
      productKind: 'platform',
      billingTimezone: 'UTC',
      activatedAt: new Date('2025-01-01T00:00:00.000Z'),
    });
    const wTrial = billingService.activateTrial({
      tenantId,
      productKind: 'website',
      billingTimezone: 'UTC',
      activatedAt: new Date('2025-05-01T00:00:00.000Z'),
    });
    expect(trialRecordSchema.parse(pTrial).trialEndsAt).toBe('2025-07-01T00:00:00.000Z');
    expect(trialRecordSchema.parse(wTrial).trialEndsAt).toBe('2025-08-01T00:00:00.000Z');

    // Re-activating trial never resets the clock
    const pTrialAgain = billingService.activateTrial({
      tenantId,
      productKind: 'platform',
      billingTimezone: 'UTC',
      activatedAt: new Date('2025-06-01T00:00:00.000Z'),
    });
    expect(pTrialAgain.trialEndsAt).toBe('2025-07-01T00:00:00.000Z');

    // T-FND-007: On Jul 15, platform is EXPIRED while website remains TRIALING (public, checkout paused)
    const july15 = billingService.evaluateAccess(tenantId, new Date('2025-07-15T00:00:00.000Z'));
    expect(july15.platformStatus).toBe('EXPIRED');
    expect(july15.websiteStatus).toBe('TRIALING');
    expect(july15.platformAccess).toBe(false);
    expect(july15.websitePublic).toBe(true);
    expect(july15.checkoutEnabled).toBe(false);
    expect(july15.ownerLimitedExport).toBe(true);

    // Signed webhook activates paid platform subscription; duplicate webhook is deduped
    const eventPayload = {
      provider: 'stripe',
      externalEventId: 'evt_paid_001',
      tenantId,
      productKind: 'platform',
      eventType: 'invoice.paid',
      signatureVerified: false,
      processingStatus: 'received',
      payload: { invoiceId: 'in_001' },
    };
    const sig = billingProvider.signPayload(JSON.stringify(eventPayload));

    const badSig = await fastify.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/stripe',
      headers: { 'x-billing-signature': 'invalid-sig' },
      payload: eventPayload,
    });
    expect(badSig.statusCode).toBe(401);

    const firstWebhook = await fastify.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/stripe',
      headers: { 'x-billing-signature': sig },
      payload: eventPayload,
    });
    expect(firstWebhook.statusCode).toBe(200);
    expect(firstWebhook.json()).toEqual({ deduped: false, status: 'ACTIVE_PAID' });

    const dupWebhook = await fastify.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/stripe',
      headers: { 'x-billing-signature': sig },
      payload: eventPayload,
    });
    expect(dupWebhook.statusCode).toBe(200);
    expect(dupWebhook.json()).toEqual({ deduped: true, status: null });

    // Provider polling reconciliation updates website subscription
    billingProvider.setProviderSnapshot({
      provider: 'stripe',
      externalSubscriptionId: 'sub_web_1',
      tenantId,
      productKind: 'website',
      status: 'ACTIVE_PAID',
      planCode: 'site_monthly',
      planVersion: 1,
      cancelAtPeriodEnd: false,
      currentPeriodStart: new Date('2025-07-15T00:00:00.000Z'),
      currentPeriodEnd: new Date('2025-08-15T00:00:00.000Z'),
    });
    const reconciled = await billingService.reconcileFromProvider(tenantId, 'website');
    expect(reconciled?.status).toBe('ACTIVE_PAID');
  });
});
