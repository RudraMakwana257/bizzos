'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  Banner,
  Button,
  Input,
  PublicationRollbackSelector,
  Table,
  type PageRevisionSummary,
} from '@bizzos/ui';
import {
  FIXTURE_DOMAINS,
  FIXTURE_WEBSITE_ID,
  INITIAL_REVISIONS,
  rollbackRevisions,
  validateDomainVerification,
  validatePublishRequest,
  type VerifiedDomainBinding,
} from '../model';

export default function WebsiteDomainsPage() {
  const [domains, setDomains] = useState<readonly VerifiedDomainBinding[]>(FIXTURE_DOMAINS);
  const [revisions, setRevisions] = useState<readonly PageRevisionSummary[]>(INITIAL_REVISIONS);
  const [selectedRevisionId, setSelectedRevisionId] = useState(
    INITIAL_REVISIONS[0]?.revisionId ?? '',
  );
  const [hostname, setHostname] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  function handleVerifyDomain(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = validateDomainVerification(hostname);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid normalized hostname.');
      return;
    }
    setError(undefined);
    const seq = String(domains.length + 1).padStart(4, '0');
    setDomains((prev) => [
      ...prev,
      {
        domainId: `0193a8b2-3333-7000-8000-00000000${seq}`,
        hostname: parsed.data.hostname,
        websiteId: FIXTURE_WEBSITE_ID,
        verified: false,
        dnsChallengeToken: `bizzos-verify=${parsed.data.hostname.replace(/\./g, '-')}`,
        tlsStatus: 'pending',
      },
    ]);
    setHostname('');
    setNotice(
      `Created DNS TXT challenge for ${parsed.data.hostname}. Verify ownership before binding TLS.`,
    );
  }

  function handlePublishNew(): void {
    const parsed = validatePublishRequest(FIXTURE_WEBSITE_ID);
    if (!parsed.success) return;
    const nextVersion = revisions.length + 1;
    const seq = String(nextVersion).padStart(4, '0');
    const newRevId = `0193a8b2-2222-7000-8000-00000000${seq}`;
    const updated: PageRevisionSummary[] = [
      {
        revisionId: newRevId,
        version: nextVersion,
        publishedAt: new Date().toISOString(),
        summary: `Published snapshot v${String(nextVersion)}`,
        blockIds: ['blk-hero-1', 'blk-grid-1'],
        isActive: true,
      },
      ...revisions.map((r) => ({ ...r, isActive: false })),
    ];
    setRevisions(updated);
    setSelectedRevisionId(newRevId);
    setNotice(`Published immutable manifest v${String(nextVersion)} and invalidated public CDN cache.`);
  }

  function handleRollback(revisionId: string): void {
    setRevisions((prev) => rollbackRevisions(prev, revisionId));
    setNotice('Rolled back active publication manifest to selected immutable revision.');
  }

  return (
    <div className="space-y-8" data-testid="website-domains-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Domains & Publication Control
          </h1>
          <p className="text-sm text-slate-600">
            Verify custom domain DNS ownership, publish immutable manifests, or roll back safely.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href="/workspace/website"
            className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
          >
            Back to Builder
          </a>
          <Button variant="primary" size="sm" onClick={handlePublishNew}>
            Publish new version
          </Button>
        </div>
      </header>

      {notice ? (
        <Banner
          variant="success"
          title="Publication state updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <section aria-labelledby="domains-heading" className="space-y-4">
        <h2 id="domains-heading" className="text-base font-semibold text-slate-900">
          Verified domains
        </h2>
        <form onSubmit={handleVerifyDomain} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
          <Input
            id="domain-hostname"
            label="Custom hostname"
            placeholder="shop.yourcompany.com"
            value={hostname}
            {...(error ? { error } : {})}
            onChange={(e) => {
              setHostname(e.target.value);
            }}
            required
          />
          <Button type="submit" variant="secondary" size="md">
            Start DNS verification
          </Button>
        </form>

        <Table
          caption="Bound domains"
          rows={domains}
          rowKey={(d) => d.domainId}
          columns={[
            { key: 'host', header: 'Hostname', renderCell: (d) => d.hostname },
            {
              key: 'verified',
              header: 'Ownership',
              renderCell: (d) => (d.verified ? 'Verified' : 'Pending DNS TXT'),
            },
            { key: 'tls', header: 'TLS', renderCell: (d) => d.tlsStatus },
            {
              key: 'token',
              header: 'DNS Challenge',
              renderCell: (d) => <span className="font-mono text-xs">{d.dnsChallengeToken}</span>,
            },
          ]}
        />
      </section>

      <PublicationRollbackSelector
        revisions={revisions}
        selectedRevisionId={selectedRevisionId}
        onSelectRevision={setSelectedRevisionId}
        onRollback={handleRollback}
      />
    </div>
  );
}
