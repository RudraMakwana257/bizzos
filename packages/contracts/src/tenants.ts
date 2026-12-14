import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

export const createTenantRequestSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .min(2)
    .max(63),
  legalCountryCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{2}$/, 'Must be an uppercase ISO 3166-1 alpha-2 country code'),
  defaultCurrency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, 'Must be an uppercase ISO 4217 currency code'),
  timezone: z.string().trim().min(1).max(64),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export type CreateTenantRequest = z.infer<typeof createTenantRequestSchema>;

export const tenantProvisioningResponseSchema = z.strictObject({
  tenantId: z.string().regex(UUID_V7_REGEX, 'tenantId must be a valid UUIDv7'),
  status: z.enum(['pending', 'provisioning', 'ready', 'failed']),
  slug: z.string().min(2).max(63),
  correlationId: z.string().min(1),
  createdAt: z.string().datetime(),
});

export type TenantProvisioningResponse = z.infer<typeof tenantProvisioningResponseSchema>;
