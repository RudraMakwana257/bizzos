import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');

export const legalEntityStatusSchema = z.enum(['active', 'inactive']);
export type LegalEntityStatus = z.infer<typeof legalEntityStatusSchema>;

export const createLegalEntityRequestSchema = z.strictObject({
  name: z.string().trim().min(2).max(160),
  countryCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{2}$/, 'Must be an uppercase ISO 3166-1 alpha-2 country code'),
  currencyCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, 'Must be an uppercase ISO 4217 currency code'),
  taxId: z.string().trim().min(1).max(64).nullable().optional(),
});
export type CreateLegalEntityRequest = z.infer<typeof createLegalEntityRequestSchema>;

export const legalEntitySchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  name: z.string().trim().min(2).max(160),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  currencyCode: z.string().regex(/^[A-Z]{3}$/),
  taxId: z.string().nullable(),
  status: legalEntityStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type LegalEntity = z.infer<typeof legalEntitySchema>;

export const operationalUnitTypeSchema = z.enum(['branch', 'warehouse', 'department', 'store']);
export type OperationalUnitType = z.infer<typeof operationalUnitTypeSchema>;

export const createOperationalUnitRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  name: z.string().trim().min(2).max(160),
  unitType: operationalUnitTypeSchema,
  parentUnitId: uuidV7.nullable().optional(),
  relationshipType: z.enum(['ownership', 'operational', 'reporting']).optional(),
});
export type CreateOperationalUnitRequest = z.infer<typeof createOperationalUnitRequestSchema>;

export const operationalUnitSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  legalEntityId: uuidV7,
  name: z.string().trim().min(2).max(160),
  unitType: operationalUnitTypeSchema,
  status: z.enum(['active', 'inactive']),
  createdAt: z.string().datetime(),
});
export type OperationalUnit = z.infer<typeof operationalUnitSchema>;

export const orgRelationshipTypeSchema = z.enum(['ownership', 'operational', 'reporting']);
export type OrgRelationshipType = z.infer<typeof orgRelationshipTypeSchema>;

export const orgEdgeSchema = z.strictObject({
  tenantId: uuidV7,
  parentUnitId: uuidV7,
  childUnitId: uuidV7,
  relationshipType: orgRelationshipTypeSchema,
  validFrom: z.string().datetime(),
  validTo: z.string().datetime().nullable(),
});
export type OrgEdge = z.infer<typeof orgEdgeSchema>;

export const orgClosureEntrySchema = z.strictObject({
  tenantId: uuidV7,
  ancestorUnitId: uuidV7,
  descendantUnitId: uuidV7,
  depth: z.number().int().min(0),
  relationshipType: orgRelationshipTypeSchema,
});
export type OrgClosureEntry = z.infer<typeof orgClosureEntrySchema>;
