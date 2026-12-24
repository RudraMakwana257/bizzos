import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const positiveDecimal = z
  .string()
  .regex(/^(?!0+(\.0+)?$)\d+(\.\d{1,6})?$/, 'Must be a positive decimal string');
const nonNegativeDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string');

export const carrierShipmentStatusSchema = z.enum([
  'label_created',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'exception',
  'returned',
]);
export type CarrierShipmentStatus = z.infer<typeof carrierShipmentStatusSchema>;

export const createCarrierShipmentRequestSchema = z.strictObject({
  fulfillmentId: uuidV7,
  carrierCode: z.string().trim().min(1).max(60),
  serviceLevel: z.string().trim().min(1).max(60),
  trackingNumber: z.string().trim().min(1).max(120),
  weightKg: positiveDecimal.optional(),
  shippingCost: nonNegativeDecimal.optional(),
  currencyCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, 'Must be a 3-letter ISO currency code')
    .optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreateCarrierShipmentRequest = z.infer<typeof createCarrierShipmentRequestSchema>;

export const recordCarrierTrackingEventRequestSchema = z.strictObject({
  externalEventId: z.string().trim().min(4).max(128),
  carrierStatus: carrierShipmentStatusSchema,
  location: z.string().trim().max(160).optional(),
  occurredAt: z.string().datetime(),
  payload: z.record(z.string(), z.unknown()).default({}),
});
export type RecordCarrierTrackingEventRequest = z.infer<
  typeof recordCarrierTrackingEventRequestSchema
>;
