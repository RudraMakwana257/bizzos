import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

export const traceContextSchema = z.strictObject({
  traceparent: z.string().min(1),
  tracestate: z.string().min(1).optional(),
});

export type TraceContext = z.infer<typeof traceContextSchema>;

export const eventEnvelopeV1Schema = z.strictObject({
  event_id: z.string().regex(UUID_V7_REGEX, 'event_id must be a valid UUIDv7'),
  type: z.string().min(1),
  schema_version: z.literal(1),
  tenant_id: z.string().regex(UUID_V7_REGEX, 'tenant_id must be a valid UUIDv7'),
  placement_epoch: z.number().int().nonnegative(),
  aggregate_type: z.string().min(1),
  aggregate_id: z.string().min(1),
  aggregate_version: z.number().int().positive(),
  occurred_at: z.string().datetime(),
  correlation_id: z.string().min(1),
  causation_id: z.string().min(1).optional(),
  producer: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  trace_context: traceContextSchema.optional(),
});

export type EventEnvelopeV1 = z.infer<typeof eventEnvelopeV1Schema>;
