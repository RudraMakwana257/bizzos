'use client';

import { useState, type SyntheticEvent } from 'react';
import type { ProductKind } from '@bizzos/contracts';
import { Banner, Button, Input, Select, Table } from '@bizzos/ui';
import {
  applyTenantLifecycleAction,
  applyTrialExtension,
  createAuditedJitGrant,
  FIXTURE_ADMIN_TENANTS,
  jitSupportRequestSchema,
  type AdminAuditEntry,
  type AdminTenantRecord,
  type JitSupportGrant,
  type JitSupportScope,
} from './model';

export default function AdminConsolePage() {
  const [tenants, setTenants] = useState<readonly AdminTenantRecord[]>(FIXTURE_ADMIN_TENANTS);
  const [selectedTenantId, setSelectedTenantId] = useState(
    FIXTURE_ADMIN_TENANTS[0]?.tenantId ?? '',
  );
  const [grants, setGrants] = useState<readonly JitSupportGrant[]>([]);
  const [audits, setAudits] = useState<readonly AdminAuditEntry[]>([]);

  // Case-scoped JIT support form
  const [caseId, setCaseId] = useState('');
  const [scope, setScope] = useState<JitSupportScope>('read_diagnostics');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [jitReason, setJitReason] = useState('');
  const [jitError, setJitError] = useState<string | undefined>(undefined);

  // Trial admin form
  const [trialProduct, setTrialProduct] = useState<ProductKind>('website');
  const [extensionDays, setExtensionDays] = useState('14');
  const [trialReason, setTrialReason] = useState('Customer onboarding extension');

  const [notice, setNotice] = useState<string | null>(null);

  function handleJitSubmit(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = jitSupportRequestSchema.safeParse({
      caseId,
      tenantId: selectedTenantId,
      scope,
      durationMinutes: Number(durationMinutes),
      reason: jitReason,
    });
    if (!parsed.success) {
      setJitError(parsed.error.issues[0].message);
      return;
    }
    setJitError(undefined);
    const { grant, audit } = createAuditedJitGrant(parsed.data, 'ops-admin@bizzos.internal');
    setGrants((prev) => [grant, ...prev]);
    setAudits((prev) => [audit, ...prev]);
    setCaseId('');
    setJitReason('');
    setNotice(`Issued time-bounded JIT access (${grant.grantId}) expiring ${grant.expiresAt}.`);
  }

  function handleExtendTrial(): void {
    const target = tenants.find((t) => t.tenantId === selectedTenantId);
    if (!target) return;
    const result = applyTrialExtension(
      target,
      {
        tenantId: target.tenantId,
        productKind: trialProduct,
        extensionDays: Number(extensionDays) || 14,
        reason: trialReason,
      },
      'ops-admin@bizzos.internal',
    );
    setTenants((prev) => prev.map((t) => (t.tenantId === target.tenantId ? result.tenant : t)));
    setAudits((prev) => [result.audit, ...prev]);
    setNotice(`Extended ${trialProduct} trial for ${target.name}.`);
  }

  function handleLifecycle(action: 'suspend' | 'reactivate'): void {
    const target = tenants.find((t) => t.tenantId === selectedTenantId);
    if (!target) return;
    const result = applyTenantLifecycleAction(
      target,
      {
        tenantId: target.tenantId,
        action,
        reason: `Operator ${action} via Platform Admin Console`,
      },
      'ops-admin@bizzos.internal',
    );
    setTenants((prev) => prev.map((t) => (t.tenantId === target.tenantId ? result.tenant : t)));
    setAudits((prev) => [result.audit, ...prev]);
    setNotice(`Tenant ${target.name} ${action}d and recorded in audit log.`);
  }

  return (
    <div className="space-y-8" data-testid="admin-console-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Platform Administration
        </h1>
        <p className="text-sm text-slate-600">
          Case-scoped JIT support access, tenant lifecycle, and independent trial governance.
          Every action is audit-logged; no standing superadmin access exists.
        </p>
      </header>

      {notice ? (
        <Banner
          variant="info"
          title="Admin action recorded"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <section aria-labelledby="jit-heading" className="space-y-4">
        <h2 id="jit-heading" className="text-base font-semibold text-slate-900">
          1. Case-scoped JIT support access (SEC-07)
        </h2>
        <form onSubmit={handleJitSubmit} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
          <Select
            id="admin-tenant-select"
            label="Target tenant"
            value={selectedTenantId}
            options={tenants.map((t) => ({ value: t.tenantId, label: t.name }))}
            onChange={(e) => {
              setSelectedTenantId(e.target.value);
            }}
          />
          <Input
            id="jit-case-id"
            label="Support case ID"
            placeholder="CASE-4821"
            value={caseId}
            {...(jitError ? { error: jitError } : {})}
            onChange={(e) => {
              setCaseId(e.target.value);
            }}
            required
          />
          <Select
            id="jit-scope"
            label="Scoped permission"
            value={scope}
            options={[
              { value: 'read_diagnostics', label: 'Read diagnostics' },
              { value: 'trial_adjust', label: 'Trial adjustment' },
              { value: 'placement_inspect', label: 'Placement inspect' },
            ]}
            onChange={(e) => {
              setScope(e.target.value as JitSupportScope);
            }}
          />
          <Input
            id="jit-duration"
            label="Duration (minutes, 15–240)"
            type="number"
            min={15}
            max={240}
            value={durationMinutes}
            onChange={(e) => {
              setDurationMinutes(e.target.value);
            }}
            required
          />
          <Input
            id="jit-reason"
            label="Justification"
            placeholder="Investigating webhook reconciliation lag"
            value={jitReason}
            onChange={(e) => {
              setJitReason(e.target.value);
            }}
            required
          />
          <Button type="submit" variant="primary" size="md">
            Request JIT grant
          </Button>
        </form>

        <Table
          caption="Active JIT support grants"
          rows={grants}
          rowKey={(g) => g.grantId}
          emptyMessage="No active JIT support grants."
          columns={[
            { key: 'case', header: 'Case ID', renderCell: (g) => g.caseId },
            { key: 'scope', header: 'Scope', renderCell: (g) => g.scope },
            { key: 'expires', header: 'Expires At', renderCell: (g) => g.expiresAt },
          ]}
        />
      </section>

      <section
        aria-labelledby="lifecycle-heading"
        className="space-y-4 border-t border-slate-200 pt-6"
      >
        <h2 id="lifecycle-heading" className="text-base font-semibold text-slate-900">
          2. Tenant lifecycle, placement & trial controls
        </h2>
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
          <Select
            id="trial-product"
            label="Trial product"
            value={trialProduct}
            options={[
              { value: 'platform', label: 'Platform (6-month clock)' },
              { value: 'website', label: 'Website (3-month clock)' },
            ]}
            onChange={(e) => {
              setTrialProduct(e.target.value as ProductKind);
            }}
          />
          <Input
            id="trial-days"
            label="Extension (days)"
            type="number"
            min={1}
            max={90}
            value={extensionDays}
            onChange={(e) => {
              setExtensionDays(e.target.value);
            }}
          />
          <Input
            id="trial-reason"
            label="Audit reason"
            value={trialReason}
            onChange={(e) => {
              setTrialReason(e.target.value);
            }}
          />
          <Button variant="secondary" size="md" onClick={handleExtendTrial}>
            Extend trial
          </Button>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              handleLifecycle('suspend');
            }}
          >
            Suspend tenant
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              handleLifecycle('reactivate');
            }}
          >
            Reactivate tenant
          </Button>
        </div>

        <Table
          caption="Tenants & placement"
          rows={tenants}
          rowKey={(t) => t.tenantId}
          columns={[
            { key: 'name', header: 'Tenant', renderCell: (t) => t.name },
            { key: 'status', header: 'Lifecycle', renderCell: (t) => t.lifecycleStatus },
            { key: 'shard', header: 'Shard', renderCell: (t) => t.shardKey },
            {
              key: 'platformTrial',
              header: 'Platform Trial Ends',
              renderCell: (t) => t.platformTrialEndsAt.slice(0, 10),
            },
            {
              key: 'websiteTrial',
              header: 'Website Trial Ends',
              renderCell: (t) => t.websiteTrialEndsAt.slice(0, 10),
            },
          ]}
        />
      </section>

      <section aria-labelledby="audit-heading" className="space-y-3 border-t border-slate-200 pt-6">
        <h2 id="audit-heading" className="text-base font-semibold text-slate-900">
          3. Immutable admin audit log
        </h2>
        <Table
          caption="Admin audit log"
          rows={audits}
          rowKey={(a) => a.auditId}
          emptyMessage="No admin actions recorded in this session."
          columns={[
            { key: 'actor', header: 'Operator', renderCell: (a) => a.actor },
            { key: 'action', header: 'Action', renderCell: (a) => a.action },
            { key: 'case', header: 'Case', renderCell: (a) => a.caseId ?? '—' },
            { key: 'reason', header: 'Reason', renderCell: (a) => a.reason },
          ]}
        />
      </section>
    </div>
  );
}
