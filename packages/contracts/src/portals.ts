import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const isoDatetime = z.string().datetime({ offset: true });
const sha256Hex = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{64}$/, 'Must be a 64-character SHA-256 hex digest');

export const stakeholderTypeSchema = z.enum([
  'CUSTOMER',
  'EMPLOYEE',
  'SUPPLIER',
  'DISTRIBUTOR',
  'FRANCHISEE',
  'CONTRACTOR',
  'ACCOUNTANT',
  'AUDITOR',
  'INVESTOR',
  'PARTNER',
  'DEVELOPER',
]);
export type StakeholderType = z.infer<typeof stakeholderTypeSchema>;

export const portalBrandingSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(120),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Must be a 6-digit hex color')
    .optional(),
  logoObjectKey: z.string().trim().min(1).max(512).optional(),
  supportEmail: z.string().trim().email().max(254).optional(),
  customDomain: z.string().trim().max(253).optional(),
});
export type PortalBranding = z.infer<typeof portalBrandingSchema>;

export const createPortalConfigRequestSchema = z.strictObject({
  legalEntityId: uuidV7.nullable().optional(),
  stakeholderType: stakeholderTypeSchema,
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .min(2)
    .max(80),
  isEnabled: z.boolean().default(true),
  branding: portalBrandingSchema,
  allowedModules: z.array(z.string().trim().min(1).max(64)).max(30).default([]),
});
export type CreatePortalConfigRequest = z.infer<typeof createPortalConfigRequestSchema>;

export const portalConfigRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  legalEntityId: uuidV7.nullable(),
  stakeholderType: stakeholderTypeSchema,
  slug: z.string(),
  isEnabled: z.boolean(),
  branding: portalBrandingSchema,
  allowedModules: z.array(z.string()),
  createdAt: isoDatetime,
  updatedAt: isoDatetime,
});
export type PortalConfigRecord = z.infer<typeof portalConfigRecordSchema>;

export const portalInvitationStatusSchema = z.enum(['pending', 'accepted', 'revoked', 'expired']);
export type PortalInvitationStatus = z.infer<typeof portalInvitationStatusSchema>;

export const createPortalInvitationRequestSchema = z.strictObject({
  portalConfigId: uuidV7,
  email: z.string().trim().email().max(254),
  stakeholderType: stakeholderTypeSchema,
  tokenHash: sha256Hex,
  expiresAt: isoDatetime,
});
export type CreatePortalInvitationRequest = z.infer<typeof createPortalInvitationRequestSchema>;

export const portalInvitationRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  portalConfigId: uuidV7,
  email: z.string().email(),
  stakeholderType: stakeholderTypeSchema,
  tokenHash: sha256Hex,
  status: portalInvitationStatusSchema,
  expiresAt: isoDatetime,
  acceptedAt: isoDatetime.nullable(),
  revokedAt: isoDatetime.nullable(),
  invitedByUserId: uuidV7,
  createdAt: isoDatetime,
});
export type PortalInvitationRecord = z.infer<typeof portalInvitationRecordSchema>;

export const externalMembershipStatusSchema = z.enum(['active', 'suspended', 'revoked']);
export type ExternalMembershipStatus = z.infer<typeof externalMembershipStatusSchema>;

export const createExternalMembershipRequestSchema = z.strictObject({
  portalConfigId: uuidV7,
  userId: uuidV7,
  partyId: uuidV7.nullable().optional(),
  stakeholderType: stakeholderTypeSchema,
});
export type CreateExternalMembershipRequest = z.infer<typeof createExternalMembershipRequestSchema>;

export const revokeExternalMembershipRequestSchema = z.strictObject({
  revokedAt: isoDatetime.optional(),
  reason: z.string().trim().min(1).max(300).optional(),
});
export type RevokeExternalMembershipRequest = z.infer<typeof revokeExternalMembershipRequestSchema>;

export const externalMembershipRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  portalConfigId: uuidV7,
  userId: uuidV7,
  partyId: uuidV7.nullable(),
  stakeholderType: stakeholderTypeSchema,
  status: externalMembershipStatusSchema,
  revokedAt: isoDatetime.nullable(),
  createdAt: isoDatetime,
  updatedAt: isoDatetime,
});
export type ExternalMembershipRecord = z.infer<typeof externalMembershipRecordSchema>;

export const portalResourceGrantScopeSchema = z.enum([
  'read',
  'comment',
  'submit',
  'download',
  'manage',
]);
export type PortalResourceGrantScope = z.infer<typeof portalResourceGrantScopeSchema>;

export const createPortalResourceGrantRequestSchema = z.strictObject({
  externalMembershipId: uuidV7,
  resourceType: z.string().trim().min(1).max(80),
  resourceId: uuidV7,
  scope: portalResourceGrantScopeSchema.default('read'),
  expiresAt: isoDatetime.nullable().optional(),
});
export type CreatePortalResourceGrantRequest = z.infer<
  typeof createPortalResourceGrantRequestSchema
>;

export const revokePortalResourceGrantRequestSchema = z.strictObject({
  revokedAt: isoDatetime.optional(),
  reason: z.string().trim().min(1).max(300).optional(),
});
export type RevokePortalResourceGrantRequest = z.infer<
  typeof revokePortalResourceGrantRequestSchema
>;

export const portalResourceGrantRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  externalMembershipId: uuidV7,
  resourceType: z.string(),
  resourceId: uuidV7,
  scope: portalResourceGrantScopeSchema,
  expiresAt: isoDatetime.nullable(),
  revokedAt: isoDatetime.nullable(),
  grantedByUserId: uuidV7,
  createdAt: isoDatetime,
});
export type PortalResourceGrantRecord = z.infer<typeof portalResourceGrantRecordSchema>;
