import { describe, expect, it } from 'vitest';
import { REDACTED, createLogger, redactSecrets } from '../src/index.js';

describe('@bizzos/observability', () => {
  it('redacts nested secrets and PII without mutating input objects', () => {
    const input = {
      user: {
        id: 'u-1',
        password: 'super-secret-password',
        pan: 'ABCDE1234F',
        aadhaar: '1234-5678-9012',
      },
      headers: {
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
        cookie: 'session=xyz',
        'x-api-key': 'live_key_123',
      },
      nestedArray: [{ token: 'tok-123', label: 'safe' }],
      note: 'Auth header was Bearer my.jwt.token',
    };

    const snapshot = structuredClone(input);
    const redacted = redactSecrets(input);

    // Input must remain completely unmutated
    expect(input).toEqual(snapshot);

    expect(redacted.user.id).toBe('u-1');
    expect(redacted.user.password).toBe(REDACTED);
    expect(redacted.user.pan).toBe(REDACTED);
    expect(redacted.user.aadhaar).toBe(REDACTED);
    expect(redacted.headers.authorization).toBe(REDACTED);
    expect(redacted.headers.cookie).toBe(REDACTED);
    expect(redacted.headers['x-api-key']).toBe(REDACTED);
    expect(redacted.nestedArray[0]?.token).toBe(REDACTED);
    expect(redacted.nestedArray[0]?.label).toBe('safe');
    expect(redacted.note).toBe(`Auth header was Bearer ${REDACTED}`);
  });

  it('logs structured JSON with correlationId propagation and redacted metadata', () => {
    const lines: string[] = [];
    const rootLogger = createLogger({
      service: 'api',
      level: 'info',
      sink: (line) => lines.push(line),
    });

    const reqLogger = rootLogger.child({ correlationId: 'corr-999', tenantId: 'ten-1' });
    reqLogger.debug('should be filtered out');
    reqLogger.info('tenant created', {
      secret: 'top-secret',
      slug: 'acme',
    });

    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>;
    expect(parsed.level).toBe('info');
    expect(parsed.service).toBe('api');
    expect(parsed.correlationId).toBe('corr-999');
    expect(parsed.tenantId).toBe('ten-1');
    expect(parsed.message).toBe('tenant created');
    expect(parsed.secret).toBe(REDACTED);
    expect(parsed.slug).toBe('acme');
  });
});
