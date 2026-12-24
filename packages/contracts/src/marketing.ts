import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const nonNegativeDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string');

export const campaignChannelSchema = z.enum(['email', 'sms', 'whatsapp', 'social', 'web']);
export type CampaignChannel = z.infer<typeof campaignChannelSchema>;

export const campaignStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'approved',
  'scheduled',
  'sending',
  'completed',
  'paused',
]);
export type CampaignStatus = z.infer<typeof campaignStatusSchema>;

export const createMarketingCampaignRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  name: z.string().trim().min(1).max(160),
  channel: campaignChannelSchema,
  budgetAmount: nonNegativeDecimal,
  currencyCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, 'Must be a 3-letter ISO currency code'),
  sendCap: z.number().int().min(1).max(1_000_000),
  segmentFilter: z.record(z.string(), z.unknown()).default({}),
  scheduledAt: z.string().datetime().nullable().optional(),
});
export type CreateMarketingCampaignRequest = z.infer<typeof createMarketingCampaignRequestSchema>;

export const consentChannelSchema = z.enum(['email', 'sms', 'whatsapp', 'phone']);
export type ConsentChannel = z.infer<typeof consentChannelSchema>;

export const consentStatusSchema = z.enum(['opted_in', 'opted_out', 'suppressed']);
export type ConsentStatus = z.infer<typeof consentStatusSchema>;

export const recordConsentRequestSchema = z.strictObject({
  partyId: uuidV7,
  channel: consentChannelSchema,
  status: consentStatusSchema,
  source: z.string().trim().min(1).max(120),
  lawfulBasis: z.string().trim().min(1).max(120),
});
export type RecordConsentRequest = z.infer<typeof recordConsentRequestSchema>;
