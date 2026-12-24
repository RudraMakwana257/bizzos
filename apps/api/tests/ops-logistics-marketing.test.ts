import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { oidcPkceStartResponseSchema } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import { FulfillmentService } from '../src/fulfillment/fulfillment.service.js';
import { InventoryService } from '../src/inventory/inventory.service.js';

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

describe('@bizzos/api MOD-015 Logistics, MOD-019 Marketing & MOD-020 Operations Invariants', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let fulfillment: FulfillmentService;
  let inventory: InventoryService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    fulfillment = app.get(FulfillmentService);
    inventory = app.get(InventoryService);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function loginAndCreateTenant(code: string, subject: string, slug: string) {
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
    const sid = extractCookieValue(cbRes.headers['set-cookie'], 'bizzos_sid');
    const csrf = String(cbRes.headers['x-csrf-token']);

    const tRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: { cookie: `bizzos_sid=${sid}` },
      payload: {
        name: slug,
        slug,
        legalCountryCode: 'US',
        defaultCurrency: 'USD',
        timezone: 'UTC',
      },
    });
    const { tenantId } = tRes.json<{ tenantId: string }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });

    return { sid, csrf, tenantId };
  }

  it('keeps carrier tracking state strictly separate from authoritative fulfillment and stock state', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const auth = await loginAndCreateTenant('log-code-1', 'log-ops-1', 'log-tenant-1');
    const headers = { cookie: `bizzos_sid=${auth.sid}`, 'x-csrf-token': auth.csrf };

    const warehouseId = generateUuidV7();
    const productId = generateUuidV7();
    const orderId = generateUuidV7();
    await inventory.recordMovement(auth.tenantId, {
      warehouseUnitId: warehouseId,
      productId,
      movementType: 'receipt',
      quantityDelta: '10',
      unitCost: '5',
      sourceType: 'seed',
      sourceId: 'seed-log-1',
      allowNegativeStock: false,
    });

    const fulRecord = fulfillment.createFulfillment(auth.tenantId, {
      ecommerceOrderId: orderId,
      warehouseUnitId: warehouseId,
      carrier: 'UPS',
      items: [{ productId, quantity: '2' }],
    });
    expect(fulRecord.status).toBe('pending');

    const shipRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/logistics/shipments',
      headers,
      payload: {
        fulfillmentId: fulRecord.id,
        carrierCode: 'UPS',
        serviceLevel: 'ground',
        trackingNumber: '1Z999AA10123456784',
        weightKg: '2.5',
        shippingCost: '12.50',
        currencyCode: 'USD',
        idempotencyKey: 'ship-ups-001',
      },
    });
    expect(shipRes.statusCode).toBe(201);
    const shipment = shipRes.json<{ id: string; carrierStatus: string }>();
    expect(shipment.carrierStatus).toBe('label_created');

    // External carrier tracking webhook updates carrierStatus to delivered,
    // but authoritative fulfillment status and inventory onHand remain untouched.
    const evRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/logistics/shipments/${shipment.id}/events`,
      headers,
      payload: {
        externalEventId: 'ups-ev-delivered-1',
        carrierStatus: 'delivered',
        location: 'Austin, TX',
        occurredAt: '2026-12-20T14:00:00Z',
        payload: { signedBy: 'Front Desk' },
      },
    });
    expect(evRes.statusCode).toBe(201);
    expect(evRes.json<{ shipment: { carrierStatus: string } }>().shipment.carrierStatus).toBe(
      'delivered',
    );

    const latestFulfillment = fulfillment.listByOrder(auth.tenantId, orderId)[0];
    expect(latestFulfillment?.status).toBe('pending');
    expect(inventory.getStockItem(auth.tenantId, warehouseId, productId).onHand).toBe('10.000000');
  });

  it('enforces permission-scoped tasks, billable time approval, and duplicate billing prevention', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const auth = await loginAndCreateTenant('ops-code-1', 'ops-pm-1', 'ops-tenant-1');
    const headers = { cookie: `bizzos_sid=${auth.sid}`, 'x-csrf-token': auth.csrf };

    const leId = generateUuidV7();
    const assigneeId = generateUuidV7();
    const otherEmpId = generateUuidV7();

    const proj = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/operations/projects',
        headers,
        payload: {
          legalEntityId: leId,
          code: 'OPS-2026',
          name: 'ERP Rollout',
          billingRate: '150.000000',
          currencyCode: 'USD',
        },
      })
    ).json<{ id: string }>();

    const task = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/operations/tasks',
        headers,
        payload: {
          projectId: proj.id,
          assigneeEmployeeId: assigneeId,
          title: 'Configure COA',
        },
      })
    ).json<{ id: string }>();

    // Non-assignee cannot update assignee-scoped task.
    const forbiddenUpdate = await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/operations/tasks/${task.id}/status?actorEmployeeId=${otherEmpId}`,
      headers,
      payload: { status: 'in_progress' },
    });
    expect(forbiddenUpdate.statusCode).toBe(403);

    const allowedUpdate = await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/operations/tasks/${task.id}/status?actorEmployeeId=${assigneeId}`,
      headers,
      payload: { status: 'done' },
    });
    expect(allowedUpdate.statusCode).toBe(200);

    const entry = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/operations/time-entries',
        headers,
        payload: {
          projectId: proj.id,
          taskId: task.id,
          employeeId: assigneeId,
          workDate: '2026-12-20',
          hours: '4',
          billable: true,
          idempotencyKey: 'time-entry-001',
        },
      })
    ).json<{ id: string }>();

    // Cannot bill unapproved time entry.
    const unapprovedBill = await fastify.inject({
      method: 'POST',
      url: `/api/v1/operations/projects/${proj.id}/time-entries/bill`,
      headers,
      payload: { entryIds: [entry.id], billingKey: 'bill-batch-1' },
    });
    expect(unapprovedBill.statusCode).toBe(409);

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/operations/time-entries/${entry.id}/approve`,
      headers,
    });

    const bill1 = await fastify.inject({
      method: 'POST',
      url: `/api/v1/operations/projects/${proj.id}/time-entries/bill`,
      headers,
      payload: { entryIds: [entry.id], billingKey: 'bill-batch-1' },
    });
    expect(bill1.statusCode).toBe(200);
    expect(bill1.json<{ totalAmount: string }>().totalAmount).toBe('600.000000');

    // Same billingKey is idempotent; different billingKey on already-billed entry is rejected (409).
    const billReplay = await fastify.inject({
      method: 'POST',
      url: `/api/v1/operations/projects/${proj.id}/time-entries/bill`,
      headers,
      payload: { entryIds: [entry.id], billingKey: 'bill-batch-1' },
    });
    expect(billReplay.statusCode).toBe(200);

    const billDup = await fastify.inject({
      method: 'POST',
      url: `/api/v1/operations/projects/${proj.id}/time-entries/bill`,
      headers,
      payload: { entryIds: [entry.id], billingKey: 'bill-batch-DIFFERENT' },
    });
    expect(billDup.statusCode).toBe(409);
  });

  it('enforces consent/unsubscribe suppression, campaign budget approval, and bulk send caps', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const auth = await loginAndCreateTenant('mkt-code-1', 'mkt-mgr-1', 'mkt-tenant-1');
    const headers = { cookie: `bizzos_sid=${auth.sid}`, 'x-csrf-token': auth.csrf };

    const leId = generateUuidV7();
    const pOptIn1 = generateUuidV7();
    const pOptIn2 = generateUuidV7();
    const pOptIn3 = generateUuidV7();
    const pOptOut = generateUuidV7();
    const pSuppressed = generateUuidV7();

    await fastify.inject({
      method: 'POST',
      url: '/api/v1/marketing/consents',
      headers,
      payload: {
        partyId: pOptIn1,
        channel: 'email',
        status: 'opted_in',
        source: 'web_form',
        lawfulBasis: 'consent',
      },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/marketing/consents',
      headers,
      payload: {
        partyId: pOptIn2,
        channel: 'email',
        status: 'opted_in',
        source: 'web_form',
        lawfulBasis: 'consent',
      },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/marketing/consents',
      headers,
      payload: {
        partyId: pOptIn3,
        channel: 'email',
        status: 'opted_in',
        source: 'web_form',
        lawfulBasis: 'consent',
      },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/marketing/consents',
      headers,
      payload: {
        partyId: pOptOut,
        channel: 'email',
        status: 'opted_out',
        source: 'unsubscribe_link',
        lawfulBasis: 'withdrawal',
      },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/marketing/consents',
      headers,
      payload: {
        partyId: pSuppressed,
        channel: 'email',
        status: 'suppressed',
        source: 'hard_bounce',
        lawfulBasis: 'suppression',
      },
    });

    const camp = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/marketing/campaigns',
        headers,
        payload: {
          legalEntityId: leId,
          name: 'Year-End Promo',
          channel: 'email',
          budgetAmount: '500.000000',
          currencyCode: 'USD',
          sendCap: 2,
        },
      })
    ).json<{ id: string }>();

    // Cannot dispatch before budget approval.
    const unapprovedDispatch = await fastify.inject({
      method: 'POST',
      url: `/api/v1/marketing/campaigns/${camp.id}/dispatch`,
      headers,
      payload: { recipientPartyIds: [pOptIn1] },
    });
    expect(unapprovedDispatch.statusCode).toBe(409);

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/marketing/campaigns/${camp.id}/approve`,
      headers,
    });

    // Exceeding sendCap (3 eligible > sendCap 2) is rejected.
    const capExceeded = await fastify.inject({
      method: 'POST',
      url: `/api/v1/marketing/campaigns/${camp.id}/dispatch`,
      headers,
      payload: { recipientPartyIds: [pOptIn1, pOptIn2, pOptIn3] },
    });
    expect(capExceeded.statusCode).toBe(409);

    // Opted-out and suppressed recipients are filtered out; 2 opted-in recipients succeed within cap.
    const dispatchRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/marketing/campaigns/${camp.id}/dispatch`,
      headers,
      payload: { recipientPartyIds: [pOptIn1, pOptOut, pSuppressed, pOptIn2] },
    });
    expect(dispatchRes.statusCode).toBe(200);
    const dispatchBody = dispatchRes.json<{
      sentPartyIds: string[];
      suppressedPartyIds: string[];
    }>();
    expect(dispatchBody.sentPartyIds).toEqual([pOptIn1, pOptIn2]);
    expect(dispatchBody.suppressedPartyIds).toEqual([pOptOut, pSuppressed]);
  });
});
