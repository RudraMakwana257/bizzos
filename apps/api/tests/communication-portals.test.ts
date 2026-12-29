import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { oidcPkceStartResponseSchema } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import { CommunicationService } from '../src/communication/communication.service.js';
import { PortalsService } from '../src/portals/portals.service.js';
import { SESSION_STORE, type SessionStore } from '../src/sessions/session.store.js';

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

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

describe('@bizzos/api MOD-021 Communication & MOD-026 Stakeholder Portals', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let communication: CommunicationService;
  let portals: PortalsService;
  let sessions: SessionStore;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    communication = app.get(CommunicationService);
    portals = app.get(PortalsService);
    sessions = app.get(SESSION_STORE);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function loginUser(
    code: string,
    subject: string,
    audience: 'workspace' | 'portal' = 'workspace',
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
      email: `${subject}@acme.example.com`,
      displayName: subject,
      mfaVerified: true,
      issuer: 'https://idp.bizzos.example.com',
      audience,
      nonce: startBody.nonce,
    });

    const cbRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: { code, state: startBody.state, codeVerifier: verifier },
    });
    const sid = extractCookieValue(cbRes.headers['set-cookie'], 'bizzos_sid');
    const csrf = String(cbRes.headers['x-csrf-token']);
    const session = await sessions.findActiveByRawToken(sid);
    if (!session) {
      throw new Error('Expected active session after OIDC callback');
    }
    return { sid, csrf, userId: session.userId };
  }

  async function createTenantAndSwitch(code: string, subject: string, slug: string) {
    const fastify = app.getHttpAdapter().getInstance();
    const auth = await loginUser(code, subject, 'workspace');

    const tRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: { cookie: `bizzos_sid=${auth.sid}` },
      payload: {
        name: slug,
        slug,
        legalCountryCode: 'US',
        defaultCurrency: 'USD',
        timezone: 'UTC',
      },
    });
    const { tenantId } = tRes.json<{ tenantId: string }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${auth.sid}`, 'x-csrf-token': auth.csrf },
    });

    return { ...auth, tenantId };
  }

  it('enforces channel membership revocation, recipient fanout exclusion, and notification preference opt-out', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const owner = await createTenantAndSwitch('comm-owner', 'comm-owner-sub', 'comm-tenant-1');

    // Create two more users and switch them to owner's tenant via session store for test setup
    const member1 = await loginUser('comm-m1', 'comm-m1-sub', 'workspace');
    const member2 = await loginUser('comm-m2', 'comm-m2-sub', 'workspace');
    const m1Session = await sessions.findActiveByRawToken(member1.sid);
    const m2Session = await sessions.findActiveByRawToken(member2.sid);
    if (!m1Session || !m2Session) {
      throw new Error('Expected active sessions');
    }
    await sessions.setActiveTenant(m1Session.sessionId, owner.tenantId);
    await sessions.setActiveTenant(m2Session.sessionId, owner.tenantId);

    // Owner creates private channel
    const chRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/communication/channels',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: {
        name: 'Audit Committee',
        slug: 'audit-committee',
        channelType: 'private',
      },
    });
    expect(chRes.statusCode).toBe(201);
    const channelId = chRes.json<{ id: string }>().id;

    // Add member1 and member2
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/communication/channels/members',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { channelId, userId: member1.userId, role: 'member' },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/communication/channels/members',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { channelId, userId: member2.userId, role: 'member' },
    });

    // member2 opts out of in_app notifications for channel_messages
    const prefRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/communication/notification-preferences',
      headers: { cookie: `bizzos_sid=${member2.sid}`, 'x-csrf-token': member2.csrf },
      payload: {
        userId: member2.userId,
        category: 'channel_messages',
        inAppEnabled: false,
        emailEnabled: true,
        digestFrequency: 'immediate',
      },
    });
    expect(prefRes.statusCode).toBe(200);

    // Owner posts message -> fanout reaches member1, NOT member2 (opted out)
    const msg1Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/communication/messages',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: {
        channelId,
        body: 'Initial audit briefing',
        idempotencyKey: 'msg-comm-001',
      },
    });
    expect(msg1Res.statusCode).toBe(201);
    const msg1Body = msg1Res.json<{ fanoutRecipients: string[] }>();
    expect(msg1Body.fanoutRecipients).toEqual([member1.userId]);
    expect(communication.listNotificationsForUser(owner.tenantId, member2.userId)).toHaveLength(0);

    // Revoke member1 -> immediately blocked from reading/posting and excluded from fanout
    const revokeRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/communication/channels/${channelId}/members/${member1.userId}/revoke`,
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: { reason: 'Left committee' },
    });
    expect(revokeRes.statusCode).toBe(200);

    const revokedRead = await fastify.inject({
      method: 'GET',
      url: `/api/v1/communication/channels/${channelId}/messages`,
      headers: { cookie: `bizzos_sid=${member1.sid}` },
    });
    expect(revokedRead.statusCode).toBe(403);
    expect(revokedRead.json<{ code: string }>().code).toBe('CHANNEL_ACCESS_REVOKED');

    const revokedWrite = await fastify.inject({
      method: 'POST',
      url: '/api/v1/communication/messages',
      headers: { cookie: `bizzos_sid=${member1.sid}`, 'x-csrf-token': member1.csrf },
      payload: {
        channelId,
        body: 'Should be blocked',
        idempotencyKey: 'msg-comm-revoked',
      },
    });
    expect(revokedWrite.statusCode).toBe(403);

    const msg2Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/communication/messages',
      headers: { cookie: `bizzos_sid=${owner.sid}`, 'x-csrf-token': owner.csrf },
      payload: {
        channelId,
        body: 'Post-revocation update',
        idempotencyKey: 'msg-comm-002',
      },
    });
    expect(msg2Res.statusCode).toBe(201);
    expect(msg2Res.json<{ fanoutRecipients: string[] }>().fanoutRecipients).toEqual([]);
  });

  it('enforces external portal grant isolation, revocation, cross-audience denial, and cross-tenant isolation', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const tenantA = await createTenantAndSwitch('portal-admin-a', 'portal-admin-a-sub', 'portal-ta');
    const tenantB = await createTenantAndSwitch('portal-admin-b', 'portal-admin-b-sub', 'portal-tb');

    // Create an external portal-audience user session scoped to tenantA
    const extAuth = await loginUser('portal-ext-1', 'portal-ext-1-sub', 'portal');
    const extSession = await sessions.findActiveByRawToken(extAuth.sid);
    if (!extSession) {
      throw new Error('Expected portal session');
    }
    await sessions.setActiveTenant(extSession.sessionId, tenantA.tenantId);

    // Cross-audience denial: external portal token cannot access internal workspace endpoints
    const portalOnComm = await fastify.inject({
      method: 'GET',
      url: '/api/v1/communication/channels',
      headers: { cookie: `bizzos_sid=${extAuth.sid}` },
    });
    expect(portalOnComm.statusCode).toBe(403);
    expect(portalOnComm.json<{ code: string }>().code).toBe('AUDIENCE_FORBIDDEN');

    const portalOnConfigs = await fastify.inject({
      method: 'GET',
      url: '/api/v1/portals/configs',
      headers: { cookie: `bizzos_sid=${extAuth.sid}` },
    });
    expect(portalOnConfigs.statusCode).toBe(403);
    expect(portalOnConfigs.json<{ code: string }>().code).toBe('AUDIENCE_FORBIDDEN');

    // Workspace admin creates AUDITOR portal config
    const cfgRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/portals/configs',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        stakeholderType: 'AUDITOR',
        slug: 'external-auditor-portal',
        branding: {
          displayName: 'Tenant A Auditor Portal',
          primaryColor: '#1E293B',
        },
        allowedModules: ['MOD-022'],
      },
    });
    expect(cfgRes.statusCode).toBe(201);
    const portalConfigId = cfgRes.json<{ id: string }>().id;

    // Cross-tenant denial: Tenant B cannot create a membership on Tenant A's portal config
    const crossTenantMembership = await fastify.inject({
      method: 'POST',
      url: '/api/v1/portals/memberships',
      headers: { cookie: `bizzos_sid=${tenantB.sid}`, 'x-csrf-token': tenantB.csrf },
      payload: {
        portalConfigId,
        userId: extAuth.userId,
        stakeholderType: 'AUDITOR',
      },
    });
    expect(crossTenantMembership.statusCode).toBe(404);

    // Invite and accept invitation -> external membership
    const invTokenHash = sha256('portal-invite-secret');
    const invRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/portals/invitations',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        portalConfigId,
        email: 'auditor@firm.example.com',
        stakeholderType: 'AUDITOR',
        tokenHash: invTokenHash,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });
    expect(invRes.statusCode).toBe(201);
    const invitationId = invRes.json<{ id: string }>().id;

    const { membership } = portals.acceptInvitation(
      tenantA.tenantId,
      invitationId,
      extAuth.userId,
      invTokenHash,
    );

    const grantedDocId = generateUuidV7();
    const ungrantedDocId = generateUuidV7();
    const expiredDocId = generateUuidV7();

    // Grant active resource + an already-expired resource
    const grantRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/portals/grants',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        externalMembershipId: membership.id,
        resourceType: 'document',
        resourceId: grantedDocId,
        scope: 'download',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });
    expect(grantRes.statusCode).toBe(201);
    const grantId = grantRes.json<{ id: string }>().id;

    await fastify.inject({
      method: 'POST',
      url: '/api/v1/portals/grants',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        externalMembershipId: membership.id,
        resourceType: 'document',
        resourceId: expiredDocId,
        scope: 'read',
        expiresAt: new Date(Date.now() - 10_000).toISOString(),
      },
    });

    // External user sees ONLY the active non-expired grant
    const listRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/portals/external/${portalConfigId}/resources`,
      headers: { cookie: `bizzos_sid=${extAuth.sid}` },
    });
    expect(listRes.statusCode).toBe(200);
    const items = listRes.json<{ items: { resourceId: string }[] }>().items;
    expect(items).toHaveLength(1);
    expect(items[0]?.resourceId).toBe(grantedDocId);

    // Allowed check passes; ungranted & expired fail with 403
    const okCheck = await fastify.inject({
      method: 'POST',
      url: `/api/v1/portals/external/${portalConfigId}/check`,
      headers: { cookie: `bizzos_sid=${extAuth.sid}`, 'x-csrf-token': extAuth.csrf },
      payload: { resourceType: 'document', resourceId: grantedDocId, scope: 'download' },
    });
    expect(okCheck.statusCode).toBe(200);

    const ungrantedCheck = await fastify.inject({
      method: 'POST',
      url: `/api/v1/portals/external/${portalConfigId}/check`,
      headers: { cookie: `bizzos_sid=${extAuth.sid}`, 'x-csrf-token': extAuth.csrf },
      payload: { resourceType: 'document', resourceId: ungrantedDocId, scope: 'read' },
    });
    expect(ungrantedCheck.statusCode).toBe(403);

    const expiredCheck = await fastify.inject({
      method: 'POST',
      url: `/api/v1/portals/external/${portalConfigId}/check`,
      headers: { cookie: `bizzos_sid=${extAuth.sid}`, 'x-csrf-token': extAuth.csrf },
      payload: { resourceType: 'document', resourceId: expiredDocId, scope: 'read' },
    });
    expect(expiredCheck.statusCode).toBe(403);

    // Revoke grant -> check immediately denied (403)
    await fastify.inject({
      method: 'POST',
      url: `/api/v1/portals/grants/${grantId}/revoke`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { reason: 'Document removed from scope' },
    });
    const afterGrantRevoke = await fastify.inject({
      method: 'POST',
      url: `/api/v1/portals/external/${portalConfigId}/check`,
      headers: { cookie: `bizzos_sid=${extAuth.sid}`, 'x-csrf-token': extAuth.csrf },
      payload: { resourceType: 'document', resourceId: grantedDocId, scope: 'download' },
    });
    expect(afterGrantRevoke.statusCode).toBe(403);

    // Revoke external membership -> listing external resources immediately blocked (403)
    await fastify.inject({
      method: 'POST',
      url: `/api/v1/portals/memberships/${membership.id}/revoke`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { reason: 'Audit engagement ended' },
    });
    const afterMemberRevoke = await fastify.inject({
      method: 'GET',
      url: `/api/v1/portals/external/${portalConfigId}/resources`,
      headers: { cookie: `bizzos_sid=${extAuth.sid}` },
    });
    expect(afterMemberRevoke.statusCode).toBe(403);
    expect(afterMemberRevoke.json<{ code: string }>().code).toBe('PORTAL_MEMBERSHIP_REVOKED');
  });
});
