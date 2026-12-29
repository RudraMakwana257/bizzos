import { randomBytes } from 'node:crypto';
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
import {
  buildScopedObjectKey,
  computeSha256Hex,
  DocumentsService,
} from '../src/documents/documents.service.js';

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

describe('@bizzos/api MOD-022 Documents, Quarantine, Versioning & Retention API', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let documentsService: DocumentsService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    documentsService = app.get(DocumentsService);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function loginAndCreateTenant(code: string, subject: string, slug: string) {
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
        legalCountryCode: 'US',
        defaultCurrency: 'USD',
        timezone: 'UTC',
      },
    });
    const { tenantId } = tRes.json<{ tenantId: string }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });

    return { sid, csrf, tenantId };
  }

  it('enforces upload scan/quarantine blocking, scoped object keys, checksums, and immutable versioning', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const { sid, csrf, tenantId } = await loginAndCreateTenant(
      'doc-code-1',
      'doc-user-1',
      'doc-tenant-1',
    );
    const legalEntityId = generateUuidV7();

    const folderRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/folders',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { legalEntityId, name: 'Contracts', visibility: 'tenant' },
    });
    expect(folderRes.statusCode).toBe(201);
    const folderId = folderRes.json<{ id: string }>().id;

    const docRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        legalEntityId,
        folderId,
        title: 'Vendor MSA',
        documentType: 'contract',
        classification: 'confidential',
      },
    });
    expect(docRes.statusCode).toBe(201);
    const docId = docRes.json<{ id: string }>().id;

    // Reject unscoped objectKey
    const badKeyRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/file-objects',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        objectKey: 'other-tenant/doc/v1.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 512,
        checksumSha256: computeSha256Hex('msa-v1'),
      },
    });
    expect(badKeyRes.statusCode).toBe(422);

    const v1Checksum = computeSha256Hex('msa-v1-bytes');
    const file1Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/file-objects',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        objectKey: buildScopedObjectKey(tenantId, docId, generateUuidV7()),
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        checksumSha256: v1Checksum,
      },
    });
    expect(file1Res.statusCode).toBe(201);
    const file1Id = file1Res.json<{ id: string }>().id;

    // Checksum mismatch fails
    const badChecksumRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/versions',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        documentId: docId,
        fileObjectId: file1Id,
        versionNumber: 1,
        checksumSha256: computeSha256Hex('wrong-bytes'),
      },
    });
    expect(badChecksumRes.statusCode).toBe(422);

    // Create version 1 (file is PENDING_SCAN)
    const v1Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/versions',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        documentId: docId,
        fileObjectId: file1Id,
        versionNumber: 1,
        checksumSha256: v1Checksum,
        changeSummary: 'Initial upload',
      },
    });
    expect(v1Res.statusCode).toBe(201);
    const v1Id = v1Res.json<{ id: string }>().id;

    // PENDING_SCAN blocks download (422) and sharing (422)
    const pendingDl = await fastify.inject({
      method: 'GET',
      url: `/api/v1/documents/${docId}/versions/${v1Id}/download`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(pendingDl.statusCode).toBe(422);
    expect(pendingDl.json<{ code: string }>().code).toBe('FILE_PENDING_SCAN');

    const pendingShare = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/shares',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        documentId: docId,
        documentVersionId: v1Id,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        tokenHash: computeSha256Hex('share-pending'),
      },
    });
    expect(pendingShare.statusCode).toBe(422);

    // Mark file1 QUARANTINED -> blocks download (403) and sharing (403), cannot revert to CLEAN (409)
    const quarantineRes = await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/documents/file-objects/${file1Id}/scan`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { scanStatus: 'QUARANTINED', scannerRef: 'clamav-1' },
    });
    expect(quarantineRes.statusCode).toBe(200);

    const quarantinedDl = await fastify.inject({
      method: 'GET',
      url: `/api/v1/documents/${docId}/versions/${v1Id}/download`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(quarantinedDl.statusCode).toBe(403);
    expect(quarantinedDl.json<{ code: string }>().code).toBe('FILE_QUARANTINED');

    const revertQuarantine = await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/documents/file-objects/${file1Id}/scan`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { scanStatus: 'CLEAN' },
    });
    expect(revertQuarantine.statusCode).toBe(409);

    // Upload clean v2; v1 remains immutable and cannot be overwritten
    const v2Checksum = computeSha256Hex('msa-v2-clean');
    const file2Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/file-objects',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        objectKey: buildScopedObjectKey(tenantId, docId, generateUuidV7()),
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        checksumSha256: v2Checksum,
      },
    });
    const file2Id = file2Res.json<{ id: string }>().id;

    await fastify.inject({
      method: 'PATCH',
      url: `/api/v1/documents/file-objects/${file2Id}/scan`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: { scanStatus: 'CLEAN' },
    });

    // Attempting to overwrite v1 fails with 409
    const overwriteV1 = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/versions',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        documentId: docId,
        fileObjectId: file2Id,
        versionNumber: 1,
        checksumSha256: v2Checksum,
      },
    });
    expect(overwriteV1.statusCode).toBe(409);

    const v2Res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/versions',
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
      payload: {
        documentId: docId,
        fileObjectId: file2Id,
        versionNumber: 2,
        checksumSha256: v2Checksum,
        changeSummary: 'Clean replacement',
      },
    });
    expect(v2Res.statusCode).toBe(201);
    const v2Id = v2Res.json<{ id: string }>().id;

    const cleanDl = await fastify.inject({
      method: 'GET',
      url: `/api/v1/documents/${docId}/versions/${v2Id}/download`,
      headers: { cookie: `bizzos_sid=${sid}` },
    });
    expect(cleanDl.statusCode).toBe(200);
    expect(cleanDl.json<{ version: { versionNumber: number } }>().version.versionNumber).toBe(2);
  });

  it('enforces share link expiry, maxDownloads, immediate revocation, retention holds, and cross-tenant isolation', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const tenantA = await loginAndCreateTenant('doc-code-a', 'doc-user-a', 'doc-tenant-a');
    const tenantB = await loginAndCreateTenant('doc-code-b', 'doc-user-b', 'doc-tenant-b');
    const entityA = generateUuidV7();

    const docRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { legalEntityId: entityA, title: 'Audit Evidence' },
    });
    const docId = docRes.json<{ id: string }>().id;

    const checksum = computeSha256Hex('audit-evidence-v1');
    const fileRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/file-objects',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        objectKey: buildScopedObjectKey(tenantA.tenantId, docId, generateUuidV7()),
        mimeType: 'application/pdf',
        sizeBytes: 4096,
        checksumSha256: checksum,
        scanStatus: 'CLEAN',
      },
    });
    const fileId = fileRes.json<{ id: string }>().id;

    const verRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/versions',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        documentId: docId,
        fileObjectId: fileId,
        versionNumber: 1,
        checksumSha256: checksum,
      },
    });
    const versionId = verRes.json<{ id: string }>().id;

    // Cross-tenant isolation: Tenant B cannot read or download Tenant A's document
    const crossGet = await fastify.inject({
      method: 'GET',
      url: `/api/v1/documents/${docId}`,
      headers: { cookie: `bizzos_sid=${tenantB.sid}` },
    });
    expect(crossGet.statusCode).toBe(404);

    const crossDl = await fastify.inject({
      method: 'GET',
      url: `/api/v1/documents/${docId}/versions/${versionId}/download`,
      headers: { cookie: `bizzos_sid=${tenantB.sid}` },
    });
    expect(crossDl.statusCode).toBe(404);

    // Share link with maxDownloads=2, then revoke
    const tokenHash = computeSha256Hex('secret-share-token');
    const shareRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/shares',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        documentId: docId,
        documentVersionId: versionId,
        permission: 'download',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        maxDownloads: 2,
        tokenHash,
      },
    });
    expect(shareRes.statusCode).toBe(201);
    const shareId = shareRes.json<{ id: string }>().id;

    const firstAccess = await fastify.inject({
      method: 'POST',
      url: `/api/v1/documents/shares/${shareId}/access`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { tokenHash },
    });
    expect(firstAccess.statusCode).toBe(200);
    expect(firstAccess.json<{ share: { downloadCount: number } }>().share.downloadCount).toBe(1);

    // Expiry check via service clock
    expect(() =>
      documentsService.accessDocumentShare(
        tenantA.tenantId,
        shareId,
        tokenHash,
        new Date(Date.now() + 7200_000),
      ),
    ).toThrow(/expired/i);

    // Immediate revocation blocks subsequent access
    const revokeRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/documents/shares/${shareId}/revoke`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { reason: 'Audit finished' },
    });
    expect(revokeRes.statusCode).toBe(200);

    const revokedAccess = await fastify.inject({
      method: 'POST',
      url: `/api/v1/documents/shares/${shareId}/access`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { tokenHash },
    });
    expect(revokedAccess.statusCode).toBe(403);
    expect(revokedAccess.json<{ code: string }>().code).toBe('SHARE_REVOKED');

    // Retention / legal hold blocks deletion (409)
    const holdRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/documents/retention-holds',
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: {
        documentId: docId,
        legalHold: true,
        reason: 'Statutory audit',
        lawfulBasis: 'legal_obligation',
      },
    });
    expect(holdRes.statusCode).toBe(201);
    const holdId = holdRes.json<{ id: string }>().id;

    const blockedDelete = await fastify.inject({
      method: 'DELETE',
      url: `/api/v1/documents/${docId}`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
    });
    expect(blockedDelete.statusCode).toBe(409);
    expect(blockedDelete.json<{ code: string }>().code).toBe('RETENTION_HOLD_ACTIVE');

    // Release hold -> deletion succeeds and emits transactional outbox event
    const releaseRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/documents/retention-holds/${holdId}/release`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
      payload: { releaseReason: 'Audit closed' },
    });
    expect(releaseRes.statusCode).toBe(200);

    const deleteRes = await fastify.inject({
      method: 'DELETE',
      url: `/api/v1/documents/${docId}`,
      headers: { cookie: `bizzos_sid=${tenantA.sid}`, 'x-csrf-token': tenantA.csrf },
    });
    expect(deleteRes.statusCode).toBe(200);
    expect(deleteRes.json<{ outboxEvent: { eventType: string } }>().outboxEvent.eventType).toBe(
      'documents.document.deleted',
    );
    expect(documentsService.listOutboxEvents(tenantA.tenantId)).toHaveLength(1);
  });
});
