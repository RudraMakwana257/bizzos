import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const nonNegDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string with up to 6 decimals');
const isoCurrency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, 'Must be an uppercase ISO 4217 currency code');

export const createUnitRequestSchema = z.strictObject({
  code: z.string().trim().min(1).max(24),
  name: z.string().trim().min(1).max(80),
  precisionScale: z.number().int().min(0).max(6).default(2),
});
export type CreateUnitRequest = z.infer<typeof createUnitRequestSchema>;

export const createProductRequestSchema = z.strictObject({
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  productType: z.enum(['goods', 'service', 'bundle', 'digital']),
  baseUnitId: uuidV7,
  trackInventory: z.boolean().default(true),
  defaultPrice: nonNegDecimal,
  currencyCode: isoCurrency,
  taxCategoryCode: z.string().trim().min(1).max(32).nullable().optional(),
});
export type CreateProductRequest = z.infer<typeof createProductRequestSchema>;

export const createProductVariantRequestSchema = z.strictObject({
  productId: uuidV7,
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  attributes: z.record(z.string()).default({}),
  priceOverride: nonNegDecimal.nullable().optional(),
});
export type CreateProductVariantRequest = z.infer<typeof createProductVariantRequestSchema>;

export const createPriceListRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  currencyCode: isoCurrency,
  validFrom: z.string().datetime().nullable().optional(),
  validTo: z.string().datetime().nullable().optional(),
});
export type CreatePriceListRequest = z.infer<typeof createPriceListRequestSchema>;

export const upsertPriceListItemRequestSchema = z.strictObject({
  priceListId: uuidV7,
  productId: uuidV7,
  variantId: uuidV7.nullable().optional(),
  unitPrice: nonNegDecimal,
  minQty: nonNegDecimal.default('1'),
});
export type UpsertPriceListItemRequest = z.infer<typeof upsertPriceListItemRequestSchema>;
