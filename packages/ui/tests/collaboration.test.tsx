import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  canDownloadDocumentVersion,
  ChannelThreadView,
  DocumentVersionList,
  formatSha256Preview,
  LIGHT_THEME_COLORS,
  meetsWcagAA,
  PortalAudienceShell,
  sanitizeHexColor,
  sanitizeSafeUrl,
  SecureShareDialog,
} from '../src/index.js';

describe('@bizzos/ui collaboration, documents & portal components', () => {
  describe('DocumentVersionList', () => {
    const sampleVersions = [
      {
        id: 'ver-3',
        versionNumber: 3,
        fileName: 'FY26-Audit-Pack.pdf',
        sha256Checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        scanStatus: 'CLEAN' as const,
        uploadedBy: 'Priya Nair',
        uploadedAt: '2026-12-28T10:30:00Z',
        retentionHoldActive: true,
        legalHoldActive: true,
        holdReason: 'Statutory 7-year audit retention',
      },
      {
        id: 'ver-2',
        versionNumber: 2,
        fileName: 'payload-<script>alert(1)</script>.pdf',
        sha256Checksum: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
        scanStatus: 'QUARANTINED' as const,
        uploadedBy: 'External <img src=x onerror=alert(1)>',
        uploadedAt: '2026-12-27T09:00:00Z',
      },
      {
        id: 'ver-1',
        versionNumber: 1,
        fileName: 'draft-contract.docx',
        sha256Checksum: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
        scanStatus: 'PENDING_SCAN' as const,
        uploadedBy: 'Amit Shah',
        uploadedAt: '2026-12-26T08:00:00Z',
      },
    ];

    it('renders immutable version history, SHA-256 preview, scan badges, holds, and blocks quarantined downloads', () => {
      const html = renderToStaticMarkup(
        <DocumentVersionList
          documentTitle="FY26 Statutory Audit"
          versions={sampleVersions}
          onDownload={() => {}}
        />,
      );

      expect(html).toContain('FY26 Statutory Audit');
      expect(html).toContain('Immutable history');
      expect(html).toContain('v3');
      expect(html).toContain(
        formatSha256Preview('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'),
      );
      expect(html).toContain('CLEAN');
      expect(html).toContain('QUARANTINED');
      expect(html).toContain('PENDING_SCAN');
      expect(html).toContain('Retention hold');
      expect(html).toContain('Legal hold');
      expect(html).toContain('Statutory 7-year audit retention');

      // Download enabled only for CLEAN, blocked for QUARANTINED and PENDING_SCAN
      expect(canDownloadDocumentVersion('CLEAN')).toBe(true);
      expect(canDownloadDocumentVersion('QUARANTINED')).toBe(false);
      expect(canDownloadDocumentVersion('PENDING_SCAN')).toBe(false);
      expect(html).toContain('Download blocked: quarantined');
      expect(html).toContain('aria-label="Download blocked: payload-&lt;script&gt;alert(1)&lt;/script&gt;.pdf is quarantined"');

      // XSS escaping
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img src=x');
    });

    it('handles loading, empty, error, and permission-denied states', () => {
      for (const state of ['loading', 'empty', 'error', 'permission-denied'] as const) {
        const html = renderToStaticMarkup(
          <DocumentVersionList
            documentTitle="Restricted Doc"
            versions={[]}
            viewState={state}
            onRetry={() => {}}
          />,
        );
        expect(html).toContain(`data-bizzos-state="${state}"`);
      }

      const emptyListHtml = renderToStaticMarkup(
        <DocumentVersionList documentTitle="New Doc" versions={[]} />,
      );
      expect(emptyListHtml).toContain('data-bizzos-state="empty"');
    });
  });

  describe('SecureShareDialog', () => {
    it('renders share link controls, expiry, max downloads, audience scope, revoke action, and sanitizes URLs', () => {
      const html = renderToStaticMarkup(
        <SecureShareDialog
          open
          resourceName="Q4-Financial-Pack.pdf"
          shareUrl="https://portal.bizzos.example/share/tok_123"
          initialConfig={{
            expiresAt: '2026-12-31',
            maxDownloads: 5,
            audienceScope: 'EXTERNAL_STAKEHOLDER',
          }}
          onClose={() => {}}
          onSaveConfig={() => {}}
          onRevoke={() => {}}
          onCopyLink={() => {}}
        />,
      );

      expect(html).toContain('role="dialog"');
      expect(html).toContain('aria-modal="true"');
      expect(html).toContain('Q4-Financial-Pack.pdf');
      expect(html).toContain('Expiry date');
      expect(html).toContain('Max downloads');
      expect(html).toContain('Audience scope');
      expect(html).toContain('https://portal.bizzos.example/share/tok_123');
      expect(html).toContain('Copy link');
      expect(html).toContain('Revoke share link');
      expect(html).toContain('Save share settings');
    });

    it('hides link when revoked and blocks unsafe javascript: share URLs', () => {
      const revokedHtml = renderToStaticMarkup(
        <SecureShareDialog
          open
          resourceName="Secret.pdf"
          shareUrl="https://portal.bizzos.example/share/tok_revoked"
          isRevoked
          onClose={() => {}}
        />,
      );
      expect(revokedHtml).toContain('Share link revoked');
      expect(revokedHtml).not.toContain('tok_revoked');

      expect(sanitizeSafeUrl('javascript:alert(1)')).toBe('#');
      expect(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>')).toBe('#');
      expect(sanitizeSafeUrl('https://portal.bizzos.example/doc/1')).toBe(
        'https://portal.bizzos.example/doc/1',
      );
      expect(sanitizeSafeUrl('/portal/docs/1')).toBe('/portal/docs/1');
    });

    it('renders nothing when closed and supports error/permission-denied states', () => {
      expect(
        renderToStaticMarkup(
          <SecureShareDialog open={false} resourceName="Closed.pdf" onClose={() => {}} />,
        ),
      ).toBe('');

      const deniedHtml = renderToStaticMarkup(
        <SecureShareDialog
          open
          resourceName="Denied.pdf"
          viewState="permission-denied"
          onClose={() => {}}
        />,
      );
      expect(deniedHtml).toContain('data-bizzos-state="permission-denied"');
    });
  });

  describe('ChannelThreadView', () => {
    it('renders announcement banner, authorized members only, escaped messages, composer, and notification toggles', () => {
      const html = renderToStaticMarkup(
        <ChannelThreadView
          channelName="#finance-close"
          channelTopic="Month-end reconciliation"
          announcement={{
            title: 'FY26 Close Freeze',
            body: 'Postings lock at 18:00 IST.',
            postedBy: 'Controller',
          }}
          members={[
            { id: 'm1', name: 'Asha Patel', role: 'Controller', authorized: true },
            { id: 'm2', name: 'Revoked User', role: 'Former', authorized: false },
          ]}
          messages={[
            {
              id: 'msg-1',
              authorName: 'Asha Patel',
              authorRole: 'Controller',
              body: 'Trial balance <script>alert(1)</script> verified.',
              createdAt: '2026-12-28T11:00:00Z',
            },
          ]}
          notificationPreferences={{
            email: true,
            inApp: true,
            sms: false,
            mentionsOnly: false,
          }}
          onToggleNotification={() => {}}
          onSendMessage={() => {}}
        />,
      );

      expect(html).toContain('#finance-close');
      expect(html).toContain('FY26 Close Freeze');
      expect(html).toContain('Asha Patel');
      expect(html).not.toContain('Revoked User');
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(html).not.toContain('<script>');
      expect(html).toContain('role="switch"');
      expect(html).toContain('aria-checked="true"');
      expect(html).toContain('aria-checked="false"');
      expect(html).toContain('Send message');
    });

    it('handles loading, empty, error, and permission-denied states', () => {
      for (const state of ['loading', 'empty', 'error', 'permission-denied'] as const) {
        const html = renderToStaticMarkup(
          <ChannelThreadView
            channelName="#audit"
            members={[]}
            messages={[]}
            notificationPreferences={{ email: false, inApp: true }}
            viewState={state}
          />,
        );
        expect(html).toContain(`data-bizzos-state="${state}"`);
      }
    });
  });

  describe('PortalAudienceShell', () => {
    it('isolates external portal shell from workspace navigation and renders branding, stakeholder badge, and granted resources', () => {
      const html = renderToStaticMarkup(
        <PortalAudienceShell
          stakeholderType="auditor"
          stakeholderName="KPMG Statutory Team"
          branding={{
            brandName: 'Acme Manufacturing Portal',
            accentColor: '#1E3A8A',
            surfaceColor: '#FFFFFF',
          }}
          grantedResources={[
            {
              id: 'res-1',
              title: 'FY26 General Ledger Export',
              resourceType: 'Report',
              href: '/portal/reports/fy26-gl',
              grantedScope: 'Read-only',
              expiresAt: '2027-01-31',
            },
            {
              id: 'res-2',
              title: 'Unsafe Link',
              resourceType: 'Document',
              href: 'javascript:alert(1)',
              grantedScope: 'Read-only',
            },
          ]}
          activeResourceId="res-1"
          onSignOut={() => {}}
        >
          <p>Authorized audit workspace content</p>
        </PortalAudienceShell>,
      );

      expect(html).toContain('data-portal-boundary="external-stakeholder"');
      expect(html).toContain('data-stakeholder-type="auditor"');
      expect(html).toContain('Acme Manufacturing Portal');
      expect(html).toContain('AUDITOR');
      expect(html).toContain('KPMG Statutory Team');
      expect(html).toContain('aria-label="Granted portal resources"');
      expect(html).toContain('FY26 General Ledger Export');
      expect(html).toContain('aria-current="page"');
      expect(html).not.toContain('javascript:alert(1)');
      // Must not leak workspace primary navigation
      expect(html).not.toContain('Primary navigation');
      expect(html).toContain('--portal-accent:#1E3A8A');
      expect(sanitizeHexColor('red; background:url(x)', '#0F172A')).toBe('#0F172A');
    });

    it('handles loading, empty, error, and permission-denied states and meets WCAG 2.2 AA contrast', () => {
      for (const state of ['loading', 'empty', 'error', 'permission-denied'] as const) {
        const html = renderToStaticMarkup(
          <PortalAudienceShell
            stakeholderType="supplier"
            stakeholderName="Vendor A"
            branding={{ brandName: 'Vendor Portal' }}
            grantedResources={[]}
            viewState={state}
          />,
        );
        expect(html).toContain(`data-bizzos-state="${state}"`);
      }

      expect(meetsWcagAA(LIGHT_THEME_COLORS.statusSuccessText, LIGHT_THEME_COLORS.statusSuccessBg)).toBe(true);
      expect(meetsWcagAA(LIGHT_THEME_COLORS.statusWarningText, LIGHT_THEME_COLORS.statusWarningBg)).toBe(true);
      expect(meetsWcagAA(LIGHT_THEME_COLORS.statusErrorText, LIGHT_THEME_COLORS.statusErrorBg)).toBe(true);
    });
  });
});
