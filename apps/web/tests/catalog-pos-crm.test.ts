import { describe, expect, it } from 'vitest';
import {
  createCrmLeadRequestSchema,
  createCrmPartyRequestSchema,
  createCrmTicketRequestSchema,
  createPriceListRequestSchema,
  createProductRequestSchema,
  createSalesOrderRequestSchema,
  finalizeSalesOrderRequestSchema,
} from '@bizzos/contracts';
import { computeLinesSubtotal, formatMoneyDisplay } from '@bizzos/ui';

const UUID_1 = '0193a8b2-9000-7000-8000-000000000901';
const UUID_2 = '0193a8b2-2000-7000-8000-000000000201';
const UUID_3 = '0193a8b2-3000-7000-8000-000000000301';

describe('P3T-T05 Catalog contracts & pricing precision', () => {
  it('validates product and price list payloads with decimal strings', () => {
    expect(
      createProductRequestSchema.safeParse({
        sku: 'SKU-TEA-250',
        name: 'Assam Leaf Tea 250g',
        productType: 'goods',
        baseUnitId: UUID_1,
        trackInventory: true,
        defaultPrice: '240.00',
        currencyCode: 'INR',
      }).success,
    ).toBe(true);

    expect(
      createProductRequestSchema.safeParse({
        sku: 'SKU-BAD',
        name: 'Bad Price',
        productType: 'goods',
        baseUnitId: UUID_1,
        defaultPrice: '-10.00',
        currencyCode: 'INR',
      }).success,
    ).toBe(false);

    expect(
      createPriceListRequestSchema.safeParse({
        name: 'Wholesale Tier A',
        currencyCode: 'INR',
      }).success,
    ).toBe(true);
  });
});

describe('P3T-T05 POS register & exact decimal totals', () => {
  it('validates POS order creation, finalization, and exact Money subtotals', () => {
    const lines = [
      { id: 'l1', description: 'Tea', quantity: '2', unitPrice: '240.00' },
      { id: 'l2', description: 'Coffee', quantity: '1.5', unitPrice: '100.00' },
    ];
    const subtotal = computeLinesSubtotal(lines, 'INR');
    expect(formatMoneyDisplay(subtotal)).toBe('INR 630.000');

    expect(
      createSalesOrderRequestSchema.safeParse({
        legalEntityId: UUID_2,
        warehouseUnitId: UUID_3,
        channel: 'pos',
        currencyCode: 'INR',
        lines: lines.map((l) => ({
          productId: UUID_1,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
      }).success,
    ).toBe(true);

    expect(
      finalizeSalesOrderRequestSchema.safeParse({
        expectedVersion: 1,
        idempotencyKey: 'pos-checkout-0193a8b2',
        paymentMethod: 'cash',
        paidAmount: '630.00',
      }).success,
    ).toBe(true);
  });
});

describe('P3T-T05 CRM party, lead & ticket contracts', () => {
  it('validates CRM directory, lead pipeline, and support ticket forms', () => {
    expect(
      createCrmPartyRequestSchema.safeParse({
        partyType: 'organization',
        name: 'Mehta Grocers',
        email: 'buyer@mehtagrocers.example',
        isCustomer: true,
        isSupplier: false,
      }).success,
    ).toBe(true);

    expect(
      createCrmLeadRequestSchema.safeParse({
        title: 'Annual Bulk Tea Supply',
        estimatedValue: '48000.00',
        stage: 'qualified',
      }).success,
    ).toBe(true);

    expect(
      createCrmTicketRequestSchema.safeParse({
        partyId: UUID_1,
        subject: 'Invoice copy requested',
        priority: 'medium',
        description: 'Customer requested PDF copy of October invoice.',
      }).success,
    ).toBe(true);
  });
});
