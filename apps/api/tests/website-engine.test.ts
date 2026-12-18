import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { oidcPkceStartResponseSchema, problemDetailsSchema } from '@bizzos/contracts';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import { WebsiteService } from '../src/website/website.service.js';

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

describe('@bizzos/api Website Engine (MOD-008, SEC-14, §26.1)', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let websiteService: WebsiteService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    websiteService = app.get(WebsiteService);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function loginAndSwitchTenant(code: string, subject: string, slug: string) {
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
    const startBody = oidcPkceStartResponseSchema.parse(startRes.json());
    oidc.registerAuthCode(code, {
      subject,
      email: `${subject}@acme.example.com`,
      displayName: subject,
      mfaVerified: true,
      issuer: 'https://idp.bizzos.example.com',
      audience: 'workspace',
      nonce: startBody.nonce,
    });

    const cbRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: { code, state: startBody.state, codeVerifier: verifier },
    });
    const sid = extractCookieValue(cbRes.headers['set-cookie'], 'bizzos_sid');
    const csrf = String(cbRes.headers['x-csrf-token']);

    const tRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: { cookie: `bizzos_sid=${sid}` },
      payload: {
        name: slug,
        slug,
        legalCountryCode: 'IN',
        defaultCurrency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });
    const { tenantId } = tRes.json<{ tenantId: string }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });

    return { tenantId, sid, csrf };
  }

  it('enforces DNS ownership challenge, unique hostname binding, and stale takeover prevention (SEC-14)', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const tenantA = await loginAndSwitchTenant('web-dom-a', 'web-owner-a', 'acme-web-a');
    const tenantB = await loginAndSwitchTenant('web-dom-b', 'web-owner-b', 'acme-web-b');

    const siteA = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/websites',
        headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
        payload: { name: 'Store A', slug: 'store-a' },
      })
    ).json<{ id: string }>();

    const siteB = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/websites',
        headers: { cookie: `bizzos_sid=${tenantB.sid}`, 'x-csrf-token': tenantB.csrf },
        payload: { name: 'Store B', slug: 'store-b' },
      })
    ).json<{ id: string }>();

    // Tenant A requests domain challenge
    const chalRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/domains/challenge',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { websiteId: siteA.id, hostname: 'Shop.AcmeA.com' },
    });
    expect(chalRes.statusCode).toBe(201);
    const domain = chalRes.json<{ id: string; verificationToken: string; hostname: string }>();
    expect(domain.hostname).toBe('shop.acmea.com');

    // Unverified domain cannot resolve publicly
    const unverifiedResolve = await fastify.inject({
      method: 'GET',
      url: '/api/v1/websites/public/resolve?hostname=shop.acmea.com',
    });
    expect(unverifiedResolve.statusCode).toBe(404);

    // Tenant B cannot hijack the same active hostname
    const hijackRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/domains/challenge',
      headers: { cookie: `bizzos_sid=${tenantB.sid}`, 'x-csrf-token': tenantB.csrf },
      payload: { websiteId: siteB.id, hostname: 'shop.acmea.com' },
    });
    expect(hijackRes.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(hijackRes.json()).code).toBe('HOSTNAME_ALREADY_BOUND');

    // Wrong TXT record fails verification
    const wrongTxt = await fastify.inject({
      method: 'POST',
      url: `/api/v1/websites/domains/${domain.id}/verify`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { txtRecord: 'bizzos-verify=wrong' },
    });
    expect(wrongTxt.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(wrongTxt.json()).code).toBe('DNS_CHALLENGE_MISMATCH');

    // Correct TXT record verifies domain
    const okTxt = await fastify.inject({
      method: 'POST',
      url: `/api/v1/websites/domains/${domain.id}/verify`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { txtRecord: domain.verificationToken },
    });
    expect(okTxt.statusCode).toBe(200);
    expect(okTxt.json<{ status: string }>().status).toBe('verified');

    // Releasing domain allows Tenant B to claim it cleanly (no stale takeover)
    await fastify.inject({
      method: 'POST',
      url: `/api/v1/websites/domains/${domain.id}/release`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
    });
    const claimAfterRelease = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/domains/challenge',
      headers: { cookie: `bizzos_sid=${tenantB.sid}`, 'x-csrf-token': tenantB.csrf },
      payload: { websiteId: siteB.id, hostname: 'shop.acmea.com' },
    });
    expect(claimAfterRelease.statusCode).toBe(201);
  });

  it('isolates drafts from public storefronts, blocks unsafe scripts, and supports atomic publish + rollback', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { tenantId, sid, csrf } = await loginAndSwitchTenant(
      'web-pub-1',
      'web-pub-owner',
      'acme-pub',
    );

    const site = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/websites',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: { name: 'Pub Store', slug: 'pub-store' },
      })
    ).json<{ id: string }>();

    const domain = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/websites/domains/challenge',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: { websiteId: site.id, hostname: 'pub.acme.example.com' },
      })
    ).json<{ id: string; verificationToken: string }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/websites/domains/${domain.id}/verify`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { txtRecord: domain.verificationToken },
    });

    // Reject unsafe <script> content in component props
    const unsafeRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/pages/draft',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        websiteId: site.id,
        slug: '/home',
        title: 'Home',
        expectedVersion: 0,
        componentTree: [
          { blockId: 'hero-1', type: 'text', props: { html: '<script>alert(1)</script>' } },
        ],
      },
    });
    expect(unsafeRes.statusCode).toBe(422);
    expect(problemDetailsSchema.parse(unsafeRes.json()).code).toBe('UNSAFE_COMPONENT_CONTENT');

    // Save valid draft v1 -> not yet published, so public resolve returns 404
    const draft1 = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/pages/draft',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        websiteId: site.id,
        slug: '/home',
        title: 'Home v1',
        expectedVersion: 0,
        componentTree: [{ blockId: 'hero-1', type: 'text', props: { heading: 'Welcome v1' } }],
      },
    });
    expect(draft1.statusCode).toBe(200);

    const beforePublish = await fastify.inject({
      method: 'GET',
      url: '/api/v1/websites/public/resolve?hostname=pub.acme.example.com',
    });
    expect(beforePublish.statusCode).toBe(404);

    // Publish v1 -> immutable publication 1 + cache purge
    const pub1Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/publish',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { websiteId: site.id },
    });
    expect(pub1Res.statusCode).toBe(200);
    const pub1 = pub1Res.json<{ id: string; version: number }>();
    expect(pub1.version).toBe(1);

    // Save draft v2 -> public storefront MUST still serve v1 (draft never public)
    const draft2 = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/pages/draft',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        websiteId: site.id,
        slug: '/home',
        title: 'Home v2 Draft',
        expectedVersion: 1,
        componentTree: [{ blockId: 'hero-1', type: 'text', props: { heading: 'Draft v2' } }],
      },
    });
    expect(draft2.statusCode).toBe(200);

    const resolveWhileDraft2 = await fastify.inject({
      method: 'GET',
      url: '/api/v1/websites/public/resolve?hostname=pub.acme.example.com',
    });
    expect(resolveWhileDraft2.statusCode).toBe(200);
    expect(
      resolveWhileDraft2.json<{ publication: { version: number; pages: Array<{ title: string }> } }>()
        .publication,
    ).toMatchObject({
      version: 1,
      pages: [{ title: 'Home v1' }],
    });

    // Publish v2 -> public switches to v2, cacheEpoch increments
    const pub2Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/publish',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { websiteId: site.id },
    });
    expect(pub2Res.json<{ version: number }>().version).toBe(2);

    const resolveV2 = await fastify.inject({
      method: 'GET',
      url: '/api/v1/websites/public/resolve?hostname=pub.acme.example.com',
    });
    expect(resolveV2.headers['x-bizzos-cache-epoch']).toBe('2');
    expect(
      resolveV2.json<{ publication: { version: number; pages: Array<{ title: string }> } }>()
        .publication.pages[0]?.title,
    ).toBe('Home v2 Draft');

    // One-click rollback to pub1 -> public serves v1 again, cache purged (cacheEpoch = 3)
    const rollbackRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/websites/rollback',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { websiteId: site.id, publicationId: pub1.id },
    });
    expect(rollbackRes.statusCode).toBe(200);

    const resolveAfterRollback = await fastify.inject({
      method: 'GET',
      url: '/api/v1/websites/public/resolve?hostname=pub.acme.example.com',
    });
    expect(resolveAfterRollback.headers['x-bizzos-cache-epoch']).toBe('3');
    expect(
      resolveAfterRollback.json<{ publication: { id: string; version: number } }>().publication,
    ).toMatchObject({ id: pub1.id, version: 1 });

    expect(websiteService.getPurgeHistory(tenantId, site.id)).toHaveLength(3);
  });
});
