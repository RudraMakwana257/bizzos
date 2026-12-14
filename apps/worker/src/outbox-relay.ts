import { type EventEnvelopeV1, eventEnvelopeV1Schema } from '@bizzos/contracts';
import {
  claimOutboxBatch,
  type createTenantDb,
  markOutboxPublished,
  type OutboxEventRow,
  withFencedTenantTransaction,
} from '@bizzos/database';
import { type Logger, createLogger } from '@bizzos/observability';
import type { Queue } from 'bullmq';

export type TenantDb = ReturnType<typeof createTenantDb>;

export interface OutboxRelayOptions {
  readonly db: TenantDb;
  readonly queue: Queue<EventEnvelopeV1>;
  readonly batchSize?: number;
  readonly maxAttempts?: number;
  readonly backoffDelayMs?: number;
  readonly logger?: Logger;
}

function toEventEnvelopeV1(row: OutboxEventRow): EventEnvelopeV1 {
  const rawTrace = row.trace_context;
  const traceContext =
    rawTrace !== null && typeof rawTrace['traceparent'] === 'string'
      ? {
          traceparent: rawTrace['traceparent'],
          ...(typeof rawTrace['tracestate'] === 'string'
            ? { tracestate: rawTrace['tracestate'] }
            : {}),
        }
      : undefined;

  return eventEnvelopeV1Schema.parse({
    event_id: row.event_id,
    type: row.type,
    schema_version: row.schema_version,
    tenant_id: row.tenant_id,
    placement_epoch: Number(row.placement_epoch),
    aggregate_type: row.aggregate_type,
    aggregate_id: row.aggregate_id,
    aggregate_version: row.aggregate_version,
    occurred_at: row.occurred_at.toISOString(),
    correlation_id: row.correlation_id,
    ...(row.causation_id !== null ? { causation_id: row.causation_id } : {}),
    producer: row.producer,
    payload: row.payload,
    ...(traceContext !== undefined ? { trace_context: traceContext } : {}),
  });
}

export class OutboxRelay {
  private readonly db: TenantDb;
  private readonly queue: Queue<EventEnvelopeV1>;
  private readonly batchSize: number;
  private readonly maxAttempts: number;
  private readonly backoffDelayMs: number;
  private readonly logger: Logger;

  constructor(options: OutboxRelayOptions) {
    this.db = options.db;
    this.queue = options.queue;
    this.batchSize = options.batchSize ?? 50;
    this.maxAttempts = options.maxAttempts ?? 5;
    this.backoffDelayMs = options.backoffDelayMs ?? 1_000;
    this.logger = options.logger ?? createLogger({ service: 'worker-outbox-relay' });
  }

  /**
   * Claims pending outbox rows under the tenant's placement epoch fence,
   * validates EventEnvelopeV1, enqueues onto BullMQ with deterministic jobId,
   * and marks rows published.
   */
  async relayTenantBatch(context: {
    readonly tenantId: string;
    readonly placementEpoch: string | bigint;
  }): Promise<number> {
    return withFencedTenantTransaction(
      this.db,
      { tenantId: context.tenantId, placementEpoch: context.placementEpoch },
      async (trx) => {
        const rows = await claimOutboxBatch(trx, { limit: this.batchSize });
        for (const row of rows) {
          const envelope = toEventEnvelopeV1(row);
          await this.queue.add(envelope.type, envelope, {
            jobId: `${envelope.tenant_id}__${envelope.event_id}`,
            attempts: this.maxAttempts,
            backoff: {
              type: 'exponential',
              delay: this.backoffDelayMs,
            },
            removeOnComplete: 100,
            removeOnFail: false,
          });
          await markOutboxPublished(trx, { tenantId: row.tenant_id, seqId: row.seq_id });
          this.logger.info('Outbox event relayed to queue', {
            tenantId: envelope.tenant_id,
            eventId: envelope.event_id,
            eventType: envelope.type,
            correlationId: envelope.correlation_id,
          });
        }
        return rows.length;
      },
    );
  }
}
