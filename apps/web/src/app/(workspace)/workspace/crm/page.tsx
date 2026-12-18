'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  createCrmLeadRequestSchema,
  createCrmPartyRequestSchema,
} from '@bizzos/contracts';
import { Banner, Button, CurrencyInput, Input, ModeGate, Select, Table } from '@bizzos/ui';

interface CrmPartyRow {
  readonly id: string;
  readonly name: string;
  readonly partyType: 'person' | 'organization';
  readonly email: string;
  readonly roleLabel: string;
}

interface CrmLeadRow {
  readonly id: string;
  readonly title: string;
  readonly stage: 'new' | 'qualified' | 'proposal' | 'won' | 'lost';
  readonly estimatedValue: string;
}

const INITIAL_PARTIES: readonly CrmPartyRow[] = [
  {
    id: '0193a8b2-b000-7000-8000-000000000001',
    name: 'Mehta Grocers',
    partyType: 'organization',
    email: 'buyer@mehtagrocers.example',
    roleLabel: 'Customer',
  },
];

const INITIAL_LEADS: readonly CrmLeadRow[] = [
  {
    id: '0193a8b2-c000-7000-8000-000000000001',
    title: 'Annual Bulk Tea Supply',
    stage: 'qualified',
    estimatedValue: '48000.00',
  },
];

export default function CrmPage() {
  const [parties, setParties] = useState<readonly CrmPartyRow[]>(INITIAL_PARTIES);
  const [leads, setLeads] = useState<readonly CrmLeadRow[]>(INITIAL_LEADS);

  const [partyName, setPartyName] = useState('');
  const [partyType, setPartyType] = useState<'person' | 'organization'>('organization');
  const [partyEmail, setPartyEmail] = useState('');
  const [partyError, setPartyError] = useState<string | undefined>(undefined);

  const [leadTitle, setLeadTitle] = useState('');
  const [leadValue, setLeadValue] = useState('10000.00');
  const [leadError, setLeadError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  function handleAddParty(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createCrmPartyRequestSchema.safeParse({
      partyType,
      name: partyName,
      email: partyEmail || null,
      isCustomer: true,
      isSupplier: false,
    });
    if (!parsed.success) {
      setPartyError(parsed.error.issues[0]?.message ?? 'Check party name and email.');
      return;
    }
    setPartyError(undefined);
    const seq = String(parties.length + 1).padStart(4, '0');
    setParties((prev) => [
      ...prev,
      {
        id: `0193a8b2-b000-7000-8000-00000000${seq}`,
        name: parsed.data.name,
        partyType: parsed.data.partyType,
        email: parsed.data.email ?? '—',
        roleLabel: 'Customer',
      },
    ]);
    setPartyName('');
    setPartyEmail('');
    setNotice(`Added "${parsed.data.name}" to CRM directory.`);
  }

  function handleAddLead(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createCrmLeadRequestSchema.safeParse({
      title: leadTitle,
      estimatedValue: leadValue,
      stage: 'new',
    });
    if (!parsed.success) {
      setLeadError(parsed.error.issues[0]?.message ?? 'Check lead title and estimated value.');
      return;
    }
    setLeadError(undefined);
    const seq = String(leads.length + 1).padStart(4, '0');
    setLeads((prev) => [
      ...prev,
      {
        id: `0193a8b2-c000-7000-8000-00000000${seq}`,
        title: parsed.data.title,
        stage: parsed.data.stage,
        estimatedValue: parsed.data.estimatedValue ?? '0.00',
      },
    ]);
    setLeadTitle('');
    setNotice(`Added lead "${parsed.data.title}".`);
  }

  return (
    <div className="space-y-8" data-testid="crm-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">CRM & Customers</h1>
        <p className="text-sm text-slate-600">
          Manage customers, suppliers, and sales pipeline leads for your workspace.
        </p>
      </header>

      {notice ? (
        <Banner
          variant="success"
          title="CRM updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <section aria-labelledby="parties-heading" className="space-y-4">
        <h2 id="parties-heading" className="text-base font-semibold text-slate-900">
          Directory
        </h2>
        <form onSubmit={handleAddParty} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
          <Input
            id="crm-party-name"
            label="Customer or company"
            placeholder="Shah Enterprises"
            value={partyName}
            {...(partyError ? { error: partyError } : {})}
            onChange={(e) => {
              setPartyName(e.target.value);
            }}
            required
          />
          <Select
            id="crm-party-type"
            label="Type"
            value={partyType}
            options={[
              { value: 'organization', label: 'Organization' },
              { value: 'person', label: 'Individual' },
            ]}
            onChange={(e) => {
              setPartyType(e.target.value as 'person' | 'organization');
            }}
          />
          <Input
            id="crm-party-email"
            label="Email"
            type="email"
            placeholder="accounts@shah.example"
            value={partyEmail}
            onChange={(e) => {
              setPartyEmail(e.target.value);
            }}
          />
          <Button type="submit" variant="primary" size="md">
            Add contact
          </Button>
        </form>

        <Table
          caption="CRM contacts"
          rows={parties}
          rowKey={(p) => p.id}
          columns={[
            { key: 'name', header: 'Name', renderCell: (p) => p.name },
            { key: 'type', header: 'Type', renderCell: (p) => p.partyType },
            { key: 'email', header: 'Email', renderCell: (p) => p.email },
            { key: 'role', header: 'Role', renderCell: (p) => p.roleLabel },
          ]}
        />
      </section>

      <ModeGate minMode="professional">
        <section aria-labelledby="leads-heading" className="space-y-4 border-t border-slate-200 pt-6">
          <h2 id="leads-heading" className="text-base font-semibold text-slate-900">
            Sales pipeline
          </h2>
          <form onSubmit={handleAddLead} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
            <Input
              id="crm-lead-title"
              label="Opportunity title"
              placeholder="Q1 Retail Restock"
              value={leadTitle}
              {...(leadError ? { error: leadError } : {})}
              onChange={(e) => {
                setLeadTitle(e.target.value);
              }}
              required
            />
            <CurrencyInput
              id="crm-lead-value"
              label="Estimated value"
              currency="INR"
              value={leadValue}
              onChange={setLeadValue}
            />
            <Button type="submit" variant="secondary" size="md">
              Add lead
            </Button>
          </form>

          <Table
            caption="CRM leads"
            rows={leads}
            rowKey={(l) => l.id}
            columns={[
              { key: 'title', header: 'Opportunity', renderCell: (l) => l.title },
              { key: 'stage', header: 'Stage', renderCell: (l) => l.stage },
              {
                key: 'value',
                header: 'Est. Value',
                align: 'right',
                renderCell: (l) => `INR ${l.estimatedValue}`,
              },
            ]}
          />
        </section>
      </ModeGate>
    </div>
  );
}
