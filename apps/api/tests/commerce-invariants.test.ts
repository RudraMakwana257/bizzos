import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { oidcPkceStartResponseSchema, problemDetailsSchema } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { AccountingService } from '../src/accounting/accounting.service.js';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { SalesService } from '../src/sales/sales.service.js';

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

describe('@bizzos/api Commerce, Inventory, Procurement & CRM Invariants (T-FND-004)', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let inventoryService: InventoryService;
  let salesService: SalesService;
  let accountingService: AccountingService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    inventoryService = app.get(InventoryService);
    salesService = app.get(SalesService);
    accountingService = app.get(AccountingService);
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

  it('T-FND-004: concurrent last-unit sale allows at most one and posts balanced stock + ledger', async () => {
    const { tenantId } = await loginAndSwitchTenant('com-1', 'cashier-1', 'acme-pos');
    const legalEntityId = generateUuidV7();
    const warehouseUnitId = generateUuidV7();
    const productId = generateUuidV7();

    // Seed 1 unit at cost 60.00
    await inventoryService.recordMovement(tenantId, {
      warehouseUnitId,
      productId,
      movementType: 'receipt',
      quantityDelta: '1.000000',
      unitCost: '60.00',
      sourceType: 'seed',
      sourceId: generateUuidV7(),
      allowNegativeStock: false,
    });

    // Configure ledger accounts & open period
    const cash = accountingService.createAccount(tenantId, {
      legalEntityId,
      code: '1000',
      name: 'Cash',
      accountType: 'asset',
      currencyCode: 'INR',
    });
    const rev = accountingService.createAccount(tenantId, {
      legalEntityId,
      code: '4000',
      name: 'Revenue',
      accountType: 'revenue',
      currencyCode: 'INR',
    });
    const cogs = accountingService.createAccount(tenantId, {
      legalEntityId,
      code: '5000',
      name: 'COGS',
      accountType: 'expense',
      currencyCode: 'INR',
    });
    const inv = accountingService.createAccount(tenantId, {
      legalEntityId,
      code: '1200',
      name: 'Inventory',
      accountType: 'asset',
      currencyCode: 'INR',
    });
    const period = accountingService.createFiscalPeriod(tenantId, {
      legalEntityId,
      periodKey: '2026-12',
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
    });

    const order1 = salesService.createOrder(tenantId, {
      legalEntityId,
      warehouseUnitId,
      channel: 'pos',
      currencyCode: 'INR',
      lines: [{ productId, quantity: '1', unitPrice: '100.00', taxRatePercent: '0', discountAmount: '0' }],
    });
    const order2 = salesService.createOrder(tenantId, {
      legalEntityId,
      warehouseUnitId,
      channel: 'pos',
      currencyCode: 'INR',
      lines: [{ productId, quantity: '1', unitPrice: '100.00', taxRatePercent: '0', discountAmount: '0' }],
    });

    const accountingCfg = {
      fiscalPeriodId: period.id,
      cashAccountId: cash.id,
      revenueAccountId: rev.id,
      cogsAccountId: cogs.id,
      inventoryAccountId: inv.id,
    };

    // Concurrent finalization by two cashiers for the last 1 unit
    const results = await Promise.allSettled([
      salesService.finalizeOrder(
        tenantId,
        order1.id,
        { expectedVersion: 1, idempotencyKey: 'fin-c1-001', paymentMethod: 'cash', paidAmount: '100.00' },
        accountingCfg,
      ),
      salesService.finalizeOrder(
        tenantId,
        order2.id,
        { expectedVersion: 1, idempotencyKey: 'fin-c2-001', paymentMethod: 'cash', paidAmount: '100.00' },
        accountingCfg,
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Stock on hand is 0, trial balance is balanced (100 revenue + 60 COGS = 160)
    expect(inventoryService.getStockItem(tenantId, warehouseUnitId, productId).onHand).toBe('0.000000');
    expect(accountingService.getTrialBalance(tenantId, legalEntityId)).toMatchObject({
      balanced: true,
      totalDebit: '160.000000',
      totalCredit: '160.000000',
    });
  });

  it('verifies procurement PO -> partial receipt -> 3-way match, duplicate bill rejection, sales return, manual payment, and CRM', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { sid, csrf } = await loginAndSwitchTenant('proc-1', 'proc-owner', 'acme-proc');
    const legalEntityId = generateUuidV7();
    const warehouseUnitId = generateUuidV7();
    const productId = generateUuidV7();

    // CRM Party, Lead, Ticket
    const partyRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/crm/parties',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { partyType: 'organization', name: 'Retail Customer Co', isCustomer: true },
    });
    expect(partyRes.statusCode).toBe(201);
    const partyId = partyRes.json<{ id: string }>().id;

    expect(
      (
        await fastify.inject({
          method: 'POST',
          url: '/api/v1/crm/tickets',
          headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
          payload: { partyId, subject: 'Delivery ETA', description: 'Tracking request' },
        })
      ).statusCode,
    ).toBe(201);

    // Supplier + PO (10 units @ 40.00)
    const supId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/procurement/suppliers',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: { name: 'Global Wholesale Ltd' },
      })
    ).json<{ id: string }>().id;

    const po = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/procurement/purchase-orders',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          warehouseUnitId,
          supplierId: supId,
          currencyCode: 'INR',
          lines: [{ productId, quantity: '10', unitCost: '40.00' }],
        },
      })
    ).json<{ id: string; items: Array<{ id: string }> }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/procurement/purchase-orders/${po.id}/approve`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });

    // Partial goods receipt: 6 of 10 units
    const grRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/procurement/goods-receipts',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        purchaseOrderId: po.id,
        idempotencyKey: 'gr-partial-001',
        lines: [{ poItemId: po.items[0]?.id, receivedQuantity: '6' }],
      },
    });
    expect(grRes.statusCode).toBe(201);
    const grId = grRes.json<{ id: string }>().id;

    // 3-way match rejects billing full 400.00 when only 240.00 (6 * 40) received
    const overBill = await fastify.inject({
      method: 'POST',
      url: '/api/v1/procurement/bills',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        legalEntityId,
        supplierId: supId,
        purchaseOrderId: po.id,
        goodsReceiptId: grId,
        billNumber: 'SUP-INV-100',
        currencyCode: 'INR',
        totalAmount: '400.00',
        dueDate: '2027-01-15',
      },
    });
    expect(overBill.statusCode).toBe(422);
    expect(problemDetailsSchema.parse(overBill.json()).code).toBe('THREE_WAY_MATCH_FAILED');

    // Valid bill for received 240.00 succeeds; duplicate bill number is rejected with 409
    const validBill = await fastify.inject({
      method: 'POST',
      url: '/api/v1/procurement/bills',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        legalEntityId,
        supplierId: supId,
        purchaseOrderId: po.id,
        goodsReceiptId: grId,
        billNumber: 'SUP-INV-100',
        currencyCode: 'INR',
        totalAmount: '240.00',
        dueDate: '2027-01-15',
      },
    });
    expect(validBill.statusCode).toBe(201);

    const dupBill = await fastify.inject({
      method: 'POST',
      url: '/api/v1/procurement/bills',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        legalEntityId,
        supplierId: supId,
        billNumber: 'SUP-INV-100',
        currencyCode: 'INR',
        totalAmount: '240.00',
        dueDate: '2027-01-15',
      },
    });
    expect(dupBill.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(dupBill.json()).code).toBe('DUPLICATE_SUPPLIER_BILL');

    // Sales order (2 units @ 100), finalize on credit, manual payment, then return 1 unit
    const so = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/sales/orders',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          warehouseUnitId,
          customerPartyId: partyId,
          currencyCode: 'INR',
          lines: [{ productId, quantity: '2', unitPrice: '100.00' }],
        },
      })
    ).json<{ id: string; items: Array<{ id: string }> }>();

    const finRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/sales/orders/${so.id}/finalize`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { expectedVersion: 1, idempotencyKey: 'fin-so-1', paymentMethod: 'credit', paidAmount: '0' },
    });
    expect(finRes.statusCode).toBe(200);
    const invoiceId = finRes.json<{ invoice: { id: string } }>().invoice.id;

    // Manual payment reconciles invoice
    const payRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/sales/payments',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        invoiceId,
        amount: '200.00',
        currencyCode: 'INR',
        method: 'bank_transfer',
        idempotencyKey: 'pay-so-1',
      },
    });
    expect(payRes.statusCode).toBe(201);

    // Return 1 unit -> stock goes from 4 (6 - 2) back to 5
    const retRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/sales/returns',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        salesOrderId: so.id,
        invoiceId,
        idempotencyKey: 'ret-so-1',
        reason: 'Damaged packaging',
        items: [{ orderItemId: so.items[0]?.id, quantity: '1' }],
      },
    });
    expect(retRes.statusCode).toBe(201);

    const stockRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/inventory/items?warehouseUnitId=${warehouseUnitId}&productId=${productId}`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(stockRes.json<{ onHand: string }>().onHand).toBe('5.000000');
  });
});
