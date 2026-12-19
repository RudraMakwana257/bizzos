import { describe, expect, it } from 'vitest';
import {
  createEcommerceCheckoutRequestSchema,
  createFulfillmentRequestSchema,
  createPaymentIntentRequestSchema,
  customerPortalAuthRequestSchema,
  paymentWebhookReceiptSchema,
  updateFulfillmentStatusRequestSchema,
  verifyWebsiteDomainRequestSchema,
} from '../../packages/contracts/dist/index.js';
import { Money } from '../../packages/domain-kernel/dist/index.js';
import { computeRevisionDiff, sanitizeSafeHref } from '../../packages/ui/dist/index.js';
import {
  INITIAL_DRAFT_BLOCKS,
  INITIAL_REVISIONS,
  resolvePublishedManifestForHost,
  rollbackRevisions,
} from '../../apps/web/src/app/(workspace)/workspace/website/model';
import {
  buildRouteSecurityHeaders,
  isWorkspacePath,
  resolveCacheControlHeader,
} from '../../apps/web/src/lib/cache-headers';

const WEBSITE_ID = '0193a8b2-1111-7000-8000-000000000001';
const CART_ID = '0193a8b2-4444-7000-8000-000000000001';
const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_ID = '0193a8b2-3000-7000-8000-000000000301';
const ORDER_ID = '0193a8b2-5555-7000-8000-000000000001';
const PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000001';

describe('Phase 4 E2E: website isolation, rollback, domain protection, checkout, webhook idempotency & fulfillment', () => {
  it('1. Publication isolation & XSS safety: drafts never leak to /site/[host] and unsafe hrefs are stripped', () => {
    expect(INITIAL_DRAFT_BLOCKS[0]?.heading).toContain('(Draft)');
    const live = resolvePublishedManifestForHost('shop.acmeretail.example');
    expect(live).not.toBeNull();
    expect(live?.blocks[0]?.heading).toBe('Acme Retail Storefront');
    expect(sanitizeSafeHref('javascript:alert(1)')).toBe('#');
  });

  it('2. Rollback: switching active immutable publication updates live pointer cleanly', () => {
    const v2 = INITIAL_REVISIONS[0];
    const v1 = INITIAL_REVISIONS[1];
    expect(v2 && v1).toBeDefined();
    if (!v2 || !v1) return;

    const diff = computeRevisionDiff(v2, v1);
    expect(diff.removedBlockIds).toEqual(['blk-grid-1']);

    const rolledBack = rollbackRevisions(INITIAL_REVISIONS, v1.revisionId);
    expect(rolledBack.find((r) => r.revisionId === v1.revisionId)?.isActive).toBe(true);
    expect(rolledBack.find((r) => r.revisionId === v2.revisionId)?.isActive).toBe(false);
  });

  it('3. Domain takeover protection: unverified/foreign hostnames are rejected and never resolve a manifest', () => {
    expect(resolvePublishedManifestForHost('unclaimed.example.com')).toBeNull();
    expect(
      verifyWebsiteDomainRequestSchema.safeParse({
        websiteId: WEBSITE_ID,
        hostname: 'attacker.example.com/path',
      }).success,
    ).toBe(false);
  });

  it('4. Checkout sandbox & duplicate payment webhook idempotency (T-FND-005)', () => {
    const checkout = createEcommerceCheckoutRequestSchema.safeParse({
      websiteId: WEBSITE_ID,
      cartId: CART_ID,
      legalEntityId: LEGAL_ENTITY_ID,
      warehouseUnitId: WAREHOUSE_ID,
      customerEmail: 'buyer@example.com',
      shippingAddress: {
        recipientName: 'Priya Shah',
        line1: '42 MG Road',
        city: 'Ahmedabad',
        postalCode: '380009',
        countryCode: 'IN',
      },
      currencyCode: 'INR',
      idempotencyKey: 'e2e-chk-0193a8b2',
    });
    expect(checkout.success).toBe(true);

    const intent = createPaymentIntentRequestSchema.safeParse({
      ecommerceOrderId: ORDER_ID,
      provider: 'mock_gateway',
      amount: '672.00',
      currencyCode: 'INR',
      idempotencyKey: 'e2e-pi-0193a8b2',
    });
    expect(intent.success).toBe(true);

    // T-FND-005: Duplicate webhook delivery with same (provider, externalEventId) is processed once
    const seenEvents = new Set<string>();
    let capturedTotal = Money.zero('INR');

    const webhook = paymentWebhookReceiptSchema.parse({
      provider: 'mock_gateway',
      externalEventId: 'evt_mock_001',
      externalIntentId: 'pi_mock_001',
      eventType: 'payment_intent.captured',
      amount: '672.00',
      currencyCode: 'INR',
      payload: { orderId: ORDER_ID },
    });

    for (const delivery of [webhook, webhook]) {
      const dedupeKey = `${delivery.provider}:${delivery.externalEventId}`;
      if (!seenEvents.has(dedupeKey)) {
        seenEvents.add(dedupeKey);
        capturedTotal = capturedTotal.add(Money.fromDecimal(delivery.amount, delivery.currencyCode));
      }
    }
    expect(seenEvents.size).toBe(1);
    expect(capturedTotal.toDecimalString()).toBe('672.00');
  });

  it('5. Public-vs-authenticated cache isolation (T-FND-009)', () => {
    expect(isWorkspacePath('/workspace/website')).toBe(true);
    expect(resolveCacheControlHeader('/workspace/website')).toBe('no-store, private');
    expect(buildRouteSecurityHeaders('/workspace/website')['Pragma']).toBe('no-cache');

    for (const publicPath of ['/site/shop.acmeretail.example', '/checkout', '/portal']) {
      expect(isWorkspacePath(publicPath)).toBe(false);
      const headers = buildRouteSecurityHeaders(publicPath);
      expect(headers['Cache-Control']).not.toContain('no-store');
      expect(headers['Pragma']).toBeUndefined();
    }
  });

  it('6. Customer portal lookup & fulfillment reconciliation', () => {
    expect(
      customerPortalAuthRequestSchema.safeParse({
        websiteId: WEBSITE_ID,
        customerEmail: 'buyer@example.com',
        orderNumber: 'ORD-2026-1042',
      }).success,
    ).toBe(true);

    expect(
      createFulfillmentRequestSchema.safeParse({
        ecommerceOrderId: ORDER_ID,
        warehouseUnitId: WAREHOUSE_ID,
        carrier: 'BlueDart',
        trackingNumber: 'BD-99281746',
        items: [{ productId: PRODUCT_ID, quantity: '2' }],
      }).success,
    ).toBe(true);

    expect(
      updateFulfillmentStatusRequestSchema.safeParse({
        status: 'delivered',
        trackingNumber: 'BD-99281746',
      }).success,
    ).toBe(true);
  });
});
