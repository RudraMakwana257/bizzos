'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  createAccountRequestSchema,
  createJournalEntryRequestSchema,
  type AccountType,
} from '@bizzos/contracts';
import {
  Banner,
  Button,
  CurrencyInput,
  evaluateJournalBalance,
  Input,
  JournalBalanceIndicator,
  Select,
  Table,
  type JournalEntryLine,
} from '@bizzos/ui';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const OPEN_PERIOD_ID = '0193a8b2-d000-7000-8000-000000000001';

interface AccountRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly accountType: AccountType;
  readonly currencyCode: string;
}

const INITIAL_ACCOUNTS: readonly AccountRow[] = [
  {
    id: '0193a8b2-e000-7000-8000-000000000001',
    code: '1010',
    name: 'Cash on Hand',
    accountType: 'asset',
    currencyCode: 'INR',
  },
  {
    id: '0193a8b2-e000-7000-8000-000000000002',
    code: '4010',
    name: 'Retail Sales Revenue',
    accountType: 'revenue',
    currencyCode: 'INR',
  },
  {
    id: '0193a8b2-e000-7000-8000-000000000003',
    code: '5010',
    name: 'Cost of Goods Sold',
    accountType: 'expense',
    currencyCode: 'INR',
  },
  {
    id: '0193a8b2-e000-7000-8000-000000000004',
    code: '1200',
    name: 'Inventory Asset',
    accountType: 'asset',
    currencyCode: 'INR',
  },
];

const INITIAL_JOURNAL_LINES: readonly JournalEntryLine[] = [
  { id: 'jl-1', accountCode: '1010', accountName: 'Cash on Hand', debit: '100.00', credit: '0.00' },
  {
    id: 'jl-2',
    accountCode: '4010',
    accountName: 'Retail Sales Revenue',
    debit: '0.00',
    credit: '100.00',
  },
];

export default function AccountingPage() {
  const [accounts, setAccounts] = useState<readonly AccountRow[]>(INITIAL_ACCOUNTS);
  const [periodStatus, setPeriodStatus] = useState<'open' | 'closed'>('open');
  const [journalLines, setJournalLines] = useState<readonly JournalEntryLine[]>(
    INITIAL_JOURNAL_LINES,
  );
  const [debitAmount, setDebitAmount] = useState('100.00');
  const [creditAmount, setCreditAmount] = useState('100.00');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('expense');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const currency = 'INR';
  const balance = evaluateJournalBalance(journalLines, currency);

  function handleAddAccount(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createAccountRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      code,
      name,
      accountType,
      currencyCode: currency,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check account code and name.');
      return;
    }
    setError(null);
    const seq = String(accounts.length + 1).padStart(4, '0');
    setAccounts((prev) => [
      ...prev,
      {
        id: `0193a8b2-e000-7000-8000-00000000${seq}`,
        code: parsed.data.code,
        name: parsed.data.name,
        accountType: parsed.data.accountType,
        currencyCode: parsed.data.currencyCode,
      },
    ]);
    setCode('');
    setName('');
    setNotice(`Added account ${parsed.data.code} — ${parsed.data.name}.`);
  }

  function updateDraftAmounts(nextDr: string, nextCr: string): void {
    setDebitAmount(nextDr);
    setCreditAmount(nextCr);
    setJournalLines([
      { id: 'jl-1', accountCode: '1010', accountName: 'Cash on Hand', debit: nextDr, credit: '0.00' },
      {
        id: 'jl-2',
        accountCode: '4010',
        accountName: 'Retail Sales Revenue',
        debit: '0.00',
        credit: nextCr,
      },
    ]);
  }

  function handlePostJournal(): void {
    if (periodStatus !== 'open') {
      setError('Fiscal period 2026-12 is closed. Reopen or select an open period before posting.');
      return;
    }
    if (!balance.balanced) {
      setError('Journal entry must balance (total debits must equal total credits).');
      return;
    }
    const parsed = createJournalEntryRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      fiscalPeriodId: OPEN_PERIOD_ID,
      entryDate: '2026-12-18',
      sourceType: 'manual_adjustment',
      sourceId: 'je-2026-12-001',
      postingKey: 'je-2026-12-001-v1',
      lines: [
        {
          accountId: accounts[0]?.id ?? '',
          debit: debitAmount,
          credit: '0.00',
          currencyCode: currency,
        },
        {
          accountId: accounts[1]?.id ?? '',
          debit: '0.00',
          credit: creditAmount,
          currencyCode: currency,
        },
      ],
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid journal entry.');
      return;
    }
    setError(null);
    setNotice(`Posted balanced journal entry (${currency} ${debitAmount}).`);
  }

  return (
    <div className="space-y-8" data-testid="accounting-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Accounting & Ledger
          </h1>
          <p className="text-sm text-slate-600">
            Double-entry chart of accounts, fiscal period controls, and balanced journal posting.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setPeriodStatus((prev) => (prev === 'open' ? 'closed' : 'open'));
          }}
        >
          Period 2026-12: {periodStatus}
        </Button>
      </header>

      {error ? <Banner variant="error" title="Posting blocked" description={error} /> : null}
      {notice ? (
        <Banner
          variant="success"
          title="Ledger updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <section aria-labelledby="journal-heading" className="space-y-4">
        <h2 id="journal-heading" className="text-base font-semibold text-slate-900">
          Journal Entry Composer
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CurrencyInput
            id="je-debit"
            label="Dr Cash on Hand (1010)"
            currency={currency}
            value={debitAmount}
            onChange={(val) => {
              updateDraftAmounts(val, creditAmount);
            }}
          />
          <CurrencyInput
            id="je-credit"
            label="Cr Retail Sales Revenue (4010)"
            currency={currency}
            value={creditAmount}
            onChange={(val) => {
              updateDraftAmounts(debitAmount, val);
            }}
          />
        </div>
        <JournalBalanceIndicator currency={currency} lines={journalLines} />
        <div>
          <Button
            variant="primary"
            size="md"
            disabled={!balance.balanced || periodStatus !== 'open'}
            onClick={handlePostJournal}
          >
            Post balanced journal
          </Button>
        </div>
      </section>

      <section aria-labelledby="coa-heading" className="space-y-4 border-t border-slate-200 pt-6">
        <h2 id="coa-heading" className="text-base font-semibold text-slate-900">
          Chart of Accounts
        </h2>
        <form onSubmit={handleAddAccount} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
          <Input
            id="coa-code"
            label="Account code"
            placeholder="6100"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
            required
          />
          <Input
            id="coa-name"
            label="Account name"
            placeholder="Office Supplies"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            required
          />
          <Select
            id="coa-type"
            label="Account type"
            value={accountType}
            options={[
              { value: 'asset', label: 'Asset' },
              { value: 'liability', label: 'Liability' },
              { value: 'equity', label: 'Equity' },
              { value: 'revenue', label: 'Revenue' },
              { value: 'expense', label: 'Expense' },
            ]}
            onChange={(e) => {
              setAccountType(e.target.value as AccountType);
            }}
          />
          <Button type="submit" variant="secondary" size="md">
            Add account
          </Button>
        </form>

        <Table
          caption="Chart of accounts"
          rows={accounts}
          rowKey={(a) => a.id}
          columns={[
            { key: 'code', header: 'Code', renderCell: (a) => <span className="font-mono text-xs">{a.code}</span> },
            { key: 'name', header: 'Account', renderCell: (a) => a.name },
            { key: 'type', header: 'Type', renderCell: (a) => a.accountType },
            { key: 'currency', header: 'Currency', renderCell: (a) => a.currencyCode },
          ]}
        />
      </section>
    </div>
  );
}
