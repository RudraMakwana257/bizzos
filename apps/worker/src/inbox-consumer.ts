import { type EventEnvelopeV1, eventEnvelopeV1Schema } from '@bizzos/contracts';
import { type createTenantDb, withFencedTenantTransaction } from '@bizzos/database';
import { type Logger, createLogger } from '@bizzos/observability';
import { type Job, Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';

type TenantDb = ReturnType<typeof createTenantDb>;
type TenantTrx = Parameters<Parameters<typeof withFencedTenantTransaction>[2]>[0];

export type EventHandler = (trx: TenantTrx, envelope: EventEnvelopeV1) => Promise<void>;

export interface DeadLetterRecord {
  readonly status: 'DEAD_LETTER';
  readonly originalQueue: string;
  readonly originalJobId: string | undefined;
  readonly consumer: string;
  readonly envelope: EventEnvelopeV1;
  readonly attemptsMade: number;
  readonly errorMessage: string;
  readonly failedAt: string;
}

export type ConsumeResult =
  | { readonly status: 'processed'; readonly eventId: string }
  | { readonly status: 'duplicate'; readonly eventId: string };

export interface InboxConsumerWorkerOptions {
  readonly queueName: string;
  readonly consumerName: string;
  readonly connection: Redis;
  readonly resolveDb: (tenantId: string) => Promise<TenantDb> | TenantDb;
  readonly handler: EventHandler;
  readonly concurrency?: number;
  readonly logger?: Logger;
}

export class InboxConsumerWorker {
  readonly worker: Worker<EventEnvelopeV1, ConsumeResult>;
  readonly dlqQueue: Queue<DeadLetterRecord>;
  private readonly consumerName: string;
  private readonly resolveDb: InboxConsumerWorkerOptions['resolveDb'];
  private readonly handler: EventHandler;
  private readonly logger: Logger;

  constructor(options: InboxConsumerWorkerOptions) {
    this.consumerName = options.consumerName;
    this.resolveDb = options.resolveDb;
    this.handler = options.handler;
    this.logger = options.logger ?? createLogger({ service: 'worker-inbox-consumer' });

    this.dlqQueue = new Queue<DeadLetterRecord>(`${options.queueName}-dlq`, {
      connection: options.connection,
    });

    this.worker = new Worker<EventEnvelopeV1, ConsumeResult>(
      options.queueName,
      async (job) => this.processJob(job),
      {
        connection: options.connection,
        concurrency: options.concurrency ?? 4,
      },
    );

    this.worker.on('failed', (job, error) => {
      if (!job) {
        return;
      }
      const maxAttempts = job.opts.attempts ?? 1;
      if (job.attemptsMade >= maxAttempts) {
        const record: DeadLetterRecord = {
          status: 'DEAD_LETTER',
          originalQueue: options.queueName,
          originalJobId: job.id,
          consumer: this.consumerName,
          envelope: job.data,
          attemptsMade: job.attemptsMade,
          errorMessage: error.message,
          failedAt: new Date().toISOString(),
        };
        void this.dlqQueue.add('dead-letter', record, {
          jobId: `${job.data.tenant_id}__${job.data.event_id}__dlq`,
        });
        this.logger.error('Job exhausted retries and moved to DEAD_LETTER', {
          tenantId: job.data.tenant_id,
          eventId: job.data.event_id,
          correlationId: job.data.correlation_id,
          attemptsMade: job.attemptsMade,
          errorMessage: error.message,
        });
      }
    });
  }

  private async processJob(job: Job<EventEnvelopeV1>): Promise<ConsumeResult> {
    const envelope = eventEnvelopeV1Schema.parse(job.data);
    const db = await this.resolveDb(envelope.tenant_id);

    return withFencedTenantTransaction(
      db,
      {
        tenantId: envelope.tenant_id,
        placementEpoch: BigInt(envelope.placement_epoch),
      },
      async (trx) => {
        const inserted = await trx
          .insertInto('inbox_events')
          .values({
            tenant_id: envelope.tenant_id,
            consumer: this.consumerName,
            event_id: envelope.event_id,
          })
          .onConflict((oc) => oc.columns(['tenant_id', 'consumer', 'event_id']).doNothing())
          .returning(['event_id'])
          .executeTakeFirst();

        if (!inserted) {
          this.logger.info('Duplicate event skipped by inbox deduplication', {
            tenantId: envelope.tenant_id,
            eventId: envelope.event_id,
            consumer: this.consumerName,
            correlationId: envelope.correlation_id,
          });
          return { status: 'duplicate', eventId: envelope.event_id };
        }

        await this.handler(trx, envelope);

        this.logger.info('Event processed by inbox consumer', {
          tenantId: envelope.tenant_id,
          eventId: envelope.event_id,
          consumer: this.consumerName,
          correlationId: envelope.correlation_id,
        });
        return { status: 'processed', eventId: envelope.event_id };
      },
    );
  }

  async close(): Promise<void> {
    await this.worker.close();
    await this.dlqQueue.close();
  }
}
