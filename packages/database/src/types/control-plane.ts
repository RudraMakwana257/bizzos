import type { ColumnType, Generated } from 'kysely';

export interface UsersTable {
  id: string;
  email: string;
  display_name: string;
  status: 'active' | 'suspended' | 'deleted';
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface IdentitiesTable {
  id: string;
  user_id: string;
  provider: string;
  subject: string;
  created_at: Generated<Date>;
}

export interface TenantsTable {
  id: string;
  slug: string;
  name: string;
  legal_country_code: string;
  default_currency: string;
  timezone: string;
  status: 'provisioning' | 'active' | 'suspended' | 'closed';
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface TenantPlacementsTable {
  tenant_id: string;
  home_region: string;
  cell_id: string;
  database_ref: string;
  isolation_tier: 'shared' | 'dedicated';
  placement_epoch: string;
  schema_version: string;
  state:
    | 'PROVISIONING'
    | 'ACTIVE'
    | 'QUIESCING'
    | 'COPYING'
    | 'VALIDATING'
    | 'CUTOVER'
    | 'ROLLBACK';
  updated_at: Generated<Date>;
}

export interface TenantMembershipsTable {
  tenant_id: string;
  id: string;
  user_id: string;
  role_key: string;
  status: 'invited' | 'active' | 'suspended' | 'revoked';
  policy_version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export type AuthAudienceColumn = 'workspace' | 'portal' | 'admin' | 'storefront';
export type ProductKindColumn = 'platform' | 'website';
export type SubscriptionStateColumn =
  | 'NOT_STARTED'
  | 'TRIALING'
  | 'ACTIVE_PAID'
  | 'PAST_DUE'
  | 'GRACE'
  | 'RESTRICTED'
  | 'EXPIRED'
  | 'REACTIVATED';

export interface OidcAuthStatesTable {
  id: string;
  state: string;
  provider: string;
  code_verifier_encrypted: string;
  nonce: string;
  redirect_uri: string;
  audience: AuthAudienceColumn;
  expires_at: Date;
  consumed_at: Date | null;
  created_at: Generated<Date>;
}

export interface SessionsTable {
  id: string;
  user_id: string;
  active_tenant_id: string | null;
  token_hash: string;
  refresh_token_hash: string | null;
  audience: AuthAudienceColumn;
  mfa_verified: Generated<boolean>;
  step_up_until: Date | null;
  ip_address: string | null;
  user_agent: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface MfaEnrollmentsTable {
  id: string;
  user_id: string;
  method: 'totp' | 'webauthn';
  label: string;
  credential_id: string | null;
  secret_or_public_key: string;
  verified_at: Date | null;
  revoked_at: Date | null;
  created_at: Generated<Date>;
}

export interface StepUpChallengesTable {
  id: string;
  session_id: string;
  user_id: string;
  action_scope:
    | 'billing_change'
    | 'data_export'
    | 'privileged_role_change'
    | 'payroll_approval'
    | 'key_rotation'
    | 'support_elevation';
  method: 'mfa' | 'passkey' | 'password_reauth';
  verified_at: Date | null;
  expires_at: Date;
  created_at: Generated<Date>;
}

export interface TrialsTable {
  id: string;
  tenant_id: string;
  product_kind: ProductKindColumn;
  status: SubscriptionStateColumn;
  billing_timezone: string;
  activated_at: Date | null;
  trial_starts_at: Date | null;
  trial_ends_at: Date | null;
  extended_by_actor_id: string | null;
  extension_reason: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface SubscriptionsTable {
  id: string;
  tenant_id: string;
  product_kind: ProductKindColumn;
  plan_code: string;
  plan_version: number;
  status: SubscriptionStateColumn;
  cancel_at_period_end: Generated<boolean>;
  billing_timezone: string;
  current_period_start: Date;
  current_period_end: Date;
  provider: string;
  external_subscription_id: string | null;
  entitlement_version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface EntitlementsTable {
  id: string;
  tenant_id: string;
  product_kind: ProductKindColumn;
  entitlement_version: number;
  enabled_modules: ColumnType<string[], string | undefined, string>;
  quotas: Generated<Record<string, unknown>>;
  overrides: Generated<Record<string, unknown>>;
  effective_from: Date;
  effective_to: Date | null;
  created_at: Generated<Date>;
}

export interface UsageRecordsTable {
  id: string;
  tenant_id: string;
  product_kind: ProductKindColumn;
  metric_key:
    | 'storage_bytes'
    | 'active_users'
    | 'published_sites'
    | 'ai_tokens'
    | 'exports'
    | 'api_requests';
  idempotency_key: string;
  quantity: string;
  recorded_at: Generated<Date>;
}

export interface BillingEventsTable {
  id: string;
  provider: string;
  external_event_id: string;
  tenant_id: string | null;
  product_kind: ProductKindColumn | null;
  event_type: string;
  payload: Record<string, unknown>;
  signature_verified: boolean;
  processing_status: 'received' | 'processed' | 'ignored' | 'failed';
  processed_at: Date | null;
  created_at: Generated<Date>;
}

export interface ControlDatabase {
  users: UsersTable;
  identities: IdentitiesTable;
  tenants: TenantsTable;
  tenant_placements: TenantPlacementsTable;
  tenant_memberships: TenantMembershipsTable;
  oidc_auth_states: OidcAuthStatesTable;
  sessions: SessionsTable;
  mfa_enrollments: MfaEnrollmentsTable;
  step_up_challenges: StepUpChallengesTable;
  trials: TrialsTable;
  subscriptions: SubscriptionsTable;
  entitlements: EntitlementsTable;
  usage_records: UsageRecordsTable;
  billing_events: BillingEventsTable;
}
