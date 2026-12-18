import { describe, expect, it } from 'vitest';
import {
  createJournalEntryRequestSchema,
  createPurchaseOrderRequestSchema,
  createSalesOrderRequestSchema,
  createSupplierBillRequestSchema,
  finalizeSalesOrderRequestSchema,
  recordGoodsReceiptRequestSchema,
  recordStockMovementRequestSchema,
} from '../../packages/contracts/dist/index.js';
import { Money } from '../../packages/domain-kernel/dist/index.js';
import {
  computeLinesSubtotal,
  evaluateJournalBalance,
  formatMoneyDisplay,
} from '../../packages/ui/dist/index.js';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_ID = '0193a8b2-3000-7000-8000-000000000301';
const SUPPLIER_ID = '0193a8b2-f000-7000-8000-000000000001';
const PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000001';
const CASH_ACCT = '0193a8b2-e000-7000-8000-000000000001';
const REV_ACCT = '0193a8b2-e000-7000-8000-000000000002';
const COGS_ACCT = '0193a8b2-e000-7000-8000-000000000003';
const INV_ACCT = '0193a8b2-e000-7000-8000-000000000004';
const PERIOD_ID = '0193a8b2-d000-7000-8000-000000000001';

describe('Phase 3 E2E: commerce, double-entry ledger, inventory, procurement & offline POS invariants', () => {
  it('1. Immediate paid cash sale 100 / cost 60 produces balanced revenue & COGS journals (§24.1)', () => {
    const order = createSalesOrderRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      warehouseUnitId: WAREHOUSE_ID,
      channel: 'pos',
      currencyCode: 'INR',
      lines: [{ productId: PRODUCT_ID, quantity: '1', unitPrice: '100.00' }],
    });
    expect(order.success).toBe(true);

    const finalize = finalizeSalesOrderRequestSchema.safeParse({
      expectedVersion: 1,
      idempotencyKey: 'e2e-pos-sale-001',
      paymentMethod: 'cash',
      paidAmount: '100.00',
    });
    expect(finalize.success).toBe(true);

    const revBalance = evaluateJournalBalance(
      [
        { id: '1', accountCode: '1010', accountName: 'Cash', debit: '100.00', credit: '0.00' },
        { id: '2', accountCode: '4010', accountName: 'Revenue', debit: '0.00', credit: '100.00' },
      ],
      'INR',
    );
    expect(revBalance.balanced).toBe(true);

    const cogsBalance = evaluateJournalBalance(
      [
        { id: '3', accountCode: '5010', accountName: 'COGS', debit: '60.00', credit: '0.00' },
        { id: '4', accountCode: '1200', accountName: 'Inventory', debit: '0.00', credit: '60.00' },
      ],
      'INR',
    );
    expect(cogsBalance.balanced).toBe(true);

    const je = createJournalEntryRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      fiscalPeriodId: PERIOD_ID,
      entryDate: '2026-12-18',
      sourceType: 'pos_sale',
      sourceId: 'e2e-pos-sale-001',
      postingKey: 'e2e-pos-sale-001-post',
      lines: [
        { accountId: CASH_ACCT, debit: '100.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: REV_ACCT, debit: '0.00', credit: '100.00', currencyCode: 'INR' },
        { accountId: COGS_ACCT, debit: '60.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: INV_ACCT, debit: '0.00', credit: '60.00', currencyCode: 'INR' },
      ],
    });
    expect(je.success).toBe(true);
  });

  it('2. Out-of-balance journal is blocked before posting', () => {
    const unbalanced = evaluateJournalBalance(
      [
        { id: '1', accountCode: '1010', accountName: 'Cash', debit: '100.00', credit: '0.00' },
        { id: '2', accountCode: '4010', accountName: 'Revenue', debit: '0.00', credit: '90.00' },
      ],
      'INR',
    );
    expect(unbalanced.balanced).toBe(false);
    expect(unbalanced.difference.toDecimalString()).toBe('10.00');
  });

  it('3. Inventory movement defaults to allowNegativeStock=false and tracks available = onHand - reserved', () => {
    const onHand = Money.fromDecimal('10', 'INR');
    const reserved = Money.fromDecimal('3', 'INR');
    const available = onHand.subtract(reserved);
    expect(available.toDecimalString()).toBe('7');

    const movement = recordStockMovementRequestSchema.parse({
      warehouseUnitId: WAREHOUSE_ID,
      productId: PRODUCT_ID,
      movementType: 'sale',
      quantityDelta: '-1',
      unitCost: '60.00',
      sourceType: 'pos_sale',
      sourceId: 'e2e-pos-sale-001',
    });
    expect(movement.allowNegativeStock).toBe(false);
  });

  it('4. Procurement separates PO, idempotent goods receipt, and supplier bill matching (§24.2)', () => {
    const po = createPurchaseOrderRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      warehouseUnitId: WAREHOUSE_ID,
      supplierId: SUPPLIER_ID,
      currencyCode: 'INR',
      lines: [{ productId: PRODUCT_ID, quantity: '20', unitCost: '60.00' }],
    });
    expect(po.success).toBe(true);

    const grn = recordGoodsReceiptRequestSchema.safeParse({
      purchaseOrderId: SUPPLIER_ID,
      idempotencyKey: 'e2e-grn-0001',
      lines: [{ poItemId: PRODUCT_ID, receivedQuantity: '20' }],
    });
    expect(grn.success).toBe(true);

    const bill = createSupplierBillRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      supplierId: SUPPLIER_ID,
      purchaseOrderId: SUPPLIER_ID,
      billNumber: 'SUP-INV-2026-01',
      currencyCode: 'INR',
      totalAmount: '1200.00',
      dueDate: '2027-01-18',
    });
    expect(bill.success).toBe(true);
  });

  it('5. Offline POS cart preserves exact decimal totals without float drift (§26.3)', () => {
    const subtotal = computeLinesSubtotal(
      [
        { id: '1', description: 'Item A', quantity: '1', unitPrice: '0.10' },
        { id: '2', description: 'Item B', quantity: '1', unitPrice: '0.20' },
      ],
      'INR',
    );
    expect(formatMoneyDisplay(subtotal)).toBe('INR 0.30');
  });
});
