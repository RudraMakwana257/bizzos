import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const positiveDecimal = z
  .string()
  .regex(/^(?!0+(\.0+)?$)\d+(\.\d{1,6})?$/, 'Must be a positive decimal string');
const isoCurrency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, 'Must be an uppercase ISO 4217 currency code');

export const paymentIntentStatusSchema = z.enum([
  'created',
  'authorized',
  'captured',
  'failed',
  'refunded',
]);
export type PaymentIntentStatus = z.infer<typeof paymentIntentStatusSchema>;

export const createPaymentIntentRequestSchema = z.strictObject({
  ecommerceOrderId: uuidV7,
  provider: z.enum(['stripe', 'razorpay', 'mock_gateway']),
  amount: positiveDecimal,
  currencyCode: isoCurrency,
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreatePaymentIntentRequest = z.infer<typeof createPaymentIntentRequestSchema>;

export const paymentWebhookReceiptSchema = z.strictObject({
  provider: z.enum(['stripe', 'razorpay', 'mock_gateway']),
  externalEventId: z.string().trim().min(1).max(160),
  externalIntentId: z.string().trim().min(1).max(160),
  eventType: z.enum([
    'payment_intent.authorized',
    'payment_intent.captured',
    'payment_intent.failed',
    'payment_intent.refunded',
  ]),
  amount: positiveDecimal,
  currencyCode: isoCurrency,
  payload: z.record(z.unknown()),
});
export type PaymentWebhookReceipt = z.infer<typeof paymentWebhookReceiptSchema>;
