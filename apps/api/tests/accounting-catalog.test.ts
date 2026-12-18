import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { oidcPkceStartResponseSchema, problemDetailsSchema } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import { CatalogService } from '../src/catalog/catalog.service.js';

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

describe('@bizzos/api Catalog, Tax & Double-Entry Accounting (MOD-005, 009, 010, T-FND-006)', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let catalogService: CatalogService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    catalogService = app.get(CatalogService);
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

  it('preserves historical price/unit snapshots and resolves effective-dated tax rules', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { tenantId, sid, csrf } = await loginAndSwitchTenant(
      'cat-tax-1',
      'cat-owner',
      'acme-cat-tax',
    );

    const unitRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/catalog/units',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { code: 'KG', name: 'Kilogram', precisionScale: 3 },
    });
    expect(unitRes.statusCode).toBe(201);
    const unitId = unitRes.json<{ id: string }>().id;

    // Create product at t1 with price 100.00
    const t1 = new Date('2026-01-01T00:00:00.000Z');
    const product = catalogService.createProduct(
      tenantId,
      {
        sku: 'RICE-1KG',
        name: 'Basmati Rice',
        productType: 'goods',
        baseUnitId: unitId,
        trackInventory: true,
        defaultPrice: '100.00',
        currencyCode: 'INR',
      },
      t1,
    );

    // Update price at t2 to 125.00
    const t2 = new Date('2026-06-01T00:00:00.000Z');
    catalogService.updateProductPrice(tenantId, product.id, '125.00', t2);

    // Querying snapshot at t1 still returns 100.00 and unit KG!
    const snapT1 = await fastify.inject({
      method: 'GET',
      url: `/api/v1/catalog/products/${product.id}/price-snapshot?asOf=2026-03-01T00:00:00.000Z`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(snapT1.statusCode).toBe(200);
    expect(snapT1.json<{ price: string; unitCode: string }>()).toMatchObject({
      price: '100.00',
      unitCode: 'KG',
    });

    // Querying snapshot at t2+ returns 125.00
    const snapT2 = await fastify.inject({
      method: 'GET',
      url: `/api/v1/catalog/products/${product.id}/price-snapshot?asOf=2026-07-01T00:00:00.000Z`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(snapT2.json<{ price: string }>().price).toBe('125.00');

    // Effective-dated tax rules: 12% until 2026-06-30, 18% from 2026-07-01
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/tax/rules',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        code: 'GST_FOOD',
        name: 'GST 12%',
        jurisdiction: 'IN',
        taxType: 'gst',
        ratePercent: '12.00',
        validFrom: '2026-01-01',
        validTo: '2026-06-30',
      },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/tax/rules',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        code: 'GST_FOOD',
        name: 'GST 18%',
        jurisdiction: 'IN',
        taxType: 'gst',
        ratePercent: '18.00',
        validFrom: '2026-07-01',
      },
    });

    const taxMay = await fastify.inject({
      method: 'GET',
      url: '/api/v1/tax/resolve?code=GST_FOOD&jurisdiction=IN&asOfDate=2026-05-15&taxableAmount=100.00',
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(taxMay.statusCode).toBe(200);
    expect(taxMay.json<{ taxAmount: string }>().taxAmount).toBe('12.000000');

    const taxAug = await fastify.inject({
      method: 'GET',
      url: '/api/v1/tax/resolve?code=GST_FOOD&jurisdiction=IN&asOfDate=2026-08-01&taxableAmount=100.00',
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(taxAug.json<{ taxAmount: string }>().taxAmount).toBe('18.000000');
  });

  it('enforces balanced journals, immutable posted entries, reversals, and closed periods (T-FND-006)', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { sid, csrf } = await loginAndSwitchTenant('acc-1', 'acc-owner', 'acme-acc');
    const legalEntityId = generateUuidV7();

    const cashId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/accounts',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          code: '1000',
          name: 'Cash',
          accountType: 'asset',
          currencyCode: 'INR',
        },
      })
    ).json<{ id: string }>().id;

    const revId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/accounts',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          code: '4000',
          name: 'Sales Revenue',
          accountType: 'revenue',
          currencyCode: 'INR',
        },
      })
    ).json<{ id: string }>().id;

    const periodId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/periods',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          periodKey: '2026-12',
          startsOn: '2026-12-01',
          endsOn: '2026-12-31',
        },
      })
    ).json<{ id: string }>().id;

    // Unbalanced draft cannot be posted
    const unbalancedDraft = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/journals',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          fiscalPeriodId: periodId,
          entryDate: '2026-12-18',
          sourceType: 'sale',
          sourceId: generateUuidV7(),
          postingKey: 'unbal-1',
          lines: [
            { accountId: cashId, debit: '100.00', credit: '0', currencyCode: 'INR' },
            { accountId: revId, debit: '0', credit: '90.00', currencyCode: 'INR' },
          ],
        },
      })
    ).json<{ id: string }>().id;

    const postUnbal = await fastify.inject({
      method: 'POST',
      url: `/api/v1/accounting/journals/${unbalancedDraft}/post`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });
    expect(postUnbal.statusCode).toBe(422);
    expect(problemDetailsSchema.parse(postUnbal.json()).code).toBe('JOURNAL_UNBALANCED');

    // Balanced draft posts cleanly
    const balancedId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/journals',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          fiscalPeriodId: periodId,
          entryDate: '2026-12-18',
          sourceType: 'sale',
          sourceId: generateUuidV7(),
          postingKey: 'sale-100',
          lines: [
            { accountId: cashId, debit: '100.00', credit: '0', currencyCode: 'INR' },
            { accountId: revId, debit: '0', credit: '100.00', currencyCode: 'INR' },
          ],
        },
      })
    ).json<{ id: string }>().id;

    const postBal = await fastify.inject({
      method: 'POST',
      url: `/api/v1/accounting/journals/${balancedId}/post`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });
    expect(postBal.statusCode).toBe(200);
    expect(postBal.json<{ status: string }>().status).toBe('posted');

    // T-FND-006: posted journal cannot be edited
    const editPosted = await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/accounting/journals/${balancedId}`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { memo: 'Tampered memo' },
    });
    expect(editPosted.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(editPosted.json()).code).toBe('JOURNAL_IMMUTABLE');

    // Reverse posted journal -> creates equal-and-opposite posted entry & links original
    const revRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/accounting/journals/${balancedId}/reverse`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { reason: 'Customer canceled before fulfillment' },
    });
    expect(revRes.statusCode).toBe(200);
    const revBody = revRes.json<{
      original: { status: string; reversedByEntryId: string };
      reversal: { id: string; status: string };
    }>();
    expect(revBody.original.status).toBe('reversed');
    expect(revBody.original.reversedByEntryId).toBe(revBody.reversal.id);
    expect(revBody.reversal.status).toBe('posted');

    // Trial balance remains balanced (100 Dr + 100 Cr per account after reversal)
    const tbRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/accounting/trial-balance?legalEntityId=${legalEntityId}`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(tbRes.statusCode).toBe(200);
    expect(tbRes.json<{ balanced: boolean; totalDebit: string }>()).toMatchObject({
      balanced: true,
      totalDebit: '200.000000',
    });

    // T-FND-006: closing period rejects subsequent posting
    await fastify.inject({
      method: 'POST',
      url: `/api/v1/accounting/periods/${periodId}/close`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { lock: true },
    });

    const closedDraftId = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/journals',
        headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
        payload: {
          legalEntityId,
          fiscalPeriodId: periodId,
          entryDate: '2026-12-20',
          sourceType: 'sale',
          sourceId: generateUuidV7(),
          postingKey: 'sale-closed-1',
          lines: [
            { accountId: cashId, debit: '50.00', credit: '0', currencyCode: 'INR' },
            { accountId: revId, debit: '0', credit: '50.00', currencyCode: 'INR' },
          ],
        },
      })
    ).json<{ id: string }>().id;

    const postClosed = await fastify.inject({
      method: 'POST',
      url: `/api/v1/accounting/journals/${closedDraftId}/post`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });
    expect(postClosed.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(postClosed.json()).code).toBe('FISCAL_PERIOD_CLOSED');
  });
});
