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

export const accountTypeSchema = z.enum(['asset', 'liability', 'equity', 'revenue', 'expense']);
export type AccountType = z.infer<typeof accountTypeSchema>;

export const createAccountRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(160),
  accountType: accountTypeSchema,
  currencyCode: isoCurrency,
});
export type CreateAccountRequest = z.infer<typeof createAccountRequestSchema>;

export const fiscalPeriodStatusSchema = z.enum(['open', 'closed', 'locked']);
export type FiscalPeriodStatus = z.infer<typeof fiscalPeriodStatusSchema>;

export const createFiscalPeriodRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  periodKey: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Period key must be YYYY-MM'),
  startsOn: z.string().date(),
  endsOn: z.string().date(),
});
export type CreateFiscalPeriodRequest = z.infer<typeof createFiscalPeriodRequestSchema>;

export const journalLineInputSchema = z.strictObject({
  accountId: uuidV7,
  debit: nonNegDecimal,
  credit: nonNegDecimal,
  currencyCode: isoCurrency,
  exchangeRate: positiveDecimal.default('1'),
  memo: z.string().trim().max(240).optional(),
});
export type JournalLineInput = z.infer<typeof journalLineInputSchema>;

export const createJournalEntryRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  fiscalPeriodId: uuidV7,
  entryDate: z.string().date(),
  sourceType: z.string().trim().min(1).max(64),
  sourceId: z.string().trim().min(1).max(128),
  postingKey: z.string().trim().min(1).max(128),
  memo: z.string().trim().max(300).optional(),
  lines: z.array(journalLineInputSchema).min(2).max(200),
});
export type CreateJournalEntryRequest = z.infer<typeof createJournalEntryRequestSchema>;
