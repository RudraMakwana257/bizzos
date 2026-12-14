import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  healthStatusSchema,
  problemDetailsSchema,
  tenantProvisioningResponseSchema,
} from '@bizzos/contracts';
import { parseTraceparent } from '@bizzos/observability';
import { createApiApp } from '../src/app.factory.js';

describe('@bizzos/api integration', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 HealthStatus for GET /api/v1/health/live and /ready', async () => {
    const fastify = app.getHttpAdapter().getInstance();

    const liveRes = await fastify.inject({ method: 'GET', url: '/api/v1/health/live' });
    expect(liveRes.statusCode).toBe(200);
    const liveBody = healthStatusSchema.parse(liveRes.json());
    expect(liveBody.status).toBe('ok');
    expect(liveBody.service).toBe('api');

    const readyRes = await fastify.inject({ method: 'GET', url: '/api/v1/health/ready' });
    expect(readyRes.statusCode).toBe(200);
    const readyBody = healthStatusSchema.parse(readyRes.json());
    expect(readyBody.status).toBe('ok');
    expect(readyBody.service).toBe('api');
  });

  it('creates a pending tenant (202) and propagates correlationId and W3C traceparent', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
    const parentSpanId = '00f067aa0ba902b7';

    const res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: {
        'x-correlation-id': 'corr-api-202',
        traceparent: `00-${traceId}-${parentSpanId}-01`,
      },
      payload: {
        name: 'Acme Retail Pvt Ltd',
        slug: 'acme-retail',
        legalCountryCode: 'IN',
        defaultCurrency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });

    expect(res.statusCode).toBe(202);
    expect(res.headers['x-correlation-id']).toBe('corr-api-202');

    const outboundTrace = parseTraceparent(String(res.headers['traceparent'] ?? ''));
    expect(outboundTrace?.traceId).toBe(traceId);
    expect(outboundTrace?.spanId).not.toBe(parentSpanId);

    const parsed = tenantProvisioningResponseSchema.parse(res.json());
    expect(parsed.status).toBe('pending');
    expect(parsed.slug).toBe('acme-retail');
    expect(parsed.correlationId).toBe('corr-api-202');
  });

  it('rejects unknown fields with RFC 9457 application/problem+json', async () => {
    const fastify = app.getHttpAdapter().getInstance();

    const res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: {
        'x-correlation-id': 'corr-strict-400',
      },
      payload: {
        name: 'Beta Corp',
        slug: 'beta-corp',
        legalCountryCode: 'US',
        defaultCurrency: 'USD',
        timezone: 'America/New_York',
        unexpectedField: 'should-be-rejected',
      },
    });

    expect(res.statusCode).toBe(400);
    expect(String(res.headers['content-type'])).toContain('application/problem+json');
    expect(res.headers['x-correlation-id']).toBe('corr-strict-400');

    const problem = problemDetailsSchema.parse(res.json());
    expect(problem.status).toBe(400);
    expect(problem.code).toBe('VALIDATION_ERROR');
    expect(problem.correlationId).toBe('corr-strict-400');
    expect(problem.errors?.some((e) => e.field.includes('unexpectedField'))).toBe(true);
  });

  it('returns 409 ProblemDetails on duplicate tenant slug and 404 ProblemDetails on unknown routes', async () => {
    const fastify = app.getHttpAdapter().getInstance();

    const dupRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: { 'x-correlation-id': 'corr-dup-409' },
      payload: {
        name: 'Acme Duplicate',
        slug: 'acme-retail',
        legalCountryCode: 'IN',
        defaultCurrency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });

    expect(dupRes.statusCode).toBe(409);
    expect(String(dupRes.headers['content-type'])).toContain('application/problem+json');
    const dupProblem = problemDetailsSchema.parse(dupRes.json());
    expect(dupProblem.code).toBe('CONFLICT');
    expect(dupProblem.correlationId).toBe('corr-dup-409');

    const notFoundRes = await fastify.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
      headers: { 'x-correlation-id': 'corr-404' },
    });

    expect(notFoundRes.statusCode).toBe(404);
    expect(String(notFoundRes.headers['content-type'])).toContain('application/problem+json');
    const notFoundProblem = problemDetailsSchema.parse(notFoundRes.json());
    expect(notFoundProblem.code).toBe('NOT_FOUND');
    expect(notFoundProblem.correlationId).toBe('corr-404');
  });
});
