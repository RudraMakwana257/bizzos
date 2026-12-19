import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { oidcPkceStartResponseSchema, problemDetailsSchema } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import {
  type MockPaymentGatewayAdapter,
  PAYMENT_GATEWAY_ADAPTER,
} from '../src/payments/payment-gateway.js';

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

describe('@bizzos/api Checkout, Payment Webhooks, Fulfillment & Portal (MOD-007, 011, 015, 026, T-FND-005)', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let gateway: MockPaymentGatewayAdapter;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    gateway = app.get(PAYMENT_GATEWAY_ADAPTER);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function loginAndSwitchTenant(code: string, subject: string, slug: string) {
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
        legalCountryCode: 'IN',
        defaultCurrency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });
    const { tenantId } = tRes.json<{ tenantId: string }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });

    return { tenantId, sid, csrf };
  }

  it('recomputes prices server-side, dedupes webhooks (T-FND-005), creates single fulfillment on replay, and scopes customer portal', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { sid, csrf } = await loginAndSwitchTenant('chk-1', 'chk-owner', 'acme-ecom');
    const legalEntityId = generateUuidV7();
    const warehouseUnitId = generateUuidV7();

    // Create website, unit, product (@ 150.00), and seed 5 units in inventory
    const siteId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/websites',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: { name: 'Ecom Store', slug: 'ecom-store' },
      })
    ).json<{ id: string }>().id;

    const unitId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/catalog/units',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: { code: 'PCS', name: 'Pieces', precisionScale: 0 },
      })
    ).json<{ id: string }>().id;

    const productId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/catalog/products',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          sku: 'SHIRT-BLK',
          name: 'Black Shirt',
          productType: 'goods',
          baseUnitId: unitId,
          defaultPrice: '150.00',
          currencyCode: 'INR',
        },
      })
    ).json<{ id: string }>().id;

    await fastify.inject({
      method: 'POST',
      url: '/api/v1/inventory/movements',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        warehouseUnitId,
        productId,
        movementType: 'receipt',
        quantityDelta: '5',
        unitCost: '80.00',
        sourceType: 'seed',
        sourceId: generateUuidV7(),
      },
    });

    // Add 2 units to cart (no price accepted from client) -> checkout recomputes 2 * 150 = 300.000000
    const cartRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/ecommerce/cart/items',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { websiteId: siteId, productId, quantity: '2', currencyCode: 'INR' },
    });
    expect(cartRes.statusCode).toBe(200);
    const cartId = cartRes.json<{ id: string }>().id;

    const checkoutRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/ecommerce/checkout',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        websiteId: siteId,
        cartId,
        legalEntityId,
        warehouseUnitId,
        customerEmail: 'alice@example.com',
        shippingAddress: {
          recipientName: 'Alice',
          line1: '42 MG Road',
          city: 'Bengaluru',
          postalCode: '560001',
          countryCode: 'IN',
        },
        currencyCode: 'INR',
        idempotencyKey: 'chk-alice-001',
      },
    });
    expect(checkoutRes.statusCode).toBe(201);
    const order = checkoutRes.json<{
      id: string;
      orderNumber: string;
      totalAmount: string;
      status: string;
    }>();
    expect(order.totalAmount).toBe('300.000000');
    expect(order.status).toBe('pending_payment');

    // Verify 2 units reserved in inventory
    const stockAfterCheckout = await fastify.inject({
      method: 'GET',
      url: `/api/v1/inventory/items?warehouseUnitId=${warehouseUnitId}&productId=${productId}`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(stockAfterCheckout.json<{ reserved: string }>().reserved).toBe('2.000000');

    // Create payment intent
    const piRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        ecommerceOrderId: order.id,
        provider: 'stripe',
        amount: '300.000000',
        currencyCode: 'INR',
        idempotencyKey: 'pi-alice-001',
      },
    });
    expect(piRes.statusCode).toBe(201);
    const intent = piRes.json<{ id: string; externalIntentId: string }>();

    // Unsigned / tampered payment webhook fails with 401 (SEC-05)
    const webhookBody = {
      provider: 'stripe',
      externalEventId: 'evt_pay_capture_1',
      externalIntentId: intent.externalIntentId,
      eventType: 'payment_intent.captured',
      amount: '300.000000',
      currencyCode: 'INR',
      payload: { chargeId: 'ch_1' },
    };
    const badSigRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/payments/webhooks/stripe',
      headers: { 'x-payment-signature': 'tampered' },
      payload: webhookBody,
    });
    expect(badSigRes.statusCode).toBe(401);
    expect(problemDetailsSchema.parse(badSigRes.json()).code).toBe('INVALID_WEBHOOK_SIGNATURE');

    // Valid signed webhook captures payment & creates single fulfillment
    const validSig = gateway.signWebhookPayload(JSON.stringify(webhookBody));
    const hook1 = await fastify.inject({
      method: 'POST',
      url: '/api/v1/payments/webhooks/stripe',
      headers: { 'x-payment-signature': validSig },
      payload: webhookBody,
    });
    expect(hook1.statusCode).toBe(200);
    expect(hook1.json()).toEqual({ deduped: false, intentStatus: 'captured' });

    // T-FND-005: Duplicate webhook is deduped and does not create a second fulfillment
    const hook2 = await fastify.inject({
      method: 'POST',
      url: '/api/v1/payments/webhooks/stripe',
      headers: { 'x-payment-signature': validSig },
      payload: webhookBody,
    });
    expect(hook2.statusCode).toBe(200);
    expect(hook2.json()).toEqual({ deduped: true, intentStatus: null });

    const shipmentsRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/fulfillment/orders/${order.id}/shipments`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    const shipments = shipmentsRes.json<{ shipments: Array<{ id: string; status: string }> }>().shipments;
    expect(shipments).toHaveLength(1);
    const shipmentId = shipments[0]?.id ?? '';
    expect(shipmentId.length).toBeGreaterThan(0);

    // Duplicate carrier status event is deduped
    const status1 = await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/fulfillment/shipments/${shipmentId}/status`,
      headers: {
        cookie: `bizzos_sid=${sid}`,
        'x-csrf-token': csrf,
        'x-carrier-event-id': 'carrier-evt-1',
      },
      payload: { status: 'shipped', trackingNumber: 'TRK-1001' },
    });
    expect(status1.json<{ deduped: boolean }>().deduped).toBe(false);

    const statusDup = await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/fulfillment/shipments/${shipmentId}/status`,
      headers: {
        cookie: `bizzos_sid=${sid}`,
        'x-csrf-token': csrf,
        'x-carrier-event-id': 'carrier-evt-1',
      },
      payload: { status: 'shipped', trackingNumber: 'TRK-1001' },
    });
    expect(statusDup.json<{ deduped: boolean }>().deduped).toBe(true);

    // MOD-026: Customer portal token accesses own order, denied for other orders
    const portalTokRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/ecommerce/portal/token',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        websiteId: siteId,
        customerEmail: 'alice@example.com',
        orderNumber: order.orderNumber,
      },
    });
    const { portalToken } = portalTokRes.json<{ portalToken: string }>();

    const portalOrderRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/ecommerce/portal/orders/${order.id}`,
      headers: { 'x-portal-token': portalToken },
    });
    expect(portalOrderRes.statusCode).toBe(200);
    expect(portalOrderRes.json<{ order: { status: string }; shipments: Array<{ trackingNumber: string }> }>()).toMatchObject({
      order: { status: 'paid' },
      shipments: [{ trackingNumber: 'TRK-1001' }],
    });

    const portalOtherOrder = await fastify.inject({
      method: 'GET',
      url: `/api/v1/ecommerce/portal/orders/${generateUuidV7()}`,
      headers: { 'x-portal-token': portalToken },
    });
    expect(portalOtherOrder.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(portalOtherOrder.json()).code).toBe('PORTAL_SCOPE_DENIED');
  });

  it('reconciles uncertain payment state via provider polling (SEC-05)', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { sid, csrf } = await loginAndSwitchTenant('chk-rec-1', 'chk-rec-owner', 'acme-rec');
    const orderId = generateUuidV7();

    const piRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        ecommerceOrderId: orderId,
        provider: 'razorpay',
        amount: '500.000000',
        currencyCode: 'INR',
        idempotencyKey: 'pi-reconcile-001',
      },
    });
    const intent = piRes.json<{ id: string; externalIntentId: string; status: string }>();
    expect(intent.status).toBe('created');

    // Simulate missed webhook: provider already captured it
    gateway.setProviderIntentStatus('razorpay', intent.externalIntentId, 'captured');

    const recRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/payments/intents/${intent.id}/reconcile`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });
    expect(recRes.statusCode).toBe(200);
    expect(recRes.json<{ status: string }>().status).toBe('captured');
  });
});
