import type { Selectable, Transaction } from 'kysely';
import type { OutboxEventsTable, TenantDatabase } from '../types/index.js';

export type OutboxEventRow = Selectable<OutboxEventsTable>;

export interface NewOutboxEvent {
  readonly tenantId: string;
  readonly eventId: string;
  readonly type: string;
  readonly schemaVersion: number;
  readonly placementEpoch: string | bigint;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly aggregateVersion: number;
  readonly occurredAt: Date;
  readonly correlationId: string;
  readonly causationId?: string | null;
  readonly producer: string;
  readonly payload: Record<string, unknown>;
  readonly traceContext?: Record<string, unknown> | null;
}

export async function insertOutboxEvent(
  trx: Transaction<TenantDatabase>,
  event: NewOutboxEvent,
): Promise<OutboxEventRow> {
  return trx
    .insertInto('outbox_events')
    .values({
      tenant_id: event.tenantId,
      event_id: event.eventId,
      type: event.type,
      schema_version: event.schemaVersion,
      placement_epoch: BigInt(event.placementEpoch).toString(),
      aggregate_type: event.aggregateType,
      aggregate_id: event.aggregateId,
      aggregate_version: event.aggregateVersion,
      occurred_at: event.occurredAt,
      correlation_id: event.correlationId,
      causation_id: event.causationId ?? null,
      producer: event.producer,
      payload: event.payload,
      trace_context: event.traceContext ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export async function claimOutboxBatch(
  trx: Transaction<TenantDatabase>,
  options: { readonly limit: number; readonly now?: Date },
): Promise<OutboxEventRow[]> {
  const cutoff = options.now ?? new Date();
  return trx
    .selectFrom('outbox_events')
    .selectAll()
    .where('status', '=', 'pending')
    .where('next_attempt_at', '<=', cutoff)
    .orderBy('seq_id', 'asc')
    .limit(options.limit)
    .forUpdate()
    .skipLocked()
    .execute();
}

export async function markOutboxPublished(
  trx: Transaction<TenantDatabase>,
  input: { readonly tenantId: string; readonly seqId: string },
): Promise<void> {
  await trx
    .updateTable('outbox_events')
    .set({ status: 'published' })
    .where('tenant_id', '=', input.tenantId)
    .where('seq_id', '=', input.seqId)
    .execute();
}

export async function scheduleOutboxRetry(
  trx: Transaction<TenantDatabase>,
  input: {
    readonly tenantId: string;
    readonly seqId: string;
    readonly attempts: number;
    readonly nextAttemptAt: Date;
    readonly deadLetter?: boolean;
  },
): Promise<void> {
  await trx
    .updateTable('outbox_events')
    .set({
      status: input.deadLetter === true ? 'dead_letter' : 'pending',
      attempts: input.attempts,
      next_attempt_at: input.nextAttemptAt,
    })
    .where('tenant_id', '=', input.tenantId)
    .where('seq_id', '=', input.seqId)
    .execute();
}
