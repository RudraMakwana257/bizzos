import type { Generated } from 'kysely';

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

export interface ControlDatabase {
  users: UsersTable;
  identities: IdentitiesTable;
  tenants: TenantsTable;
  tenant_placements: TenantPlacementsTable;
  tenant_memberships: TenantMembershipsTable;
}
