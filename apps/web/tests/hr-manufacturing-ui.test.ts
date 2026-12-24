import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BomRevisionTree,
  PayrollApprovalSummary,
  PayslipBreakdownTable,
  WorkOrderProgressBar,
  computePayrollTotals,
} from '@bizzos/ui';
import {
  approvePayrollRun,
  postPayrollRun,
  scopeEmployeesForRole,
  toPayrollSummaryStatus,
  validateNewEmployee,
  validatePayrollAdjustment,
  type EmployeeRecord,
  type PayrollRunState,
} from '../src/app/(workspace)/workspace/hr/hr-logic';
import {
  applyQualityInspection,
  validateBomCreation,
  validateMaterialIssue,
  validateWorkOrderCompletion,
  validateWorkOrderCreation,
  type WorkOrderRecord,
} from '../src/app/(workspace)/workspace/manufacturing/manufacturing-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_ID = '0193a8b2-3000-7000-8000-000000000302';
const FISCAL_PERIOD_ID = '0193a8b2-d000-7000-8000-000000000001';
const EXPENSE_ACCOUNT_ID = '0193a8b2-e000-7000-8000-000000000003';
const PAYABLE_ACCOUNT_ID = '0193a8b2-e000-7000-8000-000000000005';
const FINISHED_PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000010';
const RAW_PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000001';
const BOM_ID = '0193a8b2-5100-7000-8000-000000000001';

const MANAGER_ID = '0193a8b2-4100-7000-8000-000000000001';
const REPORT_ID = '0193a8b2-4100-7000-8000-000000000002';
const OTHER_ID = '0193a8b2-4100-7000-8000-000000000003';

const SAMPLE_EMPLOYEES: readonly EmployeeRecord[] = [
  {
    id: MANAGER_ID,
    employeeCode: 'EMP-001',
    fullName: 'Neha Joshi',
    workEmail: 'neha@bizzos.example',
    restrictedPiiRef: 'PAN-ABCDE1234F',
    managerEmployeeId: null,
    employmentType: 'salaried',
    contractStatus: 'active',
    hiredAt: '2025-04-01',
  },
  {
    id: REPORT_ID,
    employeeCode: 'EMP-002',
    fullName: 'Rohan Mehta',
    workEmail: 'rohan@bizzos.example',
    restrictedPiiRef: 'PAN-FGHIJ5678K',
    managerEmployeeId: MANAGER_ID,
    employmentType: 'salaried',
    contractStatus: 'active',
    hiredAt: '2025-07-15',
  },
  {
    id: OTHER_ID,
    employeeCode: 'EMP-003',
    fullName: 'Kavita Rao',
    workEmail: 'kavita@bizzos.example',
    restrictedPiiRef: 'PAN-LMNOP9012Q',
    managerEmployeeId: null,
    employmentType: 'contractor',
    contractStatus: 'active',
    hiredAt: '2026-01-10',
  },
];

describe('P5B-T05 HR PII scope masking & employee validation', () => {
  it('scopes employee visibility and masks restricted PII by role', () => {
    const adminView = scopeEmployeesForRole(SAMPLE_EMPLOYEES, 'hr_admin', MANAGER_ID);
    expect(adminView).toHaveLength(3);
    expect(adminView.every((e) => !e.piiMasked)).toBe(true);
    expect(adminView[1]?.restrictedPiiRef).toBe('PAN-FGHIJ5678K');

    const managerView = scopeEmployeesForRole(SAMPLE_EMPLOYEES, 'manager', MANAGER_ID);
    expect(managerView.map((e) => e.id)).toEqual([MANAGER_ID, REPORT_ID]);
    expect(managerView[0]?.piiMasked).toBe(true);
    expect(managerView[1]?.restrictedPiiRef).toBe('•••••• (Restricted)');
    expect(managerView[1]?.workEmail).toBeNull();

    const employeeView = scopeEmployeesForRole(SAMPLE_EMPLOYEES, 'employee', MANAGER_ID);
    expect(employeeView).toHaveLength(1);
    expect(employeeView[0]?.id).toBe(MANAGER_ID);
    expect(employeeView[0]?.piiMasked).toBe(false);
    expect(employeeView[0]?.restrictedPiiRef).toBe('PAN-ABCDE1234F');
  });

  it('validates new employee and post-approval payroll adjustment payloads', () => {
    expect(
      validateNewEmployee({
        legalEntityId: LEGAL_ENTITY_ID,
        employeeCode: 'EMP-004',
        fullName: 'Aarav Sharma',
        workEmail: 'aarav@bizzos.example',
        restrictedPiiRef: 'PAN-XYZAB1111C',
        hiredAt: '2026-12-20',
      }).success,
    ).toBe(true);

    expect(
      validateNewEmployee({
        legalEntityId: 'invalid-uuid',
        employeeCode: '',
        fullName: 'Aarav',
        hiredAt: '2026-12-20',
      }).success,
    ).toBe(false);

    expect(
      validatePayrollAdjustment({
        employeeId: REPORT_ID,
        adjustmentAmount: '-500.00',
        reason: 'Attendance correction',
      }).success,
    ).toBe(true);
  });
});

describe('P5B-T05 Payroll approval state & immutable posting guard', () => {
  const baseRun: PayrollRunState = {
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

  it('enforces HR Admin approval, prevents duplicate posting, and renders exact Money totals', () => {
    expect(approvePayrollRun(baseRun, 'manager').ok).toBe(false);

    const approved = approvePayrollRun(baseRun, 'hr_admin');
    expect(approved.ok).toBe(true);
    if (!approved.next) throw new Error('Expected approved payroll run');
    expect(approved.next.status).toBe('approved');

    // Re-approving an already approved run is blocked.
    expect(approvePayrollRun(approved.next, 'hr_admin').ok).toBe(false);

    const posted = postPayrollRun(approved.next, 'hr_admin', {
      fiscalPeriodId: FISCAL_PERIOD_ID,
      expenseAccountId: EXPENSE_ACCOUNT_ID,
      payableAccountId: PAYABLE_ACCOUNT_ID,
      postingKey: 'pay-0001-2026-12',
    });
    expect(posted.ok).toBe(true);
    if (!posted.next) throw new Error('Expected posted payroll run');
    expect(posted.next.status).toBe('posted');
    expect(posted.next.postedJournalKey).toBe('pay-0001-2026-12');

    // Duplicate posting is blocked.
    expect(
      postPayrollRun(posted.next, 'hr_admin', {
        fiscalPeriodId: FISCAL_PERIOD_ID,
        expenseAccountId: EXPENSE_ACCOUNT_ID,
        payableAccountId: PAYABLE_ACCOUNT_ID,
        postingKey: 'pay-0001-2026-12',
      }).ok,
    ).toBe(false);

    const totals = computePayrollTotals(baseRun.lines, 'INR');
    expect(totals.totalNet.toDecimalString()).toBe('98700.00');

    const summaryHtml = renderToStaticMarkup(
      createElement(PayrollApprovalSummary, {
        runLabel: baseRun.runLabel,
        currency: 'INR',
        status: toPayrollSummaryStatus(baseRun.status),
        lines: baseRun.lines,
        onApprove: () => {},
      }),
    );
    expect(summaryHtml).toContain('Approve payroll run');
    expect(summaryHtml).toContain('INR 98700.00');

    const tableHtml = renderToStaticMarkup(
      createElement(PayslipBreakdownTable, { currency: 'INR', lines: baseRun.lines }),
    );
    expect(tableHtml).toContain('INR 59800.00');
  });
});

describe('P5B-T05 Manufacturing BOM, work-order & QA validation', () => {
  it('validates BOM creation, work-order lifecycle, and renders accessible UI components', () => {
    expect(
      validateBomCreation({
        finishedProductId: FINISHED_PRODUCT_ID,
        revision: 4,
        yieldQuantity: '1',
        components: [{ componentProductId: RAW_PRODUCT_ID, quantityPerUnit: '0.450' }],
      }).success,
    ).toBe(true);

    expect(
      validateBomCreation({
        finishedProductId: FINISHED_PRODUCT_ID,
        revision: 0,
        yieldQuantity: '0',
        components: [],
      }).success,
    ).toBe(false);

    expect(
      validateWorkOrderCreation({
        legalEntityId: LEGAL_ENTITY_ID,
        warehouseUnitId: WAREHOUSE_ID,
        bomId: BOM_ID,
        plannedQuantity: '50',
        lotNumber: 'LOT-202612-B',
        idempotencyKey: 'wo-create-lot-b-1',
      }).success,
    ).toBe(true);

    expect(
      validateMaterialIssue({
        componentProductId: RAW_PRODUCT_ID,
        quantity: '22.5',
        lotNumber: 'LOT-202612-B',
        idempotencyKey: 'issue-wo-14-22.5',
      }).success,
    ).toBe(true);

    const wo: WorkOrderRecord = {
      id: '0193a8b2-5200-7000-8000-000000000001',
      workOrderNumber: 'WO-2026-014',
      bomId: BOM_ID,
      productName: 'Masala Tea Tin 500g',
      plannedQuantity: 100,
      completedQuantity: 60,
      scrapQuantity: 2,
      lotNumber: 'LOT-202612-A',
      status: 'in_progress',
      qaResult: 'pending',
    };

    const completed = validateWorkOrderCompletion(wo, {
      producedQuantity: '40',
      scrapQuantity: '0',
      outputLotNumber: 'LOT-202612-A',
      idempotencyKey: 'complete-wo-14-40',
    });
    expect(completed.ok).toBe(true);
    if (!completed.next) throw new Error('Expected completed work order');
    expect(completed.next.status).toBe('qa_pending');

    const released = applyQualityInspection(completed.next, {
      workOrderId: wo.id,
      inspectionStage: 'final_release',
      result: 'passed',
      lotNumber: 'LOT-202612-A',
    });
    expect(released.ok).toBe(true);
    if (!released.next) throw new Error('Expected released work order');
    expect(released.next.status).toBe('completed');
    expect(validateWorkOrderCompletion(released.next, {
      producedQuantity: '5',
      idempotencyKey: 'complete-wo-14-dup',
    }).ok).toBe(false);

    const bomHtml = renderToStaticMarkup(
      createElement(BomRevisionTree, {
        productName: 'Masala Tea Tin 500g',
        revisionCode: 'BOM-REV-3',
        components: [
          { id: 'c1', sku: 'RAW-TEA', name: 'Loose Assam Tea', quantityPerUnit: '0.450', uom: 'kg' },
        ],
      }),
    );
    expect(bomHtml).toContain('BOM-REV-3');

    const progressHtml = renderToStaticMarkup(
      createElement(WorkOrderProgressBar, {
        workOrderNumber: 'WO-2026-014',
        completedUnits: 100,
        targetUnits: 100,
        statusLabel: 'completed',
      }),
    );
    expect(progressHtml).toContain('role="progressbar"');
    expect(progressHtml).toContain('100 / 100 (100%)');
  });
});
