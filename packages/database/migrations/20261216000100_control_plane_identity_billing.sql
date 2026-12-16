-- Control-plane identity, session/MFA/step-up, and independent platform/website billing schemas.
-- Executed by migration_owner; runtime access granted strictly to control_runtime.

CREATE TABLE oidc_auth_states (
  id uuid PRIMARY KEY,
  state text NOT NULL UNIQUE,
  provider text NOT NULL,
  code_verifier_encrypted text NOT NULL,
  nonce text NOT NULL,
  redirect_uri text NOT NULL,
  audience text NOT NULL CHECK (audience IN ('workspace', 'portal', 'admin', 'storefront')),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX oidc_auth_states_expires_at_idx ON oidc_auth_states (expires_at);

CREATE TABLE sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  active_tenant_id uuid REFERENCES tenants(id),
  token_hash text NOT NULL UNIQUE,
  refresh_token_hash text,
  audience text NOT NULL CHECK (audience IN ('workspace', 'portal', 'admin', 'storefront')),
  mfa_verified boolean NOT NULL DEFAULT false,
  step_up_until timestamptz,
  ip_address text,
  user_agent text,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_active_tenant_id_idx ON sessions (active_tenant_id) WHERE active_tenant_id IS NOT NULL;

CREATE TABLE mfa_enrollments (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  method text NOT NULL CHECK (method IN ('totp', 'webauthn')),
  label text NOT NULL,
  credential_id text,
  secret_or_public_key text NOT NULL,
  verified_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mfa_enrollments_user_id_idx ON mfa_enrollments (user_id);

CREATE TABLE step_up_challenges (
  id uuid PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id),
  user_id uuid NOT NULL REFERENCES users(id),
  action_scope text NOT NULL CHECK (
    action_scope IN (
      'billing_change',
      'data_export',
      'privileged_role_change',
      'payroll_approval',
      'key_rotation',
      'support_elevation'
    )
  ),
  method text NOT NULL CHECK (method IN ('mfa', 'passkey', 'password_reauth')),
  verified_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX step_up_challenges_session_id_idx ON step_up_challenges (session_id);

CREATE TABLE trials (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  product_kind text NOT NULL CHECK (product_kind IN ('platform', 'website')),
  status text NOT NULL CHECK (
    status IN (
      'NOT_STARTED',
      'TRIALING',
      'ACTIVE_PAID',
      'PAST_DUE',
      'GRACE',
      'RESTRICTED',
      'EXPIRED',
      'REACTIVATED'
    )
  ),
  billing_timezone text NOT NULL,
  activated_at timestamptz,
  trial_starts_at timestamptz,
  trial_ends_at timestamptz,
  extended_by_actor_id uuid,
  extension_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, product_kind)
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  product_kind text NOT NULL CHECK (product_kind IN ('platform', 'website')),
  plan_code text NOT NULL,
  plan_version integer NOT NULL CHECK (plan_version >= 1),
  status text NOT NULL CHECK (
    status IN (
      'NOT_STARTED',
      'TRIALING',
      'ACTIVE_PAID',
      'PAST_DUE',
      'GRACE',
      'RESTRICTED',
      'EXPIRED',
      'REACTIVATED'
    )
  ),
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  billing_timezone text NOT NULL,
  current_period_start timestamptz NOT NULL,
  current_period_end timestamptz NOT NULL,
  provider text NOT NULL,
  external_subscription_id text,
  entitlement_version integer NOT NULL DEFAULT 1 CHECK (entitlement_version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, product_kind)
);

CREATE TABLE entitlements (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  product_kind text NOT NULL CHECK (product_kind IN ('platform', 'website')),
  entitlement_version integer NOT NULL CHECK (entitlement_version >= 1),
  enabled_modules jsonb NOT NULL DEFAULT '[]'::jsonb,
  quotas jsonb NOT NULL DEFAULT '{}'::jsonb,
  overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  effective_from timestamptz NOT NULL,
  effective_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, product_kind, entitlement_version)
);

CREATE TABLE usage_records (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  product_kind text NOT NULL CHECK (product_kind IN ('platform', 'website')),
  metric_key text NOT NULL CHECK (
    metric_key IN (
      'storage_bytes',
      'active_users',
      'published_sites',
      'ai_tokens',
      'exports',
      'api_requests'
    )
  ),
  idempotency_key text NOT NULL,
  quantity numeric(20, 6) NOT NULL CHECK (quantity >= 0),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, product_kind, metric_key, idempotency_key)
);

CREATE INDEX usage_records_tenant_metric_idx ON usage_records (tenant_id, product_kind, metric_key, recorded_at);

CREATE TABLE billing_events (
  id uuid PRIMARY KEY,
  provider text NOT NULL,
  external_event_id text NOT NULL,
  tenant_id uuid REFERENCES tenants(id),
  product_kind text CHECK (product_kind IN ('platform', 'website')),
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  signature_verified boolean NOT NULL,
  processing_status text NOT NULL CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, external_event_id)
);

CREATE INDEX billing_events_tenant_idx ON billing_events (tenant_id, created_at) WHERE tenant_id IS NOT NULL;

REVOKE ALL ON TABLE
  oidc_auth_states,
  sessions,
  mfa_enrollments,
  step_up_challenges,
  trials,
  subscriptions,
  entitlements,
  usage_records,
  billing_events
  FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  oidc_auth_states,
  sessions,
  mfa_enrollments,
  step_up_challenges,
  trials,
  subscriptions,
  entitlements,
  usage_records,
  billing_events
  TO control_runtime;
