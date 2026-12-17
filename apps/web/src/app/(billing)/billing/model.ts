import type {
  EntitlementSnapshot,
  ProductKind,
  SubscriptionRecord,
  SubscriptionState,
  TrialRecord,
} from '@bizzos/contracts';

export interface ProductAccessSummary {
  readonly productKind: ProductKind;
  readonly status: SubscriptionState;
  readonly restricted: boolean;
  readonly reason: string;
}

export interface RestrictedAccessDecision {
  readonly restricted: boolean;
  readonly allowedActions: readonly string[];
  readonly blockedActions: readonly string[];
  readonly recoveryActionLabel: string;
}

const RESTRICTED_STATES = new Set<SubscriptionState>(['RESTRICTED', 'EXPIRED']);

/**
 * Evaluate platform (6-month) and website (3-month) trial/subscription clocks independently (T-FND-007).
 */
export function evaluateTrialIndependence(
  platform: Pick<TrialRecord, 'status'>,
  website: Pick<TrialRecord, 'status'>,
): { readonly platform: ProductAccessSummary; readonly website: ProductAccessSummary } {
  const platformRestricted = RESTRICTED_STATES.has(platform.status);
  const websiteRestricted = RESTRICTED_STATES.has(website.status);

  return {
    platform: {
      productKind: 'platform',
      status: platform.status,
      restricted: platformRestricted,
      reason: platformRestricted
        ? 'Platform subscription requires renewal to resume write operations.'
        : 'Platform operations active (independent of website clock).',
    },
    website: {
      productKind: 'website',
      status: website.status,
      restricted: websiteRestricted,
      reason: websiteRestricted
        ? 'Website trial/subscription ended; publishing is paused while platform remains independent.'
        : 'Website publishing active (independent of platform clock).',
    },
  };
}

/**
 * Determine allowed vs. blocked actions under restricted mode (§5, MOD-004).
 */
export function evaluateRestrictedAccess(status: SubscriptionState): RestrictedAccessDecision {
  const restricted = RESTRICTED_STATES.has(status);
  if (!restricted) {
    return {
      restricted: false,
      allowedActions: ['create_records', 'export_reports', 'publish_site', 'manage_billing'],
      blockedActions: [],
      recoveryActionLabel: 'Manage plan',
    };
  }
  return {
    restricted: true,
    allowedActions: ['view_history', 'settle_open_orders', 'manage_billing', 'export_compliance'],
    blockedActions: ['create_records', 'publish_site', 'add_users'],
    recoveryActionLabel: 'Reactivate subscription',
  };
}

export const FIXTURE_TRIALS: readonly TrialRecord[] = [
  {
    id: '0193a8b2-6000-7000-8000-000000000601',
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    productKind: 'platform',
    status: 'TRIALING',
    billingTimezone: 'Asia/Kolkata',
    activatedAt: '2026-10-01T00:00:00.000Z',
    trialStartsAt: '2026-10-01T00:00:00.000Z',
    trialEndsAt: '2027-04-01T00:00:00.000Z',
    extensionReason: null,
  },
  {
    id: '0193a8b2-6000-7000-8000-000000000602',
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    productKind: 'website',
    status: 'RESTRICTED',
    billingTimezone: 'Asia/Kolkata',
    activatedAt: '2026-09-01T00:00:00.000Z',
    trialStartsAt: '2026-09-01T00:00:00.000Z',
    trialEndsAt: '2026-12-01T00:00:00.000Z',
    extensionReason: null,
  },
];

export const FIXTURE_SUBSCRIPTIONS: readonly SubscriptionRecord[] = [
  {
    id: '0193a8b2-7000-7000-8000-000000000701',
    tenantId: '0193a8b2-1000-7000-8000-000000000101',
    productKind: 'platform',
    planCode: 'platform_growth_monthly',
    planVersion: 1,
    status: 'TRIALING',
    cancelAtPeriodEnd: false,
    billingTimezone: 'Asia/Kolkata',
    currentPeriodStart: '2026-12-01T00:00:00.000Z',
    currentPeriodEnd: '2027-01-01T00:00:00.000Z',
    entitlementVersion: 1,
  },
];

export const FIXTURE_ENTITLEMENT: EntitlementSnapshot = {
  id: '0193a8b2-8000-7000-8000-000000000801',
  tenantId: '0193a8b2-1000-7000-8000-000000000101',
  productKind: 'platform',
  entitlementVersion: 1,
  enabledModules: ['MOD-001', 'MOD-002', 'MOD-003', 'MOD-004'],
  quotas: {
    storageBytes: 10_737_418_240,
    maxUsers: 25,
    maxSites: 2,
    aiTokensMonthly: 250_000,
    exportsMonthly: 500,
    hardLimit: false,
  },
  effectiveFrom: '2026-10-01T00:00:00.000Z',
  effectiveTo: null,
};
