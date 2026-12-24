import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  CreatePayrollRunRequest,
  PayrollAdjustmentRequest,
  PayrollRunStatus,
  PayslipStatus,
  PostPayrollRunRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { AccountingService } from '../accounting/accounting.service.js';
import { HrService } from '../hr/hr.service.js';
import { formatDecimal6, parseDecimal6 } from '../inventory/inventory.service.js';

export interface PayslipRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly payrollRunId: string;
  readonly employeeId: string;
  readonly contractId: string;
  readonly grossPay: string;
  readonly deductions: string;
  readonly netPay: string;
  status: PayslipStatus;
}

export interface PayrollAdjustmentRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly payrollRunId: string;
  readonly employeeId: string;
  readonly adjustmentAmount: string;
  readonly reason: string;
  readonly createdAt: string;
}

export interface PayrollRunRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly currencyCode: string;
  readonly idempotencyKey: string;
  status: PayrollRunStatus;
  totalGross: string;
  totalDeductions: string;
  totalNet: string;
  calculationHash: string | null;
  approvedByUserId: string | null;
  approvedAt: string | null;
  postingKey: string | null;
  journalEntryId: string | null;
  postedAt: string | null;
}

@Injectable()
export class PayrollService {
  private readonly runs = new Map<string, PayrollRunRecord>();
  private readonly runIdem = new Map<string, PayrollRunRecord>();
  private readonly payslipsByRun = new Map<string, PayslipRecord[]>();
  private readonly adjustmentsByRun = new Map<string, PayrollAdjustmentRecord[]>();

  constructor(
    private readonly hr: HrService,
    private readonly accounting: AccountingService,
  ) {}

  createRun(tenantId: string, input: CreatePayrollRunRequest): PayrollRunRecord {
    if (input.periodEnd < input.periodStart) {
      throw new UnprocessableEntityException('Payroll periodEnd must be >= periodStart');
    }
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.runIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    for (const run of this.runs.values()) {
      if (
        run.tenantId === tenantId &&
        run.legalEntityId === input.legalEntityId &&
        run.periodStart === input.periodStart &&
        run.periodEnd === input.periodEnd &&
        run.status !== 'reversed'
      ) {
        throw new ConflictException(
          `Active payroll run already exists for ${input.periodStart}..${input.periodEnd}`,
        );
      }
    }

    const run: PayrollRunRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      currencyCode: input.currencyCode,
      idempotencyKey: input.idempotencyKey,
      status: 'draft',
      totalGross: '0.000000',
      totalDeductions: '0.000000',
      totalNet: '0.000000',
      calculationHash: null,
      approvedByUserId: null,
      approvedAt: null,
      postingKey: null,
      journalEntryId: null,
      postedAt: null,
    };
    this.runs.set(`${tenantId}:${run.id}`, run);
    this.runIdem.set(idemKey, run);
    return run;
  }

  getRun(tenantId: string, runId: string): PayrollRunRecord {
    const run = this.runs.get(`${tenantId}:${runId}`);
    if (!run) {
      throw new NotFoundException(`Payroll run ${runId} not found`);
    }
    return run;
  }

  listPayslips(tenantId: string, runId: string): PayslipRecord[] {
    this.getRun(tenantId, runId);
    return this.payslipsByRun.get(`${tenantId}:${runId}`) ?? [];
  }

  calculateRun(
    tenantId: string,
    runId: string,
  ): { run: PayrollRunRecord; payslips: PayslipRecord[] } {
    const run = this.getRun(tenantId, runId);
    if (run.status === 'approved' || run.status === 'posted' || run.status === 'reversed') {
      throw new ConflictException(`Cannot recalculate payroll run in "${run.status}" status`);
    }

    const employees = this.hr
      .listEmployeesForLegalEntity(tenantId, run.legalEntityId)
      .sort((a, b) => a.id.localeCompare(b.id));

    const payslips: PayslipRecord[] = [];
    let totalGrossScaled = 0n;
    const totalDeductionsScaled = 0n;

    for (const emp of employees) {
      const contract = this.hr.getEffectiveContract(tenantId, emp.id, run.periodEnd);
      if (!contract || contract.currencyCode !== run.currencyCode) {
        continue;
      }

      const rateScaled = parseDecimal6(contract.baseRate);
      let grossScaled: bigint;
      if (contract.employmentType === 'daily_wage') {
        const attendance = this.hr.listAttendanceInPeriod(
          tenantId,
          emp.id,
          run.periodStart,
          run.periodEnd,
        );
        let unitsHalfScaled = 0n;
        for (const rec of attendance) {
          if (rec.status === 'present' || rec.status === 'leave' || rec.status === 'holiday') {
            unitsHalfScaled += 2n;
          } else if (rec.status === 'half_day') {
            unitsHalfScaled += 1n;
          }
        }
        grossScaled = (rateScaled * unitsHalfScaled) / 2n;
      } else {
        grossScaled = rateScaled;
      }

      const deductionsScaled = 0n;
      const netScaled = grossScaled - deductionsScaled;
      totalGrossScaled += grossScaled;

      payslips.push({
        tenantId,
        id: generateUuidV7(),
        payrollRunId: run.id,
        employeeId: emp.id,
        contractId: contract.id,
        grossPay: formatDecimal6(grossScaled),
        deductions: formatDecimal6(deductionsScaled),
        netPay: formatDecimal6(netScaled),
        status: 'calculated',
      });
    }

    const snapshotPayload = payslips
      .map((p) => `${p.employeeId}:${p.contractId}:${p.grossPay}:${p.deductions}:${p.netPay}`)
      .join('|');
    const calculationHash = createHash('sha256')
      .update(`${run.id}:${run.periodStart}:${run.periodEnd}:${snapshotPayload}`)
      .digest('hex');

    run.status = 'calculated';
    run.totalGross = formatDecimal6(totalGrossScaled);
    run.totalDeductions = formatDecimal6(totalDeductionsScaled);
    run.totalNet = formatDecimal6(totalGrossScaled - totalDeductionsScaled);
    run.calculationHash = calculationHash;

    this.payslipsByRun.set(`${tenantId}:${run.id}`, payslips);
    return { run, payslips };
  }

  approveRun(tenantId: string, runId: string, approverUserId: string): PayrollRunRecord {
    const run = this.getRun(tenantId, runId);
    if (run.status !== 'calculated') {
      throw new ConflictException(
        `Payroll run ${runId} must be in "calculated" status before approval (current=${run.status})`,
      );
    }

    run.status = 'approved';
    run.approvedByUserId = approverUserId;
    run.approvedAt = new Date().toISOString();

    for (const payslip of this.payslipsByRun.get(`${tenantId}:${run.id}`) ?? []) {
      payslip.status = 'approved';
    }
    return run;
  }

  postRun(
    tenantId: string,
    runId: string,
    input: PostPayrollRunRequest,
  ): { run: PayrollRunRecord; journalEntryId: string } {
    const run = this.getRun(tenantId, runId);

    if (run.status === 'posted') {
      if (run.postingKey === input.postingKey && run.journalEntryId) {
        return { run, journalEntryId: run.journalEntryId };
      }
      throw new ConflictException(
        `Payroll run ${runId} is already posted with postingKey "${run.postingKey ?? ''}"`,
      );
    }

    if (run.status !== 'approved') {
      throw new ConflictException(
        `Payroll run ${runId} must be "approved" before posting (current=${run.status})`,
      );
    }
    if (parseDecimal6(run.totalGross) <= 0n) {
      throw new UnprocessableEntityException('Cannot post a zero-value payroll run');
    }

    const draft = this.accounting.createDraftJournalEntry(tenantId, {
      legalEntityId: run.legalEntityId,
      fiscalPeriodId: input.fiscalPeriodId,
      entryDate: run.periodEnd,
      sourceType: 'payroll_run',
      sourceId: run.id,
      postingKey: input.postingKey,
      memo: `Payroll run ${run.periodStart}..${run.periodEnd}`,
      lines: [
        {
          accountId: input.expenseAccountId,
          debit: run.totalGross,
          credit: '0',
          currencyCode: run.currencyCode,
          exchangeRate: '1',
        },
        {
          accountId: input.payableAccountId,
          debit: '0',
          credit: run.totalNet,
          currencyCode: run.currencyCode,
          exchangeRate: '1',
        },
      ],
    });
    const posted = this.accounting.postJournalEntry(tenantId, draft.id);

    run.status = 'posted';
    run.postingKey = input.postingKey;
    run.journalEntryId = posted.id;
    run.postedAt = posted.postedAt;
    return { run, journalEntryId: posted.id };
  }

  addAdjustment(
    tenantId: string,
    runId: string,
    input: PayrollAdjustmentRequest,
  ): PayrollAdjustmentRecord {
    const run = this.getRun(tenantId, runId);
    if (run.status !== 'approved' && run.status !== 'posted') {
      throw new ConflictException(
        'Adjustments can only be recorded against approved or posted payroll runs',
      );
    }
    this.hr.getEmployee(tenantId, input.employeeId);

    const adjustment: PayrollAdjustmentRecord = {
      tenantId,
      id: generateUuidV7(),
      payrollRunId: run.id,
      employeeId: input.employeeId,
      adjustmentAmount: input.adjustmentAmount,
      reason: input.reason,
      createdAt: new Date().toISOString(),
    };
    const key = `${tenantId}:${run.id}`;
    const existing = this.adjustmentsByRun.get(key) ?? [];
    existing.push(adjustment);
    this.adjustmentsByRun.set(key, existing);

    for (const payslip of this.payslipsByRun.get(key) ?? []) {
      if (payslip.employeeId === input.employeeId) {
        payslip.status = 'adjusted';
      }
    }
    return adjustment;
  }
}
