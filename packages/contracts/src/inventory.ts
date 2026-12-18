import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const nonNegDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string with up to 6 decimals');
const signedDecimal = z
  .string()
  .regex(/^-?\d+(\.\d{1,6})?$/, 'Must be a valid decimal string with up to 6 decimals');

export const stockMovementTypeSchema = z.enum([
  'receipt',
  'sale',
  'return_in',
  'transfer_out',
  'transfer_in',
  'adjustment',
  'reservation_hold',
  'reservation_release',
]);
export type StockMovementType = z.infer<typeof stockMovementTypeSchema>;

export const recordStockMovementRequestSchema = z.strictObject({
  warehouseUnitId: uuidV7,
  productId: uuidV7,
  variantId: uuidV7.nullable().optional(),
  movementType: stockMovementTypeSchema,
  quantityDelta: signedDecimal,
  unitCost: nonNegDecimal,
  sourceType: z.string().trim().min(1).max(64),
  sourceId: z.string().trim().min(1).max(128),
  reason: z.string().trim().max(240).optional(),
  allowNegativeStock: z.boolean().default(false),
});
export type RecordStockMovementRequest = z.infer<typeof recordStockMovementRequestSchema>;

export const createStockReservationRequestSchema = z.strictObject({
  warehouseUnitId: uuidV7,
  productId: uuidV7,
  variantId: uuidV7.nullable().optional(),
  quantity: nonNegDecimal,
  sourceType: z.string().trim().min(1).max(64),
  sourceId: z.string().trim().min(1).max(128),
  expiresAt: z.string().datetime(),
});
export type CreateStockReservationRequest = z.infer<typeof createStockReservationRequestSchema>;
