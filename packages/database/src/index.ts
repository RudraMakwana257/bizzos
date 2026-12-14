export {
  createControlDb,
  createPgPool,
  createTenantDb,
  withTenantTransaction,
} from './client.js';
export { runMigrations, type MigrationResult } from './migrator.js';
export {
  PlacementError,
  PlacementInactiveError,
  PlacementNotFoundError,
  PlacementPoolRegistry,
  PlacementRefNotConfiguredError,
  PlacementRouter,
  type DatabaseRefResolver,
  type PlacementPoolRegistryOptions,
  type PlacementResolution,
} from './placement/index.js';
export {
  StalePlacementEpochError,
  TenantFencedError,
  withFencedTenantTransaction,
  type FencedTenantContext,
} from './tx/index.js';
export {
  IdempotencyConflictError,
  IdempotencyInProgressError,
  acquireIdempotencyKey,
  claimOutboxBatch,
  completeIdempotencyKey,
  failIdempotencyKey,
  insertOutboxEvent,
  markOutboxPublished,
  scheduleOutboxRetry,
  type AcquireIdempotencyInput,
  type AcquireIdempotencyResult,
  type NewOutboxEvent,
  type OutboxEventRow,
} from './outbox/index.js';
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
