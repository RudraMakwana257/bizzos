import { createHash } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  CreateDocumentRequest,
  CreateDocumentShareRequest,
  CreateDocumentVersionRequest,
  CreateFileObjectRequest,
  CreateFolderRequest,
  CreateRetentionHoldRequest,
  DecideDocumentApprovalRequest,
  DocumentApprovalRecord,
  DocumentRecord,
  DocumentShareRecord,
  DocumentVersionRecord,
  FileObjectRecord,
  FileScanStatus,
  FolderRecord,
  ReleaseRetentionHoldRequest,
  RequestDocumentApprovalRequest,
  RetentionHoldRecord,
  RevokeDocumentShareRequest,
  UpdateFileScanStatusRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface DocumentOutboxEvent {
  readonly id: string;
  readonly tenantId: string;
  readonly eventType: string;
  readonly aggregateType: 'document';
  readonly aggregateId: string;
  readonly payload: Record<string, unknown>;
  readonly createdAt: string;
}

export function buildScopedObjectKey(
  tenantId: string,
  documentId: string,
  versionId: string,
): string {
  return `${tenantId}/${documentId}/${versionId}`;
}

export function computeSha256Hex(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex');
}

@Injectable()
export class DocumentsService {
  private readonly folders = new Map<string, FolderRecord>();
  private readonly documents = new Map<string, DocumentRecord>();
  private readonly fileObjects = new Map<string, FileObjectRecord>();
  private readonly versions = new Map<string, DocumentVersionRecord>();
  private readonly shares = new Map<string, DocumentShareRecord>();
  private readonly approvals = new Map<string, DocumentApprovalRecord>();
  private readonly retentionHolds = new Map<string, RetentionHoldRecord>();
  private readonly outboxEvents: DocumentOutboxEvent[] = [];

  createFolder(tenantId: string, input: CreateFolderRequest): FolderRecord {
    if (input.parentFolderId) {
      this.requireFolder(tenantId, input.parentFolderId);
    }

    const now = new Date().toISOString();
    const folder: FolderRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      parentFolderId: input.parentFolderId ?? null,
      name: input.name,
      visibility: input.visibility,
      createdAt: now,
      updatedAt: now,
    };
    this.folders.set(folder.id, folder);
    return folder;
  }

  listFolders(tenantId: string): FolderRecord[] {
    return Array.from(this.folders.values()).filter((f) => f.tenantId === tenantId);
  }

  createDocument(tenantId: string, userId: string, input: CreateDocumentRequest): DocumentRecord {
    if (input.folderId) {
      this.requireFolder(tenantId, input.folderId);
    }

    const now = new Date().toISOString();
    const doc: DocumentRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      folderId: input.folderId ?? null,
      title: input.title,
      documentType: input.documentType,
      classification: input.classification,
      status: 'draft',
      currentVersionNumber: 0,
      tags: [...input.tags],
      ocrText: input.ocrText ?? null,
      createdByUserId: userId,
      createdAt: now,
      updatedAt: now,
    };
    this.documents.set(doc.id, doc);
    return doc;
  }

  getDocument(tenantId: string, documentId: string): DocumentRecord {
    return this.requireDocument(tenantId, documentId);
  }

  listDocuments(tenantId: string): DocumentRecord[] {
    return Array.from(this.documents.values()).filter((d) => d.tenantId === tenantId);
  }

  registerFileObject(
    tenantId: string,
    userId: string,
    input: CreateFileObjectRequest,
  ): FileObjectRecord {
    if (!input.objectKey.startsWith(`${tenantId}/`)) {
      throw new UnprocessableEntityException({
        code: 'INVALID_OBJECT_KEY_SCOPE',
        message: 'objectKey must be scoped under the active tenantId prefix',
      });
    }

    for (const existing of this.fileObjects.values()) {
      if (existing.tenantId === tenantId && existing.objectKey === input.objectKey) {
        throw new ConflictException(`File object key "${input.objectKey}" already exists`);
      }
    }

    const now = new Date().toISOString();
    const fileObj: FileObjectRecord = {
      tenantId,
      id: generateUuidV7(),
      objectKey: input.objectKey,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256.toLowerCase(),
      scanStatus: input.scanStatus,
      scannedAt: input.scanStatus === 'PENDING_SCAN' ? null : now,
      createdByUserId: userId,
      createdAt: now,
    };
    this.fileObjects.set(fileObj.id, fileObj);
    return fileObj;
  }

  updateFileScanStatus(
    tenantId: string,
    fileObjectId: string,
    input: UpdateFileScanStatusRequest,
  ): FileObjectRecord {
    const fileObj = this.requireFileObject(tenantId, fileObjectId);

    if (fileObj.scanStatus === 'QUARANTINED' && input.scanStatus !== 'QUARANTINED') {
      throw new ConflictException({
        code: 'QUARANTINE_FINAL',
        message: 'Quarantined file objects cannot transition back to CLEAN or PENDING_SCAN',
      });
    }
    if (fileObj.scanStatus === 'CLEAN' && input.scanStatus === 'PENDING_SCAN') {
      throw new ConflictException({
        code: 'INVALID_SCAN_TRANSITION',
        message: 'Scanned file objects cannot revert to PENDING_SCAN',
      });
    }

    const updated: FileObjectRecord = {
      ...fileObj,
      scanStatus: input.scanStatus,
      scannedAt: input.scanStatus === 'PENDING_SCAN' ? null : new Date().toISOString(),
    };
    this.fileObjects.set(updated.id, updated);
    return updated;
  }

  createDocumentVersion(
    tenantId: string,
    userId: string,
    input: CreateDocumentVersionRequest,
  ): DocumentVersionRecord {
    const doc = this.requireDocument(tenantId, input.documentId);
    if (doc.status === 'deleted') {
      throw new ConflictException('Cannot add version to a deleted document');
    }

    const fileObj = this.requireFileObject(tenantId, input.fileObjectId);
    if (fileObj.checksumSha256.toLowerCase() !== input.checksumSha256.toLowerCase()) {
      throw new UnprocessableEntityException({
        code: 'CHECKSUM_MISMATCH',
        message: 'Document version SHA-256 checksum does not match file object checksum',
      });
    }

    const expectedVersion = doc.currentVersionNumber + 1;
    if (input.versionNumber !== expectedVersion) {
      throw new ConflictException({
        code: 'IMMUTABLE_VERSION_CONFLICT',
        message: `Expected immutable next versionNumber ${String(expectedVersion)}, got ${String(input.versionNumber)}`,
      });
    }

    for (const existing of this.versions.values()) {
      if (
        existing.tenantId === tenantId &&
        existing.documentId === doc.id &&
        existing.versionNumber === input.versionNumber
      ) {
        throw new ConflictException({
          code: 'IMMUTABLE_VERSION_CONFLICT',
          message: `Version ${String(input.versionNumber)} already exists and is immutable`,
        });
      }
    }

    const now = new Date().toISOString();
    const version: DocumentVersionRecord = {
      tenantId,
      id: generateUuidV7(),
      documentId: doc.id,
      fileObjectId: fileObj.id,
      versionNumber: input.versionNumber,
      checksumSha256: input.checksumSha256.toLowerCase(),
      changeSummary: input.changeSummary ?? null,
      createdByUserId: userId,
      createdAt: now,
    };
    this.versions.set(version.id, version);

    this.documents.set(doc.id, {
      ...doc,
      currentVersionNumber: version.versionNumber,
      updatedAt: now,
    });

    return version;
  }

  listDocumentVersions(tenantId: string, documentId: string): DocumentVersionRecord[] {
    this.requireDocument(tenantId, documentId);
    return Array.from(this.versions.values())
      .filter((v) => v.tenantId === tenantId && v.documentId === documentId)
      .sort((a, b) => a.versionNumber - b.versionNumber);
  }

  downloadDocumentVersion(
    tenantId: string,
    documentId: string,
    versionId: string,
  ): {
    document: DocumentRecord;
    version: DocumentVersionRecord;
    fileObject: FileObjectRecord;
  } {
    const doc = this.requireDocument(tenantId, documentId);
    if (doc.status === 'deleted') {
      throw new NotFoundException('Document has been deleted');
    }

    const version = this.requireVersion(tenantId, versionId);
    if (version.documentId !== doc.id) {
      throw new NotFoundException('Document version not found');
    }

    const fileObj = this.requireFileObject(tenantId, version.fileObjectId);
    this.assertFileCleanForAccess(fileObj.scanStatus);

    return { document: doc, version, fileObject: fileObj };
  }

  createDocumentShare(
    tenantId: string,
    userId: string,
    input: CreateDocumentShareRequest,
    now: Date = new Date(),
  ): DocumentShareRecord {
    const doc = this.requireDocument(tenantId, input.documentId);
    if (doc.status === 'deleted') {
      throw new ConflictException('Cannot share a deleted document');
    }

    if (Date.parse(input.expiresAt) <= now.getTime()) {
      throw new UnprocessableEntityException({
        code: 'INVALID_SHARE_EXPIRY',
        message: 'expiresAt must be in the future',
      });
    }

    const targetVersion = input.documentVersionId
      ? this.requireVersionForDocument(tenantId, doc.id, input.documentVersionId)
      : this.requireLatestVersion(tenantId, doc.id);

    const fileObj = this.requireFileObject(tenantId, targetVersion.fileObjectId);
    this.assertFileCleanForAccess(fileObj.scanStatus);

    const normalizedHash = input.tokenHash.toLowerCase();
    for (const s of this.shares.values()) {
      if (s.tenantId === tenantId && s.tokenHash === normalizedHash) {
        throw new ConflictException('Share tokenHash already exists');
      }
    }

    const share: DocumentShareRecord = {
      tenantId,
      id: generateUuidV7(),
      documentId: doc.id,
      documentVersionId: targetVersion.id,
      recipientEmail: input.recipientEmail ?? null,
      permission: input.permission,
      tokenHash: normalizedHash,
      expiresAt: input.expiresAt,
      maxDownloads: input.maxDownloads ?? null,
      downloadCount: 0,
      revokedAt: null,
      createdByUserId: userId,
      createdAt: now.toISOString(),
    };
    this.shares.set(share.id, share);
    return share;
  }

  accessDocumentShare(
    tenantId: string,
    shareId: string,
    tokenHash: string,
    now: Date = new Date(),
  ): {
    share: DocumentShareRecord;
    version: DocumentVersionRecord;
    fileObject: FileObjectRecord;
  } {
    const share = this.requireShare(tenantId, shareId);
    if (share.tokenHash !== tokenHash.toLowerCase()) {
      throw new ForbiddenException({
        code: 'INVALID_SHARE_TOKEN',
        message: 'Invalid share token',
      });
    }
    if (share.revokedAt !== null) {
      throw new ForbiddenException({
        code: 'SHARE_REVOKED',
        message: 'Share link has been revoked',
      });
    }
    if (Date.parse(share.expiresAt) <= now.getTime()) {
      throw new ForbiddenException({
        code: 'SHARE_EXPIRED',
        message: 'Share link has expired',
      });
    }
    if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) {
      throw new ForbiddenException({
        code: 'SHARE_DOWNLOAD_LIMIT_REACHED',
        message: 'Share link maximum download limit has been reached',
      });
    }

    const doc = this.requireDocument(tenantId, share.documentId);
    if (doc.status === 'deleted') {
      throw new NotFoundException('Shared document is no longer available');
    }

    const version = share.documentVersionId
      ? this.requireVersionForDocument(tenantId, doc.id, share.documentVersionId)
      : this.requireLatestVersion(tenantId, doc.id);

    const fileObj = this.requireFileObject(tenantId, version.fileObjectId);
    this.assertFileCleanForAccess(fileObj.scanStatus);

    const updatedShare: DocumentShareRecord = {
      ...share,
      downloadCount: share.downloadCount + 1,
    };
    this.shares.set(updatedShare.id, updatedShare);

    return { share: updatedShare, version, fileObject: fileObj };
  }

  revokeDocumentShare(
    tenantId: string,
    shareId: string,
    input: RevokeDocumentShareRequest,
  ): DocumentShareRecord {
    const share = this.requireShare(tenantId, shareId);
    const updated: DocumentShareRecord = {
      ...share,
      revokedAt: share.revokedAt ?? input.revokedAt ?? new Date().toISOString(),
    };
    this.shares.set(updated.id, updated);
    return updated;
  }

  requestApproval(tenantId: string, input: RequestDocumentApprovalRequest): DocumentApprovalRecord {
    const doc = this.requireDocument(tenantId, input.documentId);
    if (doc.status === 'deleted') {
      throw new ConflictException('Cannot request approval on a deleted document');
    }
    const version = this.requireVersionForDocument(tenantId, doc.id, input.documentVersionId);

    for (const existing of this.approvals.values()) {
      if (
        existing.tenantId === tenantId &&
        existing.documentVersionId === version.id &&
        existing.approverUserId === input.approverUserId
      ) {
        throw new ConflictException('Approval already requested for this approver and version');
      }
    }

    const now = new Date().toISOString();
    const approval: DocumentApprovalRecord = {
      tenantId,
      id: generateUuidV7(),
      documentId: doc.id,
      documentVersionId: version.id,
      approverUserId: input.approverUserId,
      status: 'pending',
      decisionNote: null,
      decidedAt: null,
      createdAt: now,
    };
    this.approvals.set(approval.id, approval);

    if (doc.status === 'draft') {
      this.documents.set(doc.id, { ...doc, status: 'pending_approval', updatedAt: now });
    }

    return approval;
  }

  decideApproval(
    tenantId: string,
    approvalId: string,
    actorUserId: string,
    input: DecideDocumentApprovalRequest,
  ): DocumentApprovalRecord {
    const approval = this.approvals.get(approvalId);
    if (!approval || approval.tenantId !== tenantId) {
      throw new NotFoundException('Document approval not found');
    }
    if (approval.approverUserId !== actorUserId) {
      throw new ForbiddenException({
        code: 'APPROVER_MISMATCH',
        message: 'Only the assigned approver can decide this approval',
      });
    }
    if (approval.status !== 'pending') {
      throw new ConflictException('Document approval has already been decided');
    }

    const now = new Date().toISOString();
    const updated: DocumentApprovalRecord = {
      ...approval,
      status: input.status,
      decisionNote: input.decisionNote ?? null,
      decidedAt: now,
    };
    this.approvals.set(updated.id, updated);

    const doc = this.requireDocument(tenantId, approval.documentId);
    this.documents.set(doc.id, {
      ...doc,
      status: input.status === 'approved' ? 'approved' : 'draft',
      updatedAt: now,
    });

    return updated;
  }

  createRetentionHold(
    tenantId: string,
    userId: string,
    input: CreateRetentionHoldRequest,
  ): RetentionHoldRecord {
    this.requireDocument(tenantId, input.documentId);
    if (!input.legalHold && !input.retainUntil) {
      throw new UnprocessableEntityException({
        code: 'INVALID_RETENTION_HOLD',
        message: 'Either legalHold=true or retainUntil must be specified',
      });
    }

    const hold: RetentionHoldRecord = {
      tenantId,
      id: generateUuidV7(),
      documentId: input.documentId,
      legalHold: input.legalHold,
      retainUntil: input.retainUntil ?? null,
      reason: input.reason,
      lawfulBasis: input.lawfulBasis,
      releasedAt: null,
      createdByUserId: userId,
      createdAt: new Date().toISOString(),
    };
    this.retentionHolds.set(hold.id, hold);
    return hold;
  }

  releaseRetentionHold(
    tenantId: string,
    holdId: string,
    _input: ReleaseRetentionHoldRequest,
  ): RetentionHoldRecord {
    const hold = this.retentionHolds.get(holdId);
    if (!hold || hold.tenantId !== tenantId) {
      throw new NotFoundException('Retention hold not found');
    }
    const updated: RetentionHoldRecord = {
      ...hold,
      releasedAt: hold.releasedAt ?? new Date().toISOString(),
    };
    this.retentionHolds.set(updated.id, updated);
    return updated;
  }

  deleteDocument(
    tenantId: string,
    userId: string,
    documentId: string,
    now: Date = new Date(),
  ): { document: DocumentRecord; outboxEvent: DocumentOutboxEvent } {
    const doc = this.requireDocument(tenantId, documentId);
    if (doc.status === 'deleted') {
      throw new ConflictException('Document is already deleted');
    }

    for (const hold of this.retentionHolds.values()) {
      if (hold.tenantId !== tenantId || hold.documentId !== doc.id || hold.releasedAt !== null) {
        continue;
      }
      if (hold.legalHold) {
        throw new ConflictException({
          code: 'RETENTION_HOLD_ACTIVE',
          message: 'Document is under an active legal hold and cannot be deleted',
        });
      }
      if (hold.retainUntil && Date.parse(hold.retainUntil) > now.getTime()) {
        throw new ConflictException({
          code: 'RETENTION_HOLD_ACTIVE',
          message: 'Document is within an active retention period and cannot be deleted',
        });
      }
    }

    const deletedAt = now.toISOString();
    const updated: DocumentRecord = {
      ...doc,
      status: 'deleted',
      updatedAt: deletedAt,
    };
    this.documents.set(updated.id, updated);

    const outboxEvent: DocumentOutboxEvent = {
      id: generateUuidV7(),
      tenantId,
      eventType: 'documents.document.deleted',
      aggregateType: 'document',
      aggregateId: doc.id,
      payload: {
        documentId: doc.id,
        deletedByUserId: userId,
        deletedAt,
      },
      createdAt: deletedAt,
    };
    this.outboxEvents.push(outboxEvent);

    return { document: updated, outboxEvent };
  }

  listOutboxEvents(tenantId: string): DocumentOutboxEvent[] {
    return this.outboxEvents.filter((e) => e.tenantId === tenantId);
  }

  private assertFileCleanForAccess(scanStatus: FileScanStatus): void {
    if (scanStatus === 'PENDING_SCAN') {
      throw new UnprocessableEntityException({
        code: 'FILE_PENDING_SCAN',
        message: 'File is pending malware scan and cannot be downloaded or shared',
      });
    }
    if (scanStatus === 'QUARANTINED') {
      throw new ForbiddenException({
        code: 'FILE_QUARANTINED',
        message: 'File is quarantined due to security scan and cannot be downloaded or shared',
      });
    }
  }

  private requireFolder(tenantId: string, folderId: string): FolderRecord {
    const folder = this.folders.get(folderId);
    if (!folder || folder.tenantId !== tenantId) {
      throw new NotFoundException('Folder not found');
    }
    return folder;
  }

  private requireDocument(tenantId: string, documentId: string): DocumentRecord {
    const doc = this.documents.get(documentId);
    if (!doc || doc.tenantId !== tenantId) {
      throw new NotFoundException('Document not found');
    }
    return doc;
  }

  private requireFileObject(tenantId: string, fileObjectId: string): FileObjectRecord {
    const fileObj = this.fileObjects.get(fileObjectId);
    if (!fileObj || fileObj.tenantId !== tenantId) {
      throw new NotFoundException('File object not found');
    }
    return fileObj;
  }

  private requireVersion(tenantId: string, versionId: string): DocumentVersionRecord {
    const version = this.versions.get(versionId);
    if (!version || version.tenantId !== tenantId) {
      throw new NotFoundException('Document version not found');
    }
    return version;
  }

  private requireVersionForDocument(
    tenantId: string,
    documentId: string,
    versionId: string,
  ): DocumentVersionRecord {
    const version = this.requireVersion(tenantId, versionId);
    if (version.documentId !== documentId) {
      throw new NotFoundException('Document version not found for document');
    }
    return version;
  }

  private requireLatestVersion(tenantId: string, documentId: string): DocumentVersionRecord {
    const versions = this.listDocumentVersions(tenantId, documentId);
    const latest = versions[versions.length - 1];
    if (!latest) {
      throw new UnprocessableEntityException({
        code: 'NO_DOCUMENT_VERSION',
        message: 'Document has no uploaded versions yet',
      });
    }
    return latest;
  }

  private requireShare(tenantId: string, shareId: string): DocumentShareRecord {
    const share = this.shares.get(shareId);
    if (!share || share.tenantId !== tenantId) {
      throw new NotFoundException('Document share not found');
    }
    return share;
  }
}
