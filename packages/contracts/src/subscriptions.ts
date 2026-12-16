import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';
import { moduleIdSchema } from './onboarding.js';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');

/** Platform (6-month trial) and Website (3-month trial) clocks are strictly independent. */
export const productKindSchema = z.enum(['platform', 'website']);
export type ProductKind = z.infer<typeof productKindSchema>;

export const subscriptionStateSchema = z.enum([
  'NOT_STARTED',
  'TRIALING',
  'ACTIVE_PAID',
  'PAST_DUE',
  'GRACE',
  'RESTRICTED',
  'EXPIRED',
  'REACTIVATED',
]);
export type SubscriptionState = z.infer<typeof subscriptionStateSchema>;

export const trialRecordSchema = z.strictObject({
  id: uuidV7,
  tenantId: uuidV7,
  productKind: productKindSchema,
  status: subscriptionStateSchema,
  billingTimezone: z.string().trim().min(1).max(64),
  activatedAt: z.string().datetime().nullable(),
  trialStartsAt: z.string().datetime().nullable(),
  trialEndsAt: z.string().datetime().nullable(),
  extensionReason: z.string().trim().max(240).nullable(),
});
export type TrialRecord = z.infer<typeof trialRecordSchema>;

export const entitlementQuotasSchema = z.strictObject({
  storageBytes: z.number().int().min(0),
  maxUsers: z.number().int().min(1),
  maxSites: z.number().int().min(0),
  aiTokensMonthly: z.number().int().min(0),
  exportsMonthly: z.number().int().min(0),
  hardLimit: z.boolean(),
});
export type EntitlementQuotas = z.infer<typeof entitlementQuotasSchema>;

export const entitlementSnapshotSchema = z.strictObject({
  id: uuidV7,
  tenantId: uuidV7,
  productKind: productKindSchema,
  entitlementVersion: z.number().int().min(1),
  enabledModules: z.array(moduleIdSchema),
  quotas: entitlementQuotasSchema,
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().nullable(),
});
export type EntitlementSnapshot = z.infer<typeof entitlementSnapshotSchema>;

export const subscriptionRecordSchema = z.strictObject({
  id: uuidV7,
  tenantId: uuidV7,
  productKind: productKindSchema,
  planCode: z.string().trim().min(1).max(64),
  planVersion: z.number().int().min(1),
  status: subscriptionStateSchema,
  cancelAtPeriodEnd: z.boolean(),
  billingTimezone: z.string().trim().min(1).max(64),
  currentPeriodStart: z.string().datetime(),
  currentPeriodEnd: z.string().datetime(),
  entitlementVersion: z.number().int().min(1),
});
export type SubscriptionRecord = z.infer<typeof subscriptionRecordSchema>;

export const usageRecordInputSchema = z.strictObject({
  tenantId: uuidV7,
  productKind: productKindSchema,
  metricKey: z.enum([
    'storage_bytes',
    'active_users',
    'published_sites',
    'ai_tokens',
    'exports',
    'api_requests',
  ]),
  idempotencyKey: z.string().trim().min(8).max(128),
  quantity: z.string().regex(/^\d+(\.\d{1,6})?$/, 'Quantity must be a non-negative decimal string'),
  recordedAt: z.string().datetime().optional(),
});
export type UsageRecordInput = z.infer<typeof usageRecordInputSchema>;

export const billingWebhookEventSchema = z.strictObject({
  provider: z.string().trim().min(1).max(64),
  externalEventId: z.string().trim().min(1).max(160),
  tenantId: uuidV7.nullable(),
  productKind: productKindSchema.nullable(),
  eventType: z.string().trim().min(1).max(120),
  signatureVerified: z.boolean(),
  processingStatus: z.enum(['received', 'processed', 'ignored', 'failed']),
  payload: z.record(z.unknown()),
});
export type BillingWebhookEvent = z.infer<typeof billingWebhookEventSchema>;
