import type { ColumnType, Generated, GeneratedAlways } from 'kysely';

export interface TenantPlacementFenceTable {
  tenant_id: string;
  cell_id: string;
  placement_epoch: string;
  fenced: Generated<boolean>;
  updated_at: Generated<Date>;
}

export interface LegalEntitiesTable {
  tenant_id: string;
  id: string;
  name: string;
  country_code: string;
  currency_code: string;
  tax_id: string | null;
  status: 'active' | 'inactive';
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface OperationalUnitsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  name: string;
  unit_type: 'branch' | 'warehouse' | 'department' | 'store';
  status: 'active' | 'inactive';
  created_at: Generated<Date>;
}

export interface IdempotencyKeysTable {
  tenant_id: string;
  operation: string;
  idempotency_key: string;
  request_hash: string;
  status: 'in_progress' | 'completed' | 'failed';
  response_status: number | null;
  response_body: Record<string, unknown> | null;
  expires_at: Date;
  created_at: Generated<Date>;
}

export interface OutboxEventsTable {
  seq_id: GeneratedAlways<string>;
  tenant_id: string;
  event_id: string;
  type: string;
  schema_version: number;
  placement_epoch: string;
  aggregate_type: string;
  aggregate_id: string;
  aggregate_version: number;
  occurred_at: Date;
  correlation_id: string;
  causation_id: string | null;
  producer: string;
  payload: Record<string, unknown>;
  trace_context: Record<string, unknown> | null;
  status: Generated<'pending' | 'published' | 'dead_letter'>;
  attempts: Generated<number>;
  next_attempt_at: Generated<Date>;
  created_at: Generated<Date>;
}

export interface InboxEventsTable {
  tenant_id: string;
  consumer: string;
  event_id: string;
  processed_at: Generated<Date>;
}

export interface AuditEventsTable {
  seq_id: GeneratedAlways<string>;
  tenant_id: string;
  event_id: string;
  actor_id: string;
  actor_type: string;
  action: string;
  resource_type: string;
  resource_id: string;
  outcome: 'allowed' | 'denied' | 'error';
  correlation_id: string;
  metadata: Generated<Record<string, unknown>>;
  occurred_at: Generated<Date>;
}

export interface RolesTable {
  tenant_id: string;
  id: string;
  role_key: string;
  name: string;
  description: string | null;
  is_system: Generated<boolean>;
  policy_version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PermissionsTable {
  tenant_id: string;
  id: string;
  permission_key: string;
  module_id: string;
  description: string | null;
  created_at: Generated<Date>;
}

export interface RolePermissionsTable {
  tenant_id: string;
  role_id: string;
  permission_id: string;
  created_at: Generated<Date>;
}

export interface DelegationsTable {
  tenant_id: string;
  id: string;
  delegator_membership_id: string;
  delegate_membership_id: string;
  org_unit_id: string | null;
  permissions: ColumnType<string[], string, string>;
  reason: string;
  status: 'active' | 'revoked' | 'expired';
  valid_from: Date;
  valid_to: Date;
  revoked_at: Date | null;
  created_at: Generated<Date>;
}

export interface OrgEdgesTable {
  tenant_id: string;
  parent_unit_id: string;
  child_unit_id: string;
  relationship_type: 'ownership' | 'operational' | 'reporting';
  valid_from: Generated<Date>;
  valid_to: Date | null;
  created_at: Generated<Date>;
}

export interface OrgClosureTable {
  tenant_id: string;
  ancestor_unit_id: string;
  descendant_unit_id: string;
  depth: number;
  relationship_type: 'ownership' | 'operational' | 'reporting';
}

export interface ModuleActivationsTable {
  tenant_id: string;
  id: string;
  module_id: string;
  status: 'recommended' | 'active' | 'disabled';
  ui_mode: 'essential' | 'professional' | 'enterprise';
  config: Generated<Record<string, unknown>>;
  config_version: Generated<number>;
  activated_by_actor_id: string | null;
  activated_at: Date | null;
  disabled_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface TenantDatabase {
  tenant_placement_fence: TenantPlacementFenceTable;
  legal_entities: LegalEntitiesTable;
  operational_units: OperationalUnitsTable;
  idempotency_keys: IdempotencyKeysTable;
  outbox_events: OutboxEventsTable;
  inbox_events: InboxEventsTable;
  audit_events: AuditEventsTable;
  roles: RolesTable;
  permissions: PermissionsTable;
  role_permissions: RolePermissionsTable;
  delegations: DelegationsTable;
  org_edges: OrgEdgesTable;
  org_closure: OrgClosureTable;
  module_activations: ModuleActivationsTable;
}
