import { generateUuidV7 } from '@bizzos/domain-kernel';
import { describe, expect, it } from 'vitest';
import {
  addToCartRequestSchema,
  createEcommerceCheckoutRequestSchema,
  createFulfillmentRequestSchema,
  createPaymentIntentRequestSchema,
  createWebsiteRequestSchema,
  customerPortalAuthRequestSchema,
  paymentWebhookReceiptSchema,
  publishWebsiteRequestSchema,
  saveWebsitePageRequestSchema,
  updateFulfillmentStatusRequestSchema,
  verifyWebsiteDomainRequestSchema,
} from '../src/index.js';

describe('@bizzos/contracts Phase 4 schemas', () => {
  it('validates website engine, domain, page revisions, and publication schemas strictly', () => {
    const id = generateUuidV7();

    expect(
      createWebsiteRequestSchema.parse({ name: 'Acme Store', slug: 'acme-store' }).slug,
    ).toBe('acme-store');

    expect(
      verifyWebsiteDomainRequestSchema.parse({
        websiteId: id,
        hostname: 'Shop.Acme.Example.COM',
      }).hostname,
    ).toBe('shop.acme.example.com');

    expect(
      saveWebsitePageRequestSchema.parse({
        websiteId: id,
        slug: '/home',
        title: 'Home',
        componentTree: [{ blockId: 'hero-1', type: 'layout', props: { variant: 'editorial' } }],
      }).locale,
    ).toBe('en');

    expect(publishWebsiteRequestSchema.parse({ websiteId: id }).websiteId).toBe(id);

    expect(
      saveWebsitePageRequestSchema.safeParse({
        websiteId: id,
        slug: '/home',
        title: 'Home',
        componentTree: [],
        unknownField: true,
      }).success,
    ).toBe(false);
  });

  it('validates ecommerce checkout, payment intents, webhooks, fulfillment, and portal schemas', () => {
    const id = generateUuidV7();

    expect(
      addToCartRequestSchema.parse({
        websiteId: id,
        productId: id,
        quantity: '2',
        currencyCode: 'INR',
      }).quantity,
    ).toBe('2');

    expect(
      createEcommerceCheckoutRequestSchema.parse({
        websiteId: id,
        cartId: id,
        legalEntityId: id,
        warehouseUnitId: id,
        customerEmail: 'buyer@example.com',
        shippingAddress: {
          recipientName: 'Buyer',
          line1: '123 Market St',
          city: 'Mumbai',
          postalCode: '400001',
          countryCode: 'IN',
        },
        currencyCode: 'INR',
        idempotencyKey: 'chk-order-001',
      }).currencyCode,
    ).toBe('INR');

    expect(
      createPaymentIntentRequestSchema.parse({
        ecommerceOrderId: id,
        provider: 'stripe',
        amount: '250.00',
        currencyCode: 'INR',
        idempotencyKey: 'pi-order-001',
      }).provider,
    ).toBe('stripe');

    expect(
      paymentWebhookReceiptSchema.parse({
        provider: 'stripe',
        externalEventId: 'evt_web_1',
        externalIntentId: 'pi_123',
        eventType: 'payment_intent.captured',
        amount: '250.00',
        currencyCode: 'INR',
        payload: { ok: true },
      }).eventType,
    ).toBe('payment_intent.captured');

    expect(
      createFulfillmentRequestSchema.parse({
        ecommerceOrderId: id,
        warehouseUnitId: id,
        carrier: 'BlueDart',
        items: [{ productId: id, quantity: '2' }],
      }).carrier,
    ).toBe('BlueDart');

    expect(
      updateFulfillmentStatusRequestSchema.parse({
        status: 'in_transit',
        trackingNumber: 'BD-999',
      }).status,
    ).toBe('in_transit');

    expect(
      customerPortalAuthRequestSchema.parse({
        websiteId: id,
        customerEmail: 'buyer@example.com',
        orderNumber: 'WEB-000001',
      }).orderNumber,
    ).toBe('WEB-000001');
  });
});
