import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AccountType,
  CreateAccountRequest,
  CreateFiscalPeriodRequest,
  CreateJournalEntryRequest,
  FiscalPeriodStatus,
  JournalLineInput,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

const SCALE = 1_000_000n;

function parseScaled6(decimalStr: string): bigint {
  const [intPart = '0', fracPart = ''] = decimalStr.split('.');
  const padded = (fracPart + '000000').slice(0, 6);
  return BigInt(intPart) * SCALE + BigInt(padded);
}

function formatScaled6(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(6, '0');
  return `${sign}${intPart.toString()}.${fracPart}`;
}

export interface AccountRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly code: string;
  readonly name: string;
  readonly accountType: AccountType;
  readonly currencyCode: string;
}

export interface FiscalPeriodRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly periodKey: string;
  readonly startsOn: string;
  readonly endsOn: string;
  status: FiscalPeriodStatus;
  closedAt: string | null;
}

export interface JournalLineRecord {
  readonly id: string;
  readonly accountId: string;
  readonly lineNo: number;
  readonly debit: string;
  readonly credit: string;
  readonly currencyCode: string;
  readonly exchangeRate: string;
  readonly memo: string | null;
}

export interface JournalEntryRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly fiscalPeriodId: string;
  readonly entryDate: string;
  readonly sourceType: string;
  readonly sourceId: string;
  readonly postingKey: string;
  memo: string | null;
  status: 'draft' | 'posted' | 'reversed';
  reversedByEntryId: string | null;
  postedAt: string | null;
  lines: JournalLineRecord[];
}

@Injectable()
export class AccountingService {
  private readonly accounts = new Map<string, AccountRecord>();
  private readonly periods = new Map<string, FiscalPeriodRecord>();
  private readonly entries = new Map<string, JournalEntryRecord>();

  createAccount(tenantId: string, input: CreateAccountRequest): AccountRecord {
    for (const acc of this.accounts.values()) {
      if (
        acc.tenantId === tenantId &&
        acc.legalEntityId === input.legalEntityId &&
        acc.code === input.code
      ) {
        throw new ConflictException(`Account code "${input.code}" already exists in legal entity`);
      }
    }
    const account: AccountRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      code: input.code,
      name: input.name,
      accountType: input.accountType,
      currencyCode: input.currencyCode,
    };
    this.accounts.set(`${tenantId}:${account.id}`, account);
    return account;
  }

  createFiscalPeriod(tenantId: string, input: CreateFiscalPeriodRequest): FiscalPeriodRecord {
    if (input.endsOn < input.startsOn) {
      throw new UnprocessableEntityException('Fiscal period endsOn must be >= startsOn');
    }
    for (const p of this.periods.values()) {
      if (
        p.tenantId === tenantId &&
        p.legalEntityId === input.legalEntityId &&
        p.periodKey === input.periodKey
      ) {
        throw new ConflictException(`Fiscal period "${input.periodKey}" already exists`);
      }
    }
    const period: FiscalPeriodRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      periodKey: input.periodKey,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      status: 'open',
      closedAt: null,
    };
    this.periods.set(`${tenantId}:${period.id}`, period);
    return period;
  }

  closeFiscalPeriod(
    tenantId: string,
    periodId: string,
    targetStatus: 'closed' | 'locked' = 'closed',
  ): FiscalPeriodRecord {
    const period = this.periods.get(`${tenantId}:${periodId}`);
    if (!period) {
      throw new NotFoundException(`Fiscal period "${periodId}" not found`);
    }
    period.status = targetStatus;
    period.closedAt = new Date().toISOString();
    return period;
  }

  private validateLines(
    tenantId: string,
    legalEntityId: string,
    lines: readonly JournalLineInput[],
  ): { mapped: JournalLineRecord[]; totalDebit: bigint; totalCredit: bigint } {
    let totalDebit = 0n;
    let totalCredit = 0n;
    const mapped: JournalLineRecord[] = [];

    lines.forEach((line, idx) => {
      const account = this.accounts.get(`${tenantId}:${line.accountId}`);
      if (!account || account.legalEntityId !== legalEntityId) {
        throw new NotFoundException(
          `Account "${line.accountId}" not found in legal entity "${legalEntityId}"`,
        );
      }
      const debit = parseScaled6(line.debit);
      const credit = parseScaled6(line.credit);
      if ((debit > 0n && credit > 0n) || (debit === 0n && credit === 0n)) {
        throw new UnprocessableEntityException({
          code: 'INVALID_JOURNAL_LINE',
          message: `Line ${String(idx + 1)} must have either debit > 0 or credit > 0, not both`,
        });
      }
      const rate = parseScaled6(line.exchangeRate);
      // Functional-currency scaled amount = amount * rate / SCALE
      totalDebit += (debit * rate + SCALE / 2n) / SCALE;
      totalCredit += (credit * rate + SCALE / 2n) / SCALE;

      mapped.push({
        id: generateUuidV7(),
        accountId: line.accountId,
        lineNo: idx + 1,
        debit: formatScaled6(debit),
        credit: formatScaled6(credit),
        currencyCode: line.currencyCode,
        exchangeRate: formatScaled6(rate),
        memo: line.memo ?? null,
      });
    });

    return { mapped, totalDebit, totalCredit };
  }

  createDraftJournalEntry(tenantId: string, input: CreateJournalEntryRequest): JournalEntryRecord {
    for (const existing of this.entries.values()) {
      if (
        existing.tenantId === tenantId &&
        existing.legalEntityId === input.legalEntityId &&
        existing.postingKey === input.postingKey
      ) {
        return existing;
      }
    }

    const period = this.periods.get(`${tenantId}:${input.fiscalPeriodId}`);
    if (!period || period.legalEntityId !== input.legalEntityId) {
      throw new NotFoundException(`Fiscal period "${input.fiscalPeriodId}" not found`);
    }

    const { mapped } = this.validateLines(tenantId, input.legalEntityId, input.lines);
    const entry: JournalEntryRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      fiscalPeriodId: input.fiscalPeriodId,
      entryDate: input.entryDate,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      postingKey: input.postingKey,
      memo: input.memo ?? null,
      status: 'draft',
      reversedByEntryId: null,
      postedAt: null,
      lines: mapped,
    };
    this.entries.set(`${tenantId}:${entry.id}`, entry);
    return entry;
  }

  updateDraftJournalEntry(
    tenantId: string,
    entryId: string,
    updates: { memo?: string; lines?: readonly JournalLineInput[] },
  ): JournalEntryRecord {
    const entry = this.entries.get(`${tenantId}:${entryId}`);
    if (!entry) {
      throw new NotFoundException(`Journal entry "${entryId}" not found`);
    }
    if (entry.status !== 'draft') {
      throw new ConflictException({
        code: 'JOURNAL_IMMUTABLE',
        message: `Journal entry "${entryId}" is ${entry.status} and cannot be edited`,
      });
    }
    if (updates.memo !== undefined) {
      entry.memo = updates.memo;
    }
    if (updates.lines !== undefined) {
      const { mapped } = this.validateLines(tenantId, entry.legalEntityId, updates.lines);
      entry.lines = mapped;
    }
    return entry;
  }

  /**
   * Posts a draft journal entry after verifying open fiscal period and exact debit/credit balance.
   */
  postJournalEntry(tenantId: string, entryId: string): JournalEntryRecord {
    const entry = this.entries.get(`${tenantId}:${entryId}`);
    if (!entry) {
      throw new NotFoundException(`Journal entry "${entryId}" not found`);
    }
    if (entry.status === 'posted') {
      return entry;
    }
    if (entry.status === 'reversed') {
      throw new ConflictException({
        code: 'JOURNAL_IMMUTABLE',
        message: 'Reversed journal entry cannot be reposted',
      });
    }

    const period = this.periods.get(`${tenantId}:${entry.fiscalPeriodId}`);
    if (!period || period.status !== 'open') {
      throw new ConflictException({
        code: 'FISCAL_PERIOD_CLOSED',
        message: `Fiscal period "${entry.fiscalPeriodId}" is closed or locked`,
      });
    }

    let totalDebit = 0n;
    let totalCredit = 0n;
    for (const line of entry.lines) {
      const rate = parseScaled6(line.exchangeRate);
      totalDebit += (parseScaled6(line.debit) * rate + SCALE / 2n) / SCALE;
      totalCredit += (parseScaled6(line.credit) * rate + SCALE / 2n) / SCALE;
    }

    if (totalDebit <= 0n || totalDebit !== totalCredit) {
      throw new UnprocessableEntityException({
        code: 'JOURNAL_UNBALANCED',
        message: `Journal does not balance (debit=${formatScaled6(totalDebit)}, credit=${formatScaled6(totalCredit)})`,
      });
    }

    entry.status = 'posted';
    entry.postedAt = new Date().toISOString();
    return entry;
  }

  /**
   * Reverses a posted journal entry by creating an equal-and-opposite posted reversal entry.
   */
  reverseJournalEntry(
    tenantId: string,
    entryId: string,
    reason: string,
    targetFiscalPeriodId?: string,
  ): { original: JournalEntryRecord; reversal: JournalEntryRecord } {
    const original = this.entries.get(`${tenantId}:${entryId}`);
    if (!original) {
      throw new NotFoundException(`Journal entry "${entryId}" not found`);
    }
    if (original.status !== 'posted') {
      throw new ConflictException({
        code: original.status === 'reversed' ? 'ALREADY_REVERSED' : 'NOT_POSTED',
        message: `Journal entry "${entryId}" cannot be reversed from status "${original.status}"`,
      });
    }

    const periodId = targetFiscalPeriodId ?? original.fiscalPeriodId;
    const period = this.periods.get(`${tenantId}:${periodId}`);
    if (!period || period.status !== 'open') {
      throw new ConflictException({
        code: 'FISCAL_PERIOD_CLOSED',
        message: `Target fiscal period "${periodId}" is closed or locked`,
      });
    }

    const reversalLines: JournalLineRecord[] = original.lines.map((line, idx) => ({
      id: generateUuidV7(),
      accountId: line.accountId,
      lineNo: idx + 1,
      debit: line.credit,
      credit: line.debit,
      currencyCode: line.currencyCode,
      exchangeRate: line.exchangeRate,
      memo: `Reversal: ${reason}`,
    }));

    const now = new Date().toISOString();
    const reversal: JournalEntryRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: original.legalEntityId,
      fiscalPeriodId: periodId,
      entryDate: original.entryDate,
      sourceType: 'journal_reversal',
      sourceId: original.id,
      postingKey: `rev:${original.postingKey}`,
      memo: `Reversal of ${original.id}: ${reason}`,
      status: 'posted',
      reversedByEntryId: null,
      postedAt: now,
      lines: reversalLines,
    };
    this.entries.set(`${tenantId}:${reversal.id}`, reversal);

    original.status = 'reversed';
    original.reversedByEntryId = reversal.id;

    return { original, reversal };
  }

  getTrialBalance(tenantId: string, legalEntityId: string): {
    legalEntityId: string;
    totalDebit: string;
    totalCredit: string;
    balanced: boolean;
    accounts: Array<{ accountId: string; code: string; name: string; debit: string; credit: string }>;
  } {
    const totals = new Map<string, { debit: bigint; credit: bigint }>();

    for (const entry of this.entries.values()) {
      if (
        entry.tenantId !== tenantId ||
        entry.legalEntityId !== legalEntityId ||
        (entry.status !== 'posted' && entry.status !== 'reversed')
      ) {
        continue;
      }
      for (const line of entry.lines) {
        const cur = totals.get(line.accountId) ?? { debit: 0n, credit: 0n };
        const rate = parseScaled6(line.exchangeRate);
        cur.debit += (parseScaled6(line.debit) * rate + SCALE / 2n) / SCALE;
        cur.credit += (parseScaled6(line.credit) * rate + SCALE / 2n) / SCALE;
        totals.set(line.accountId, cur);
      }
    }

    let grandDebit = 0n;
    let grandCredit = 0n;
    const rows: Array<{
      accountId: string;
      code: string;
      name: string;
      debit: string;
      credit: string;
    }> = [];

    for (const [accountId, t] of totals.entries()) {
      const acc = this.accounts.get(`${tenantId}:${accountId}`);
      grandDebit += t.debit;
      grandCredit += t.credit;
      rows.push({
        accountId,
        code: acc?.code ?? '',
        name: acc?.name ?? '',
        debit: formatScaled6(t.debit),
        credit: formatScaled6(t.credit),
      });
    }

    return {
      legalEntityId,
      totalDebit: formatScaled6(grandDebit),
      totalCredit: formatScaled6(grandCredit),
      balanced: grandDebit === grandCredit,
      accounts: rows.sort((a, b) => a.code.localeCompare(b.code)),
    };
  }
}
