'use client';

import { useState } from 'react';
import type { SubscriptionState } from '@bizzos/contracts';
import { Banner, Button, Table } from '@bizzos/ui';
import {
  evaluateRestrictedAccess,
  evaluateTrialIndependence,
  FIXTURE_ENTITLEMENT,
  FIXTURE_TRIALS,
} from './model';

export default function BillingPage() {
  const [platformStatus, setPlatformStatus] = useState<SubscriptionState>(
    FIXTURE_TRIALS[0]?.status ?? 'TRIALING',
  );
  const [websiteStatus, setWebsiteStatus] = useState<SubscriptionState>(
    FIXTURE_TRIALS[1]?.status ?? 'RESTRICTED',
  );
  const [notice, setNotice] = useState<string | null>(null);

  const independence = evaluateTrialIndependence(
    { status: platformStatus },
    { status: websiteStatus },
  );
  const websitePolicy = evaluateRestrictedAccess(websiteStatus);

  function reactivateWebsite(): void {
    setWebsiteStatus('ACTIVE_PAID');
    setNotice('Website subscription reactivated. Publishing is restored.');
  }

  return (
    <div className="space-y-8" data-testid="billing-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Billing & Trial Status
        </h1>
        <p className="text-sm text-slate-600">
          Platform (6-month trial) and Website (3-month trial) subscriptions operate on independent
          calendar clocks.
        </p>
      </header>

      {notice ? (
        <Banner
          variant="success"
          title="Subscription updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      {websitePolicy.restricted ? (
        <Banner
          variant="warning"
          title="Website surface is in restricted mode"
          description="Your Platform workspace remains active. Reactivate Website to resume site publishing."
          action={
            <Button variant="primary" size="sm" onClick={reactivateWebsite}>
              {websitePolicy.recoveryActionLabel}
            </Button>
          }
        />
      ) : null}

      <section aria-labelledby="trials-heading" className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="space-y-3 rounded-md border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 id="trials-heading" className="text-base font-semibold text-slate-950">
              Platform Subscription
            </h2>
            <span className="font-mono text-xs font-medium text-slate-700">
              {independence.platform.status}
            </span>
          </div>
          <p className="text-sm text-slate-600">{independence.platform.reason}</p>
          <p className="text-xs text-slate-500">
            6-month trial clock · Timezone: {FIXTURE_TRIALS[0]?.billingTimezone ?? 'UTC'}
          </p>
          <div className="pt-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPlatformStatus('ACTIVE_PAID');
                setNotice('Platform plan upgraded to Active Paid.');
              }}
            >
              Upgrade platform plan
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-md border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-950">Website Subscription</h2>
            <span className="font-mono text-xs font-medium text-slate-700">
              {independence.website.status}
            </span>
          </div>
          <p className="text-sm text-slate-600">{independence.website.reason}</p>
          <p className="text-xs text-slate-500">
            3-month trial clock · Timezone: {FIXTURE_TRIALS[1]?.billingTimezone ?? 'UTC'}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              variant="primary"
              size="sm"
              disabled={!websitePolicy.restricted}
              onClick={reactivateWebsite}
            >
              {websitePolicy.recoveryActionLabel}
            </Button>
            <Button variant="secondary" size="sm" disabled={websitePolicy.restricted}>
              Publish site
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="quotas-heading" className="space-y-3">
        <h2 id="quotas-heading" className="text-base font-semibold text-slate-900">
          Active Entitlement Quotas
        </h2>
        <Table
          caption="Entitlement quotas"
          rowKey={(r) => r.metric}
          rows={[
            { metric: 'Max users', limit: String(FIXTURE_ENTITLEMENT.quotas.maxUsers) },
            { metric: 'Published sites', limit: String(FIXTURE_ENTITLEMENT.quotas.maxSites) },
            {
              metric: 'Monthly AI tokens',
              limit: FIXTURE_ENTITLEMENT.quotas.aiTokensMonthly.toLocaleString('en-US'),
            },
            {
              metric: 'Monthly exports',
              limit: FIXTURE_ENTITLEMENT.quotas.exportsMonthly.toLocaleString('en-US'),
            },
          ]}
          columns={[
            { key: 'metric', header: 'Quota', renderCell: (r) => r.metric },
            { key: 'limit', header: 'Limit', align: 'right', renderCell: (r) => r.limit },
          ]}
        />
      </section>
    </div>
  );
}
