import { generateUuidV7 } from '@bizzos/domain-kernel';
import { describe, expect, it } from 'vitest';
import {
  billingWebhookEventSchema,
  createDelegationRequestSchema,
  createLegalEntityRequestSchema,
  createOperationalUnitRequestSchema,
  createRoleRequestSchema,
  entitlementSnapshotSchema,
  moduleActivationPlanRequestSchema,
  oidcPkceStartRequestSchema,
  onboardingRecommendationRequestSchema,
  sessionSummarySchema,
  stepUpChallengeRequestSchema,
  stepUpVerifyResponseSchema,
  subscriptionRecordSchema,
  trialRecordSchema,
  usageRecordInputSchema,
} from '../src/index.js';

describe('@bizzos/contracts Phase 2 schemas', () => {
  it('validates OIDC PKCE, session summary, and step-up schemas strictly', () => {
    const now = new Date().toISOString();
    const userId = generateUuidV7();
    const sessionId = generateUuidV7();
    const tenantId = generateUuidV7();

    expect(
      oidcPkceStartRequestSchema.parse({
        provider: 'okta',
        audience: 'workspace',
        redirectUri: 'https://app.bizzos.example.com/auth/callback',
        codeChallenge: 'a'.repeat(43),
        codeChallengeMethod: 'S256',
      }).codeChallengeMethod,
    ).toBe('S256');

    expect(
      oidcPkceStartRequestSchema.safeParse({
        provider: 'okta',
        audience: 'workspace',
        redirectUri: 'https://app.bizzos.example.com/auth/callback',
        codeChallenge: 'a'.repeat(43),
        codeChallengeMethod: 'S256',
        extra: true,
      }).success,
    ).toBe(false);

    expect(
      sessionSummarySchema.parse({
        sessionId,
        userId,
        email: 'owner@acme.example.com',
        displayName: 'Acme Owner',
        audience: 'workspace',
        activeTenantId: tenantId,
        mfaVerified: true,
        stepUpUntil: now,
        expiresAt: now,
      }).activeTenantId,
    ).toBe(tenantId);

    expect(
      stepUpChallengeRequestSchema.parse({
        actionScope: 'billing_change',
        method: 'passkey',
      }).actionScope,
    ).toBe('billing_change');

    expect(
      stepUpVerifyResponseSchema.parse({
        verified: true,
        actionScope: 'payroll_approval',
        verifiedAt: now,
        stepUpUntil: now,
      }).verified,
    ).toBe(true);
  });

  it('validates roles, delegations, org hierarchy, and onboarding/module activation schemas', () => {
    const now = new Date().toISOString();
    const unitId = generateUuidV7();
    const entityId = generateUuidV7();

    expect(
      createRoleRequestSchema.parse({
        roleKey: 'branch_manager',
        name: 'Branch Manager',
        permissions: ['inventory:read', 'sales:approve'],
      }).roleKey,
    ).toBe('branch_manager');

    expect(
      createDelegationRequestSchema.parse({
        delegateMembershipId: generateUuidV7(),
        orgUnitId: unitId,
        permissions: ['sales:approve'],
        reason: 'Annual leave coverage',
        validFrom: now,
        validTo: now,
      }).orgUnitId,
    ).toBe(unitId);

    expect(
      createLegalEntityRequestSchema.parse({
        name: 'Acme India Pvt Ltd',
        countryCode: 'IN',
        currencyCode: 'INR',
        taxId: '27AAACA1234A1Z5',
      }).countryCode,
    ).toBe('IN');

    expect(
      createOperationalUnitRequestSchema.parse({
        legalEntityId: entityId,
        name: 'Mumbai Flagship',
        unitType: 'branch',
        parentUnitId: null,
      }).unitType,
    ).toBe('branch');

    expect(
      onboardingRecommendationRequestSchema.parse({
        businessCategory: 'retail',
        scale: 'small',
        salesChannels: ['pos', 'online'],
        needs: ['inventory', 'gst'],
      }).scale,
    ).toBe('small');

    expect(
      moduleActivationPlanRequestSchema.parse({
        activate: ['MOD-005', 'MOD-006'],
        disable: [],
        uiMode: 'essential',
      }).activate,
    ).toHaveLength(2);
  });

  it('validates independent platform/website trials, subscriptions, entitlements, usage, and billing events', () => {
    const now = new Date().toISOString();
    const tenantId = generateUuidV7();

    const platformTrial = trialRecordSchema.parse({
      id: generateUuidV7(),
      tenantId,
      productKind: 'platform',
      status: 'TRIALING',
      billingTimezone: 'Asia/Kolkata',
      activatedAt: now,
      trialStartsAt: now,
      trialEndsAt: now,
      extensionReason: null,
    });
    const websiteTrial = trialRecordSchema.parse({
      id: generateUuidV7(),
      tenantId,
      productKind: 'website',
      status: 'EXPIRED',
      billingTimezone: 'Asia/Kolkata',
      activatedAt: now,
      trialStartsAt: now,
      trialEndsAt: now,
      extensionReason: null,
    });
    expect(platformTrial.status).not.toBe(websiteTrial.status);

    expect(
      subscriptionRecordSchema.parse({
        id: generateUuidV7(),
        tenantId,
        productKind: 'platform',
        planCode: 'pro_monthly',
        planVersion: 1,
        status: 'ACTIVE_PAID',
        cancelAtPeriodEnd: false,
        billingTimezone: 'Asia/Kolkata',
        currentPeriodStart: now,
        currentPeriodEnd: now,
        entitlementVersion: 2,
      }).entitlementVersion,
    ).toBe(2);

    expect(
      entitlementSnapshotSchema.parse({
        id: generateUuidV7(),
        tenantId,
        productKind: 'platform',
        entitlementVersion: 2,
        enabledModules: ['MOD-001', 'MOD-002', 'MOD-003', 'MOD-004'],
        quotas: {
          storageBytes: 10_737_418_240,
          maxUsers: 25,
          maxSites: 2,
          aiTokensMonthly: 100_000,
          exportsMonthly: 500,
          hardLimit: false,
        },
        effectiveFrom: now,
        effectiveTo: null,
      }).enabledModules,
    ).toHaveLength(4);

    expect(
      usageRecordInputSchema.parse({
        tenantId,
        productKind: 'platform',
        metricKey: 'ai_tokens',
        idempotencyKey: 'usage-evt-12345',
        quantity: '1500.000000',
      }).quantity,
    ).toBe('1500.000000');

    expect(
      billingWebhookEventSchema.parse({
        provider: 'stripe',
        externalEventId: 'evt_123456',
        tenantId,
        productKind: 'website',
        eventType: 'invoice.paid',
        signatureVerified: true,
        processingStatus: 'processed',
        payload: { invoiceId: 'in_123' },
      }).signatureVerified,
    ).toBe(true);
  });
});
