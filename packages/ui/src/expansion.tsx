'use client';

import { Money } from '@bizzos/domain-kernel';
import { formatMoneyDisplay, parseDecimalMoney } from './commerce.js';
import { Button, Table } from './primitives.js';

export interface KanbanCardItem {
  readonly id: string;
  readonly title: string;
  readonly columnId: string;
  readonly owner?: string;
  readonly dueDate?: string;
}

export interface KanbanColumn {
  readonly id: string;
  readonly title: string;
}

export interface KanbanBoardProps {
  readonly columns: readonly KanbanColumn[];
  readonly items: readonly KanbanCardItem[];
  readonly onMoveCard?: (cardId: string, targetColumnId: string) => void;
}

/**
 * Keyboard-accessible Kanban / milestone board with explicit column-to-column move controls.
 */
export function KanbanBoard({ columns, items, onMoveCard }: KanbanBoardProps) {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
      role="region"
      aria-label="Project Kanban board"
      data-testid="kanban-board"
    >
      {columns.map((col, colIndex) => {
        const colItems = items.filter((item) => item.columnId === col.id);
        const prevCol = colIndex > 0 ? columns[colIndex - 1] : undefined;
        const nextCol = colIndex < columns.length - 1 ? columns[colIndex + 1] : undefined;

        return (
          <section
            key={col.id}
            aria-label={col.title}
            className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4"
          >
            <header className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-semibold text-slate-950">{col.title}</h2>
              <span className="font-mono text-xs tabular-nums text-slate-600">
                {String(colItems.length)}
              </span>
            </header>

            {colItems.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">No items in {col.title}.</p>
            ) : (
              <ul className="space-y-2.5">
                {colItems.map((card) => (
                  <li
                    key={card.id}
                    className="space-y-2 rounded-md border border-slate-200 bg-white p-3"
                  >
                    <p className="text-sm font-medium text-slate-950">{card.title}</p>
                    {card.owner || card.dueDate ? (
                      <p className="text-xs text-slate-600">
                        {[card.owner, card.dueDate].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                    {onMoveCard && (prevCol || nextCol) ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {prevCol ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Move ${card.title} to ${prevCol.title}`}
                            onClick={() => {
                              onMoveCard(card.id, prevCol.id);
                            }}
                          >
                            ← {prevCol.title}
                          </Button>
                        ) : null}
                        {nextCol ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`Move ${card.title} to ${nextCol.title}`}
                            onClick={() => {
                              onMoveCard(card.id, nextCol.id);
                            }}
                          >
                            {nextCol.title} →
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export interface BomComponentNode {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly quantityPerUnit: string;
  readonly uom: string;
}

export interface BomRevisionTreeProps {
  readonly productName: string;
  readonly revisionCode: string;
  readonly components: readonly BomComponentNode[];
}

/** Bill-of-Materials revision tree displaying component quantities with tabular-nums. */
export function BomRevisionTree({
  productName,
  revisionCode,
  components,
}: BomRevisionTreeProps) {
  return (
    <section
      aria-label={`BOM ${revisionCode}`}
      className="space-y-3 rounded-md border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <h2 className="text-sm font-semibold text-slate-950">{productName} — BOM</h2>
        <span className="font-mono text-xs text-slate-600">{revisionCode}</span>
      </div>
      <Table
        caption={`${productName} BOM ${revisionCode}`}
        rows={components}
        rowKey={(c) => c.id}
        columns={[
          { key: 'sku', header: 'Component SKU', renderCell: (c) => <span className="font-mono text-xs">{c.sku}</span> },
          { key: 'name', header: 'Material', renderCell: (c) => c.name },
          { key: 'qty', header: 'Qty / Unit', align: 'right', renderCell: (c) => c.quantityPerUnit },
          { key: 'uom', header: 'UOM', renderCell: (c) => c.uom },
        ]}
      />
    </section>
  );
}

export interface WorkOrderProgressBarProps {
  readonly workOrderNumber: string;
  readonly completedUnits: number;
  readonly targetUnits: number;
  readonly statusLabel: string;
}

/** Accessible work-order completion progress bar with ARIA progressbar semantics. */
export function WorkOrderProgressBar({
  workOrderNumber,
  completedUnits,
  targetUnits,
  statusLabel,
}: WorkOrderProgressBarProps) {
  const safeTarget = Math.max(targetUnits, 1);
  const clampedCompleted = Math.min(Math.max(completedUnits, 0), safeTarget);
  const percent = Math.round((clampedCompleted / safeTarget) * 100);

  return (
    <div
      className="space-y-2 rounded-md border border-slate-200 bg-white p-4"
      data-testid="work-order-progress"
    >
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-semibold text-slate-950">
          {workOrderNumber} · {statusLabel}
        </span>
        <span className="font-mono text-xs tabular-nums text-slate-700">
          {String(clampedCompleted)} / {String(safeTarget)} ({String(percent)}%)
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${workOrderNumber} completion`}
        aria-valuemin={0}
        aria-valuemax={safeTarget}
        aria-valuenow={clampedCompleted}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className="h-full bg-slate-900 transition-all motion-reduce:transition-none"
          style={{ width: `${String(percent)}%` }}
        />
      </div>
    </div>
  );
}

export interface PayslipLine {
  readonly id: string;
  readonly employeeName: string;
  readonly grossPay: string;
  readonly deductions: string;
}

export interface PayrollApprovalSummaryProps {
  readonly runLabel: string;
  readonly currency: string;
  readonly status: 'draft' | 'pending_approval' | 'approved' | 'posted';
  readonly lines: readonly PayslipLine[];
  readonly onApprove?: () => void;
}

/** Compute exact payroll gross, deduction, and net totals via @bizzos/domain-kernel Money. */
export function computePayrollTotals(lines: readonly PayslipLine[], currency: string) {
  let totalGross = Money.zero(currency);
  let totalDeductions = Money.zero(currency);

  for (const line of lines) {
    const gross = parseDecimalMoney(line.grossPay, currency);
    const ded = parseDecimalMoney(line.deductions, currency);
    if (gross.ok) totalGross = totalGross.add(gross.money);
    if (ded.ok) totalDeductions = totalDeductions.add(ded.money);
  }
  const totalNet = totalGross.subtract(totalDeductions);
  return { totalGross, totalDeductions, totalNet };
}

/** Payroll run approval summary with exact Money totals and immutable posted guard. */
export function PayrollApprovalSummary({
  runLabel,
  currency,
  status,
  lines,
  onApprove,
}: PayrollApprovalSummaryProps) {
  const { totalGross, totalDeductions, totalNet } = computePayrollTotals(lines, currency);

  return (
    <section
      aria-label="Payroll approval summary"
      className="space-y-4 rounded-md border border-slate-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-950">{runLabel}</h2>
          <p className="text-xs text-slate-600">
            Status: <span className="font-mono font-medium">{status}</span> ·{' '}
            {String(lines.length)} employees
          </p>
        </div>
        {onApprove && status === 'pending_approval' ? (
          <Button variant="primary" size="sm" onClick={onApprove}>
            Approve payroll run
          </Button>
        ) : null}
      </div>

      <dl className="grid grid-cols-1 gap-4 font-mono tabular-nums sm:grid-cols-3">
        <div>
          <dt className="font-sans text-xs uppercase tracking-wider text-slate-500">Total Gross</dt>
          <dd className="mt-1 text-base font-semibold text-slate-950">
            {formatMoneyDisplay(totalGross)}
          </dd>
        </div>
        <div>
          <dt className="font-sans text-xs uppercase tracking-wider text-slate-500">Deductions</dt>
          <dd className="mt-1 text-base font-semibold text-slate-950">
            {formatMoneyDisplay(totalDeductions)}
          </dd>
        </div>
        <div>
          <dt className="font-sans text-xs uppercase tracking-wider text-slate-500">Net Payout</dt>
          <dd className="mt-1 text-base font-semibold text-slate-950">
            {formatMoneyDisplay(totalNet)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export interface PayslipBreakdownTableProps {
  readonly currency: string;
  readonly lines: readonly PayslipLine[];
}

/** Payslip breakdown table with exact Money net pay and tabular-nums alignment. */
export function PayslipBreakdownTable({ currency, lines }: PayslipBreakdownTableProps) {
  return (
    <Table
      caption="Payslip breakdown"
      rows={lines}
      rowKey={(l) => l.id}
      columns={[
        { key: 'employee', header: 'Employee', renderCell: (l) => l.employeeName },
        {
          key: 'gross',
          header: 'Gross',
          align: 'right',
          renderCell: (l) => `${currency} ${l.grossPay}`,
        },
        {
          key: 'deductions',
          header: 'Deductions',
          align: 'right',
          renderCell: (l) => `${currency} ${l.deductions}`,
        },
        {
          key: 'net',
          header: 'Net Pay',
          align: 'right',
          renderCell: (l) => {
            const g = parseDecimalMoney(l.grossPay, currency);
            const d = parseDecimalMoney(l.deductions, currency);
            const net = (g.ok ? g.money : Money.zero(currency)).subtract(
              d.ok ? d.money : Money.zero(currency),
            );
            return <span className="font-medium text-slate-950">{formatMoneyDisplay(net)}</span>;
          },
        },
      ]}
    />
  );
}

export type ConsentState = 'granted' | 'pending' | 'suppressed';

export interface ConsentSuppressionBadgeProps {
  readonly channel: 'email' | 'sms' | 'whatsapp';
  readonly state: ConsentState;
}

const CONSENT_BADGE_CLASSES: Record<ConsentState, string> = {
  granted: 'border-emerald-700 bg-emerald-50 text-emerald-900',
  pending: 'border-amber-700 bg-amber-50 text-amber-900',
  suppressed: 'border-red-700 bg-red-50 text-red-900',
};

/** High-contrast consent / suppression badge for CRM campaign compliance. */
export function ConsentSuppressionBadge({ channel, state }: ConsentSuppressionBadgeProps) {
  const label =
    state === 'granted'
      ? 'Consent granted'
      : state === 'suppressed'
        ? 'Suppressed (unsubscribed)'
        : 'Consent pending';

  return (
    <span
      data-consent-state={state}
      className={[
        'inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium',
        CONSENT_BADGE_CLASSES[state],
      ].join(' ')}
    >
      {channel.toUpperCase()} · {label}
    </span>
  );
}
