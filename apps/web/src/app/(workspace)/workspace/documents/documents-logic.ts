import {
  createDocumentRequestSchema,
  createFileObjectRequestSchema,
  createFolderRequestSchema,
  createRetentionHoldRequestSchema,
  decideDocumentApprovalRequestSchema,
  type DocumentApprovalStatus,
  type DocumentClassification,
  type DocumentStatus,
  type DocumentType,
  type FileScanStatus,
  type FolderVisibility,
} from '@bizzos/contracts';
import { canDownloadDocumentVersion, type DocumentVersionItem } from '@bizzos/ui';

export type DocumentViewerRole = 'document_admin' | 'legal_counsel' | 'member' | 'viewer';

export interface WorkspaceDocumentFolder {
  readonly id: string;
  readonly name: string;
  readonly visibility: FolderVisibility;
  readonly parentFolderId: string | null;
}

export interface WorkspaceDocumentItem {
  readonly id: string;
  readonly folderId: string | null;
  readonly title: string;
  readonly documentType: DocumentType;
  readonly classification: DocumentClassification;
  readonly status: DocumentStatus;
  readonly approvalStatus: DocumentApprovalStatus;
  readonly versions: readonly DocumentVersionItem[];
  readonly retentionHoldActive: boolean;
  readonly legalHoldActive: boolean;
  readonly holdReason?: string;
  readonly shareUrl?: string | null;
  readonly shareRevoked?: boolean;
}

export function filterDocumentsByFolder(
  docs: readonly WorkspaceDocumentItem[],
  folderId: string | null,
): readonly WorkspaceDocumentItem[] {
  if (folderId === null) {
    return docs;
  }
  return docs.filter((doc) => doc.folderId === folderId);
}

export function validateFolderCreation(input: {
  readonly legalEntityId: string;
  readonly name: string;
  readonly visibility?: FolderVisibility;
  readonly parentFolderId?: string | null;
}) {
  return createFolderRequestSchema.safeParse(input);
}

export function validateDocumentUpload(input: {
  readonly legalEntityId: string;
  readonly folderId?: string | null;
  readonly title: string;
  readonly documentType?: DocumentType;
  readonly classification?: DocumentClassification;
  readonly objectKey: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly checksumSha256: string;
  readonly scanStatus?: FileScanStatus;
}) {
  const docResult = createDocumentRequestSchema.safeParse({
    legalEntityId: input.legalEntityId,
    ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
    title: input.title,
    ...(input.documentType !== undefined ? { documentType: input.documentType } : {}),
    ...(input.classification !== undefined ? { classification: input.classification } : {}),
  });
  if (!docResult.success) {
    return docResult;
  }
  return createFileObjectRequestSchema.safeParse({
    objectKey: input.objectKey,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    checksumSha256: input.checksumSha256,
    ...(input.scanStatus !== undefined ? { scanStatus: input.scanStatus } : {}),
  });
}

export function canDownloadActiveVersion(
  doc: WorkspaceDocumentItem,
  versionId: string,
): boolean {
  const version = doc.versions.find((v) => v.id === versionId);
  if (!version) {
    return false;
  }
  return canDownloadDocumentVersion(version.scanStatus);
}

export function applyDocumentApproval(
  doc: WorkspaceDocumentItem,
  decision: 'approved' | 'rejected',
  viewerRole: DocumentViewerRole,
  decisionNote?: string,
): { readonly ok: boolean; readonly next?: WorkspaceDocumentItem; readonly error?: string } {
  if (viewerRole !== 'document_admin' && viewerRole !== 'legal_counsel') {
    return { ok: false, error: 'Permission denied: only Document Admin or Legal Counsel can approve.' };
  }
  const parsed = decideDocumentApprovalRequestSchema.safeParse({
    status: decision,
    ...(decisionNote ? { decisionNote } : {}),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid approval decision.' };
  }
  return {
    ok: true,
    next: {
      ...doc,
      approvalStatus: decision,
      status: decision === 'approved' ? 'approved' : 'draft',
    },
  };
}

export function applyShareRevocation(doc: WorkspaceDocumentItem): WorkspaceDocumentItem {
  return {
    ...doc,
    shareRevoked: true,
    shareUrl: null,
  };
}

export function applyRetentionHold(
  doc: WorkspaceDocumentItem,
  input: {
    readonly documentId: string;
    readonly legalHold: boolean;
    readonly retainUntil?: string | null;
    readonly reason: string;
    readonly lawfulBasis: string;
  },
  viewerRole: DocumentViewerRole,
): { readonly ok: boolean; readonly next?: WorkspaceDocumentItem; readonly error?: string } {
  if (viewerRole !== 'document_admin' && viewerRole !== 'legal_counsel') {
    return { ok: false, error: 'Permission denied: only Document Admin or Legal Counsel can manage holds.' };
  }
  const parsed = createRetentionHoldRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid retention hold.' };
  }
  return {
    ok: true,
    next: {
      ...doc,
      retentionHoldActive: true,
      legalHoldActive: parsed.data.legalHold,
      holdReason: parsed.data.reason,
    },
  };
}

export function toDocumentViewState(
  viewerRole: DocumentViewerRole,
  isLoading: boolean,
  errorMessage: string | null,
  docs: readonly WorkspaceDocumentItem[],
): 'ready' | 'loading' | 'empty' | 'error' | 'permission-denied' {
  if (viewerRole === 'viewer') {
    return 'permission-denied';
  }
  if (isLoading) {
    return 'loading';
  }
  if (errorMessage) {
    return 'error';
  }
  if (docs.length === 0) {
    return 'empty';
  }
  return 'ready';
}
