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

export const salesOrderLineInputSchema = z.strictObject({
  productId: uuidV7,
  variantId: uuidV7.nullable().optional(),
  quantity: positiveDecimal,
  unitPrice: nonNegDecimal,
  taxRatePercent: nonNegDecimal.default('0'),
  discountAmount: nonNegDecimal.default('0'),
});
export type SalesOrderLineInput = z.infer<typeof salesOrderLineInputSchema>;

export const createSalesOrderRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  warehouseUnitId: uuidV7,
  customerPartyId: uuidV7.nullable().optional(),
  channel: z.enum(['pos', 'direct', 'b2b']).default('pos'),
  currencyCode: isoCurrency,
  lines: z.array(salesOrderLineInputSchema).min(1).max(200),
});
export type CreateSalesOrderRequest = z.infer<typeof createSalesOrderRequestSchema>;

export const finalizeSalesOrderRequestSchema = z.strictObject({
  expectedVersion: z.number().int().min(1),
  idempotencyKey: z.string().trim().min(8).max(128),
  paymentMethod: z.enum(['cash', 'manual_bank', 'credit']).default('cash'),
  paidAmount: nonNegDecimal.default('0'),
});
export type FinalizeSalesOrderRequest = z.infer<typeof finalizeSalesOrderRequestSchema>;

export const createSalesReturnRequestSchema = z.strictObject({
  salesOrderId: uuidV7,
  invoiceId: uuidV7.nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
  reason: z.string().trim().min(3).max(240),
  items: z
    .array(
      z.strictObject({
        orderItemId: uuidV7,
        quantity: positiveDecimal,
      }),
    )
    .min(1),
});
export type CreateSalesReturnRequest = z.infer<typeof createSalesReturnRequestSchema>;

export const recordManualPaymentRequestSchema = z.strictObject({
  invoiceId: uuidV7,
  amount: positiveDecimal,
  currencyCode: isoCurrency,
  method: z.enum(['cash', 'bank_transfer', 'cheque', 'upi_manual']),
  reference: z.string().trim().max(120).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type RecordManualPaymentRequest = z.infer<typeof recordManualPaymentRequestSchema>;
