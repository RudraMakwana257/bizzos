import { describe, expect, it } from 'vitest';
import {
  REDACTED,
  createSpanEvent,
  createTraceContext,
  formatTraceparent,
  parseTraceparent,
  propagateTraceHeaders,
  resolveCorrelationId,
} from '../src/index.js';

const SAMPLE_TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736';
const SAMPLE_SPAN_ID = '00f067aa0ba902b7';

describe('@bizzos/observability trace', () => {
  it('parses valid W3C traceparent headers', () => {
    const sampled = parseTraceparent(`  00-${SAMPLE_TRACE_ID}-${SAMPLE_SPAN_ID}-01  `);
    expect(sampled).toEqual({
      version: '00',
      traceId: SAMPLE_TRACE_ID,
      spanId: SAMPLE_SPAN_ID,
      traceFlags: '01',
      sampled: true,
    });

    const unsampled = parseTraceparent(`00-${SAMPLE_TRACE_ID}-${SAMPLE_SPAN_ID}-00`);
    expect(unsampled?.sampled).toBe(false);
  });

  it('rejects malformed, zero, uppercase, or unsupported-version traceparent headers', () => {
    expect(parseTraceparent(undefined)).toBeNull();
    expect(parseTraceparent('')).toBeNull();
    expect(parseTraceparent('invalid')).toBeNull();
    expect(parseTraceparent(`01-${SAMPLE_TRACE_ID}-${SAMPLE_SPAN_ID}-01`)).toBeNull();
    expect(parseTraceparent(`00-00000000000000000000000000000000-${SAMPLE_SPAN_ID}-01`)).toBeNull();
    expect(parseTraceparent(`00-${SAMPLE_TRACE_ID}-0000000000000000-01`)).toBeNull();
    expect(parseTraceparent(`00-${SAMPLE_TRACE_ID.toUpperCase()}-${SAMPLE_SPAN_ID}-01`)).toBeNull();
    expect(parseTraceparent(`00-${SAMPLE_TRACE_ID}-${SAMPLE_SPAN_ID}-1`)).toBeNull();
  });

  it('generates root and child W3C trace contexts and formats traceparent', () => {
    const root = createTraceContext();
    expect(root.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(root.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(root.sampled).toBe(true);

    const formatted = formatTraceparent(root);
    expect(parseTraceparent(formatted)).toEqual(root);

    const child = createTraceContext(formatted, { sampled: false });
    expect(child.traceId).toBe(root.traceId);
    expect(child.spanId).not.toBe(root.spanId);
    expect(child.traceFlags).toBe('00');
    expect(child.sampled).toBe(false);
  });

  it('resolves and propagates correlation IDs from headers', () => {
    expect(resolveCorrelationId({ 'X-Correlation-Id': 'corr-123' })).toBe('corr-123');
    expect(resolveCorrelationId({ 'x-request-id': 'req-456' })).toBe('req-456');
    expect(
      resolveCorrelationId({ traceparent: `00-${SAMPLE_TRACE_ID}-${SAMPLE_SPAN_ID}-01` }),
    ).toBe(SAMPLE_TRACE_ID);

    const generated = resolveCorrelationId({});
    expect(generated).toMatch(/^[0-9a-f-]{36}$/);

    const ctx = createTraceContext(`00-${SAMPLE_TRACE_ID}-${SAMPLE_SPAN_ID}-01`);
    const outbound = propagateTraceHeaders(ctx, 'corr-out');
    expect(outbound.traceparent).toBe(formatTraceparent(ctx));
    expect(outbound['x-correlation-id']).toBe('corr-out');
  });

  it('creates structured span events with redacted secrets and duration', () => {
    const trace = createTraceContext(`00-${SAMPLE_TRACE_ID}-${SAMPLE_SPAN_ID}-01`);
    const attrs = {
      tenantId: 'ten-1',
      password: 'secret-value',
      headers: {
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9',
      },
      note: 'called with Bearer abc.def.ghi',
    };
    const snapshot = structuredClone(attrs);

    const event = createSpanEvent({
      name: 'db.query',
      trace,
      parentSpanId: SAMPLE_SPAN_ID,
      correlationId: 'corr-789',
      startTime: '2026-12-14T10:00:00.000Z',
      endTime: '2026-12-14T10:00:00.042Z',
      status: 'ok',
      attributes: attrs,
    });

    expect(attrs).toEqual(snapshot);
    expect(event.durationMs).toBe(42);
    expect(event.traceId).toBe(SAMPLE_TRACE_ID);
    expect(event.parentSpanId).toBe(SAMPLE_SPAN_ID);
    expect(event.correlationId).toBe('corr-789');
    expect(event.attributes?.tenantId).toBe('ten-1');
    expect(event.attributes?.password).toBe(REDACTED);
    expect((event.attributes?.headers as Record<string, unknown>).authorization).toBe(REDACTED);
    expect(event.attributes?.note).toBe(`called with Bearer ${REDACTED}`);
  });
});
