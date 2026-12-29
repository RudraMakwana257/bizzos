'use client';

import { useState, type SyntheticEvent } from 'react';
import type { DocumentClassification, FileScanStatus, FolderVisibility } from '@bizzos/contracts';
import {
  Banner,
  Button,
  DocumentVersionList,
  Input,
  SecureShareDialog,
  Select,
  StateView,
  type ShareLinkConfig,
} from '@bizzos/ui';
import {
  applyDocumentApproval,
  applyRetentionHold,
  applyShareRevocation,
  canDownloadActiveVersion,
  filterDocumentsByFolder,
  toDocumentViewState,
  validateDocumentUpload,
  validateFolderCreation,
  type DocumentViewerRole,
  type WorkspaceDocumentFolder,
  type WorkspaceDocumentItem,
} from './documents-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const FOLDER_AUDIT_ID = '0193a8b2-6000-7000-8000-000000000001';
const FOLDER_CONTRACTS_ID = '0193a8b2-6000-7000-8000-000000000002';

const INITIAL_FOLDERS: readonly WorkspaceDocumentFolder[] = [
  { id: FOLDER_AUDIT_ID, name: 'Statutory & Audit', visibility: 'team', parentFolderId: null },
  { id: FOLDER_CONTRACTS_ID, name: 'Vendor Contracts', visibility: 'tenant', parentFolderId: null },
];

const INITIAL_DOCUMENTS: readonly WorkspaceDocumentItem[] = [
  {
    id: '0193a8b2-6100-7000-8000-000000000001',
    folderId: FOLDER_AUDIT_ID,
    title: 'FY26 Statutory Audit Pack',
    documentType: 'compliance',
    classification: 'confidential',
    status: 'pending_approval',
    approvalStatus: 'pending',
    retentionHoldActive: true,
    legalHoldActive: false,
    holdReason: 'Statutory 7-year audit retention',
    shareUrl: 'https://portal.bizzos.example/share/tok_fy26_audit',
    shareRevoked: false,
    versions: [
      {
        id: 'ver-2',
        versionNumber: 2,
        fileName: 'fy26-audit-pack-v2.pdf',
        sha256Checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        scanStatus: 'CLEAN',
        uploadedBy: 'Priya Nair',
        uploadedAt: '2026-12-28T10:30:00Z',
        retentionHoldActive: true,
        legalHoldActive: false,
        holdReason: 'Statutory 7-year audit retention',
      },
      {
        id: 'ver-1',
        versionNumber: 1,
        fileName: 'fy26-audit-draft-v1.pdf',
        sha256Checksum: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
        scanStatus: 'QUARANTINED',
        uploadedBy: 'External Upload',
        uploadedAt: '2026-12-27T09:00:00Z',
      },
    ],
  },
  {
    id: '0193a8b2-6100-7000-8000-000000000002',
    folderId: FOLDER_CONTRACTS_ID,
    title: 'Logistics Master Service Agreement',
    documentType: 'contract',
    classification: 'internal',
    status: 'approved',
    approvalStatus: 'approved',
    retentionHoldActive: false,
    legalHoldActive: true,
    holdReason: 'Active vendor contract legal hold',
    shareUrl: 'https://portal.bizzos.example/share/tok_msa_2026',
    shareRevoked: false,
    versions: [
      {
        id: 'ver-msa-1',
        versionNumber: 1,
        fileName: 'logistics-msa-signed.pdf',
        sha256Checksum: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
        scanStatus: 'PENDING_SCAN',
        uploadedBy: 'Amit Shah',
        uploadedAt: '2026-12-29T08:15:00Z',
        legalHoldActive: true,
      },
    ],
  },
];

export default function DocumentsWorkspacePage() {
  const [viewerRole, setViewerRole] = useState<DocumentViewerRole>('document_admin');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [folders, setFolders] = useState<readonly WorkspaceDocumentFolder[]>(INITIAL_FOLDERS);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<readonly WorkspaceDocumentItem[]>(INITIAL_DOCUMENTS);
  const [selectedDocId, setSelectedDocId] = useState<string>(INITIAL_DOCUMENTS[0]?.id ?? '');
  const [shareDialogOpen, setShareDialogOpen] = useState(false);

  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderVisibility, setNewFolderVisibility] = useState<FolderVisibility>('team');

  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadKey, setUploadKey] = useState('');
  const [uploadChecksum, setUploadChecksum] = useState('');
  const [uploadClassification, setUploadClassification] =
    useState<DocumentClassification>('internal');
  const [uploadScanStatus, setUploadScanStatus] = useState<FileScanStatus>('PENDING_SCAN');

  const [holdReason, setHoldReason] = useState('');
  const [legalHoldFlag, setLegalHoldFlag] = useState(false);

  const filteredDocs = filterDocumentsByFolder(documents, selectedFolderId);
  const activeDoc =
    filteredDocs.find((d) => d.id === selectedDocId) ?? filteredDocs[0] ?? documents[0] ?? null;

  const viewState = toDocumentViewState(viewerRole, isLoading, error, documents);

  function handleCreateFolder(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const parsed = validateFolderCreation({
      legalEntityId: LEGAL_ENTITY_ID,
      name: newFolderName,
      visibility: newFolderVisibility,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid folder name.');
      return;
    }
    const created: WorkspaceDocumentFolder = {
      id: `0193a8b2-6000-7000-8000-${String(folders.length + 1).padStart(12, '0')}`,
      name: parsed.data.name,
      visibility: parsed.data.visibility,
      parentFolderId: null,
    };
    setFolders((prev) => [...prev, created]);
    setNewFolderName('');
    setError(null);
    setNotice(`Folder "${created.name}" created.`);
  }

  function handleUploadDocument(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const parsed = validateDocumentUpload({
      legalEntityId: LEGAL_ENTITY_ID,
      folderId: selectedFolderId,
      title: uploadTitle,
      classification: uploadClassification,
      objectKey: uploadKey,
      mimeType: 'application/pdf',
      sizeBytes: 4096,
      checksumSha256: uploadChecksum,
      scanStatus: uploadScanStatus,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid document upload metadata.');
      return;
    }
    const nextId = `0193a8b2-6100-7000-8000-${String(documents.length + 1).padStart(12, '0')}`;
    const createdDoc: WorkspaceDocumentItem = {
      id: nextId,
      folderId: selectedFolderId,
      title: uploadTitle.trim(),
      documentType: 'general',
      classification: uploadClassification,
      status: 'pending_approval',
      approvalStatus: 'pending',
      retentionHoldActive: false,
      legalHoldActive: false,
      shareUrl: null,
      shareRevoked: false,
      versions: [
        {
          id: `ver-${String(Date.now())}`,
          versionNumber: 1,
          fileName: parsed.data.objectKey.split('/').pop() ?? 'uploaded-file.pdf',
          sha256Checksum: parsed.data.checksumSha256,
          scanStatus: parsed.data.scanStatus,
          uploadedBy: 'Workspace User',
          uploadedAt: new Date().toISOString(),
        },
      ],
    };
    setDocuments((prev) => [createdDoc, ...prev]);
    setSelectedDocId(nextId);
    setUploadTitle('');
    setUploadKey('');
    setUploadChecksum('');
    setError(null);
    setNotice(`Uploaded "${createdDoc.title}" (${parsed.data.scanStatus}).`);
  }

  function handleDownload(versionId: string): void {
    if (!activeDoc) {
      return;
    }
    if (!canDownloadActiveVersion(activeDoc, versionId)) {
      setError('Download blocked: file must pass malware scan (CLEAN) before download.');
      return;
    }
    setError(null);
    setNotice(`Authorized download started for version ${versionId}.`);
  }

  function handleApproval(decision: 'approved' | 'rejected'): void {
    if (!activeDoc) {
      return;
    }
    const res = applyDocumentApproval(activeDoc, decision, viewerRole);
    if (!res.ok || !res.next) {
      setError(res.error ?? 'Unable to update approval status.');
      return;
    }
    const updated = res.next;
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setError(null);
    setNotice(`Document "${updated.title}" marked ${decision}.`);
  }

  function handleApplyHold(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!activeDoc) {
      return;
    }
    const res = applyRetentionHold(
      activeDoc,
      {
        documentId: activeDoc.id,
        legalHold: legalHoldFlag,
        reason: holdReason,
        lawfulBasis: 'Statutory compliance',
      },
      viewerRole,
    );
    if (!res.ok || !res.next) {
      setError(res.error ?? 'Unable to apply retention hold.');
      return;
    }
    const updated = res.next;
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setHoldReason('');
    setError(null);
    setNotice(`Hold applied to "${updated.title}".`);
  }

  function handleSaveShare(config: ShareLinkConfig): void {
    if (!activeDoc) {
      return;
    }
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === activeDoc.id
          ? {
              ...d,
              shareRevoked: false,
              shareUrl: `https://portal.bizzos.example/share/${d.id.slice(-8)}`,
            }
          : d,
      ),
    );
    setShareDialogOpen(false);
    setNotice(
      `Share settings saved (${config.audienceScope}, expires ${config.expiresAt || 'never'}).`,
    );
  }

  function handleRevokeShare(): void {
    if (!activeDoc) {
      return;
    }
    const revoked = applyShareRevocation(activeDoc);
    setDocuments((prev) => prev.map((d) => (d.id === revoked.id ? revoked : d)));
    setNotice(`Share link revoked immediately for "${revoked.title}".`);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-950">Documents &amp; Knowledge</h1>
          <p className="text-sm text-slate-600">
            Immutable document versions, malware scan quarantine, retention holds, and secure sharing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            label="Role context"
            value={viewerRole}
            options={[
              { value: 'document_admin', label: 'Document Admin' },
              { value: 'legal_counsel', label: 'Legal Counsel' },
              { value: 'member', label: 'Member' },
              { value: 'viewer', label: 'Viewer (Denied)' },
            ]}
            onChange={(e) => {
              setViewerRole(e.target.value as DocumentViewerRole);
            }}
          />
        </div>
      </header>

      {error ? (
        <Banner
          variant="error"
          title="Document action blocked"
          description={error}
          onDismiss={() => {
            setError(null);
          }}
        />
      ) : null}

      {notice ? (
        <Banner
          variant="success"
          title="Updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      {viewState !== 'ready' ? (
        <StateView
          state={viewState}
          {...(viewState === 'error'
            ? {
                onAction: () => {
                  setError(null);
                  setIsLoading(false);
                },
              }
            : {})}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <aside className="space-y-4 lg:col-span-1">
            <nav
              aria-label="Document folders"
              className="space-y-2 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Folders
              </h2>
              <ul className="space-y-1">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderId(null);
                    }}
                    className={[
                      'flex min-h-[44px] w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm font-medium',
                      selectedFolderId === null
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-800 hover:bg-slate-100',
                    ].join(' ')}
                  >
                    <span>All documents</span>
                    <span className="font-mono text-xs">{String(documents.length)}</span>
                  </button>
                </li>
                {folders.map((folder) => (
                  <li key={folder.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFolderId(folder.id);
                      }}
                      className={[
                        'flex min-h-[44px] w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm font-medium',
                        selectedFolderId === folder.id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-800 hover:bg-slate-100',
                      ].join(' ')}
                    >
                      <span className="truncate">{folder.name}</span>
                      <span className="text-xs opacity-80">{folder.visibility}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>

            <form
              onSubmit={handleCreateFolder}
              className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="text-sm font-semibold text-slate-950">New folder</h2>
              <Input
                label="Folder name"
                value={newFolderName}
                onChange={(e) => {
                  setNewFolderName(e.target.value);
                }}
                placeholder="e.g. Tax Filings"
              />
              <Select
                label="Visibility"
                value={newFolderVisibility}
                options={[
                  { value: 'private', label: 'Private' },
                  { value: 'team', label: 'Team' },
                  { value: 'tenant', label: 'Tenant' },
                  { value: 'portal', label: 'Portal' },
                ]}
                onChange={(e) => {
                  setNewFolderVisibility(e.target.value as FolderVisibility);
                }}
              />
              <Button type="submit" variant="secondary" size="sm" className="w-full">
                Create folder
              </Button>
            </form>
          </aside>

          <div className="space-y-6 lg:col-span-3">
            <section
              aria-label="Folder documents"
              className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="text-sm font-semibold text-slate-950">
                Documents ({String(filteredDocs.length)})
              </h2>
              {filteredDocs.length === 0 ? (
                <StateView
                  state="empty"
                  title="No documents in folder"
                  description="Upload a document or switch folders to view records."
                />
              ) : (
                <ul className="divide-y divide-slate-200">
                  {filteredDocs.map((doc) => {
                    const isSelected = activeDoc?.id === doc.id;
                    return (
                      <li key={doc.id} className="py-2.5 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDocId(doc.id);
                          }}
                          aria-current={isSelected ? 'true' : undefined}
                          className={[
                            'flex min-h-[44px] w-full flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-left',
                            isSelected ? 'bg-slate-100' : 'hover:bg-slate-50',
                          ].join(' ')}
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-950">{doc.title}</p>
                            <p className="text-xs text-slate-600">
                              {doc.documentType} · {doc.classification} · Approval: {doc.approvalStatus}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {doc.retentionHoldActive ? (
                              <span className="rounded border border-amber-700 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                                Retention hold
                              </span>
                            ) : null}
                            {doc.legalHoldActive ? (
                              <span className="rounded border border-red-700 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-900">
                                Legal hold
                              </span>
                            ) : null}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {activeDoc ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-950">
                      Approval &amp; sharing controls
                    </p>
                    <p className="text-xs text-slate-600">
                      Status: {activeDoc.status} · Approval: {activeDoc.approvalStatus}
                      {activeDoc.holdReason ? ` · Hold: ${activeDoc.holdReason}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        handleApproval('approved');
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        handleApproval('rejected');
                      }}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setShareDialogOpen(true);
                      }}
                    >
                      Configure share link
                    </Button>
                  </div>
                </div>

                <DocumentVersionList
                  documentTitle={activeDoc.title}
                  versions={activeDoc.versions}
                  onDownload={handleDownload}
                />

                <form
                  onSubmit={handleApplyHold}
                  className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3 sm:items-end"
                >
                  <Input
                    label="Retention / legal hold reason"
                    value={holdReason}
                    onChange={(e) => {
                      setHoldReason(e.target.value);
                    }}
                    placeholder="e.g. Statutory tax audit"
                  />
                  <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-900">
                    <input
                      type="checkbox"
                      checked={legalHoldFlag}
                      onChange={(e) => {
                        setLegalHoldFlag(e.target.checked);
                      }}
                    />
                    <span>Legal hold (prevents deletion)</span>
                  </label>
                  <Button type="submit" variant="secondary" size="sm">
                    Apply hold
                  </Button>
                </form>

                <SecureShareDialog
                  open={shareDialogOpen}
                  resourceName={activeDoc.title}
                  {...(activeDoc.shareUrl !== undefined ? { shareUrl: activeDoc.shareUrl } : {})}
                  isRevoked={Boolean(activeDoc.shareRevoked)}
                  onClose={() => {
                    setShareDialogOpen(false);
                  }}
                  onSaveConfig={handleSaveShare}
                  onRevoke={handleRevokeShare}
                />
              </div>
            ) : null}

            <form
              onSubmit={handleUploadDocument}
              className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2"
            >
              <h2 className="text-sm font-semibold text-slate-950 sm:col-span-2">
                Upload document version
              </h2>
              <Input
                label="Document title"
                value={uploadTitle}
                onChange={(e) => {
                  setUploadTitle(e.target.value);
                }}
                placeholder="e.g. Q4 GST Reconciliation"
              />
              <Input
                label="Scoped object key"
                value={uploadKey}
                onChange={(e) => {
                  setUploadKey(e.target.value);
                }}
                placeholder="tenants/t1/docs/gst-q4.pdf"
              />
              <Input
                label="SHA-256 checksum (64 hex chars)"
                value={uploadChecksum}
                onChange={(e) => {
                  setUploadChecksum(e.target.value);
                }}
                placeholder="e3b0c44298fc1c149afbf4c8996fb924..."
              />
              <Select
                label="Classification"
                value={uploadClassification}
                options={[
                  { value: 'public', label: 'Public' },
                  { value: 'internal', label: 'Internal' },
                  { value: 'confidential', label: 'Confidential' },
                  { value: 'restricted', label: 'Restricted' },
                ]}
                onChange={(e) => {
                  setUploadClassification(e.target.value as DocumentClassification);
                }}
              />
              <Select
                label="Initial scan status"
                value={uploadScanStatus}
                options={[
                  { value: 'PENDING_SCAN', label: 'PENDING_SCAN' },
                  { value: 'CLEAN', label: 'CLEAN' },
                  { value: 'QUARANTINED', label: 'QUARANTINED' },
                ]}
                onChange={(e) => {
                  setUploadScanStatus(e.target.value as FileScanStatus);
                }}
              />
              <div className="flex items-end">
                <Button type="submit" variant="primary" size="sm">
                  Upload document
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
