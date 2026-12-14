import { randomBytes, randomUUID } from 'node:crypto';
import { redactSecrets } from './redaction.js';

const TRACE_ID_RE = /^[0-9a-f]{32}$/;
const SPAN_ID_RE = /^[0-9a-f]{16}$/;
const FLAGS_RE = /^[0-9a-f]{2}$/;
const ZERO_TRACE_ID = '00000000000000000000000000000000';
const ZERO_SPAN_ID = '0000000000000000';

export interface TraceContext {
  version: '00';
  traceId: string;
  spanId: string;
  traceFlags: string;
  sampled: boolean;
}

export interface CreateTraceOptions {
  sampled?: boolean;
}

export interface TraceSpanEvent {
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  correlationId?: string;
  startTime: string;
  endTime?: string;
  durationMs?: number;
  status: 'ok' | 'error';
  attributes?: Record<string, unknown>;
}

export interface CreateSpanEventInput {
  name: string;
  trace: TraceContext;
  parentSpanId?: string;
  correlationId?: string;
  startTime?: Date | string;
  endTime?: Date | string;
  status?: 'ok' | 'error';
  attributes?: Record<string, unknown>;
}

function generateNonZeroHex(bytes: number, zeroValue: string): string {
  let hex = randomBytes(bytes).toString('hex');
  while (hex === zeroValue) {
    hex = randomBytes(bytes).toString('hex');
  }
  return hex;
}

/**
 * Parses a W3C Trace Context `traceparent` header (`00-<traceId>-<spanId>-<flags>`).
 * Returns `null` for missing or malformed headers.
 */
export function parseTraceparent(header: string | null | undefined): TraceContext | null {
  if (!header) {
    return null;
  }

  const parts = header.trim().split('-');
  if (parts.length !== 4) {
    return null;
  }

  const [version, traceId, spanId, traceFlags] = parts;
  if (
    version !== '00' ||
    !traceId ||
    !TRACE_ID_RE.test(traceId) ||
    traceId === ZERO_TRACE_ID ||
    !spanId ||
    !SPAN_ID_RE.test(spanId) ||
    spanId === ZERO_SPAN_ID ||
    !traceFlags ||
    !FLAGS_RE.test(traceFlags)
  ) {
    return null;
  }

  return {
    version: '00',
    traceId,
    spanId,
    traceFlags,
    sampled: (Number.parseInt(traceFlags, 16) & 0x01) === 1,
  };
}

/**
 * Formats a W3C `traceparent` header string.
 */
export function formatTraceparent(
  ctx: Pick<TraceContext, 'traceId' | 'spanId'> & {
    traceFlags?: string;
    sampled?: boolean;
  },
): string {
  if (!TRACE_ID_RE.test(ctx.traceId) || ctx.traceId === ZERO_TRACE_ID) {
    throw new Error('Invalid W3C traceId');
  }
  if (!SPAN_ID_RE.test(ctx.spanId) || ctx.spanId === ZERO_SPAN_ID) {
    throw new Error('Invalid W3C spanId');
  }

  const flags = ctx.traceFlags ?? (ctx.sampled === false ? '00' : '01');
  if (!FLAGS_RE.test(flags)) {
    throw new Error('Invalid W3C traceFlags');
  }

  return `00-${ctx.traceId}-${ctx.spanId}-${flags}`;
}

/**
 * Creates a new child (or root) W3C trace context with a fresh span ID.
 */
export function createTraceContext(
  parent?: TraceContext | string | null,
  options?: CreateTraceOptions,
): TraceContext {
  const parsedParent = typeof parent === 'string' ? parseTraceparent(parent) : (parent ?? null);
  const traceId = parsedParent?.traceId ?? generateNonZeroHex(16, ZERO_TRACE_ID);
  const spanId = generateNonZeroHex(8, ZERO_SPAN_ID);

  let traceFlags = parsedParent?.traceFlags ?? '01';
  if (options?.sampled !== undefined) {
    const base = Number.parseInt(traceFlags, 16);
    const updated = options.sampled ? base | 0x01 : base & ~0x01;
    traceFlags = updated.toString(16).padStart(2, '0');
  }

  return {
    version: '00',
    traceId,
    spanId,
    traceFlags,
    sampled: (Number.parseInt(traceFlags, 16) & 0x01) === 1,
  };
}

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  targetName: string,
): string | undefined {
  const target = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== target) {
      continue;
    }
    const raw = Array.isArray(value) ? value[0] : value;
    const trimmed = raw?.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return undefined;
}

/**
 * Resolves a correlation ID from incoming headers (`x-correlation-id`, `x-request-id`,
 * or `traceparent` traceId), falling back to a provided ID or a new UUID.
 */
export function resolveCorrelationId(
  headers?: Record<string, string | string[] | undefined> | null,
  fallback?: string,
): string {
  if (headers) {
    const explicit = readHeader(headers, 'x-correlation-id') ?? readHeader(headers, 'x-request-id');
    if (explicit) {
      return explicit;
    }

    const trace = parseTraceparent(readHeader(headers, 'traceparent'));
    if (trace) {
      return trace.traceId;
    }
  }

  return fallback?.trim() || randomUUID();
}

/**
 * Builds outbound propagation headers for W3C traceparent and correlation ID.
 */
export function propagateTraceHeaders(
  ctx: TraceContext,
  correlationId?: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    traceparent: formatTraceparent(ctx),
  };
  const trimmedCorr = correlationId?.trim();
  if (trimmedCorr) {
    headers['x-correlation-id'] = trimmedCorr;
  }
  return headers;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Creates a structured span/event record with secret-redacted attributes.
 */
export function createSpanEvent(input: CreateSpanEventInput): TraceSpanEvent {
  const startIso =
    input.startTime !== undefined ? toIsoString(input.startTime) : new Date().toISOString();
  const event: TraceSpanEvent = {
    name: input.name,
    traceId: input.trace.traceId,
    spanId: input.trace.spanId,
    startTime: startIso,
    status: input.status ?? 'ok',
  };

  if (input.parentSpanId !== undefined) {
    event.parentSpanId = input.parentSpanId;
  }
  if (input.correlationId !== undefined) {
    event.correlationId = input.correlationId;
  }
  if (input.endTime !== undefined) {
    const endIso = toIsoString(input.endTime);
    event.endTime = endIso;
    event.durationMs = Math.max(0, Date.parse(endIso) - Date.parse(startIso));
  }
  if (input.attributes !== undefined) {
    event.attributes = redactSecrets(input.attributes);
  }

  return event;
}
