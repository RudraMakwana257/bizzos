import {
  createEmployeeRequestSchema,
  createPayrollRunRequestSchema,
  payrollAdjustmentRequestSchema,
  postPayrollRunRequestSchema,
  type EmploymentContractStatus,
  type EmploymentType,
  type LeaveRequestStatus,
  type LeaveType,
  type PayrollRunStatus,
} from '@bizzos/contracts';
import type { PayslipLine } from '@bizzos/ui';

export type HrViewerRole = 'hr_admin' | 'manager' | 'employee';

export interface EmployeeRecord {
  readonly id: string;
  readonly employeeCode: string;
  readonly fullName: string;
  readonly workEmail: string | null;
  readonly restrictedPiiRef: string | null;
  readonly managerEmployeeId: string | null;
  readonly employmentType: EmploymentType;
  readonly contractStatus: EmploymentContractStatus;
  readonly hiredAt: string;
}

export interface MaskedEmployeeRecord extends EmployeeRecord {
  readonly piiMasked: boolean;
}

export interface LeaveRecord {
  readonly id: string;
  readonly employeeId: string;
  readonly employeeName: string;
  readonly leaveType: LeaveType;
  readonly startDate: string;
  readonly endDate: string;
  readonly totalDays: string;
  readonly status: LeaveRequestStatus;
}

export interface PayrollRunState {
  readonly id: string;
  readonly runLabel: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly currencyCode: string;
  readonly status: PayrollRunStatus;
  readonly lines: readonly PayslipLine[];
  readonly postedJournalKey: string | null;
}

const MASKED_PII_PLACEHOLDER = '•••••• (Restricted)';

/**
 * Scope employee PII and directory visibility by the viewer's organizational role.
 * HR admins see full records; managers see their reports with masked PII;
 * employees see only their own unmasked record and masked/redacted peers.
 */
export function maskEmployeeRecordForRole(
  employee: EmployeeRecord,
  role: HrViewerRole,
  viewerEmployeeId: string,
): MaskedEmployeeRecord {
  if (role === 'hr_admin') {
    return { ...employee, piiMasked: false };
  }
  if (role === 'employee' && employee.id === viewerEmployeeId) {
    return { ...employee, piiMasked: false };
  }
  return {
    ...employee,
    workEmail: employee.id === viewerEmployeeId ? employee.workEmail : null,
    restrictedPiiRef: employee.restrictedPiiRef ? MASKED_PII_PLACEHOLDER : null,
    piiMasked: true,
  };
}

/**
 * Filter employees visible to a viewer role.
 * Managers see direct reports and themselves; employees see only themselves.
 */
export function scopeEmployeesForRole(
  employees: readonly EmployeeRecord[],
  role: HrViewerRole,
  viewerEmployeeId: string,
): readonly MaskedEmployeeRecord[] {
  const visible = employees.filter((emp) => {
    if (role === 'hr_admin') return true;
    if (role === 'manager') {
      return emp.id === viewerEmployeeId || emp.managerEmployeeId === viewerEmployeeId;
    }
    return emp.id === viewerEmployeeId;
  });

  return visible.map((emp) => maskEmployeeRecordForRole(emp, role, viewerEmployeeId));
}

export function canApproveOrPostPayroll(role: HrViewerRole): boolean {
  return role === 'hr_admin';
}

export type PayrollSummaryUiStatus = 'draft' | 'pending_approval' | 'approved' | 'posted';

export function toPayrollSummaryStatus(status: PayrollRunStatus): PayrollSummaryUiStatus {
  if (status === 'calculated') return 'pending_approval';
  if (status === 'reversed') return 'posted';
  return status;
}

export interface PayrollTransitionResult {
  readonly ok: boolean;
  readonly next?: PayrollRunState;
  readonly error?: string;
}

/**
 * Transition a payroll run through calculated -> approved -> posted.
 * Enforces role authorization and immutable approved/posted guards.
 */
export function approvePayrollRun(
  run: PayrollRunState,
  role: HrViewerRole,
): PayrollTransitionResult {
  if (!canApproveOrPostPayroll(role)) {
    return { ok: false, error: 'Only HR Admin can approve payroll runs.' };
  }
  if (run.status === 'approved' || run.status === 'posted') {
    return { ok: false, error: `Payroll run is already ${run.status} and immutable.` };
  }
  if (run.status !== 'calculated') {
    return { ok: false, error: 'Payroll run must be calculated before approval.' };
  }
  return {
    ok: true,
    next: { ...run, status: 'approved' },
  };
}

/**
 * Post an approved payroll run to the ledger with idempotency key validation.
 */
export function postPayrollRun(
  run: PayrollRunState,
  role: HrViewerRole,
  payload: unknown,
): PayrollTransitionResult {
  if (!canApproveOrPostPayroll(role)) {
    return { ok: false, error: 'Only HR Admin can post payroll runs.' };
  }
  if (run.status === 'posted') {
    return { ok: false, error: 'Payroll run is already posted (duplicate posting blocked).' };
  }
  if (run.status !== 'approved') {
    return { ok: false, error: 'Payroll run must be approved before posting to accounting.' };
  }
  const parsed = postPayrollRunRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid posting payload.' };
  }
  return {
    ok: true,
    next: {
      ...run,
      status: 'posted',
      postedJournalKey: parsed.data.postingKey,
    },
  };
}

export function validateNewEmployee(payload: unknown) {
  return createEmployeeRequestSchema.safeParse(payload);
}

export function validateNewPayrollRun(payload: unknown) {
  return createPayrollRunRequestSchema.safeParse(payload);
}

export function validatePayrollAdjustment(payload: unknown) {
  return payrollAdjustmentRequestSchema.safeParse(payload);
}
