import type {
  LegalEntity,
  ModuleId,
  ModuleRecommendationItem,
  OperationalUnit,
  RoleDefinition,
  SessionSummary,
  TenantMembership,
} from '@bizzos/contracts';

export interface WorkspaceTenantOption {
  readonly tenantId: string;
  readonly name: string;
  readonly slug: string;
  readonly roleKey: string;
}

export const FIXTURE_SESSION: SessionSummary = {
  sessionId: '0193a8b2-1000-7000-8000-000000000001',
  userId: '0193a8b2-1000-7000-8000-000000000002',
  email: 'owner@acme-retail.example',
  displayName: 'Aarav Patel',
  audience: 'workspace',
  activeTenantId: '0193a8b2-1000-7000-8000-000000000101',
  mfaVerified: true,
  stepUpUntil: null,
  expiresAt: '2026-12-17T21:00:00.000Z',
};

export const FIXTURE_TENANTS: readonly WorkspaceTenantOption[] = [
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    name: 'Acme Retail Pvt Ltd',
    slug: 'acme-retail',
    roleKey: 'owner',
  },
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000102',
    name: 'Acme Wholesale Distribution',
    slug: 'acme-wholesale',
    roleKey: 'finance_manager',
  },
];

export interface ModuleCatalogEntry {
  readonly moduleId: ModuleId;
  readonly name: string;
  readonly summary: string;
  readonly requiredDependencies: readonly ModuleId[];
}

export const MODULE_CATALOG: readonly ModuleCatalogEntry[] = [
  {
    moduleId: 'MOD-001',
    name: 'Core Platform & Workspace',
    summary: 'Tenant workspace shell, navigation, and baseline settings.',
    requiredDependencies: [],
  },
  {
    moduleId: 'MOD-002',
    name: 'Subscriptions & Billing',
    summary: 'Plan entitlements, trial tracking, and billing controls.',
    requiredDependencies: ['MOD-001'],
  },
  {
    moduleId: 'MOD-003',
    name: 'Organization & Access Control',
    summary: 'Legal entities, branches, warehouses, roles, and delegations.',
    requiredDependencies: ['MOD-001'],
  },
  {
    moduleId: 'MOD-007',
    name: 'Adaptive Finance & Ledger',
    summary: 'Double-entry ledger, tax jurisdictions, and reconciliation.',
    requiredDependencies: ['MOD-001', 'MOD-003'],
  },
  {
    moduleId: 'MOD-008',
    name: 'Inventory & Warehouses',
    summary: 'Stock tracking, replenishment, and multi-warehouse transfers.',
    requiredDependencies: ['MOD-001', 'MOD-003'],
  },
  {
    moduleId: 'MOD-006',
    name: 'Unified Commerce & POS',
    summary: 'Point-of-sale, online orders, and channel pricing.',
    requiredDependencies: ['MOD-001', 'MOD-007', 'MOD-008'],
  },
];

/**
 * Resolve transitive required dependencies for a set of selected modules.
 */
export function resolveModuleDependencies(selected: readonly ModuleId[]): ModuleId[] {
  const byId = new Map(MODULE_CATALOG.map((m) => [m.moduleId, m]));
  const resolved = new Set<ModuleId>();

  function visit(id: ModuleId): void {
    if (resolved.has(id)) return;
    const entry = byId.get(id);
    if (entry) {
      for (const dep of entry.requiredDependencies) {
        visit(dep);
      }
    }
    resolved.add(id);
  }

  for (const id of selected) {
    visit(id);
  }
  return Array.from(resolved);
}

/**
 * Compute deterministic module recommendations from business profile inputs.
 */
export function computeOnboardingRecommendations(input: {
  scale: 'micro' | 'small' | 'medium' | 'enterprise';
  salesChannels: readonly ('pos' | 'online' | 'b2b' | 'marketplace' | 'services')[];
}): ModuleRecommendationItem[] {
  const wantsCommerce = input.salesChannels.some((ch) =>
    ['pos', 'online', 'b2b', 'marketplace'].includes(ch),
  );
  const wantsEnterpriseOrg = input.scale === 'medium' || input.scale === 'enterprise';

  return MODULE_CATALOG.map((mod) => {
    const recommended =
      mod.moduleId === 'MOD-001' ||
      mod.moduleId === 'MOD-002' ||
      (mod.moduleId === 'MOD-003' && (wantsEnterpriseOrg || wantsCommerce)) ||
      (mod.moduleId === 'MOD-007' && wantsCommerce) ||
      (mod.moduleId === 'MOD-008' && wantsCommerce) ||
      (mod.moduleId === 'MOD-006' && wantsCommerce);

    return {
      moduleId: mod.moduleId,
      recommended,
      requiredDependencies: [...mod.requiredDependencies],
      entitled: true,
      reason: recommended
        ? `Recommended for ${input.scale} scale (${input.salesChannels.join(', ')})`
        : 'Optional module for your current selection',
    };
  });
}

export const FIXTURE_LEGAL_ENTITIES: readonly LegalEntity[] = [
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    id: '0193a8b2-2000-7000-8000-000000000201',
    name: 'Acme Retail Pvt Ltd',
    countryCode: 'IN',
    currencyCode: 'INR',
    taxId: '24AAACA1234A1Z5',
    status: 'active',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
];

export const FIXTURE_OPERATIONAL_UNITS: readonly OperationalUnit[] = [
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    id: '0193a8b2-3000-7000-8000-000000000301',
    legalEntityId: '0193a8b2-2000-7000-8000-000000000201',
    name: 'Ahmedabad Flagship Store',
    unitType: 'store',
    status: 'active',
    createdAt: '2026-12-01T09:15:00.000Z',
  },
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    id: '0193a8b2-3000-7000-8000-000000000302',
    legalEntityId: '0193a8b2-2000-7000-8000-000000000201',
    name: 'Western Distribution Hub',
    unitType: 'warehouse',
    status: 'active',
    createdAt: '2026-12-02T10:00:00.000Z',
  },
];

export const FIXTURE_MEMBERSHIPS: readonly TenantMembership[] = [
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    membershipId: '0193a8b2-4000-7000-8000-000000000401',
    userId: '0193a8b2-1000-7000-8000-000000000002',
    roleKey: 'owner',
    status: 'active',
    policyVersion: 1,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    membershipId: '0193a8b2-4000-7000-8000-000000000402',
    userId: '0193a8b2-1000-7000-8000-000000000003',
    roleKey: 'cashier',
    status: 'active',
    policyVersion: 1,
    createdAt: '2026-12-03T11:30:00.000Z',
    updatedAt: '2026-12-03T11:30:00.000Z',
  },
];

export const FIXTURE_ROLES: readonly RoleDefinition[] = [
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    roleId: '0193a8b2-5000-7000-8000-000000000501',
    roleKey: 'owner',
    name: 'Workspace Owner',
    description: 'Full tenant administration and billing authority.',
    isSystem: true,
    policyVersion: 1,
    permissions: ['org:manage', 'rbac:manage', 'billing:manage'],
  },
  {
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    roleId: '0193a8b2-5000-7000-8000-000000000502',
    roleKey: 'cashier',
    name: 'Store Cashier',
    description: 'Point-of-sale checkout and daily register summary.',
    isSystem: true,
    policyVersion: 1,
    permissions: ['pos:sell', 'inventory:read'],
  },
];
