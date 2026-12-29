import { describe, expect, it } from 'vitest';
import {
  createEmploymentContractRequestSchema,
  createPayrollRunRequestSchema,
  recordAttendanceRequestSchema,
} from '../../packages/contracts/dist/index.js';
import { Money } from '../../packages/domain-kernel/dist/index.js';
import { computePayrollTotals } from '../../packages/ui/dist/index.js';
import {
  approvePayrollRun,
  postPayrollRun,
  scopeEmployeesForRole,
  validatePayrollAdjustment,
  type EmployeeRecord,
  type PayrollRunState,
} from '../../apps/web/src/app/(workspace)/workspace/hr/hr-logic';
import {
  applyQualityInspection,
  validateBomCreation,
  validateMaterialIssue,
  validateWorkOrderCompletion,
  validateWorkOrderCreation,
  type WorkOrderRecord,
} from '../../apps/web/src/app/(workspace)/workspace/manufacturing/manufacturing-logic';
import {
  approveAndBillTimeEntry,
  computeBillableTimeTotal,
  moveKanbanTask,
  validateNewProject,
  validateNewTask,
  validateTimeEntry,
  type TimeEntryRecord,
} from '../../apps/web/src/app/(workspace)/workspace/operations/operations-logic';
import {
  applyCarrierTrackingEvent,
  approveCampaign,
  dispatchCampaignWithConsentGate,
  validateCarrierShipment,
  validateConsentUpdate,
  validateNewCampaign,
  type CampaignRecord,
  type CarrierShipmentRecord,
  type ConsentContactRecord,
} from '../../apps/web/src/app/(workspace)/workspace/marketing/marketing-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_ID = '0193a8b2-3000-7000-8000-000000000302';
const FISCAL_PERIOD_ID = '0193a8b2-d000-7000-8000-000000000001';
const EXPENSE_ACCOUNT_ID = '0193a8b2-e000-7000-8000-000000000003';
const PAYABLE_ACCOUNT_ID = '0193a8b2-e000-7000-8000-000000000005';
const PRODUCT_FINISHED = '0193a8b2-a000-7000-8000-000000000010';
const PRODUCT_RAW = '0193a8b2-a000-7000-8000-000000000001';
const BOM_ID = '0193a8b2-5100-7000-8000-000000000001';
const PROJECT_ID = '0193a8b2-6100-7000-8000-000000000001';
const FULFILLMENT_ID = '0193a8b2-7100-7000-8000-000000000001';
const PARTY_1 = '0193a8b2-8100-7000-8000-000000000001';
const PARTY_2 = '0193a8b2-8100-7000-8000-000000000002';

const MANAGER_ID = '0193a8b2-4100-7000-8000-000000000001';
const REPORT_ID = '0193a8b2-4100-7000-8000-000000000002';
const PEER_ID = '0193a8b2-4100-7000-8000-000000000003';

describe('Phase 5 E2E: HR/payroll, manufacturing, operations, marketing, logistics & financial integration', () => {
  it('1. HR & Payroll (MOD-016, MOD-017): PII scope masking, regional attendance, approval & idempotent posting', () => {
    const employees: readonly EmployeeRecord[] = [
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
        employmentType: 'daily_wage',
        contractStatus: 'active',
        hiredAt: '2025-07-15',
      },
      {
        id: PEER_ID,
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

    const managerScoped = scopeEmployeesForRole(employees, 'manager', MANAGER_ID);
    expect(managerScoped.map((e) => e.id)).toEqual([MANAGER_ID, REPORT_ID]);
    expect(managerScoped.every((e) => e.piiMasked)).toBe(true);

    expect(
      createEmploymentContractRequestSchema.safeParse({
        employeeId: REPORT_ID,
        employmentType: 'daily_wage',
        baseRate: '1200.00',
        currencyCode: 'INR',
        payFrequency: 'daily',
        effectiveFrom: '2026-12-01',
      }).success,
    ).toBe(true);

    expect(
      recordAttendanceRequestSchema.safeParse({
        employeeId: REPORT_ID,
        workDate: '2026-12-24',
        status: 'present',
        hoursWorked: '8',
        timezone: 'Asia/Kolkata',
      }).success,
    ).toBe(true);

    const run: PayrollRunState = {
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

    expect(approvePayrollRun(run, 'manager').ok).toBe(false);
    const approved = approvePayrollRun(run, 'hr_admin');
    expect(approved.ok).toBe(true);
    if (!approved.next) throw new Error('Expected approved payroll run');

    const posted = postPayrollRun(approved.next, 'hr_admin', {
      fiscalPeriodId: FISCAL_PERIOD_ID,
      expenseAccountId: EXPENSE_ACCOUNT_ID,
      payableAccountId: PAYABLE_ACCOUNT_ID,
      postingKey: 'e2e-pay-2026-12',
    });
    expect(posted.ok).toBe(true);
    if (!posted.next) throw new Error('Expected posted payroll run');

    expect(
      postPayrollRun(posted.next, 'hr_admin', {
        fiscalPeriodId: FISCAL_PERIOD_ID,
        expenseAccountId: EXPENSE_ACCOUNT_ID,
        payableAccountId: PAYABLE_ACCOUNT_ID,
        postingKey: 'e2e-pay-2026-12',
      }).ok,
    ).toBe(false);

    expect(computePayrollTotals(run.lines, 'INR').totalNet.toDecimalString()).toBe('98700.00');
    expect(
      validatePayrollAdjustment({
        employeeId: REPORT_ID,
        adjustmentAmount: '1500.00',
        reason: 'Festival bonus reconciliation',
      }).success,
    ).toBe(true);
  });

  it('2. Manufacturing & Quality (MOD-014): BOM revision, lot-traceable work order & QA release', () => {
    expect(
      validateBomCreation({
        finishedProductId: PRODUCT_FINISHED,
        revision: 3,
        yieldQuantity: '1',
        components: [{ componentProductId: PRODUCT_RAW, quantityPerUnit: '0.450', scrapFactor: '0.02' }],
      }).success,
    ).toBe(true);

    expect(
      validateWorkOrderCreation({
        legalEntityId: LEGAL_ENTITY_ID,
        warehouseUnitId: WAREHOUSE_ID,
        bomId: BOM_ID,
        plannedQuantity: '100',
        lotNumber: 'LOT-202612-E2E',
        idempotencyKey: 'e2e-wo-202612-1',
      }).success,
    ).toBe(true);

    expect(
      validateMaterialIssue({
        componentProductId: PRODUCT_RAW,
        quantity: '45.00',
        lotNumber: 'LOT-202612-E2E',
        idempotencyKey: 'e2e-issue-202612-1',
      }).success,
    ).toBe(true);

    const wo: WorkOrderRecord = {
      id: '0193a8b2-5200-7000-8000-000000000001',
      workOrderNumber: 'WO-2026-014',
      bomId: BOM_ID,
      productName: 'Masala Tea Tin 500g',
      plannedQuantity: 100,
      completedQuantity: 0,
      scrapQuantity: 0,
      lotNumber: 'LOT-202612-E2E',
      status: 'in_progress',
      qaResult: 'pending',
    };

    const output = validateWorkOrderCompletion(wo, {
      producedQuantity: '100',
      scrapQuantity: '2',
      outputLotNumber: 'LOT-202612-E2E',
      idempotencyKey: 'e2e-complete-wo-14',
    });
    expect(output.ok).toBe(true);
    if (!output.next) throw new Error('Expected qa_pending work order');
    expect(output.next.status).toBe('qa_pending');

    const qa = applyQualityInspection(output.next, {
      workOrderId: wo.id,
      inspectionStage: 'final_release',
      result: 'passed',
      lotNumber: 'LOT-202612-E2E',
    });
    expect(qa.ok).toBe(true);
    expect(qa.next?.status).toBe('completed');
  });

  it('3. Operations & Projects (MOD-020): Kanban transitions, idempotent time logging & duplicate billing guard', () => {
    expect(
      validateNewProject({
        legalEntityId: LEGAL_ENTITY_ID,
        code: 'PRJ-2026-01',
        name: 'Warehouse Automation Rollout',
        billingRate: '1800.00',
        currencyCode: 'INR',
      }).success,
    ).toBe(true);

    expect(
      validateNewTask({
        projectId: PROJECT_ID,
        assigneeEmployeeId: REPORT_ID,
        title: 'Calibrate scanners',
      }).success,
    ).toBe(true);

    const moved = moveKanbanTask(
      [{ id: 'tsk-1', title: 'Calibrate scanners', columnId: 'todo' }],
      'tsk-1',
      'in_progress',
    );
    expect(moved.ok).toBe(true);
    expect(moved.next?.[0]?.columnId).toBe('in_progress');

    const seenKeys = new Set(['te-dup-key-1']);
    expect(
      validateTimeEntry(
        {
          projectId: PROJECT_ID,
          employeeId: REPORT_ID,
          workDate: '2026-12-24',
          hours: '4.5',
          billable: true,
          idempotencyKey: 'te-dup-key-1',
        },
        seenKeys,
      ).ok,
    ).toBe(false);

    const entry: TimeEntryRecord = {
      id: 'te-1',
      projectId: PROJECT_ID,
      employeeName: 'Rohan Mehta',
      workDate: '2026-12-24',
      hours: '4.5',
      billable: true,
      status: 'submitted',
      idempotencyKey: 'te-unique-key-2',
    };

    expect(approveAndBillTimeEntry(entry, 'contributor', 'approve').ok).toBe(false);
    const approved = approveAndBillTimeEntry(entry, 'ops_manager', 'approve');
    expect(approved.ok).toBe(true);
    if (!approved.next) throw new Error('Expected approved time entry');

    const billed = approveAndBillTimeEntry(approved.next, 'ops_manager', 'bill');
    expect(billed.ok).toBe(true);
    if (!billed.next) throw new Error('Expected billed time entry');
    expect(approveAndBillTimeEntry(billed.next, 'ops_manager', 'bill').ok).toBe(false);

    const billableDisplay = computeBillableTimeTotal([billed.next], '1800.00', 'INR');
    expect(billableDisplay).toBe('INR 8100.000');
  });

  it('4. Marketing & Logistics (MOD-019, MOD-015): consent suppression, spend approval & carrier event deduplication', () => {
    const contacts: readonly ConsentContactRecord[] = [
      {
        id: 'con-1',
        partyId: PARTY_1,
        contactName: 'Mehta Grocers',
        channel: 'email',
        status: 'opted_in',
        source: 'checkout_opt_in',
      },
      {
        id: 'con-2',
        partyId: PARTY_2,
        contactName: 'Kiran Traders',
        channel: 'email',
        status: 'suppressed',
        source: 'unsubscribe_link',
      },
    ];

    expect(
      validateConsentUpdate({
        partyId: PARTY_2,
        channel: 'email',
        status: 'suppressed',
        source: 'unsubscribe_link',
        lawfulBasis: 'unsubscribe',
      }).success,
    ).toBe(true);

    expect(
      validateNewCampaign({
        legalEntityId: LEGAL_ENTITY_ID,
        name: 'Winter Tea Harvest',
        channel: 'email',
        budgetAmount: '5000.00',
        currencyCode: 'INR',
        sendCap: 500,
      }).success,
    ).toBe(true);

    const campaign: CampaignRecord = {
      id: 'cmp-1',
      name: 'Winter Tea Harvest',
      channel: 'email',
      budgetAmount: '5000.00',
      currencyCode: 'INR',
      sendCap: 500,
      status: 'pending_approval',
      dispatchedCount: 0,
    };

    expect(dispatchCampaignWithConsentGate(campaign, contacts).ok).toBe(false);
    const approved = approveCampaign(campaign);
    expect(approved.ok).toBe(true);
    if (!approved.next) throw new Error('Expected approved campaign');

    const dispatched = dispatchCampaignWithConsentGate(approved.next, contacts);
    expect(dispatched.ok).toBe(true);
    expect(dispatched.next?.dispatchedCount).toBe(1);

    expect(
      validateCarrierShipment({
        fulfillmentId: FULFILLMENT_ID,
        carrierCode: 'BlueDart',
        serviceLevel: 'express',
        trackingNumber: 'BD-99281746',
        idempotencyKey: 'shp-bd-99281746',
      }).success,
    ).toBe(true);

    const shipment: CarrierShipmentRecord = {
      id: 'shp-1',
      trackingNumber: 'BD-99281746',
      carrierCode: 'BlueDart',
      carrierStatus: 'in_transit',
      fulfillmentReconciled: false,
      seenEventIds: [],
    };

    const delivered = applyCarrierTrackingEvent(shipment, {
      externalEventId: 'evt-bd-delivered-1',
      carrierStatus: 'delivered',
      occurredAt: '2026-12-24T12:00:00Z',
    });
    expect(delivered.ok).toBe(true);
    if (!delivered.next) throw new Error('Expected updated shipment');
    expect(delivered.next.carrierStatus).toBe('delivered');
    expect(delivered.next.fulfillmentReconciled).toBe(false);

    // Duplicate externalEventId is ignored.
    expect(
      applyCarrierTrackingEvent(delivered.next, {
        externalEventId: 'evt-bd-delivered-1',
        carrierStatus: 'delivered',
        occurredAt: '2026-12-24T12:00:00Z',
      }).ok,
    ).toBe(false);
  });

  it('5. Regional & financial precision validation across Phase 5 domains', () => {
    expect(
      createPayrollRunRequestSchema.safeParse({
        legalEntityId: LEGAL_ENTITY_ID,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        currencyCode: 'USD',
        idempotencyKey: 'pay-usd-2026-12',
      }).success,
    ).toBe(true);

    expect(
      createPayrollRunRequestSchema.safeParse({
        legalEntityId: LEGAL_ENTITY_ID,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        currencyCode: 'inr',
        idempotencyKey: 'pay-bad-currency',
      }).success,
    ).toBe(false);

    const payrollNet = Money.fromDecimal('98700.00', 'INR');
    const opsBillable = Money.fromDecimal('8100.00', 'INR');
    const campaignSpend = Money.fromDecimal('5000.00', 'INR');
    expect(payrollNet.add(opsBillable).add(campaignSpend).toDecimalString()).toBe('111800.00');
  });
});
