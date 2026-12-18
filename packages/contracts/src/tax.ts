import { z } from 'zod';

const nonNegDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string with up to 6 decimals');

export const taxTypeSchema = z.enum(['gst', 'vat', 'sales_tax', 'tds', 'withholding']);
export type TaxType = z.infer<typeof taxTypeSchema>;

export const createTaxRuleRequestSchema = z.strictObject({
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(120),
  jurisdiction: z
    .string()
    .trim()
    .regex(/^[A-Z]{2}(-[A-Z0-9]{1,6})?$/, 'Must be ISO country or subdivision code'),
  taxType: taxTypeSchema,
  ratePercent: nonNegDecimal,
  validFrom: z.string().date(),
  validTo: z.string().date().nullable().optional(),
});
export type CreateTaxRuleRequest = z.infer<typeof createTaxRuleRequestSchema>;
