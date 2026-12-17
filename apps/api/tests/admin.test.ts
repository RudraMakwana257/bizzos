import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  oidcPkceStartResponseSchema,
  problemDetailsSchema,
  stepUpChallengeResponseSchema,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { AdminService } from '../src/admin/admin.service.js';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';

function extractCookieValue(setCookieHeader: string | string[] | undefined, name: string): string {
  const headers = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  for (const h of headers) {
    const match = h.match(new RegExp(`(?:^|,)\\s*${name}=([^;]+)`));
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return '';
}

describe('@bizzos/api Platform Admin & JIT Support Access (MOD-030, SEC-07)', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let adminService: AdminService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    adminService = app.get(AdminService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function loginAs(
    code: string,
    subject: string,
    audience: 'admin' | 'workspace',
    mfaVerified = true,
  ) {
    const fastify = app.getHttpAdapter().getInstance();
    const verifier = randomBytes(32).toString('base64url');
    const challenge = computePkceS256Challenge(verifier);

    const startRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/start',
      payload: {
        provider: 'okta',
        audience,
        redirectUri: 'https://app.bizzos.example.com/auth/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      },
    });
    const startBody = oidcPkceStartResponseSchema.parse(startRes.json());
    oidc.registerAuthCode(code, {
      subject,
      email: `${subject}@bizzos.example.com`,
      displayName: subject,
      mfaVerified,
      issuer: 'https://idp.bizzos.example.com',
      audience,
      nonce: startBody.nonce,
    });

    const cbRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: { code, state: startBody.state, codeVerifier: verifier },
    });
    return {
      sid: extractCookieValue(cbRes.headers['set-cookie'], 'bizzos_sid'),
      csrf: String(cbRes.headers['x-csrf-token']),
    };
  }

  it('rejects non-admin audiences, unverified MFA, and missing step-up auth', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const tenantId = generateUuidV7();

    const workspaceUser = await loginAs('admin-test-ws', 'ws-user', 'workspace', true);
    const wsRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/admin/support-grants',
      headers: { cookie: `bizzos_sid=${workspaceUser.sid}`, 'x-csrf-token': workspaceUser.csrf },
      payload: {
        tenantId,
        caseId: 'CASE-100',
        reason: 'Investigate sync failure',
        ttlMinutes: 30,
        allowedScope: 'read_diagnostics',
      },
    });
    expect(wsRes.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(wsRes.json()).code).toBe('ADMIN_AUDIENCE_REQUIRED');

    const noMfaAdmin = await loginAs('admin-test-nomfa', 'admin-nomfa', 'admin', false);
    const noMfaRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/admin/support-grants',
      headers: { cookie: `bizzos_sid=${noMfaAdmin.sid}`, 'x-csrf-token': noMfaAdmin.csrf },
      payload: {
        tenantId,
        caseId: 'CASE-101',
        reason: 'Investigate sync failure',
        ttlMinutes: 30,
        allowedScope: 'read_diagnostics',
      },
    });
    expect(noMfaRes.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(noMfaRes.json()).code).toBe('MFA_REQUIRED');

    const mfaAdmin = await loginAs('admin-test-nostep', 'admin-nostep', 'admin', true);
    const noStepRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/admin/support-grants',
      headers: { cookie: `bizzos_sid=${mfaAdmin.sid}`, 'x-csrf-token': mfaAdmin.csrf },
      payload: {
        tenantId,
        caseId: 'CASE-102',
        reason: 'Investigate sync failure',
        ttlMinutes: 30,
        allowedScope: 'read_diagnostics',
      },
    });
    expect(noStepRes.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(noStepRes.json()).code).toBe('STEP_UP_REQUIRED');
  });

  it('enforces case-scoped JIT grants, TTL expiry, lifecycle controls, trial extensions, and tamper-evident audit chain', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const tenantA = generateUuidV7();
    const tenantB = generateUuidV7();
    const operator = await loginAs('admin-test-ok', 'support-op-1', 'admin', true);

    // Complete step-up for support_elevation
    const chalRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/step-up/challenge',
      headers: { cookie: `bizzos_sid=${operator.sid}`, 'x-csrf-token': operator.csrf },
      payload: { actionScope: 'support_elevation', method: 'passkey' },
    });
    const chal = stepUpChallengeResponseSchema.parse(chalRes.json());
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/step-up/verify',
      headers: { cookie: `bizzos_sid=${operator.sid}`, 'x-csrf-token': operator.csrf },
      payload: { challengeId: chal.challengeId, proof: 'valid-step-up-proof' },
    });

    // Grant case-scoped JIT support access for tenantA
    const grantRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/admin/support-grants',
      headers: { cookie: `bizzos_sid=${operator.sid}`, 'x-csrf-token': operator.csrf },
      payload: {
        tenantId: tenantA,
        caseId: 'CASE-2026-042',
        reason: 'Customer requested webhook delivery diagnostics',
        ttlMinutes: 30,
        allowedScope: 'read_diagnostics',
      },
    });
    expect(grantRes.statusCode).toBe(201);
    const grant = grantRes.json<{ grantId: string; caseId: string; expiresAt: string }>();
    expect(grant.caseId).toBe('CASE-2026-042');

    // Allowed read on tenantA while active
    const diagA = await fastify.inject({
      method: 'GET',
      url: `/api/v1/admin/tenants/${tenantA}/diagnostics?grantId=${grant.grantId}`,
      headers: { cookie: `bizzos_sid=${operator.sid}` },
    });
    expect(diagA.statusCode).toBe(200);
    expect(diagA.json<{ caseId: string }>().caseId).toBe('CASE-2026-042');

    // Cross-tenant read on tenantB using tenantA's grant fails closed
    const diagB = await fastify.inject({
      method: 'GET',
      url: `/api/v1/admin/tenants/${tenantB}/diagnostics?grantId=${grant.grantId}`,
      headers: { cookie: `bizzos_sid=${operator.sid}` },
    });
    expect(diagB.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(diagB.json()).code).toBe('JIT_SCOPE_MISMATCH');

    // TTL expiry check: reading after expiresAt fails closed with JIT_GRANT_EXPIRED
    const firstAudit = adminService.listAuditEvents(tenantA)[0];
    expect(firstAudit).toBeDefined();
    expect(() =>
      adminService.readCaseScopedDiagnostics({
        operatorId: firstAudit?.operatorId ?? '',
        grantId: grant.grantId,
        tenantId: tenantA,
        now: new Date(new Date(grant.expiresAt).getTime() + 1000),
      }),
    ).toThrow(/expired/i);

    // Explicit revocation prevents further reads via API
    const revokeRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/admin/support-grants/${grant.grantId}/revoke`,
      headers: { cookie: `bizzos_sid=${operator.sid}`, 'x-csrf-token': operator.csrf },
    });
    expect(revokeRes.statusCode).toBe(200);

    const afterRevoke = await fastify.inject({
      method: 'GET',
      url: `/api/v1/admin/tenants/${tenantA}/diagnostics?grantId=${grant.grantId}`,
      headers: { cookie: `bizzos_sid=${operator.sid}` },
    });
    expect(afterRevoke.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(afterRevoke.json()).code).toBe('JIT_GRANT_EXPIRED');

    // Tenant lifecycle suspend/reactivate + audited trial extension
    const suspendRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/admin/tenants/${tenantA}/suspend`,
      headers: { cookie: `bizzos_sid=${operator.sid}`, 'x-csrf-token': operator.csrf },
      payload: { reason: 'Abuse investigation ticket #99' },
    });
    expect(suspendRes.statusCode).toBe(200);
    expect(suspendRes.json<{ status: string }>().status).toBe('suspended');

    const reactivateRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/admin/tenants/${tenantA}/reactivate`,
      headers: { cookie: `bizzos_sid=${operator.sid}`, 'x-csrf-token': operator.csrf },
      payload: { reason: 'Investigation cleared #99' },
    });
    expect(reactivateRes.statusCode).toBe(200);
    expect(reactivateRes.json<{ status: string }>().status).toBe('active');

    const extendRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/admin/tenants/${tenantA}/trial-extensions`,
      headers: { cookie: `bizzos_sid=${operator.sid}`, 'x-csrf-token': operator.csrf },
      payload: {
        productKind: 'platform',
        extendDays: 14,
        reason: 'Approved enterprise onboarding extension',
      },
    });
    expect(extendRes.statusCode).toBe(200);
    expect(extendRes.json<{ extendDays: number }>().extendDays).toBe(14);

    // Audit chain is intact and contains all actions
    const auditRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/admin/audit-events?tenantId=${tenantA}`,
      headers: { cookie: `bizzos_sid=${operator.sid}` },
    });
    expect(auditRes.statusCode).toBe(200);
    const auditBody = auditRes.json<{ events: Array<{ action: string }>; chainValid: boolean }>();
    expect(auditBody.chainValid).toBe(true);
    expect(auditBody.events.map((e) => e.action)).toEqual([
      'admin.jit_support.grant',
      'admin.jit_support.read',
      'admin.jit_support.read',
      'admin.jit_support.revoke',
      'admin.jit_support.read',
      'admin.tenant.suspend',
      'admin.tenant.reactivate',
      'admin.trial.extend',
    ]);
  });
});
