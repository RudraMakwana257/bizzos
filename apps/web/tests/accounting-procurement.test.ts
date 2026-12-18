import { describe, expect, it } from 'vitest';
import {
  createAccountRequestSchema,
  createFiscalPeriodRequestSchema,
  createJournalEntryRequestSchema,
  createPurchaseOrderRequestSchema,
  createSupplierBillRequestSchema,
  createSupplierRequestSchema,
  recordGoodsReceiptRequestSchema,
} from '@bizzos/contracts';
import { evaluateJournalBalance } from '@bizzos/ui';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_ID = '0193a8b2-3000-7000-8000-000000000302';
const SUPPLIER_ID = '0193a8b2-f000-7000-8000-000000000001';
const PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000001';
const ACCOUNT_1 = '0193a8b2-e000-7000-8000-000000000001';
const ACCOUNT_2 = '0193a8b2-e000-7000-8000-000000000002';
const PERIOD_ID = '0193a8b2-d000-7000-8000-000000000001';

describe('P3T-T06 Accounting contracts & double-entry balance', () => {
  it('validates account, fiscal period, and balanced journal entry schemas', () => {
    expect(
      createAccountRequestSchema.safeParse({
        legalEntityId: LEGAL_ENTITY_ID,
        code: '1010',
        name: 'Cash on Hand',
        accountType: 'asset',
        currencyCode: 'INR',
      }).success,
    ).toBe(true);

    expect(
      createFiscalPeriodRequestSchema.safeParse({
        legalEntityId: LEGAL_ENTITY_ID,
        periodKey: '2026-12',
        startsOn: '2026-12-01',
        endsOn: '2026-12-31',
      }).success,
    ).toBe(true);

    expect(
      createJournalEntryRequestSchema.safeParse({
        legalEntityId: LEGAL_ENTITY_ID,
        fiscalPeriodId: PERIOD_ID,
        entryDate: '2026-12-18',
        sourceType: 'pos_sale',
        sourceId: 'sale-001',
        postingKey: 'sale-001-rev',
        lines: [
          { accountId: ACCOUNT_1, debit: '100.00', credit: '0.00', currencyCode: 'INR' },
          { accountId: ACCOUNT_2, debit: '0.00', credit: '100.00', currencyCode: 'INR' },
        ],
      }).success,
    ).toBe(true);

    const balanced = evaluateJournalBalance(
      [
        { id: '1', accountCode: '1010', accountName: 'Cash', debit: '100.00', credit: '0.00' },
        { id: '2', accountCode: '4010', accountName: 'Revenue', debit: '0.00', credit: '100.00' },
      ],
      'INR',
    );
    expect(balanced.balanced).toBe(true);
  });
});

describe('P3T-T06 Procurement contracts & bill matching', () => {
  it('validates supplier, PO, goods receipt, and supplier bill payloads', () => {
    expect(
      createSupplierRequestSchema.safeParse({
        name: 'Assam Tea Estates Ltd',
        paymentTermsDays: 30,
      }).success,
    ).toBe(true);

    expect(
      createPurchaseOrderRequestSchema.safeParse({
        legalEntityId: LEGAL_ENTITY_ID,
        warehouseUnitId: WAREHOUSE_ID,
        supplierId: SUPPLIER_ID,
        currencyCode: 'INR',
        lines: [{ productId: PRODUCT_ID, quantity: '50', unitCost: '150.00' }],
      }).success,
    ).toBe(true);

    expect(
      recordGoodsReceiptRequestSchema.safeParse({
        purchaseOrderId: SUPPLIER_ID,
        idempotencyKey: 'grn-2026-0001',
        lines: [{ poItemId: PRODUCT_ID, receivedQuantity: '50' }],
      }).success,
    ).toBe(true);

    expect(
      createSupplierBillRequestSchema.safeParse({
        legalEntityId: LEGAL_ENTITY_ID,
        supplierId: SUPPLIER_ID,
        purchaseOrderId: SUPPLIER_ID,
        billNumber: 'INV-SUP-881',
        currencyCode: 'INR',
        totalAmount: '7500.00',
        dueDate: '2027-01-18',
      }).success,
    ).toBe(true);
  });
});
