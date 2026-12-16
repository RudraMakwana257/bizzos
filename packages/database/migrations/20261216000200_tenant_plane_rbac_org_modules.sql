-- Tenant-plane RBAC, delegations, org hierarchy closure, and module activations.
-- Executed by migration_owner; runtime access granted strictly to business_runtime (NOBYPASSRLS).

CREATE TABLE roles (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  role_key text NOT NULL,
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  policy_version integer NOT NULL DEFAULT 1 CHECK (policy_version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, role_key)
);

CREATE TABLE permissions (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  permission_key text NOT NULL,
  module_id text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, permission_key)
);

CREATE TABLE role_permissions (
  tenant_id uuid NOT NULL,
  role_id uuid NOT NULL,
  permission_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, role_id, permission_id),
  FOREIGN KEY (tenant_id, role_id) REFERENCES roles(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, permission_id) REFERENCES permissions(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE delegations (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  delegator_membership_id uuid NOT NULL,
  delegate_membership_id uuid NOT NULL,
  org_unit_id uuid,
  permissions jsonb NOT NULL,
  reason text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked', 'expired')),
  valid_from timestamptz NOT NULL,
  valid_to timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK (delegator_membership_id <> delegate_membership_id),
  CHECK (valid_to > valid_from),
  FOREIGN KEY (tenant_id, org_unit_id) REFERENCES operational_units(tenant_id, id)
);

CREATE INDEX delegations_delegate_idx ON delegations (tenant_id, delegate_membership_id, status);

CREATE TABLE org_edges (
  tenant_id uuid NOT NULL,
  parent_unit_id uuid NOT NULL,
  child_unit_id uuid NOT NULL,
  relationship_type text NOT NULL CHECK (relationship_type IN ('ownership', 'operational', 'reporting')),
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, parent_unit_id, child_unit_id, relationship_type),
  CHECK (parent_unit_id <> child_unit_id),
  FOREIGN KEY (tenant_id, parent_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, child_unit_id) REFERENCES operational_units(tenant_id, id)
);

CREATE TABLE org_closure (
  tenant_id uuid NOT NULL,
  ancestor_unit_id uuid NOT NULL,
  descendant_unit_id uuid NOT NULL,
  depth integer NOT NULL CHECK (depth >= 0),
  relationship_type text NOT NULL CHECK (relationship_type IN ('ownership', 'operational', 'reporting')),
  PRIMARY KEY (tenant_id, ancestor_unit_id, descendant_unit_id, relationship_type),
  FOREIGN KEY (tenant_id, ancestor_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, descendant_unit_id) REFERENCES operational_units(tenant_id, id)
);

CREATE INDEX org_closure_descendant_idx ON org_closure (tenant_id, descendant_unit_id, relationship_type);

CREATE TABLE module_activations (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  module_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('recommended', 'active', 'disabled')),
  ui_mode text NOT NULL CHECK (ui_mode IN ('essential', 'professional', 'enterprise')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  config_version integer NOT NULL DEFAULT 1 CHECK (config_version >= 1),
  activated_by_actor_id uuid,
  activated_at timestamptz,
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, module_id)
);

-- Enforce RLS and FORCE RLS on every new tenant-owned table for business_runtime.
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON roles
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON permissions
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON role_permissions
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE delegations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON delegations
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE org_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_edges FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON org_edges
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE org_closure ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_closure FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON org_closure
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE module_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE module_activations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON module_activations
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

REVOKE ALL ON TABLE
  roles,
  permissions,
  role_permissions,
  delegations,
  org_edges,
  org_closure,
  module_activations
  FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  roles,
  permissions,
  role_permissions,
  delegations,
  org_edges,
  org_closure,
  module_activations
  TO business_runtime;
