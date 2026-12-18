import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const positiveDecimal = z
  .string()
  .regex(/^(?!0+(\.0+)?$)\d+(\.\d{1,6})?$/, 'Must be a positive decimal string');

export const fulfillmentStatusSchema = z.enum([
  'pending',
  'packed',
  'shipped',
  'in_transit',
  'delivered',
  'exception',
]);
export type FulfillmentStatus = z.infer<typeof fulfillmentStatusSchema>;

export const createFulfillmentRequestSchema = z.strictObject({
  ecommerceOrderId: uuidV7,
  warehouseUnitId: uuidV7,
  carrier: z.string().trim().min(1).max(80),
  trackingNumber: z.string().trim().min(1).max(120).optional(),
  items: z
    .array(
      z.strictObject({
        productId: uuidV7,
        variantId: uuidV7.nullable().optional(),
        quantity: positiveDecimal,
      }),
    )
    .min(1)
    .max(200),
});
export type CreateFulfillmentRequest = z.infer<typeof createFulfillmentRequestSchema>;

export const updateFulfillmentStatusRequestSchema = z.strictObject({
  status: fulfillmentStatusSchema,
  trackingNumber: z.string().trim().min(1).max(120).optional(),
  carrierNote: z.string().trim().max(240).optional(),
});
export type UpdateFulfillmentStatusRequest = z.infer<typeof updateFulfillmentStatusRequestSchema>;
