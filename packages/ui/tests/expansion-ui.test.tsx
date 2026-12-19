import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BomRevisionTree,
  computePayrollTotals,
  ConsentSuppressionBadge,
  KanbanBoard,
  LIGHT_THEME_COLORS,
  meetsWcagAA,
  PayrollApprovalSummary,
  PayslipBreakdownTable,
  WorkOrderProgressBar,
} from '../src/index.js';

describe('@bizzos/ui expansion components (Kanban, BOM, payroll, consent)', () => {
  it('renders KanbanBoard with keyboard-accessible move controls and region landmarks', () => {
    const html = renderToStaticMarkup(
      <KanbanBoard
        columns={[
          { id: 'todo', title: 'To Do' },
          { id: 'doing', title: 'In Progress' },
          { id: 'done', title: 'Done' },
        ]}
        items={[
          { id: 'c1', title: 'Configure GST tax rules', columnId: 'todo', owner: 'Aarav' },
          { id: 'c2', title: 'Audit warehouse count', columnId: 'doing', dueDate: '2026-12-20' },
        ]}
        onMoveCard={() => {}}
      />,
    );

    expect(html).toContain('aria-label="Project Kanban board"');
    expect(html).toContain('aria-label="Move Configure GST tax rules to In Progress"');
    expect(html).toContain('aria-label="Move Audit warehouse count to To Do"');
    expect(html).toContain('aria-label="Move Audit warehouse count to Done"');
    expect(html).toContain('tabular-nums');
  });

  it('renders BomRevisionTree and WorkOrderProgressBar with ARIA progressbar semantics', () => {
    const bomHtml = renderToStaticMarkup(
      <BomRevisionTree
        productName="Masala Tea Tin 500g"
        revisionCode="BOM-REV-3"
        components={[
          { id: 'b1', sku: 'RAW-TEA', name: 'Loose Assam Tea', quantityPerUnit: '0.450', uom: 'kg' },
          { id: 'b2', sku: 'PKG-TIN', name: 'Metal Tin', quantityPerUnit: '1', uom: 'unit' },
        ]}
      />,
    );
    expect(bomHtml).toContain('<caption class="sr-only">Masala Tea Tin 500g BOM BOM-REV-3</caption>');
    expect(bomHtml).toContain('tabular-nums');
    expect(bomHtml).toContain('0.450');

    const progressHtml = renderToStaticMarkup(
      <WorkOrderProgressBar
        workOrderNumber="WO-2026-014"
        completedUnits={75}
        targetUnits={100}
        statusLabel="In production"
      />,
    );
    expect(progressHtml).toContain('role="progressbar"');
    expect(progressHtml).toContain('aria-valuemin="0"');
    expect(progressHtml).toContain('aria-valuemax="100"');
    expect(progressHtml).toContain('aria-valuenow="75"');
    expect(progressHtml).toContain('75 / 100 (75%)');
  });

  it('computes exact Money payroll totals and renders tabular-nums breakdown', () => {
    const lines = [
      { id: 'p1', employeeName: 'Neha Joshi', grossPay: '45000.00', deductions: '3500.00' },
      { id: 'p2', employeeName: 'Rohan Mehta', grossPay: '32000.50', deductions: '2000.25' },
    ];
    const totals = computePayrollTotals(lines, 'INR');
    expect(totals.totalGross.toDecimalString()).toBe('77000.50');
    expect(totals.totalDeductions.toDecimalString()).toBe('5500.25');
    expect(totals.totalNet.toDecimalString()).toBe('71500.25');

    const summaryHtml = renderToStaticMarkup(
      <PayrollApprovalSummary
        runLabel="December 2026 Payroll"
        currency="INR"
        status="pending_approval"
        lines={lines}
        onApprove={() => {}}
      />,
    );
    expect(summaryHtml).toContain('INR 71500.25');
    expect(summaryHtml).toContain('Approve payroll run');
    expect(summaryHtml).toContain('tabular-nums');

    const tableHtml = renderToStaticMarkup(<PayslipBreakdownTable currency="INR" lines={lines} />);
    expect(tableHtml).toContain('INR 41500.00');
    expect(tableHtml).toContain('INR 30000.25');
    expect(tableHtml).toContain('tabular-nums');
  });

  it('renders ConsentSuppressionBadge states and verifies WCAG 2.2 AA contrast', () => {
    const granted = renderToStaticMarkup(<ConsentSuppressionBadge channel="email" state="granted" />);
    const suppressed = renderToStaticMarkup(<ConsentSuppressionBadge channel="sms" state="suppressed" />);
    expect(granted).toContain('EMAIL · Consent granted');
    expect(suppressed).toContain('SMS · Suppressed (unsubscribed)');
    expect(meetsWcagAA(LIGHT_THEME_COLORS.statusSuccessText, LIGHT_THEME_COLORS.statusSuccessBg)).toBe(true);
    expect(meetsWcagAA(LIGHT_THEME_COLORS.statusErrorText, LIGHT_THEME_COLORS.statusErrorBg)).toBe(true);
  });
});
