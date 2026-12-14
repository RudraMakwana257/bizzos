import {
  createTraceContext,
  propagateTraceHeaders,
  resolveCorrelationId,
  type TraceContext,
} from '@bizzos/observability';

export interface ApiRequestContext {
  correlationId: string;
  trace: TraceContext;
}

export interface RequestWithHeaders {
  headers: Record<string, string | string[] | undefined>;
}

const REQUEST_CONTEXT_KEY = Symbol('bizzos.api.requestContext');

type RequestWithContext = RequestWithHeaders & {
  [REQUEST_CONTEXT_KEY]?: ApiRequestContext;
};

/**
 * Resolves and attaches correlationId + W3C trace context to an incoming request.
 */
export function attachRequestContext(request: RequestWithHeaders): {
  context: ApiRequestContext;
  headers: Record<string, string>;
} {
  const correlationId = resolveCorrelationId(request.headers);
  const rawTraceparent = request.headers['traceparent'];
  const traceparent = Array.isArray(rawTraceparent) ? rawTraceparent[0] : rawTraceparent;
  const trace = createTraceContext(traceparent);
  const context: ApiRequestContext = { correlationId, trace };

  (request as RequestWithContext)[REQUEST_CONTEXT_KEY] = context;
  return {
    context,
    headers: propagateTraceHeaders(trace, correlationId),
  };
}

/**
 * Reads the attached request context or derives a fallback correlationId.
 */
export function getRequestContext(request: RequestWithHeaders): ApiRequestContext {
  const existing = (request as RequestWithContext)[REQUEST_CONTEXT_KEY];
  if (existing) {
    return existing;
  }
  return attachRequestContext(request).context;
}
