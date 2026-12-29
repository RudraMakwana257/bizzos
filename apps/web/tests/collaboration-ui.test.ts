import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LIGHT_THEME_COLORS, meetsWcagAA } from '@bizzos/ui';
import DocumentsWorkspacePage from '../src/app/(workspace)/workspace/documents/page';
import {
  applyDocumentApproval,
  applyRetentionHold,
  applyShareRevocation,
  canDownloadActiveVersion,
  filterDocumentsByFolder,
  toDocumentViewState,
  validateDocumentUpload,
  validateFolderCreation,
  type WorkspaceDocumentItem,
} from '../src/app/(workspace)/workspace/documents/documents-logic';
import CommunicationWorkspacePage from '../src/app/(workspace)/workspace/communication/page';
import {
  getAuthorizedRoster,
  sanitizeMeetingUrl,
  toCommunicationViewState,
  validateCalendarEvent,
  validateChannelCreation,
  validateChannelMessage,
} from '../src/app/(workspace)/workspace/communication/communication-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const DOC_ID = '0193a8b2-6100-7000-8000-000000000001';
const FOLDER_ID = '0193a8b2-6000-7000-8000-000000000001';
const CHANNEL_ID = '0193a8b2-6200-7000-8000-000000000001';
const VALID_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

describe('P6C-T04 Documents workspace logic & UI', () => {
  const sampleDoc: WorkspaceDocumentItem = {
    id: DOC_ID,
    folderId: FOLDER_ID,
    title: 'FY26 Statutory Audit Pack',
    documentType: 'compliance',
    classification: 'confidential',
    status: 'pending_approval',
    approvalStatus: 'pending',
    retentionHoldActive: true,
    legalHoldActive: false,
    holdReason: 'Statutory retention',
    shareUrl: 'https://portal.bizzos.example/share/tok_fy26',
    shareRevoked: false,
    versions: [
      {
        id: 'ver-clean',
        versionNumber: 2,
        fileName: 'audit-pack-v2.pdf',
        sha256Checksum: VALID_SHA256,
        scanStatus: 'CLEAN',
        uploadedBy: 'Priya Nair',
        uploadedAt: '2026-12-28T10:00:00Z',
        retentionHoldActive: true,
        legalHoldActive: false,
      },
      {
        id: 'ver-quarantined',
        versionNumber: 1,
        fileName: 'audit-pack-v1.pdf',
        sha256Checksum: VALID_SHA256,
        scanStatus: 'QUARANTINED',
        uploadedBy: 'External Contractor',
        uploadedAt: '2026-12-27T09:00:00Z',
      },
    ],
  };

  it('validates folder creation, document upload SHA-256/objectKey, and quarantine download blocking', () => {
    expect(
      validateFolderCreation({
        legalEntityId: LEGAL_ENTITY_ID,
        name: 'Board & Audit',
        visibility: 'team',
      }).success,
    ).toBe(true);

    expect(
      validateDocumentUpload({
        legalEntityId: LEGAL_ENTITY_ID,
        title: 'Vendor MSA',
        objectKey: 'tenants/t1/docs/vendor-msa.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 102400,
        checksumSha256: VALID_SHA256,
      }).success,
    ).toBe(true);

    expect(
      validateDocumentUpload({
        legalEntityId: LEGAL_ENTITY_ID,
        title: 'Traversal Attempt',
        objectKey: '../../etc/passwd',
        mimeType: 'text/plain',
        sizeBytes: 128,
        checksumSha256: 'bad-hash',
      }).success,
    ).toBe(false);

    expect(canDownloadActiveVersion(sampleDoc, 'ver-clean')).toBe(true);
    expect(canDownloadActiveVersion(sampleDoc, 'ver-quarantined')).toBe(false);
    expect(filterDocumentsByFolder([sampleDoc], FOLDER_ID)).toHaveLength(1);
    expect(filterDocumentsByFolder([sampleDoc], 'other-folder')).toHaveLength(0);
  });

  it('enforces approval authorization, share revocation, retention holds, and view states', () => {
    const deniedApproval = applyDocumentApproval(sampleDoc, 'approved', 'viewer');
    expect(deniedApproval.ok).toBe(false);

    const approved = applyDocumentApproval(sampleDoc, 'approved', 'document_admin');
    expect(approved.ok).toBe(true);
    expect(approved.next?.approvalStatus).toBe('approved');
    expect(approved.next?.status).toBe('approved');

    const revoked = applyShareRevocation(sampleDoc);
    expect(revoked.shareRevoked).toBe(true);
    expect(revoked.shareUrl).toBeNull();

    const held = applyRetentionHold(
      sampleDoc,
      {
        documentId: DOC_ID,
        legalHold: true,
        reason: 'Litigation preservation',
        lawfulBasis: 'Legal obligation',
      },
      'legal_counsel',
    );
    expect(held.ok).toBe(true);
    expect(held.next?.legalHoldActive).toBe(true);

    expect(toDocumentViewState('viewer', false, null, [sampleDoc])).toBe('permission-denied');
    expect(toDocumentViewState('document_admin', true, null, [sampleDoc])).toBe('loading');
    expect(toDocumentViewState('document_admin', false, 'Network error', [sampleDoc])).toBe('error');
    expect(toDocumentViewState('document_admin', false, null, [])).toBe('empty');
    expect(toDocumentViewState('document_admin', false, null, [sampleDoc])).toBe('ready');
  });

  it('renders DocumentsWorkspacePage with folder browser, DocumentVersionList, quarantine block, holds, and WCAG 2.2 AA contrast', () => {
    const html = renderToStaticMarkup(createElement(DocumentsWorkspacePage));

    expect(html).toContain('Documents &amp; Knowledge');
    expect(html).toContain('aria-label="Document folders"');
    expect(html).toContain('Immutable history');
    expect(html).toContain('QUARANTINED');
    expect(html).toContain('Download blocked: quarantined');
    expect(html).toContain('Retention hold');
    expect(html).toContain('Configure share link');
    expect(html).not.toContain('<script>');
    expect(meetsWcagAA(LIGHT_THEME_COLORS.textPrimary, LIGHT_THEME_COLORS.bgSurface)).toBe(true);
  });
});

describe('P6C-T04 Communication workspace logic & UI', () => {
  it('validates channel creation, message payloads, calendar event intervals, and revokes unauthorized members', () => {
    expect(
      validateChannelCreation({
        name: 'Finance Close',
        slug: 'finance-close',
        channelType: 'private',
      }).success,
    ).toBe(true);

    expect(
      validateChannelMessage({
        channelId: CHANNEL_ID,
        body: 'Month-end close checklist ready.',
        idempotencyKey: 'msg-idem-key-0001',
      }).success,
    ).toBe(true);

    expect(
      validateCalendarEvent({
        title: 'Q4 Audit Kickoff',
        startsAt: '2026-12-30T10:00:00Z',
        endsAt: '2026-12-30T11:00:00Z',
        timezone: 'Asia/Kolkata',
      }).success,
    ).toBe(true);

    expect(
      validateCalendarEvent({
        title: 'Invalid Interval',
        startsAt: '2026-12-30T11:00:00Z',
        endsAt: '2026-12-30T10:00:00Z',
        timezone: 'UTC',
      }).success,
    ).toBe(false);

    const roster = getAuthorizedRoster([
      { id: 'm1', name: 'Asha', role: 'Owner', authorized: true },
      { id: 'm2', name: 'Former Member', role: 'Member', authorized: false },
    ]);
    expect(roster).toHaveLength(1);
    expect(roster[0]?.name).toBe('Asha');

    expect(sanitizeMeetingUrl('javascript:alert(1)')).toBe('#');
    expect(sanitizeMeetingUrl('https://meet.bizzos.example/audit')).toBe(
      'https://meet.bizzos.example/audit',
    );
    expect(toCommunicationViewState('guest', false, null, [])).toBe('permission-denied');
  });

  it('renders CommunicationWorkspacePage with channel list, ChannelThreadView, notification toggles, and calendar events', () => {
    const html = renderToStaticMarkup(createElement(CommunicationWorkspacePage));

    expect(html).toContain('Communication &amp; Calendar');
    expect(html).toContain('aria-label="Communication channels"');
    expect(html).toContain('aria-label="Authorized channel members"');
    expect(html).toContain('aria-label="Calendar events"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('Send message');
    expect(html).not.toContain('<script>');
  });
});
