'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  createEmploymentContractRequestSchema,
  createLeaveRequestSchema,
  decideLeaveRequestSchema,
  recordAttendanceRequestSchema,
  type EmploymentType,
  type LeaveType,
} from '@bizzos/contracts';
import {
  Banner,
  Button,
  Input,
  ModeGate,
  PayrollApprovalSummary,
  PayslipBreakdownTable,
  Select,
  StateView,
  Table,
} from '@bizzos/ui';
import {
  approvePayrollRun,
  canApproveOrPostPayroll,
  postPayrollRun,
  scopeEmployeesForRole,
  toPayrollSummaryStatus,
  validateNewEmployee,
  validateNewPayrollRun,
  validatePayrollAdjustment,
  type EmployeeRecord,
  type HrViewerRole,
  type LeaveRecord,
  type PayrollRunState,
} from './hr-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const FISCAL_PERIOD_ID = '0193a8b2-d000-7000-8000-000000000001';
const EXPENSE_ACCOUNT_ID = '0193a8b2-e000-7000-8000-000000000003';
const PAYABLE_ACCOUNT_ID = '0193a8b2-e000-7000-8000-000000000005';
const VIEWER_MANAGER_ID = '0193a8b2-4100-7000-8000-000000000001';

const INITIAL_EMPLOYEES: readonly EmployeeRecord[] = [
  {
    id: VIEWER_MANAGER_ID,
    employeeCode: 'EMP-001',
    fullName: 'Neha Joshi',
    workEmail: 'neha.joshi@bizzos.example',
    restrictedPiiRef: 'PAN-ABCDE1234F',
    managerEmployeeId: null,
    employmentType: 'salaried',
    contractStatus: 'active',
    hiredAt: '2025-04-01',
  },
  {
    id: '0193a8b2-4100-7000-8000-000000000002',
    employeeCode: 'EMP-002',
    fullName: 'Rohan Mehta',
    workEmail: 'rohan.mehta@bizzos.example',
    restrictedPiiRef: 'PAN-FGHIJ5678K',
    managerEmployeeId: VIEWER_MANAGER_ID,
    employmentType: 'salaried',
    contractStatus: 'active',
    hiredAt: '2025-07-15',
  },
  {
    id: '0193a8b2-4100-7000-8000-000000000003',
    employeeCode: 'EMP-003',
    fullName: 'Kavita Rao',
    workEmail: 'kavita.rao@bizzos.example',
    restrictedPiiRef: 'PAN-LMNOP9012Q',
    managerEmployeeId: null,
    employmentType: 'contractor',
    contractStatus: 'active',
    hiredAt: '2026-01-10',
  },
];

const INITIAL_LEAVES: readonly LeaveRecord[] = [
  {
    id: '0193a8b2-4200-7000-8000-000000000001',
    employeeId: '0193a8b2-4100-7000-8000-000000000002',
    employeeName: 'Rohan Mehta',
    leaveType: 'annual',
    startDate: '2026-12-28',
    endDate: '2026-12-29',
    totalDays: '2',
    status: 'pending',
  },
];

const INITIAL_PAYROLL_RUN: PayrollRunState = {
  id: '0193a8b2-4300-7000-8000-000000000001',
  runLabel: 'December 2026 Payroll',
  periodStart: '2026-12-01',
  periodEnd: '2026-12-31',
  currencyCode: 'INR',
  status: 'calculated',
  postedJournalKey: null,
  lines: [
    { id: 'ps-1', employeeName: 'Neha Joshi', grossPay: '65000.00', deductions: '5200.00' },
    { id: 'ps-2', employeeName: 'Rohan Mehta', grossPay: '42000.00', deductions: '3100.00' },
  ],
};

export default function HrPayrollPage() {
  const [viewerRole, setViewerRole] = useState<HrViewerRole>('hr_admin');
  const [employees, setEmployees] = useState<readonly EmployeeRecord[]>(INITIAL_EMPLOYEES);
  const [leaves, setLeaves] = useState<readonly LeaveRecord[]>(INITIAL_LEAVES);
  const [payrollRun, setPayrollRun] = useState<PayrollRunState>(INITIAL_PAYROLL_RUN);

  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [piiRef, setPiiRef] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('salaried');
  const [baseRate, setBaseRate] = useState('45000.00');

  const [leaveEmployeeId, setLeaveEmployeeId] = useState(INITIAL_EMPLOYEES[1]?.id ?? '');
  const [leaveType, setLeaveType] = useState<LeaveType>('annual');
  const [leaveStart, setLeaveStart] = useState('2026-12-26');
  const [leaveEnd, setLeaveEnd] = useState('2026-12-26');
  const [leaveDays, setLeaveDays] = useState('1');

  const [adjustmentAmount, setAdjustmentAmount] = useState('1500.00');
  const [adjustmentReason, setAdjustmentReason] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const visibleEmployees = scopeEmployeesForRole(employees, viewerRole, VIEWER_MANAGER_ID);
  const payrollAuthorized = canApproveOrPostPayroll(viewerRole);

  function handleAddEmployee(e: SyntheticEvent): void {
    e.preventDefault();
    if (viewerRole !== 'hr_admin') {
      setError('Only HR Admin can onboard employees.');
      return;
    }
    const parsed = validateNewEmployee({
      legalEntityId: LEGAL_ENTITY_ID,
      employeeCode,
      fullName,
      workEmail: workEmail || null,
      restrictedPiiRef: piiRef || null,
      hiredAt: '2026-12-20',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check employee fields.');
      return;
    }
    const seq = String(employees.length + 1).padStart(4, '0');
    const newId = `0193a8b2-4100-7000-8000-00000000${seq}`;
    const contractCheck = createEmploymentContractRequestSchema.safeParse({
      employeeId: newId,
      employmentType,
      baseRate,
      currencyCode: 'INR',
      payFrequency: employmentType === 'daily_wage' ? 'daily' : 'monthly',
      effectiveFrom: '2026-12-20',
    });
    if (!contractCheck.success) {
      setError(contractCheck.error.issues[0]?.message ?? 'Invalid initial contract rate.');
      return;
    }

    setError(null);
    setEmployees((prev) => [
      ...prev,
      {
        id: newId,
        employeeCode: parsed.data.employeeCode,
        fullName: parsed.data.fullName,
        workEmail: parsed.data.workEmail ?? null,
        restrictedPiiRef: parsed.data.restrictedPiiRef ?? null,
        managerEmployeeId: VIEWER_MANAGER_ID,
        employmentType,
        contractStatus: 'active',
        hiredAt: parsed.data.hiredAt,
      },
    ]);
    setEmployeeCode('');
    setFullName('');
    setWorkEmail('');
    setPiiRef('');
    setNotice(`Onboarded ${parsed.data.fullName} (${parsed.data.employeeCode}) with active contract.`);
  }

  function handleRecordAttendance(employee: EmployeeRecord): void {
    const parsed = recordAttendanceRequestSchema.safeParse({
      employeeId: employee.id,
      workDate: '2026-12-24',
      status: 'present',
      hoursWorked: '8',
      timezone: 'Asia/Kolkata',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid attendance payload.');
      return;
    }
    setError(null);
    setNotice(`Marked ${employee.fullName} present for ${parsed.data.workDate}.`);
  }

  function handleCreateLeave(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createLeaveRequestSchema.safeParse({
      employeeId: leaveEmployeeId,
      leaveType,
      startDate: leaveStart,
      endDate: leaveEnd,
      totalDays: leaveDays,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check leave dates and days.');
      return;
    }
    const target = employees.find((emp) => emp.id === leaveEmployeeId);
    const seq = String(leaves.length + 1).padStart(4, '0');
    setError(null);
    setLeaves((prev) => [
      ...prev,
      {
        id: `0193a8b2-4200-7000-8000-00000000${seq}`,
        employeeId: parsed.data.employeeId,
        employeeName: target?.fullName ?? 'Employee',
        leaveType: parsed.data.leaveType,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        totalDays: parsed.data.totalDays,
        status: 'pending',
      },
    ]);
    setNotice(`Submitted ${parsed.data.leaveType} leave request (${parsed.data.totalDays} days).`);
  }

  function handleDecideLeave(leaveId: string, decision: 'approved' | 'rejected'): void {
    if (viewerRole === 'employee') {
      setError('Managers or HR Admins must decide leave requests.');
      return;
    }
    const parsed = decideLeaveRequestSchema.safeParse({ decision });
    if (!parsed.success) return;
    setError(null);
    setLeaves((prev) =>
      prev.map((item) => (item.id === leaveId ? { ...item, status: parsed.data.decision } : item)),
    );
    setNotice(`Leave request ${leaveId.slice(-4)} ${parsed.data.decision}.`);
  }

  function handleApprovePayroll(): void {
    const result = approvePayrollRun(payrollRun, viewerRole);
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Unable to approve payroll.');
      return;
    }
    setError(null);
    setPayrollRun(result.next);
    setNotice(`${result.next.runLabel} approved. Ready for idempotent ledger posting.`);
  }

  function handlePostPayroll(): void {
    const result = postPayrollRun(payrollRun, viewerRole, {
      fiscalPeriodId: FISCAL_PERIOD_ID,
      expenseAccountId: EXPENSE_ACCOUNT_ID,
      payableAccountId: PAYABLE_ACCOUNT_ID,
      postingKey: `pay-${payrollRun.id.slice(-4)}-2026-12`,
    });
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Unable to post payroll.');
      return;
    }
    setError(null);
    setPayrollRun(result.next);
    setNotice(`Posted ${result.next.runLabel} (key: ${result.next.postedJournalKey ?? ''}).`);
  }

  function handleStartNextRun(): void {
    const parsed = validateNewPayrollRun({
      legalEntityId: LEGAL_ENTITY_ID,
      periodStart: '2027-01-01',
      periodEnd: '2027-01-31',
      currencyCode: 'INR',
      idempotencyKey: 'payroll-run-2027-01-v1',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid payroll run.');
      return;
    }
    setError(null);
    setPayrollRun({
      id: '0193a8b2-4300-7000-8000-000000000002',
      runLabel: 'January 2027 Payroll',
      periodStart: parsed.data.periodStart,
      periodEnd: parsed.data.periodEnd,
      currencyCode: parsed.data.currencyCode,
      status: 'calculated',
      postedJournalKey: null,
      lines: payrollRun.lines,
    });
    setNotice('Initialized January 2027 Payroll run.');
  }

  function handleAdjustment(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = validatePayrollAdjustment({
      employeeId: VIEWER_MANAGER_ID,
      adjustmentAmount,
      reason: adjustmentReason,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check adjustment amount and reason.');
      return;
    }
    setError(null);
    setAdjustmentReason('');
    setNotice(
      `Recorded off-cycle adjustment INR ${parsed.data.adjustmentAmount} (${parsed.data.reason}).`,
    );
  }

  return (
    <div className="space-y-8" data-testid="hr-payroll-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            HR &amp; Payroll
          </h1>
          <p className="text-sm text-slate-600">
            Role-scoped employee directory, leave approvals, and reproducible payroll runs.
          </p>
        </div>
        <div className="w-56">
          <Select
            label="Active role scope"
            value={viewerRole}
            onChange={(e) => {
              setViewerRole(e.target.value as HrViewerRole);
              setError(null);
              setNotice(null);
            }}
            options={[
              { value: 'hr_admin', label: 'HR Admin (Full PII & Payroll)' },
              { value: 'manager', label: 'Manager (Team, Masked PII)' },
              { value: 'employee', label: 'Employee (Self-Service)' },
            ]}
          />
        </div>
      </header>

      {error ? <Banner variant="error" title="Action blocked" description={error} /> : null}
      {notice ? <Banner variant="success" title="Updated" description={notice} /> : null}

      <section aria-label="Employee directory" className="space-y-4">
        <h2 className="text-base font-semibold text-slate-950">
          Employee Directory ({String(visibleEmployees.length)})
        </h2>
        <Table
          caption="Role-scoped employee directory"
          rows={visibleEmployees}
          rowKey={(emp) => emp.id}
          columns={[
            {
              key: 'code',
              header: 'Code',
              renderCell: (emp) => <span className="font-mono text-xs">{emp.employeeCode}</span>,
            },
            { key: 'name', header: 'Employee', renderCell: (emp) => emp.fullName },
            {
              key: 'type',
              header: 'Contract',
              renderCell: (emp) => `${emp.employmentType} · ${emp.contractStatus}`,
            },
            {
              key: 'pii',
              header: 'Restricted PII Ref',
              renderCell: (emp) => (
                <span className="font-mono text-xs text-slate-700">
                  {emp.restrictedPiiRef ?? '—'}
                </span>
              ),
            },
            {
              key: 'action',
              header: 'Attendance',
              align: 'right',
              renderCell: (emp) => (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    handleRecordAttendance(emp);
                  }}
                >
                  Mark present
                </Button>
              ),
            },
          ]}
        />

        {viewerRole === 'hr_admin' ? (
          <form
            onSubmit={handleAddEmployee}
            className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-3"
          >
            <Input
              label="Employee code"
              value={employeeCode}
              onChange={(e) => { setEmployeeCode(e.target.value); }}
              placeholder="EMP-004"
              required
            />
            <Input
              label="Full name"
              value={fullName}
              onChange={(e) => { setFullName(e.target.value); }}
              placeholder="Aarav Sharma"
              required
            />
            <Input
              label="Work email"
              type="email"
              value={workEmail}
              onChange={(e) => { setWorkEmail(e.target.value); }}
              placeholder="aarav@bizzos.example"
            />
            <Input
              label="Restricted PII ref"
              value={piiRef}
              onChange={(e) => { setPiiRef(e.target.value); }}
              placeholder="PAN-XXXXX0000X"
            />
            <Select
              label="Employment type"
              value={employmentType}
              onChange={(e) => { setEmploymentType(e.target.value as EmploymentType); }}
              options={[
                { value: 'salaried', label: 'Salaried' },
                { value: 'daily_wage', label: 'Daily wage' },
                { value: 'contractor', label: 'Contractor' },
              ]}
            />
            <Input
              label="Base rate (INR)"
              value={baseRate}
              onChange={(e) => { setBaseRate(e.target.value); }}
              required
            />
            <div className="sm:col-span-3">
              <Button type="submit" size="sm">
                Onboard employee
              </Button>
            </div>
          </form>
        ) : null}
      </section>

      <ModeGate minMode="professional">
        <section aria-label="Leave management" className="space-y-4">
          <h2 className="text-base font-semibold text-slate-950">Leave Requests</h2>
          <Table
            caption="Leave requests"
            rows={leaves}
            rowKey={(l) => l.id}
            columns={[
              { key: 'emp', header: 'Employee', renderCell: (l) => l.employeeName },
              { key: 'type', header: 'Type', renderCell: (l) => l.leaveType },
              {
                key: 'dates',
                header: 'Dates',
                renderCell: (l) => `${l.startDate} → ${l.endDate} (${l.totalDays}d)`,
              },
              { key: 'status', header: 'Status', renderCell: (l) => l.status },
              {
                key: 'decision',
                header: 'Decision',
                align: 'right',
                renderCell: (l) =>
                  l.status === 'pending' && viewerRole !== 'employee' ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          handleDecideLeave(l.id, 'approved');
                        }}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          handleDecideLeave(l.id, 'rejected');
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500">—</span>
                  ),
              },
            ]}
          />

          <form
            onSubmit={handleCreateLeave}
            className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-5"
          >
            <Select
              label="Employee"
              value={leaveEmployeeId}
              onChange={(e) => { setLeaveEmployeeId(e.target.value); }}
              options={visibleEmployees.map((emp) => ({ value: emp.id, label: emp.fullName }))}
            />
            <Select
              label="Leave type"
              value={leaveType}
              onChange={(e) => { setLeaveType(e.target.value as LeaveType); }}
              options={[
                { value: 'annual', label: 'Annual' },
                { value: 'sick', label: 'Sick' },
                { value: 'unpaid', label: 'Unpaid' },
                { value: 'parental', label: 'Parental' },
                { value: 'other', label: 'Other' },
              ]}
            />
            <Input
              label="Start date"
              value={leaveStart}
              onChange={(e) => { setLeaveStart(e.target.value); }}
              required
            />
            <Input
              label="End date"
              value={leaveEnd}
              onChange={(e) => { setLeaveEnd(e.target.value); }}
              required
            />
            <Input
              label="Days"
              value={leaveDays}
              onChange={(e) => { setLeaveDays(e.target.value); }}
              required
            />
            <div className="sm:col-span-5">
              <Button type="submit" variant="secondary" size="sm">
                Submit leave request
              </Button>
            </div>
          </form>
        </section>
      </ModeGate>

      <section aria-label="Payroll run" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-950">Payroll Run</h2>
          {payrollAuthorized ? (
            <div className="flex flex-wrap gap-2">
              {payrollRun.status === 'approved' ? (
                <Button variant="primary" size="sm" onClick={handlePostPayroll}>
                  Post payroll to ledger
                </Button>
              ) : null}
              {payrollRun.status === 'posted' ? (
                <Button variant="secondary" size="sm" onClick={handleStartNextRun}>
                  Start next payroll run
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {!payrollAuthorized ? (
          <StateView
            state="permission-denied"
            title="Payroll approval restricted"
            description="Only HR Admin can view company-wide payroll totals, approve runs, or post journal entries."
          />
        ) : (
          <>
            <PayrollApprovalSummary
              runLabel={payrollRun.runLabel}
              currency={payrollRun.currencyCode}
              status={toPayrollSummaryStatus(payrollRun.status)}
              lines={payrollRun.lines}
              onApprove={handleApprovePayroll}
            />
            <PayslipBreakdownTable currency={payrollRun.currencyCode} lines={payrollRun.lines} />
          </>
        )}

        <ModeGate minMode="enterprise">
          {payrollAuthorized ? (
            <form
              onSubmit={handleAdjustment}
              className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-3"
            >
              <Input
                label="Adjustment amount (INR)"
                value={adjustmentAmount}
                onChange={(e) => { setAdjustmentAmount(e.target.value); }}
                hint="Signed decimal for post-approval correction"
                required
              />
              <Input
                label="Adjustment reason"
                value={adjustmentReason}
                onChange={(e) => { setAdjustmentReason(e.target.value); }}
                placeholder="Overtime reconciliation"
                required
              />
              <div className="flex items-end">
                <Button type="submit" variant="secondary" size="sm">
                  Record adjustment
                </Button>
              </div>
            </form>
          ) : null}
        </ModeGate>
      </section>
    </div>
  );
}
