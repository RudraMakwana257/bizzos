import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const isoDatetime = z.string().datetime({ offset: true });
const sha256Hex = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{64}$/, 'Must be a 64-character SHA-256 hex digest');

export const folderVisibilitySchema = z.enum(['private', 'team', 'tenant', 'portal']);
export type FolderVisibility = z.infer<typeof folderVisibilitySchema>;

export const createFolderRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  parentFolderId: uuidV7.nullable().optional(),
  name: z.string().trim().min(1).max(160),
  visibility: folderVisibilitySchema.default('tenant'),
});
export type CreateFolderRequest = z.infer<typeof createFolderRequestSchema>;

export const folderRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  legalEntityId: uuidV7,
  parentFolderId: uuidV7.nullable(),
  name: z.string().trim().min(1).max(160),
  visibility: folderVisibilitySchema,
  createdAt: isoDatetime,
  updatedAt: isoDatetime,
});
export type FolderRecord = z.infer<typeof folderRecordSchema>;

export const documentTypeSchema = z.enum([
  'general',
  'contract',
  'policy',
  'knowledge_base',
  'invoice_attachment',
  'compliance',
]);
export type DocumentType = z.infer<typeof documentTypeSchema>;

export const documentClassificationSchema = z.enum([
  'public',
  'internal',
  'confidential',
  'restricted',
]);
export type DocumentClassification = z.infer<typeof documentClassificationSchema>;

export const documentStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'approved',
  'archived',
  'deleted',
]);
export type DocumentStatus = z.infer<typeof documentStatusSchema>;

export const createDocumentRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  folderId: uuidV7.nullable().optional(),
  title: z.string().trim().min(1).max(240),
  documentType: documentTypeSchema.default('general'),
  classification: documentClassificationSchema.default('internal'),
  tags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  ocrText: z.string().max(100_000).nullable().optional(),
});
export type CreateDocumentRequest = z.infer<typeof createDocumentRequestSchema>;

export const documentRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  legalEntityId: uuidV7,
  folderId: uuidV7.nullable(),
  title: z.string().trim().min(1).max(240),
  documentType: documentTypeSchema,
  classification: documentClassificationSchema,
  status: documentStatusSchema,
  currentVersionNumber: z.number().int().min(0),
  tags: z.array(z.string()),
  ocrText: z.string().nullable(),
  createdByUserId: uuidV7,
  createdAt: isoDatetime,
  updatedAt: isoDatetime,
});
export type DocumentRecord = z.infer<typeof documentRecordSchema>;

export const fileScanStatusSchema = z.enum(['PENDING_SCAN', 'CLEAN', 'QUARANTINED']);
export type FileScanStatus = z.infer<typeof fileScanStatusSchema>;

export const createFileObjectRequestSchema = z.strictObject({
  objectKey: z
    .string()
    .trim()
    .min(1)
    .max(512)
    .refine((val) => !val.includes('..') && !val.startsWith('/'), {
      message: 'objectKey must be a relative scoped key without path traversal',
    }),
  mimeType: z.string().trim().min(3).max(160),
  sizeBytes: z.number().int().min(1).max(5_368_709_120),
  checksumSha256: sha256Hex,
  scanStatus: fileScanStatusSchema.default('PENDING_SCAN'),
});
export type CreateFileObjectRequest = z.infer<typeof createFileObjectRequestSchema>;

export const updateFileScanStatusRequestSchema = z.strictObject({
  scanStatus: fileScanStatusSchema,
  scannerRef: z.string().trim().min(1).max(120).optional(),
});
export type UpdateFileScanStatusRequest = z.infer<typeof updateFileScanStatusRequestSchema>;

export const fileObjectRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  objectKey: z.string().trim().min(1).max(512),
  mimeType: z.string().trim().min(3).max(160),
  sizeBytes: z.number().int().min(1),
  checksumSha256: sha256Hex,
  scanStatus: fileScanStatusSchema,
  scannedAt: isoDatetime.nullable(),
  createdByUserId: uuidV7,
  createdAt: isoDatetime,
});
export type FileObjectRecord = z.infer<typeof fileObjectRecordSchema>;

export const createDocumentVersionRequestSchema = z.strictObject({
  documentId: uuidV7,
  fileObjectId: uuidV7,
  versionNumber: z.number().int().min(1),
  checksumSha256: sha256Hex,
  changeSummary: z.string().trim().max(500).optional(),
});
export type CreateDocumentVersionRequest = z.infer<typeof createDocumentVersionRequestSchema>;

export const documentVersionRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  documentId: uuidV7,
  fileObjectId: uuidV7,
  versionNumber: z.number().int().min(1),
  checksumSha256: sha256Hex,
  changeSummary: z.string().nullable(),
  createdByUserId: uuidV7,
  createdAt: isoDatetime,
});
export type DocumentVersionRecord = z.infer<typeof documentVersionRecordSchema>;

export const documentSharePermissionSchema = z.enum(['view', 'download']);
export type DocumentSharePermission = z.infer<typeof documentSharePermissionSchema>;

export const createDocumentShareRequestSchema = z.strictObject({
  documentId: uuidV7,
  documentVersionId: uuidV7.nullable().optional(),
  recipientEmail: z.string().trim().email().max(254).nullable().optional(),
  permission: documentSharePermissionSchema.default('view'),
  expiresAt: isoDatetime,
  maxDownloads: z.number().int().min(1).max(10_000).nullable().optional(),
  tokenHash: sha256Hex,
});
export type CreateDocumentShareRequest = z.infer<typeof createDocumentShareRequestSchema>;

export const revokeDocumentShareRequestSchema = z.strictObject({
  revokedAt: isoDatetime.optional(),
  reason: z.string().trim().min(1).max(300).optional(),
});
export type RevokeDocumentShareRequest = z.infer<typeof revokeDocumentShareRequestSchema>;

export const documentShareRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  documentId: uuidV7,
  documentVersionId: uuidV7.nullable(),
  recipientEmail: z.string().nullable(),
  permission: documentSharePermissionSchema,
  tokenHash: sha256Hex,
  expiresAt: isoDatetime,
  maxDownloads: z.number().int().min(1).nullable(),
  downloadCount: z.number().int().min(0),
  revokedAt: isoDatetime.nullable(),
  createdByUserId: uuidV7,
  createdAt: isoDatetime,
});
export type DocumentShareRecord = z.infer<typeof documentShareRecordSchema>;

export const documentApprovalStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type DocumentApprovalStatus = z.infer<typeof documentApprovalStatusSchema>;

export const requestDocumentApprovalRequestSchema = z.strictObject({
  documentId: uuidV7,
  documentVersionId: uuidV7,
  approverUserId: uuidV7,
  note: z.string().trim().max(500).optional(),
});
export type RequestDocumentApprovalRequest = z.infer<typeof requestDocumentApprovalRequestSchema>;

export const decideDocumentApprovalRequestSchema = z.strictObject({
  status: z.enum(['approved', 'rejected']),
  decisionNote: z.string().trim().max(500).optional(),
});
export type DecideDocumentApprovalRequest = z.infer<typeof decideDocumentApprovalRequestSchema>;

export const documentApprovalRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  documentId: uuidV7,
  documentVersionId: uuidV7,
  approverUserId: uuidV7,
  status: documentApprovalStatusSchema,
  decisionNote: z.string().nullable(),
  decidedAt: isoDatetime.nullable(),
  createdAt: isoDatetime,
});
export type DocumentApprovalRecord = z.infer<typeof documentApprovalRecordSchema>;

export const createRetentionHoldRequestSchema = z.strictObject({
  documentId: uuidV7,
  legalHold: z.boolean().default(false),
  retainUntil: isoDatetime.nullable().optional(),
  reason: z.string().trim().min(1).max(500),
  lawfulBasis: z.string().trim().min(1).max(160),
});
export type CreateRetentionHoldRequest = z.infer<typeof createRetentionHoldRequestSchema>;

export const releaseRetentionHoldRequestSchema = z.strictObject({
  releaseReason: z.string().trim().min(1).max(500),
});
export type ReleaseRetentionHoldRequest = z.infer<typeof releaseRetentionHoldRequestSchema>;

export const retentionHoldRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  documentId: uuidV7,
  legalHold: z.boolean(),
  retainUntil: isoDatetime.nullable(),
  reason: z.string(),
  lawfulBasis: z.string(),
  releasedAt: isoDatetime.nullable(),
  createdByUserId: uuidV7,
  createdAt: isoDatetime,
});
export type RetentionHoldRecord = z.infer<typeof retentionHoldRecordSchema>;
