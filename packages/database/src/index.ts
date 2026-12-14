export {
  createControlDb,
  createPgPool,
  createTenantDb,
  withTenantTransaction,
} from './client.js';
export { runMigrations, type MigrationResult } from './migrator.js';
export type {
  AuditEventsTable,
  ControlDatabase,
  IdempotencyKeysTable,
  IdentitiesTable,
  InboxEventsTable,
  LegalEntitiesTable,
  OperationalUnitsTable,
  OutboxEventsTable,
  TenantDatabase,
  TenantMembershipsTable,
  TenantPlacementFenceTable,
  TenantPlacementsTable,
  TenantsTable,
  UsersTable,
} from './types/index.js';
