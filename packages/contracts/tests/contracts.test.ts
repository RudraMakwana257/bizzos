import { generateUuidV7 } from '@bizzos/domain-kernel';
import { describe, expect, it } from 'vitest';
import {
  createTenantRequestSchema,
  eventEnvelopeV1Schema,
  formatProblemDetails,
  healthStatusSchema,
  tenantProvisioningResponseSchema,
  validateOpenApi31Document,
} from '../src/index.js';

describe('@bizzos/contracts', () => {
  it('validates CreateTenantRequest and rejects unknown fields', () => {
    const valid = createTenantRequestSchema.safeParse({
      name: 'Acme Industries',
      slug: 'acme-industries',
      legalCountryCode: 'IN',
      defaultCurrency: 'INR',
      timezone: 'Asia/Kolkata',
    });
    expect(valid.success).toBe(true);

    const withUnknownField = createTenantRequestSchema.safeParse({
      name: 'Acme Industries',
      slug: 'acme-industries',
      legalCountryCode: 'IN',
      defaultCurrency: 'INR',
      timezone: 'Asia/Kolkata',
      isAdmin: true,
    });
    expect(withUnknownField.success).toBe(false);
  });

  it('formats RFC 9457 ProblemDetails and rejects invalid status codes', () => {
    const problem = formatProblemDetails({
      type: 'https://bizzos.example.com/errors/validation',
      title: 'Validation Failed',
      status: 422,
      detail: 'One or more request fields failed validation.',
      code: 'VALIDATION_ERROR',
      correlationId: 'corr-123',
      errors: [{ field: 'slug', code: 'INVALID_FORMAT', message: 'Invalid slug' }],
    });

    expect(problem.status).toBe(422);
    expect(problem.errors).toHaveLength(1);

    expect(() =>
      formatProblemDetails({
        type: 'about:blank',
        title: 'OK',
        status: 200,
        detail: 'Not an error',
        code: 'OK',
        correlationId: 'corr-123',
      }),
    ).toThrow();
  });

  it('validates HealthStatus, TenantProvisioningResponse, EventEnvelopeV1, and OpenAPI 3.1', () => {
    const tenantId = generateUuidV7();
    const eventId = generateUuidV7();
    const now = new Date().toISOString();

    expect(
      healthStatusSchema.parse({
        status: 'ok',
        service: 'api',
        version: '0.1.0',
        timestamp: now,
        checks: { postgres: 'pass' },
      }).status,
    ).toBe('ok');

    expect(
      tenantProvisioningResponseSchema.parse({
        tenantId,
        status: 'provisioning',
        slug: 'acme-industries',
        correlationId: 'corr-123',
        createdAt: now,
      }).tenantId,
    ).toBe(tenantId);

    expect(
      eventEnvelopeV1Schema.parse({
        event_id: eventId,
        type: 'tenant.provisioning.requested',
        schema_version: 1,
        tenant_id: tenantId,
        placement_epoch: 1,
        aggregate_type: 'tenant',
        aggregate_id: tenantId,
        aggregate_version: 1,
        occurred_at: now,
        correlation_id: 'corr-123',
        producer: 'api',
        payload: { slug: 'acme-industries' },
      }).schema_version,
    ).toBe(1);

    const openApi = validateOpenApi31Document({
      openapi: '3.1.0',
      info: { title: 'Business OS API', version: '0.1.0' },
      paths: { '/api/v1/health': { get: { summary: 'Health check' } } },
    });
    expect(openApi.openapi).toBe('3.1.0');
  });
});
