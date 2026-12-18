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

export const addToCartRequestSchema = z.strictObject({
  websiteId: uuidV7,
  cartId: uuidV7.optional(),
  productId: uuidV7,
  variantId: uuidV7.nullable().optional(),
  quantity: positiveDecimal,
  currencyCode: isoCurrency,
});
export type AddToCartRequest = z.infer<typeof addToCartRequestSchema>;

export const shippingAddressSchema = z.strictObject({
  recipientName: z.string().trim().min(1).max(120),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(2).max(24),
  countryCode: z.string().trim().regex(/^[A-Z]{2}$/),
});
export type ShippingAddress = z.infer<typeof shippingAddressSchema>;

export const createEcommerceCheckoutRequestSchema = z.strictObject({
  websiteId: uuidV7,
  cartId: uuidV7,
  legalEntityId: uuidV7,
  warehouseUnitId: uuidV7,
  customerEmail: z.string().email(),
  shippingAddress: shippingAddressSchema,
  currencyCode: isoCurrency,
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreateEcommerceCheckoutRequest = z.infer<typeof createEcommerceCheckoutRequestSchema>;

export const customerPortalAuthRequestSchema = z.strictObject({
  websiteId: uuidV7,
  customerEmail: z.string().email(),
  orderNumber: z.string().trim().min(1).max(64),
});
export type CustomerPortalAuthRequest = z.infer<typeof customerPortalAuthRequestSchema>;
