-- Control-plane core tables: users, identities, tenants, tenant_placements, tenant_memberships.
-- Executed by migration_owner; runtime access granted strictly to control_runtime.

CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  display_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE identities (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  provider text NOT NULL,
  subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, subject)
);

CREATE INDEX identities_user_id_idx ON identities (user_id);

CREATE TABLE tenants (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  legal_country_code char(2) NOT NULL,
  default_currency char(3) NOT NULL,
  timezone text NOT NULL,
  status text NOT NULL CHECK (status IN ('provisioning', 'active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant_placements (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id),
  home_region text NOT NULL,
  cell_id text NOT NULL,
  database_ref text NOT NULL,
  isolation_tier text NOT NULL CHECK (isolation_tier IN ('shared', 'dedicated')),
  placement_epoch bigint NOT NULL CHECK (placement_epoch >= 1),
  schema_version text NOT NULL,
  state text NOT NULL CHECK (
    state IN ('PROVISIONING', 'ACTIVE', 'QUIESCING', 'COPYING', 'VALIDATING', 'CUTOVER', 'ROLLBACK')
  ),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant_memberships (
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id),
  role_key text NOT NULL,
  status text NOT NULL CHECK (status IN ('invited', 'active', 'suspended', 'revoked')),
  policy_version integer NOT NULL DEFAULT 1 CHECK (policy_version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, user_id)
);

CREATE INDEX tenant_memberships_user_id_idx ON tenant_memberships (user_id);

REVOKE ALL ON TABLE users, identities, tenants, tenant_placements, tenant_memberships FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE users, identities, tenants, tenant_placements, tenant_memberships
  TO control_runtime;
