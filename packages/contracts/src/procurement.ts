import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const nonNegDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string with up to 6 decimals');
const positiveDecimal = z
  .string()
  .regex(/^(?!0+(\.0+)?$)\d+(\.\d{1,6})?$/, 'Must be a positive decimal string');
const isoCurrency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, 'Must be an uppercase ISO 4217 currency code');

export const createSupplierRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(160),
  taxId: z.string().trim().max(64).nullable().optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  paymentTermsDays: z.number().int().min(0).max(365).default(30),
});
export type CreateSupplierRequest = z.infer<typeof createSupplierRequestSchema>;

export const createPurchaseOrderRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  warehouseUnitId: uuidV7,
  supplierId: uuidV7,
  currencyCode: isoCurrency,
  lines: z
    .array(
      z.strictObject({
        productId: uuidV7,
        variantId: uuidV7.nullable().optional(),
        quantity: positiveDecimal,
        unitCost: nonNegDecimal,
      }),
    )
    .min(1)
    .max(200),
});
export type CreatePurchaseOrderRequest = z.infer<typeof createPurchaseOrderRequestSchema>;

export const recordGoodsReceiptRequestSchema = z.strictObject({
  purchaseOrderId: uuidV7,
  idempotencyKey: z.string().trim().min(8).max(128),
  lines: z
    .array(
      z.strictObject({
        poItemId: uuidV7,
        receivedQuantity: positiveDecimal,
      }),
    )
    .min(1),
});
export type RecordGoodsReceiptRequest = z.infer<typeof recordGoodsReceiptRequestSchema>;

export const createSupplierBillRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  supplierId: uuidV7,
  purchaseOrderId: uuidV7.nullable().optional(),
  goodsReceiptId: uuidV7.nullable().optional(),
  billNumber: z.string().trim().min(1).max(64),
  currencyCode: isoCurrency,
  totalAmount: positiveDecimal,
  dueDate: z.string().date(),
});
export type CreateSupplierBillRequest = z.infer<typeof createSupplierBillRequestSchema>;
