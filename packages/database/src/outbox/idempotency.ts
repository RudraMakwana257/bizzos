import type { Transaction } from 'kysely';
import type { TenantDatabase } from '../types/index.js';

export class IdempotencyConflictError extends Error {
  readonly operation: string;
  readonly idempotencyKey: string;

  constructor(operation: string, idempotencyKey: string) {
    super(
      `Idempotency conflict for operation "${operation}" and key "${idempotencyKey}": request hash mismatch`,
    );
    this.name = 'IdempotencyConflictError';
    this.operation = operation;
    this.idempotencyKey = idempotencyKey;
  }
}

export class IdempotencyInProgressError extends Error {
  readonly operation: string;
  readonly idempotencyKey: string;

  constructor(operation: string, idempotencyKey: string) {
    super(
      `Idempotent request for operation "${operation}" and key "${idempotencyKey}" is currently in progress`,
    );
    this.name = 'IdempotencyInProgressError';
    this.operation = operation;
    this.idempotencyKey = idempotencyKey;
  }
}

export interface AcquireIdempotencyInput {
  readonly tenantId: string;
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly requestHash: string;
  readonly expiresAt: Date;
}

export type AcquireIdempotencyResult =
  | { readonly outcome: 'acquired' }
  | {
      readonly outcome: 'replay';
      readonly responseStatus: number;
      readonly responseBody: Record<string, unknown> | null;
    };

export async function acquireIdempotencyKey(
  trx: Transaction<TenantDatabase>,
  input: AcquireIdempotencyInput,
): Promise<AcquireIdempotencyResult> {
  const inserted = await trx
    .insertInto('idempotency_keys')
    .values({
      tenant_id: input.tenantId,
      operation: input.operation,
      idempotency_key: input.idempotencyKey,
      request_hash: input.requestHash,
      status: 'in_progress',
      response_status: null,
      response_body: null,
      expires_at: input.expiresAt,
    })
    .onConflict((oc) => oc.columns(['tenant_id', 'operation', 'idempotency_key']).doNothing())
    .returning(['idempotency_key'])
    .executeTakeFirst();

  if (inserted) {
    return { outcome: 'acquired' };
  }

  const existing = await trx
    .selectFrom('idempotency_keys')
    .select(['request_hash', 'status', 'response_status', 'response_body'])
    .where('tenant_id', '=', input.tenantId)
    .where('operation', '=', input.operation)
    .where('idempotency_key', '=', input.idempotencyKey)
    .forUpdate()
    .executeTakeFirst();

  if (!existing) {
    throw new Error('Failed to load existing idempotency key after conflict');
  }

  if (existing.request_hash !== input.requestHash) {
    throw new IdempotencyConflictError(input.operation, input.idempotencyKey);
  }

  if (existing.status === 'completed') {
    return {
      outcome: 'replay',
      responseStatus: existing.response_status ?? 200,
      responseBody: existing.response_body,
    };
  }

  if (existing.status === 'in_progress') {
    throw new IdempotencyInProgressError(input.operation, input.idempotencyKey);
  }

  // Previous attempt failed: allow retry by resetting to in_progress.
  await trx
    .updateTable('idempotency_keys')
    .set({ status: 'in_progress', expires_at: input.expiresAt })
    .where('tenant_id', '=', input.tenantId)
    .where('operation', '=', input.operation)
    .where('idempotency_key', '=', input.idempotencyKey)
    .execute();

  return { outcome: 'acquired' };
}

export async function completeIdempotencyKey(
  trx: Transaction<TenantDatabase>,
  input: {
    readonly tenantId: string;
    readonly operation: string;
    readonly idempotencyKey: string;
    readonly responseStatus: number;
    readonly responseBody: Record<string, unknown> | null;
  },
): Promise<void> {
  await trx
    .updateTable('idempotency_keys')
    .set({
      status: 'completed',
      response_status: input.responseStatus,
      response_body: input.responseBody,
    })
    .where('tenant_id', '=', input.tenantId)
    .where('operation', '=', input.operation)
    .where('idempotency_key', '=', input.idempotencyKey)
    .execute();
}

export async function failIdempotencyKey(
  trx: Transaction<TenantDatabase>,
  input: {
    readonly tenantId: string;
    readonly operation: string;
    readonly idempotencyKey: string;
  },
): Promise<void> {
  await trx
    .updateTable('idempotency_keys')
    .set({ status: 'failed' })
    .where('tenant_id', '=', input.tenantId)
    .where('operation', '=', input.operation)
    .where('idempotency_key', '=', input.idempotencyKey)
    .execute();
}
