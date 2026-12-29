import { generateUuidV7 } from '@bizzos/domain-kernel';
import { describe, expect, it } from 'vitest';
import {
  addChannelMemberRequestSchema,
  createAnnouncementRequestSchema,
  createCalendarEventRequestSchema,
  createChannelRequestSchema,
  createDocumentRequestSchema,
  createDocumentShareRequestSchema,
  createDocumentVersionRequestSchema,
  createExternalMembershipRequestSchema,
  createFileObjectRequestSchema,
  createFolderRequestSchema,
  createMessageRequestSchema,
  createNotificationRequestSchema,
  createPortalConfigRequestSchema,
  createPortalInvitationRequestSchema,
  createPortalResourceGrantRequestSchema,
  createRetentionHoldRequestSchema,
  decideDocumentApprovalRequestSchema,
  requestDocumentApprovalRequestSchema,
  revokeChannelMemberRequestSchema,
  revokeDocumentShareRequestSchema,
  revokeExternalMembershipRequestSchema,
  revokePortalResourceGrantRequestSchema,
  stakeholderTypeSchema,
  updateFileScanStatusRequestSchema,
  upsertNotificationPreferenceRequestSchema,
} from '../src/index.js';

const SHA256_SAMPLE = 'a'.repeat(64);
const NOW_ISO = '2026-12-29T10:00:00.000Z';
const LATER_ISO = '2026-12-30T10:00:00.000Z';

describe('@bizzos/contracts Phase 6 Collaboration, Documents & Portals schemas', () => {
  it('validates MOD-022 documents, versions, file_objects, shares, approvals, and retention holds strictly', () => {
    const id = generateUuidV7();

    expect(
      createFolderRequestSchema.parse({
        legalEntityId: id,
        name: 'Legal Contracts',
      }).visibility,
    ).toBe('tenant');

    expect(
      createDocumentRequestSchema.parse({
        legalEntityId: id,
        folderId: id,
        title: 'Master Services Agreement',
        documentType: 'contract',
        classification: 'confidential',
        tags: ['msa', '2026'],
      }).classification,
    ).toBe('confidential');

    expect(
      createFileObjectRequestSchema.parse({
        objectKey: `tenants/${id}/docs/msa-v1.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        checksumSha256: SHA256_SAMPLE,
      }).scanStatus,
    ).toBe('PENDING_SCAN');

    expect(
      updateFileScanStatusRequestSchema.parse({
        scanStatus: 'CLEAN',
        scannerRef: 'clamav-worker-1',
      }).scanStatus,
    ).toBe('CLEAN');

    // Reject path traversal in objectKey
    expect(
      createFileObjectRequestSchema.safeParse({
        objectKey: '../secret/key.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 100,
        checksumSha256: SHA256_SAMPLE,
      }).success,
    ).toBe(false);

    expect(
      createDocumentVersionRequestSchema.parse({
        documentId: id,
        fileObjectId: id,
        versionNumber: 1,
        checksumSha256: SHA256_SAMPLE,
        changeSummary: 'Initial signed upload',
      }).versionNumber,
    ).toBe(1);

    expect(
      createDocumentShareRequestSchema.parse({
        documentId: id,
        recipientEmail: 'auditor@example.com',
        permission: 'download',
        expiresAt: LATER_ISO,
        maxDownloads: 3,
        tokenHash: SHA256_SAMPLE,
      }).maxDownloads,
    ).toBe(3);

    expect(
      revokeDocumentShareRequestSchema.parse({
        revokedAt: NOW_ISO,
        reason: 'Superseded by v2',
      }).reason,
    ).toBe('Superseded by v2');

    expect(
      requestDocumentApprovalRequestSchema.parse({
        documentId: id,
        documentVersionId: id,
        approverUserId: id,
      }).documentId,
    ).toBe(id);

    expect(
      decideDocumentApprovalRequestSchema.parse({
        status: 'approved',
        decisionNote: 'Reviewed by legal',
      }).status,
    ).toBe('approved');

    expect(
      createRetentionHoldRequestSchema.parse({
        documentId: id,
        legalHold: true,
        retainUntil: LATER_ISO,
        reason: 'Statutory tax audit retention',
        lawfulBasis: 'legal_obligation',
      }).legalHold,
    ).toBe(true);

    // Unknown field rejection (.strict())
    expect(
      createDocumentRequestSchema.safeParse({
        legalEntityId: id,
        title: 'Test',
        extraField: 'should-fail',
      }).success,
    ).toBe(false);
    expect(
      createDocumentShareRequestSchema.safeParse({
        documentId: id,
        expiresAt: LATER_ISO,
        tokenHash: SHA256_SAMPLE,
        bypassAcl: true,
      }).success,
    ).toBe(false);
  });

  it('validates MOD-021 communication channels, members, messages, announcements, notifications, and calendar events strictly', () => {
    const id = generateUuidV7();

    expect(
      createChannelRequestSchema.parse({
        legalEntityId: id,
        name: 'Finance Ops',
        slug: 'Finance-Ops',
        channelType: 'private',
      }).slug,
    ).toBe('finance-ops');

    expect(
      addChannelMemberRequestSchema.parse({
        channelId: id,
        userId: id,
        role: 'moderator',
      }).role,
    ).toBe('moderator');

    expect(
      revokeChannelMemberRequestSchema.parse({
        revokedAt: NOW_ISO,
        reason: 'Role changed',
      }).revokedAt,
    ).toBe(NOW_ISO);

    expect(
      createMessageRequestSchema.parse({
        channelId: id,
        body: 'Month-end close checklist ready',
        attachmentDocumentIds: [id],
        idempotencyKey: 'msg-key-0001',
      }).attachmentDocumentIds,
    ).toHaveLength(1);

    expect(
      createAnnouncementRequestSchema.parse({
        legalEntityId: id,
        title: 'Q4 Audit Schedule',
        body: 'All teams must upload receipts by Friday.',
        priority: 'high',
        publishedAt: NOW_ISO,
      }).priority,
    ).toBe('high');

    expect(
      createNotificationRequestSchema.parse({
        recipientUserId: id,
        channel: 'in_app',
        title: 'Approval requested',
        body: 'Document MSA-2026 awaits your approval',
        resourceType: 'document',
        resourceId: id,
        idempotencyKey: 'notif-key-0001',
      }).channel,
    ).toBe('in_app');

    expect(
      upsertNotificationPreferenceRequestSchema.parse({
        userId: id,
        category: 'document_approvals',
        emailEnabled: true,
        smsEnabled: false,
        digestFrequency: 'daily',
      }).digestFrequency,
    ).toBe('daily');

    expect(
      createCalendarEventRequestSchema.parse({
        legalEntityId: id,
        title: 'Quarterly Review',
        startsAt: NOW_ISO,
        endsAt: LATER_ISO,
        attendeeUserIds: [id],
      }).timezone,
    ).toBe('UTC');

    // Reject endsAt <= startsAt
    expect(
      createCalendarEventRequestSchema.safeParse({
        title: 'Invalid Event',
        startsAt: LATER_ISO,
        endsAt: NOW_ISO,
      }).success,
    ).toBe(false);

    // Unknown field rejection (.strict())
    expect(
      createMessageRequestSchema.safeParse({
        channelId: id,
        body: 'Hello',
        idempotencyKey: 'msg-key-0002',
        injectedAdminFlag: true,
      }).success,
    ).toBe(false);
  });

  it('validates MOD-026 portals configs, invitations, external memberships, and resource grants strictly', () => {
    const id = generateUuidV7();

    for (const st of [
      'CUSTOMER',
      'EMPLOYEE',
      'SUPPLIER',
      'DISTRIBUTOR',
      'FRANCHISEE',
      'CONTRACTOR',
      'ACCOUNTANT',
      'AUDITOR',
      'INVESTOR',
      'PARTNER',
      'DEVELOPER',
    ] as const) {
      expect(stakeholderTypeSchema.parse(st)).toBe(st);
    }

    expect(
      createPortalConfigRequestSchema.parse({
        legalEntityId: id,
        stakeholderType: 'SUPPLIER',
        slug: 'supplier-hub',
        branding: {
          displayName: 'Acme Supplier Portal',
          primaryColor: '#0F172A',
          supportEmail: 'suppliers@acme.example.com',
        },
        allowedModules: ['MOD-013', 'MOD-022'],
      }).stakeholderType,
    ).toBe('SUPPLIER');

    expect(
      createPortalInvitationRequestSchema.parse({
        portalConfigId: id,
        email: 'vendor@supplier.example.com',
        stakeholderType: 'SUPPLIER',
        tokenHash: SHA256_SAMPLE,
        expiresAt: LATER_ISO,
      }).stakeholderType,
    ).toBe('SUPPLIER');

    expect(
      createExternalMembershipRequestSchema.parse({
        portalConfigId: id,
        userId: id,
        partyId: id,
        stakeholderType: 'AUDITOR',
      }).stakeholderType,
    ).toBe('AUDITOR');

    expect(
      revokeExternalMembershipRequestSchema.parse({
        revokedAt: NOW_ISO,
        reason: 'Engagement ended',
      }).revokedAt,
    ).toBe(NOW_ISO);

    expect(
      createPortalResourceGrantRequestSchema.parse({
        externalMembershipId: id,
        resourceType: 'document',
        resourceId: id,
        scope: 'download',
        expiresAt: LATER_ISO,
      }).scope,
    ).toBe('download');

    expect(
      revokePortalResourceGrantRequestSchema.parse({
        revokedAt: NOW_ISO,
        reason: 'Access no longer needed',
      }).reason,
    ).toBe('Access no longer needed');

    // Unknown field rejection (.strict())
    expect(
      createPortalConfigRequestSchema.safeParse({
        stakeholderType: 'CUSTOMER',
        slug: 'cust',
        branding: { displayName: 'Cust', extraBrandKey: 123 },
      }).success,
    ).toBe(false);
    expect(
      createPortalResourceGrantRequestSchema.safeParse({
        externalMembershipId: id,
        resourceType: 'invoice',
        resourceId: id,
        scope: 'read',
        tenantOverride: id,
      }).success,
    ).toBe(false);
  });
});
