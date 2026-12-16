import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  oidcPkceStartResponseSchema,
  problemDetailsSchema,
  sessionSummarySchema,
  stepUpChallengeResponseSchema,
  stepUpVerifyResponseSchema,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { createApiApp } from '../src/app.factory.js';
import {
  type InMemoryMembershipAuthorityStore,
  MEMBERSHIP_AUTHORITY_STORE,
} from '../src/auth/auth.service.js';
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

describe('@bizzos/api OIDC PKCE, BFF sessions, step-up & revocation', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let memberships: InMemoryMembershipAuthorityStore;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    memberships = app.get(MEMBERSHIP_AUTHORITY_STORE);
  });

  afterAll(async () => {
    await app.close();
  });

  async function loginWithPkce(code: string, subject = 'sub-owner-1') {
    const fastify = app.getHttpAdapter().getInstance();
    const verifier = randomBytes(32).toString('base64url');
    const challenge = computePkceS256Challenge(verifier);

    const startRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/start',
      payload: {
        provider: 'okta',
        audience: 'workspace',
        redirectUri: 'https://app.bizzos.example.com/auth/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      },
    });
    expect(startRes.statusCode).toBe(200);
    const startBody = oidcPkceStartResponseSchema.parse(startRes.json());

    oidc.registerAuthCode(code, {
      subject,
      email: 'owner@acme.example.com',
      displayName: 'Acme Owner',
      mfaVerified: true,
      issuer: 'https://idp.bizzos.example.com',
      audience: 'workspace',
      nonce: startBody.nonce,
    });

    const cbRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: {
        code,
        state: startBody.state,
        codeVerifier: verifier,
      },
    });
    expect(cbRes.statusCode).toBe(200);
    const setCookie = String(cbRes.headers['set-cookie']);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');

    const rawBody = cbRes.json<Record<string, unknown>>();
    expect(rawBody['oidcAccessToken']).toBeUndefined();
    expect(rawBody['oidcRefreshToken']).toBeUndefined();

    const summary = sessionSummarySchema.parse(rawBody);
    const sid = extractCookieValue(cbRes.headers['set-cookie'], 'bizzos_sid');
    const csrf = String(cbRes.headers['x-csrf-token']);
    expect(sid.length).toBeGreaterThan(10);
    expect(csrf.length).toBeGreaterThan(10);

    return { summary, sid, csrf, startBody, verifier };
  }

  it('rejects non-allowlisted redirect URIs, PKCE mismatches, and state replays', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const verifier = randomBytes(32).toString('base64url');
    const challenge = computePkceS256Challenge(verifier);

    const badRedirect = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/start',
      payload: {
        provider: 'okta',
        audience: 'workspace',
        redirectUri: 'https://evil.example.com/steal',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      },
    });
    expect(badRedirect.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(badRedirect.json()).code).toBe('INVALID_REDIRECT_URI');

    const startRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/start',
      payload: {
        provider: 'okta',
        audience: 'workspace',
        redirectUri: 'https://app.bizzos.example.com/auth/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      },
    });
    const startBody = oidcPkceStartResponseSchema.parse(startRes.json());
    oidc.registerAuthCode('code-pkce-fail', {
      subject: 'sub-1',
      email: 'u@acme.example.com',
      displayName: 'U',
      mfaVerified: true,
      issuer: 'https://idp.bizzos.example.com',
      audience: 'workspace',
      nonce: startBody.nonce,
    });

    const badVerifierRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: {
        code: 'code-pkce-fail',
        state: startBody.state,
        codeVerifier: 'wrong-verifier-'.padEnd(43, 'x'),
      },
    });
    expect(badVerifierRes.statusCode).toBe(401);
    expect(problemDetailsSchema.parse(badVerifierRes.json()).code).toBe('PKCE_MISMATCH');

    // Replay of consumed state fails closed.
    const replayRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: {
        code: 'code-pkce-fail',
        state: startBody.state,
        codeVerifier: verifier,
      },
    });
    expect(replayRes.statusCode).toBe(401);
    expect(problemDetailsSchema.parse(replayRes.json()).code).toBe('INVALID_AUTH_STATE');
  });

  it('enforces CSRF, rotates sessions, and revokes all user sessions on rotated token replay', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { summary, sid, csrf } = await loginWithPkce('code-rotate-1', 'sub-rotate');

    // Missing CSRF token on state-changing rotate is rejected with 403.
    const noCsrfRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/sessions/rotate',
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(noCsrfRes.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(noCsrfRes.json()).code).toBe('CSRF_INVALID');

    // Valid rotation issues a new sessionId and new cookie.
    const rotateRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/sessions/rotate',
      headers: {
        cookie: `bizzos_sid=${sid}`,
        'x-csrf-token': csrf,
      },
    });
    expect(rotateRes.statusCode).toBe(200);
    const rotatedSummary = sessionSummarySchema.parse(rotateRes.json());
    expect(rotatedSummary.sessionId).not.toBe(summary.sessionId);
    const newSid = extractCookieValue(rotateRes.headers['set-cookie'], 'bizzos_sid');
    expect(newSid).not.toBe(sid);

    // Replaying the old rotated token triggers replay detection and revokes the new session too.
    const replayRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/sessions/rotate',
      headers: {
        cookie: `bizzos_sid=${sid}`,
        'x-csrf-token': csrf,
      },
    });
    expect(replayRes.statusCode).toBe(401);
    expect(problemDetailsSchema.parse(replayRes.json()).code).toBe('SESSION_REPLAY_DETECTED');

    const newSidAfterReplay = await fastify.inject({
      method: 'GET',
      url: '/api/v1/sessions/current',
      headers: { cookie: `bizzos_sid=${newSid}` },
    });
    expect(newSidAfterReplay.statusCode).toBe(401);
  });

  it('enforces step-up auth and immediate revocation across API/jobs/exports (T-FND-008, T-FND-012)', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { summary, sid, csrf } = await loginWithPkce('code-stepup-1', 'sub-admin');
    const tenantId = generateUuidV7();
    const targetUserId = generateUuidV7();

    memberships.setMembership({
      tenantId,
      userId: summary.userId,
      status: 'active',
      policyVersion: 1,
      permissions: ['exports:download', 'roles:manage'],
    });
    memberships.setMembership({
      tenantId,
      userId: targetUserId,
      status: 'active',
      policyVersion: 1,
      permissions: ['exports:download'],
    });

    // Sensitive revocation fails without fresh step-up.
    const noStepUp = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/memberships/revoke',
      headers: {
        cookie: `bizzos_sid=${sid}`,
        'x-csrf-token': csrf,
      },
      payload: { tenantId, userId: targetUserId },
    });
    expect(noStepUp.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(noStepUp.json()).code).toBe('STEP_UP_REQUIRED');

    // Complete step-up challenge.
    const chalRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/step-up/challenge',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { actionScope: 'privileged_role_change', method: 'passkey' },
    });
    expect(chalRes.statusCode).toBe(200);
    const chal = stepUpChallengeResponseSchema.parse(chalRes.json());

    const verifyRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/step-up/verify',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { challengeId: chal.challengeId, proof: 'valid-step-up-proof' },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(stepUpVerifyResponseSchema.parse(verifyRes.json()).verified).toBe(true);

    // Authority recheck succeeds at policyVersion 1.
    const okCheck = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/authority/recheck',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        tenantId,
        expectedPolicyVersion: 1,
        requiredPermission: 'exports:download',
      },
    });
    expect(okCheck.statusCode).toBe(200);

    // T-FND-008: policyVersion bump immediately invalidates stale authority.
    memberships.bumpPolicyVersion(tenantId, summary.userId);
    const staleCheck = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/authority/recheck',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        tenantId,
        expectedPolicyVersion: 1,
        requiredPermission: 'exports:download',
      },
    });
    expect(staleCheck.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(staleCheck.json()).code).toBe('STALE_POLICY_VERSION');

    // T-FND-012: revoking membership succeeds with step-up and marks target revoked.
    const revokeRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/memberships/revoke',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { tenantId, userId: targetUserId },
    });
    expect(revokeRes.statusCode).toBe(200);
    expect(revokeRes.json()).toEqual({ revoked: true, policyVersion: 2 });
  });
});
