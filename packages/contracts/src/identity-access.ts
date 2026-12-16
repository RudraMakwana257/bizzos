import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');

export const membershipStatusSchema = z.enum(['invited', 'active', 'suspended', 'revoked']);
export type MembershipStatus = z.infer<typeof membershipStatusSchema>;

export const roleKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_.-]{1,63}$/, 'Role key must be lowercase identifier');

export const permissionKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_.-]*:[a-z][a-z0-9_.-]*$/, 'Permission key must be domain:action');

export const tenantMembershipSchema = z.strictObject({
  tenantId: uuidV7,
  membershipId: uuidV7,
  userId: uuidV7,
  roleKey: roleKeySchema,
  status: membershipStatusSchema,
  policyVersion: z.number().int().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type TenantMembership = z.infer<typeof tenantMembershipSchema>;

export const inviteMemberRequestSchema = z.strictObject({
  email: z.string().email(),
  roleKey: roleKeySchema,
});
export type InviteMemberRequest = z.infer<typeof inviteMemberRequestSchema>;

export const updateMembershipRoleRequestSchema = z.strictObject({
  roleKey: roleKeySchema,
  expectedPolicyVersion: z.number().int().min(1),
});
export type UpdateMembershipRoleRequest = z.infer<typeof updateMembershipRoleRequestSchema>;

export const roleDefinitionSchema = z.strictObject({
  tenantId: uuidV7,
  roleId: uuidV7,
  roleKey: roleKeySchema,
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).optional(),
  isSystem: z.boolean(),
  policyVersion: z.number().int().min(1),
  permissions: z.array(permissionKeySchema).max(500),
});
export type RoleDefinition = z.infer<typeof roleDefinitionSchema>;

export const createRoleRequestSchema = z.strictObject({
  roleKey: roleKeySchema,
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).optional(),
  permissions: z.array(permissionKeySchema).min(1).max(500),
});
export type CreateRoleRequest = z.infer<typeof createRoleRequestSchema>;

export const delegationStatusSchema = z.enum(['active', 'revoked', 'expired']);
export type DelegationStatus = z.infer<typeof delegationStatusSchema>;

export const createDelegationRequestSchema = z.strictObject({
  delegateMembershipId: uuidV7,
  orgUnitId: uuidV7.nullable().optional(),
  permissions: z.array(permissionKeySchema).min(1).max(100),
  reason: z.string().trim().min(3).max(300),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime(),
});
export type CreateDelegationRequest = z.infer<typeof createDelegationRequestSchema>;

export const delegationRecordSchema = z.strictObject({
  tenantId: uuidV7,
  delegationId: uuidV7,
  delegatorMembershipId: uuidV7,
  delegateMembershipId: uuidV7,
  orgUnitId: uuidV7.nullable(),
  permissions: z.array(permissionKeySchema),
  reason: z.string().trim().min(3).max(300),
  status: delegationStatusSchema,
  validFrom: z.string().datetime(),
  validTo: z.string().datetime(),
  revokedAt: z.string().datetime().nullable(),
});
export type DelegationRecord = z.infer<typeof delegationRecordSchema>;
