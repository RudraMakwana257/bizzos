import { generateUuidV7 } from '@bizzos/domain-kernel';
import { describe, expect, it } from 'vitest';
import {
  createAccountRequestSchema,
  createCrmPartyRequestSchema,
  createCrmTicketRequestSchema,
  createFiscalPeriodRequestSchema,
  createJournalEntryRequestSchema,
  createProductRequestSchema,
  createPurchaseOrderRequestSchema,
  createSalesOrderRequestSchema,
  createSupplierRequestSchema,
  createTaxRuleRequestSchema,
  createUnitRequestSchema,
  finalizeSalesOrderRequestSchema,
  recordManualPaymentRequestSchema,
  recordStockMovementRequestSchema,
} from '../src/index.js';

describe('@bizzos/contracts Phase 3 schemas', () => {
  it('validates catalog, tax, accounting, and inventory schemas strictly', () => {
    const id = generateUuidV7();

    expect(createUnitRequestSchema.parse({ code: 'PCS', name: 'Pieces' }).precisionScale).toBe(2);
    expect(
      createProductRequestSchema.parse({
        sku: 'SKU-001',
        name: 'Widget A',
        productType: 'goods',
        baseUnitId: id,
        defaultPrice: '199.50',
        currencyCode: 'INR',
      }).defaultPrice,
    ).toBe('199.50');

    expect(
      createTaxRuleRequestSchema.parse({
        code: 'GST18',
        name: 'GST 18%',
        jurisdiction: 'IN',
        taxType: 'gst',
        ratePercent: '18.00',
        validFrom: '2026-04-01',
      }).taxType,
    ).toBe('gst');

    expect(
      createAccountRequestSchema.parse({
        legalEntityId: id,
        code: '1000',
        name: 'Cash',
        accountType: 'asset',
        currencyCode: 'INR',
      }).accountType,
    ).toBe('asset');

    expect(
      createFiscalPeriodRequestSchema.parse({
        legalEntityId: id,
        periodKey: '2026-12',
        startsOn: '2026-12-01',
        endsOn: '2026-12-31',
      }).periodKey,
    ).toBe('2026-12');

    expect(
      createJournalEntryRequestSchema.parse({
        legalEntityId: id,
        fiscalPeriodId: id,
        entryDate: '2026-12-18',
        sourceType: 'sales_order',
        sourceId: id,
        postingKey: 'sale-1',
        lines: [
          { accountId: id, debit: '100.00', credit: '0', currencyCode: 'INR' },
          { accountId: id, debit: '0', credit: '100.00', currencyCode: 'INR' },
        ],
      }).lines,
    ).toHaveLength(2);

    expect(
      recordStockMovementRequestSchema.parse({
        warehouseUnitId: id,
        productId: id,
        movementType: 'receipt',
        quantityDelta: '10.000000',
        unitCost: '60.00',
        sourceType: 'goods_receipt',
        sourceId: id,
      }).quantityDelta,
    ).toBe('10.000000');
  });

  it('validates sales-pos, procurement, and crm schemas and rejects unknown fields', () => {
    const id = generateUuidV7();

    expect(
      createSalesOrderRequestSchema.parse({
        legalEntityId: id,
        warehouseUnitId: id,
        currencyCode: 'INR',
        lines: [{ productId: id, quantity: '2', unitPrice: '50.00' }],
      }).channel,
    ).toBe('pos');

    expect(
      finalizeSalesOrderRequestSchema.parse({
        expectedVersion: 1,
        idempotencyKey: 'finalize-order-001',
        paidAmount: '100.00',
      }).paymentMethod,
    ).toBe('cash');

    expect(
      recordManualPaymentRequestSchema.parse({
        invoiceId: id,
        amount: '100.00',
        currencyCode: 'INR',
        method: 'upi_manual',
        idempotencyKey: 'pay-inv-001',
      }).method,
    ).toBe('upi_manual');

    expect(createSupplierRequestSchema.parse({ name: 'Acme Supply' }).paymentTermsDays).toBe(30);
    expect(
      createPurchaseOrderRequestSchema.parse({
        legalEntityId: id,
        warehouseUnitId: id,
        supplierId: id,
        currencyCode: 'INR',
        lines: [{ productId: id, quantity: '5', unitCost: '40.00' }],
      }).lines,
    ).toHaveLength(1);

    expect(
      createCrmPartyRequestSchema.parse({
        partyType: 'person',
        name: 'Jane Doe',
      }).isCustomer,
    ).toBe(true);

    expect(
      createCrmTicketRequestSchema.safeParse({
        partyId: id,
        subject: 'Help',
        description: 'Need invoice copy',
        extraField: true,
      }).success,
    ).toBe(false);
  });
});
