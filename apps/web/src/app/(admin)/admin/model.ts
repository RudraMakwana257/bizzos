import { productKindSchema, type ProductKind } from '@bizzos/contracts';

const UUID_V7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type JitSupportScope = 'read_diagnostics' | 'trial_adjust' | 'placement_inspect';

export interface JitSupportRequest {
  readonly caseId: string;
  readonly tenantId: string;
  readonly scope: JitSupportScope;
  readonly durationMinutes: number;
  readonly reason: string;
}

export interface TrialAdminAction {
  readonly tenantId: string;
  readonly productKind: ProductKind;
  readonly extensionDays: number;
  readonly reason: string;
}

export interface TenantLifecycleAction {
  readonly tenantId: string;
  readonly action: 'suspend' | 'reactivate' | 'migrate_placement';
  readonly targetShard?: string;
  readonly reason: string;
}

type ValidationResult<T> =
  | { readonly success: true; readonly data: T }
  | { readonly success: false; readonly error: { readonly issues: readonly [{ readonly message: string }] } };

function fail<T>(message: string): ValidationResult<T> {
  return { success: false, error: { issues: [{ message }] } };
}

/**
 * SEC-07: Case-scoped JIT support access validator.
 * No standing superadmin access; requires support caseId, explicit reason, and bounded duration.
 */
export const jitSupportRequestSchema = {
  safeParse(input: JitSupportRequest): ValidationResult<JitSupportRequest> {
    const caseId = input.caseId.trim();
    if (caseId.length < 4 || caseId.length > 64) {
      return fail('Support case ID must be 4–64 characters.');
    }
    if (!UUID_V7_RE.test(input.tenantId)) {
      return fail('Target tenant must be a valid UUIDv7.');
    }
    if (!['read_diagnostics', 'trial_adjust', 'placement_inspect'].includes(input.scope)) {
      return fail('Invalid JIT support scope.');
    }
    if (
      !Number.isInteger(input.durationMinutes) ||
      input.durationMinutes < 15 ||
      input.durationMinutes > 240
    ) {
      return fail('JIT duration must be an integer between 15 and 240 minutes.');
    }
    const reason = input.reason.trim();
    if (reason.length < 10 || reason.length > 300) {
      return fail('Justification must be 10–300 characters.');
    }
    return { success: true, data: { ...input, caseId, reason } };
  },
};

export const trialAdminActionSchema = {
  safeParse(input: TrialAdminAction): ValidationResult<TrialAdminAction> {
    if (!UUID_V7_RE.test(input.tenantId)) {
      return fail('Target tenant must be a valid UUIDv7.');
    }
    if (!productKindSchema.safeParse(input.productKind).success) {
      return fail('Invalid product kind.');
    }
    if (!Number.isInteger(input.extensionDays) || input.extensionDays < 1 || input.extensionDays > 90) {
      return fail('Extension days must be between 1 and 90.');
    }
    const reason = input.reason.trim();
    if (reason.length < 5 || reason.length > 240) {
      return fail('Audit reason must be 5–240 characters.');
    }
    return { success: true, data: { ...input, reason } };
  },
};

export const tenantLifecycleActionSchema = {
  safeParse(input: TenantLifecycleAction): ValidationResult<TenantLifecycleAction> {
    if (!UUID_V7_RE.test(input.tenantId)) {
      return fail('Target tenant must be a valid UUIDv7.');
    }
    if (!['suspend', 'reactivate', 'migrate_placement'].includes(input.action)) {
      return fail('Invalid lifecycle action.');
    }
    const reason = input.reason.trim();
    if (reason.length < 5 || reason.length > 240) {
      return fail('Audit reason must be 5–240 characters.');
    }
    return { success: true, data: { ...input, reason } };
  },
};

export interface JitSupportGrant {
  readonly grantId: string;
  readonly caseId: string;
  readonly tenantId: string;
  readonly scope: JitSupportScope;
  readonly grantedAt: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
}

export interface AdminAuditEntry {
  readonly auditId: string;
  readonly actor: string;
  readonly action: string;
  readonly tenantId: string;
  readonly caseId: string | null;
  readonly reason: string;
  readonly occurredAt: string;
}

export interface AdminTenantRecord {
  readonly tenantId: string;
  readonly name: string;
  readonly lifecycleStatus: 'active' | 'suspended';
  readonly shardKey: string;
  readonly platformTrialEndsAt: string;
  readonly websiteTrialEndsAt: string;
}

/** Check whether a JIT support grant is currently active (not revoked and not expired). */
export function isJitGrantActive(grant: JitSupportGrant, now: Date = new Date()): boolean {
  if (grant.revokedAt !== null) return false;
  return now.getTime() < new Date(grant.expiresAt).getTime();
}

/** Issue a time-bounded, case-scoped JIT support grant and append an immutable audit entry. */
export function createAuditedJitGrant(
  input: JitSupportRequest,
  actor: string,
  now: Date = new Date(),
): { readonly grant: JitSupportGrant; readonly audit: AdminAuditEntry } {
  const res = jitSupportRequestSchema.safeParse(input);
  if (!res.success) {
    throw new Error(res.error.issues[0].message);
  }
  const parsed = res.data;
  const expiresAt = new Date(now.getTime() + parsed.durationMinutes * 60_000).toISOString();
  const suffix = String(now.getTime()).slice(-6);

  const grant: JitSupportGrant = {
    grantId: `jit-${parsed.caseId}-${suffix}`,
    caseId: parsed.caseId,
    tenantId: parsed.tenantId,
    scope: parsed.scope,
    grantedAt: now.toISOString(),
    expiresAt,
    revokedAt: null,
  };

  const audit: AdminAuditEntry = {
    auditId: `aud-${suffix}`,
    actor,
    action: `jit_grant:${parsed.scope}`,
    tenantId: parsed.tenantId,
    caseId: parsed.caseId,
    reason: parsed.reason,
    occurredAt: now.toISOString(),
  };

  return { grant, audit };
}

/** Extend either platform or website trial independently and emit an audit entry. */
export function applyTrialExtension(
  tenant: AdminTenantRecord,
  action: TrialAdminAction,
  actor: string,
  now: Date = new Date(),
): { readonly tenant: AdminTenantRecord; readonly audit: AdminAuditEntry } {
  const res = trialAdminActionSchema.safeParse(action);
  if (!res.success) {
    throw new Error(res.error.issues[0].message);
  }
  const parsed = res.data;
  const baseIso =
    parsed.productKind === 'platform' ? tenant.platformTrialEndsAt : tenant.websiteTrialEndsAt;
  const extendedIso = new Date(
    new Date(baseIso).getTime() + parsed.extensionDays * 86_400_000,
  ).toISOString();

  const updated: AdminTenantRecord =
    parsed.productKind === 'platform'
      ? { ...tenant, platformTrialEndsAt: extendedIso }
      : { ...tenant, websiteTrialEndsAt: extendedIso };

  const audit: AdminAuditEntry = {
    auditId: `aud-trial-${String(now.getTime()).slice(-6)}`,
    actor,
    action: `trial_extend:${parsed.productKind}:+${String(parsed.extensionDays)}d`,
    tenantId: tenant.tenantId,
    caseId: null,
    reason: parsed.reason,
    occurredAt: now.toISOString(),
  };

  return { tenant: updated, audit };
}

/** Apply tenant lifecycle or placement action and emit an audit entry. */
export function applyTenantLifecycleAction(
  tenant: AdminTenantRecord,
  input: TenantLifecycleAction,
  actor: string,
  now: Date = new Date(),
): { readonly tenant: AdminTenantRecord; readonly audit: AdminAuditEntry } {
  const res = tenantLifecycleActionSchema.safeParse(input);
  if (!res.success) {
    throw new Error(res.error.issues[0].message);
  }
  const parsed = res.data;
  let updated = tenant;
  if (parsed.action === 'suspend') {
    updated = { ...tenant, lifecycleStatus: 'suspended' };
  } else if (parsed.action === 'reactivate') {
    updated = { ...tenant, lifecycleStatus: 'active' };
  } else if (parsed.targetShard) {
    updated = { ...tenant, shardKey: parsed.targetShard };
  }

  const audit: AdminAuditEntry = {
    auditId: `aud-life-${String(now.getTime()).slice(-6)}`,
    actor,
    action: `tenant:${parsed.action}`,
    tenantId: tenant.tenantId,
    caseId: null,
    reason: parsed.reason,
    occurredAt: now.toISOString(),
  };

  return { tenant: updated, audit };
}

export const FIXTURE_ADMIN_TENANTS: readonly AdminTenantRecord[] = [
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    name: 'Acme Retail Pvt Ltd',
    lifecycleStatus: 'active',
    shardKey: 'shard-ap-south-1',
    platformTrialEndsAt: '2027-04-01T00:00:00.000Z',
    websiteTrialEndsAt: '2026-12-01T00:00:00.000Z',
  },
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000102',
    name: 'Acme Wholesale Distribution',
    lifecycleStatus: 'active',
    shardKey: 'shard-ap-south-2',
    platformTrialEndsAt: '2027-05-15T00:00:00.000Z',
    websiteTrialEndsAt: '2027-02-15T00:00:00.000Z',
  },
];

export type { ProductKind };
