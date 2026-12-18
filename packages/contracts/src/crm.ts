import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const nonNegDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string with up to 6 decimals');

export const createCrmPartyRequestSchema = z.strictObject({
  partyType: z.enum(['person', 'organization']),
  name: z.string().trim().min(1).max(160),
  email: z.string().email().nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  isCustomer: z.boolean().default(true),
  isSupplier: z.boolean().default(false),
  taxId: z.string().trim().max(64).nullable().optional(),
});
export type CreateCrmPartyRequest = z.infer<typeof createCrmPartyRequestSchema>;

export const createCrmLeadRequestSchema = z.strictObject({
  partyId: uuidV7.nullable().optional(),
  title: z.string().trim().min(1).max(160),
  source: z.string().trim().max(64).optional(),
  estimatedValue: nonNegDecimal.nullable().optional(),
  stage: z.enum(['new', 'qualified', 'proposal', 'won', 'lost']).default('new'),
});
export type CreateCrmLeadRequest = z.infer<typeof createCrmLeadRequestSchema>;

export const createCrmTicketRequestSchema = z.strictObject({
  partyId: uuidV7,
  subject: z.string().trim().min(1).max(200),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  description: z.string().trim().min(1).max(2000),
});
export type CreateCrmTicketRequest = z.infer<typeof createCrmTicketRequestSchema>;
