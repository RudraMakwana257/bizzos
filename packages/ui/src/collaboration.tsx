'use client';

import { useId, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
import { Banner, Button, Dialog, Input, Select } from './primitives.js';
import { StateView, type StandardViewState } from './state-views.js';

export type CollaborationViewState = 'ready' | Exclude<StandardViewState, 'success' | 'offline'>;

export type DocumentScanStatus = 'PENDING_SCAN' | 'CLEAN' | 'QUARANTINED';

export interface DocumentVersionItem {
  readonly id: string;
  readonly versionNumber: number;
  readonly fileName: string;
  readonly sha256Checksum: string;
  readonly scanStatus: DocumentScanStatus;
  readonly uploadedBy: string;
  readonly uploadedAt: string;
  readonly sizeBytes?: number;
  readonly retentionHoldActive?: boolean;
  readonly legalHoldActive?: boolean;
  readonly holdReason?: string;
}

export interface DocumentVersionListProps {
  readonly documentTitle: string;
  readonly versions: readonly DocumentVersionItem[];
  readonly onDownload?: (versionId: string) => void;
  readonly viewState?: CollaborationViewState;
  readonly errorMessage?: string;
  readonly onRetry?: () => void;
}

export type ShareAudienceScope =
  | 'INTERNAL_TEAM'
  | 'EXTERNAL_STAKEHOLDER'
  | 'SPECIFIC_EMAILS'
  | 'PUBLIC_READ_ONLY';

export interface ShareLinkConfig {
  readonly expiresAt: string;
  readonly maxDownloads: number | null;
  readonly audienceScope: ShareAudienceScope;
}

export interface SecureShareDialogProps {
  readonly open: boolean;
  readonly resourceName: string;
  readonly shareUrl?: string | null;
  readonly isRevoked?: boolean;
  readonly initialConfig?: Partial<ShareLinkConfig>;
  readonly viewState?: CollaborationViewState;
  readonly errorMessage?: string;
  readonly onRetry?: () => void;
  readonly onClose: () => void;
  readonly onSaveConfig?: (config: ShareLinkConfig) => void;
  readonly onRevoke?: () => void;
  readonly onCopyLink?: (url: string) => Promise<void> | void;
}

export interface ChannelMember {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly authorized?: boolean;
}

export interface ChannelMessage {
  readonly id: string;
  readonly authorName: string;
  readonly authorRole?: string;
  readonly body: string;
  readonly createdAt: string;
  readonly isPinned?: boolean;
}

export interface ChannelAnnouncement {
  readonly title: string;
  readonly body: string;
  readonly postedBy?: string;
}

export interface NotificationPreferences {
  readonly email: boolean;
  readonly inApp: boolean;
  readonly sms?: boolean;
  readonly mentionsOnly?: boolean;
}

export interface ChannelThreadViewProps {
  readonly channelName: string;
  readonly channelTopic?: string;
  readonly announcement?: ChannelAnnouncement | null;
  readonly members: readonly ChannelMember[];
  readonly messages: readonly ChannelMessage[];
  readonly notificationPreferences: NotificationPreferences;
  readonly onToggleNotification?: (key: keyof NotificationPreferences, nextValue: boolean) => void;
  readonly onSendMessage?: (body: string) => void;
  readonly onDismissAnnouncement?: () => void;
  readonly viewState?: CollaborationViewState;
  readonly errorMessage?: string;
  readonly onRetry?: () => void;
}

export type StakeholderType =
  | 'customer'
  | 'employee'
  | 'supplier'
  | 'distributor'
  | 'franchisee'
  | 'contractor'
  | 'accountant'
  | 'auditor'
  | 'investor'
  | 'partner'
  | 'developer';

export interface PortalBrandingTokens {
  readonly brandName: string;
  readonly accentColor?: string;
  readonly surfaceColor?: string;
}

export interface PortalGrantedResource {
  readonly id: string;
  readonly title: string;
  readonly resourceType: string;
  readonly href: string;
  readonly grantedScope: string;
  readonly expiresAt?: string;
}

export interface PortalAudienceShellProps {
  readonly stakeholderType: StakeholderType;
  readonly stakeholderName: string;
  readonly branding: PortalBrandingTokens;
  readonly grantedResources: readonly PortalGrantedResource[];
  readonly activeResourceId?: string;
  readonly onSelectResource?: (resourceId: string) => void;
  readonly onSignOut?: () => void;
  readonly viewState?: CollaborationViewState;
  readonly errorMessage?: string;
  readonly onRetry?: () => void;
  readonly children?: ReactNode;
}

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

const SCAN_BADGE_CLASSES: Record<DocumentScanStatus, string> = {
  CLEAN: 'border-emerald-700 bg-emerald-50 text-emerald-900',
  PENDING_SCAN: 'border-amber-700 bg-amber-50 text-amber-900',
  QUARANTINED: 'border-red-700 bg-red-50 text-red-900',
};

const AUDIENCE_OPTIONS: readonly { readonly value: ShareAudienceScope; readonly label: string }[] = [
  { value: 'INTERNAL_TEAM', label: 'Internal team' },
  { value: 'EXTERNAL_STAKEHOLDER', label: 'External stakeholder' },
  { value: 'SPECIFIC_EMAILS', label: 'Specific recipients' },
  { value: 'PUBLIC_READ_ONLY', label: 'Public read-only' },
];

/** Formats a SHA-256 hex digest into a compact 12-character preview. */
export function formatSha256Preview(checksum: string): string {
  const trimmed = checksum.trim();
  if (trimmed.length <= 12) {
    return trimmed;
  }
  return `${trimmed.slice(0, 12)}…`;
}

/** Enforces that only CLEAN documents may be downloaded; QUARANTINED and PENDING_SCAN are blocked. */
export function canDownloadDocumentVersion(scanStatus: DocumentScanStatus): boolean {
  return scanStatus === 'CLEAN';
}

/** Sanitizes untrusted URLs to allow only relative paths or http/https origins. */
export function sanitizeSafeUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) {
    return '#';
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}

/** Validates 6-digit hex color tokens to prevent CSS injection via branding props. */
export function sanitizeHexColor(value: string | undefined, fallback: string): string {
  if (!value) {
    return fallback;
  }
  const trimmed = value.trim();
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed : fallback;
}

function renderNonReadyState(
  viewState: CollaborationViewState,
  errorMessage?: string,
  onRetry?: () => void,
): ReactNode | null {
  if (viewState === 'ready') {
    return null;
  }
  return (
    <StateView
      state={viewState}
      {...(viewState === 'error' && errorMessage ? { description: errorMessage } : {})}
      {...(viewState === 'error' && onRetry ? { onAction: onRetry } : {})}
    />
  );
}

/**
 * Displays immutable document version history with SHA-256 checksum preview,
 * upload scan status badges, quarantine download blocking, and retention/legal holds.
 */
export function DocumentVersionList({
  documentTitle,
  versions,
  onDownload,
  viewState = 'ready',
  errorMessage,
  onRetry,
}: DocumentVersionListProps) {
  const nonReady = renderNonReadyState(viewState, errorMessage, onRetry);
  if (nonReady) {
    return nonReady;
  }

  if (versions.length === 0) {
    return (
      <StateView
        state="empty"
        title="No document versions"
        description={`No immutable versions recorded for ${documentTitle} yet.`}
      />
    );
  }

  return (
    <section
      aria-label={`Version history for ${documentTitle}`}
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-950">{documentTitle}</h2>
          <p className="text-xs text-slate-600">Immutable history · {String(versions.length)} versions</p>
        </div>
        <span className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800">
          Immutable history
        </span>
      </header>

      <ol className="space-y-3">
        {versions.map((version) => {
          const downloadable = canDownloadDocumentVersion(version.scanStatus);
          const isQuarantined = version.scanStatus === 'QUARANTINED';
          const checksumPreview = formatSha256Preview(version.sha256Checksum);

          return (
            <li
              key={version.id}
              className="flex flex-col justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/50 p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    v{String(version.versionNumber)}
                  </span>
                  <span className="truncate text-sm font-medium text-slate-950">
                    {version.fileName}
                  </span>
                  <span
                    className={[
                      'inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold',
                      SCAN_BADGE_CLASSES[version.scanStatus],
                    ].join(' ')}
                  >
                    {version.scanStatus}
                  </span>
                  {version.retentionHoldActive ? (
                    <span className="inline-flex items-center rounded border border-amber-700 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                      Retention hold
                    </span>
                  ) : null}
                  {version.legalHoldActive ? (
                    <span className="inline-flex items-center rounded border border-red-700 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-900">
                      Legal hold
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span>Uploaded by {version.uploadedBy}</span>
                  <span>{version.uploadedAt}</span>
                  <code
                    title={version.sha256Checksum}
                    aria-label={`SHA-256 checksum ${version.sha256Checksum}`}
                    className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800"
                  >
                    SHA-256: {checksumPreview}
                  </code>
                </div>

                {version.holdReason ? (
                  <p className="text-xs font-medium text-amber-900">{version.holdReason}</p>
                ) : null}
              </div>

              <div className="shrink-0">
                {onDownload ? (
                  <Button
                    variant={downloadable ? 'secondary' : 'ghost'}
                    size="sm"
                    disabled={!downloadable}
                    aria-label={
                      isQuarantined
                        ? `Download blocked: ${version.fileName} is quarantined`
                        : downloadable
                          ? `Download ${version.fileName} v${String(version.versionNumber)}`
                          : `Download unavailable while ${version.fileName} is pending scan`
                    }
                    onClick={() => {
                      if (downloadable) {
                        onDownload(version.id);
                      }
                    }}
                  >
                    {isQuarantined
                      ? 'Download blocked: quarantined'
                      : downloadable
                        ? 'Download'
                        : 'Awaiting scan'}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Accessible modal dialog for configuring secure document share links with expiry,
 * download limits, audience scope, copy feedback, and immediate revocation.
 */
export function SecureShareDialog({
  open,
  resourceName,
  shareUrl,
  isRevoked = false,
  initialConfig,
  viewState = 'ready',
  errorMessage,
  onRetry,
  onClose,
  onSaveConfig,
  onRevoke,
  onCopyLink,
}: SecureShareDialogProps) {
  const [expiresAt, setExpiresAt] = useState(initialConfig?.expiresAt ?? '');
  const [maxDownloads, setMaxDownloads] = useState(
    initialConfig?.maxDownloads != null ? String(initialConfig.maxDownloads) : '',
  );
  const [audienceScope, setAudienceScope] = useState<ShareAudienceScope>(
    initialConfig?.audienceScope ?? 'INTERNAL_TEAM',
  );
  const [copyStatus, setCopyStatus] = useState<string>('');

  const safeUrl = shareUrl && !isRevoked ? sanitizeSafeUrl(shareUrl) : '';
  const hasActiveUrl = Boolean(safeUrl && safeUrl !== '#');

  function handleSave(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!onSaveConfig) {
      return;
    }
    const parsedMax = maxDownloads.trim() === '' ? null : Math.max(1, Number(maxDownloads));
    onSaveConfig({
      expiresAt,
      maxDownloads: parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null,
      audienceScope,
    });
  }

  async function handleCopy(): Promise<void> {
    if (!hasActiveUrl) {
      return;
    }
    try {
      if (typeof navigator !== 'undefined') {
        await navigator.clipboard.writeText(safeUrl);
      }
      await onCopyLink?.(safeUrl);
      setCopyStatus('Share link copied to clipboard.');
    } catch {
      setCopyStatus('Unable to copy link automatically.');
    }
  }

  return (
    <Dialog
      open={open}
      title={`Share ${resourceName}`}
      description="Configure access expiry, download cap, and audience scope."
      onClose={onClose}
    >
      {viewState !== 'ready' ? (
        renderNonReadyState(viewState, errorMessage, onRetry)
      ) : (
        <div className="space-y-4">
          {isRevoked ? (
            <Banner
              variant="warning"
              title="Share link revoked"
              description="This link has been immediately invalidated and no longer grants access."
            />
          ) : null}

          {hasActiveUrl ? (
            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <Input
                    label="Active share link"
                    value={safeUrl}
                    readOnly
                    className="font-mono text-xs"
                  />
                </div>
                <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
                  Copy link
                </Button>
              </div>
              {copyStatus ? (
                <p role="status" aria-live="polite" className="text-xs font-medium text-emerald-800">
                  {copyStatus}
                </p>
              ) : null}
            </div>
          ) : null}

          <form onSubmit={handleSave} className="space-y-3">
            <Input
              label="Expiry date"
              type="date"
              value={expiresAt}
              onChange={(e) => {
                setExpiresAt(e.target.value);
              }}
            />
            <Input
              label="Max downloads"
              type="number"
              min={1}
              placeholder="Unlimited"
              value={maxDownloads}
              onChange={(e) => {
                setMaxDownloads(e.target.value);
              }}
            />
            <Select
              label="Audience scope"
              value={audienceScope}
              options={AUDIENCE_OPTIONS}
              onChange={(e) => {
                setAudienceScope(e.target.value as ShareAudienceScope);
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              {onRevoke ? (
                <Button variant="danger" size="sm" disabled={isRevoked} onClick={onRevoke}>
                  Revoke share link
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                {onSaveConfig ? (
                  <Button type="submit" variant="primary" size="sm">
                    Save share settings
                  </Button>
                ) : null}
              </div>
            </div>
          </form>
        </div>
      )}
    </Dialog>
  );
}

/**
 * Communication channel view with announcement banner, authorized member list,
 * XSS-safe message thread, composer, and keyboard-accessible notification toggles.
 */
export function ChannelThreadView({
  channelName,
  channelTopic,
  announcement,
  members,
  messages,
  notificationPreferences,
  onToggleNotification,
  onSendMessage,
  onDismissAnnouncement,
  viewState = 'ready',
  errorMessage,
  onRetry,
}: ChannelThreadViewProps) {
  const [draft, setDraft] = useState('');
  const composerId = useId();

  const nonReady = renderNonReadyState(viewState, errorMessage, onRetry);
  if (nonReady) {
    return nonReady;
  }

  // Enforce membership boundary: revoked/unauthorized members are never displayed.
  const authorizedMembers = members.filter((m) => m.authorized !== false);

  const preferenceItems: readonly {
    readonly key: keyof NotificationPreferences;
    readonly label: string;
    readonly enabled: boolean;
  }[] = [
    { key: 'inApp', label: 'In-app notifications', enabled: notificationPreferences.inApp },
    { key: 'email', label: 'Email notifications', enabled: notificationPreferences.email },
    { key: 'sms', label: 'SMS notifications', enabled: Boolean(notificationPreferences.sms) },
    { key: 'mentionsOnly', label: 'Mentions only', enabled: Boolean(notificationPreferences.mentionsOnly) },
  ];

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !onSendMessage) {
      return;
    }
    onSendMessage(trimmed);
    setDraft('');
  }

  return (
    <section
      aria-label={`Channel ${channelName}`}
      className="grid grid-cols-1 gap-4 lg:grid-cols-4"
    >
      <div className="space-y-4 lg:col-span-3">
        <header className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-base font-semibold text-slate-950">{channelName}</h2>
          {channelTopic ? <p className="text-sm text-slate-600">{channelTopic}</p> : null}
        </header>

        {announcement ? (
          <Banner
            variant="info"
            title={announcement.title}
            description={
              announcement.postedBy
                ? `${announcement.body} — ${announcement.postedBy}`
                : announcement.body
            }
            {...(onDismissAnnouncement ? { onDismiss: onDismissAnnouncement } : {})}
          />
        ) : null}

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          {messages.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-600">
              No messages in {channelName} yet.
            </p>
          ) : (
            <ol aria-label="Channel messages" className="divide-y divide-slate-200">
              {messages.map((msg) => (
                <li key={msg.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-950">
                      {msg.authorName}
                      {msg.authorRole ? (
                        <span className="ml-2 text-xs font-normal text-slate-600">
                          {msg.authorRole}
                        </span>
                      ) : null}
                    </span>
                    <span className="font-mono text-xs text-slate-500">{msg.createdAt}</span>
                  </div>
                  <p className="text-sm text-slate-800">{msg.body}</p>
                </li>
              ))}
            </ol>
          )}
        </div>

        {onSendMessage ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-2 rounded-lg border border-slate-200 bg-white p-4"
          >
            <label htmlFor={composerId} className="block text-sm font-medium text-slate-900">
              Message {channelName}
            </label>
            <textarea
              id={composerId}
              rows={3}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
              }}
              placeholder="Write an update for authorized channel members…"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            />
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" disabled={draft.trim().length === 0}>
                Send message
              </Button>
            </div>
          </form>
        ) : null}
      </div>

      <aside aria-label="Channel details" className="space-y-4">
        <section
          aria-label="Authorized channel members"
          className="space-y-2 rounded-lg border border-slate-200 bg-white p-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Authorized members ({String(authorizedMembers.length)})
          </h3>
          {authorizedMembers.length === 0 ? (
            <p className="text-xs text-slate-600">No authorized members.</p>
          ) : (
            <ul className="space-y-2">
              {authorizedMembers.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-slate-900">{member.name}</span>
                  <span className="text-xs text-slate-600">{member.role}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Notification preferences"
          className="space-y-2 rounded-lg border border-slate-200 bg-white p-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Notifications
          </h3>
          <div className="space-y-1.5">
            {preferenceItems.map((item) => (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={item.enabled}
                onClick={() => {
                  onToggleNotification?.(item.key, !item.enabled);
                }}
                className="flex min-h-[44px] w-full items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-left text-sm text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <span>{item.label}</span>
                <span
                  className={[
                    'rounded px-2 py-0.5 text-xs font-semibold',
                    item.enabled
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700',
                  ].join(' ')}
                >
                  {item.enabled ? 'On' : 'Off'}
                </span>
              </button>
            ))}
          </div>
        </section>
      </aside>
    </section>
  );
}

/**
 * Branded external stakeholder portal shell, strictly isolated from internal
 * workspace navigation, rendering stakeholder badge, branding tokens, and granted resources.
 */
export function PortalAudienceShell({
  stakeholderType,
  stakeholderName,
  branding,
  grantedResources,
  activeResourceId,
  onSelectResource,
  onSignOut,
  viewState = 'ready',
  errorMessage,
  onRetry,
  children,
}: PortalAudienceShellProps) {
  const accentColor = sanitizeHexColor(branding.accentColor, '#0F172A');
  const surfaceColor = sanitizeHexColor(branding.surfaceColor, '#FFFFFF');
  const portalCssVars = {
    '--portal-accent': accentColor,
    '--portal-surface': surfaceColor,
  } as CSSProperties;

  const nonReady = renderNonReadyState(viewState, errorMessage, onRetry);

  return (
    <div
      data-portal-boundary="external-stakeholder"
      data-stakeholder-type={stakeholderType}
      style={portalCssVars}
      className="min-h-screen bg-slate-50 text-slate-900"
    >
      <a
        href="#portal-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to portal content
      </a>

      <header
        style={{ backgroundColor: surfaceColor, borderTopColor: accentColor }}
        className="border-b border-t-4 border-b-slate-200"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-base font-semibold tracking-tight text-slate-950">
              {branding.brandName}
            </span>
            <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-slate-900">
              {stakeholderType.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-700">{stakeholderName}</span>
            {onSignOut ? (
              <Button variant="secondary" size="sm" onClick={onSignOut}>
                Sign out
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 md:grid-cols-4">
        <nav aria-label="Granted portal resources" className="md:col-span-1">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
            Granted resources
          </h2>
          {grantedResources.length === 0 ? (
            <p className="rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-600">
              No resources granted.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {grantedResources.map((resource) => {
                const isActive = resource.id === activeResourceId;
                const safeHref = sanitizeSafeUrl(resource.href);

                return (
                  <li key={resource.id}>
                    <a
                      href={safeHref}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={(e) => {
                        if (safeHref === '#') {
                          e.preventDefault();
                        }
                        onSelectResource?.(resource.id);
                      }}
                      className={[
                        'flex min-h-[44px] flex-col justify-center rounded-md border px-3 py-2 text-sm',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-100',
                      ].join(' ')}
                    >
                      <span className="font-medium">{resource.title}</span>
                      <span
                        className={[
                          'text-xs',
                          isActive ? 'text-slate-200' : 'text-slate-600',
                        ].join(' ')}
                      >
                        {resource.resourceType} · {resource.grantedScope}
                        {resource.expiresAt ? ` · Expires ${resource.expiresAt}` : ''}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </nav>

        <main id="portal-main-content" tabIndex={-1} className="min-w-0 md:col-span-3">
          {nonReady ??
            (grantedResources.length === 0 ? (
              <StateView
                state="empty"
                title="No granted resources"
                description="No resources have been explicitly granted to this external portal account."
              />
            ) : (
              children
            ))}
        </main>
      </div>
    </div>
  );
}
