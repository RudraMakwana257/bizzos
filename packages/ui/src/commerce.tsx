'use client';

import { useId, type KeyboardEvent } from 'react';
import { Money } from '@bizzos/domain-kernel';
import { Button } from './primitives.js';

export type MoneyParseResult =
  | { readonly ok: true; readonly money: Money }
  | { readonly ok: false; readonly error: string };

/**
 * Parse a decimal string into an exact Money value (no JS float math).
 */
export function parseDecimalMoney(
  raw: string,
  currency: string,
  options?: { readonly allowNegative?: boolean },
): MoneyParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a decimal amount.' };
  }
  try {
    const money = Money.fromDecimal(trimmed, currency);
    if (!options?.allowNegative && money.isNegative()) {
      return { ok: false, error: 'Amount cannot be negative.' };
    }
    return { ok: true, money };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid decimal amount.',
    };
  }
}

/** Format an exact Money value for tabular display. */
export function formatMoneyDisplay(money: Money): string {
  return `${money.currency} ${money.toDecimalString()}`;
}

export interface CurrencyInputProps {
  readonly id?: string;
  readonly label: string;
  readonly currency: string;
  readonly value: string;
  readonly onChange: (nextValue: string) => void;
  readonly hint?: string;
  readonly error?: string;
  readonly allowNegative?: boolean;
  readonly disabled?: boolean;
  readonly required?: boolean;
}

/**
 * Accessible currency/decimal input backed by decimal strings (never JS floats).
 */
export function CurrencyInput({
  id,
  label,
  currency,
  value,
  onChange,
  hint,
  error,
  allowNegative = false,
  disabled = false,
  required = false,
}: CurrencyInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const parsed = value.trim() ? parseDecimalMoney(value, currency, { allowNegative }) : null;
  const resolvedError = error ?? (parsed && !parsed.ok ? parsed.error : undefined);
  const describedBy = [hint ? hintId : null, resolvedError ? errorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-slate-900">
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-1 text-red-700">
            *
          </span>
        ) : null}
      </label>
      <div className="flex items-stretch">
        <span
          aria-hidden="true"
          className="inline-flex min-h-[44px] items-center rounded-l-md border border-r-0 border-slate-300 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-700"
        >
          {currency.toUpperCase()}
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={value}
          disabled={disabled}
          required={required}
          aria-invalid={resolvedError ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          className={[
            'min-h-[44px] w-full rounded-r-md border bg-white px-3 py-2 text-right font-mono text-sm tabular-nums text-slate-900',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
            resolvedError ? 'border-red-700' : 'border-slate-300',
          ].join(' ')}
        />
      </div>
      {hint ? (
        <p id={hintId} className="text-xs text-slate-600">
          {hint}
        </p>
      ) : null}
      {resolvedError ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-700">
          {resolvedError}
        </p>
      ) : null}
    </div>
  );
}

export interface EditableLineItem {
  readonly id: string;
  readonly description: string;
  readonly quantity: string;
  readonly unitPrice: string;
}

export function computeLineTotal(item: EditableLineItem, currency: string): Money {
  const qty = parseDecimalMoney(item.quantity, currency);
  const price = parseDecimalMoney(item.unitPrice, currency);
  if (!qty.ok || !price.ok) {
    return Money.zero(currency);
  }
  return price.money.multiply(item.quantity.trim());
}

export function computeLinesSubtotal(
  items: readonly EditableLineItem[],
  currency: string,
): Money {
  let total = Money.zero(currency);
  for (const item of items) {
    total = total.add(computeLineTotal(item, currency));
  }
  return total;
}

export interface LineItemGridProps {
  readonly caption?: string;
  readonly currency: string;
  readonly items: readonly EditableLineItem[];
  readonly onUpdateItem: (id: string, patch: Partial<Omit<EditableLineItem, 'id'>>) => void;
  readonly onRemoveItem?: (id: string) => void;
  readonly onAddItem?: () => void;
  readonly readOnly?: boolean;
}

/**
 * Editable commerce line-item grid with exact Money arithmetic and tabular-nums alignment.
 */
export function LineItemGrid({
  caption = 'Transaction line items',
  currency,
  items,
  onUpdateItem,
  onRemoveItem,
  onAddItem,
  readOnly = false,
}: LineItemGridProps) {
  const subtotal = computeLinesSubtotal(items, currency);

  return (
    <div className="space-y-3" data-testid="line-item-grid">
      <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
        <table className="min-w-full border-collapse text-left text-sm text-slate-900">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th scope="col" className="border-b border-slate-200 px-3 py-2.5">
                Item
              </th>
              <th scope="col" className="border-b border-slate-200 px-3 py-2.5 text-right">
                Qty
              </th>
              <th scope="col" className="border-b border-slate-200 px-3 py-2.5 text-right">
                Unit Price ({currency})
              </th>
              <th scope="col" className="border-b border-slate-200 px-3 py-2.5 text-right">
                Line Total
              </th>
              {!readOnly && onRemoveItem ? (
                <th scope="col" className="border-b border-slate-200 px-3 py-2.5 text-right">
                  Actions
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((item) => {
              const lineTotal = computeLineTotal(item, currency);
              return (
                <tr key={item.id}>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      aria-label={`Description for ${item.id}`}
                      value={item.description}
                      readOnly={readOnly}
                      onChange={(e) => {
                        onUpdateItem(item.id, { description: e.target.value });
                      }}
                      className="min-h-[44px] w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Quantity for ${item.description || item.id}`}
                      value={item.quantity}
                      readOnly={readOnly}
                      onChange={(e) => {
                        onUpdateItem(item.id, { quantity: e.target.value });
                      }}
                      className="min-h-[44px] w-24 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Unit price for ${item.description || item.id}`}
                      value={item.unitPrice}
                      readOnly={readOnly}
                      onChange={(e) => {
                        onUpdateItem(item.id, { unitPrice: e.target.value });
                      }}
                      className="min-h-[44px] w-32 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-sm font-medium tabular-nums text-slate-950">
                    {formatMoneyDisplay(lineTotal)}
                  </td>
                  {!readOnly && onRemoveItem ? (
                    <td className="px-3 py-2 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${item.description || item.id}`}
                        onClick={() => {
                          onRemoveItem(item.id);
                        }}
                      >
                        Remove
                      </Button>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-slate-50">
            <tr>
              <td
                colSpan={3}
                className="border-t border-slate-200 px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Subtotal
              </td>
              <td className="border-t border-slate-200 px-3 py-2.5 text-right font-mono text-sm font-semibold tabular-nums text-slate-950">
                {formatMoneyDisplay(subtotal)}
              </td>
              {!readOnly && onRemoveItem ? (
                <td className="border-t border-slate-200 px-3 py-2.5" />
              ) : null}
            </tr>
          </tfoot>
        </table>
      </div>

      {!readOnly && onAddItem ? (
        <Button variant="secondary" size="sm" onClick={onAddItem}>
          Add line item
        </Button>
      ) : null}
    </div>
  );
}

export interface JournalEntryLine {
  readonly id: string;
  readonly accountCode: string;
  readonly accountName: string;
  readonly debit: string;
  readonly credit: string;
}

export interface JournalBalanceSummary {
  readonly totalDebits: Money;
  readonly totalCredits: Money;
  readonly difference: Money;
  readonly balanced: boolean;
}

/**
 * Compute exact debit/credit totals and balanced status using @bizzos/domain-kernel Money.
 */
export function evaluateJournalBalance(
  lines: readonly JournalEntryLine[],
  currency: string,
): JournalBalanceSummary {
  let totalDebits = Money.zero(currency);
  let totalCredits = Money.zero(currency);

  for (const line of lines) {
    const dr = parseDecimalMoney(line.debit || '0', currency);
    const cr = parseDecimalMoney(line.credit || '0', currency);
    if (dr.ok) totalDebits = totalDebits.add(dr.money);
    if (cr.ok) totalCredits = totalCredits.add(cr.money);
  }

  const difference = totalDebits.subtract(totalCredits).abs();
  const balanced = totalDebits.equals(totalCredits) && totalDebits.isPositive();
  return { totalDebits, totalCredits, difference, balanced };
}

export interface JournalBalanceIndicatorProps {
  readonly currency: string;
  readonly lines: readonly JournalEntryLine[];
}

/**
 * Accessible double-entry journal debit/credit balance indicator.
 */
export function JournalBalanceIndicator({ currency, lines }: JournalBalanceIndicatorProps) {
  const summary = evaluateJournalBalance(lines, currency);

  return (
    <div
      role="status"
      aria-live="polite"
      data-balanced={summary.balanced ? 'true' : 'false'}
      className={[
        'flex flex-wrap items-center justify-between gap-4 rounded-md border px-4 py-3',
        summary.balanced
          ? 'border-slate-200 border-l-4 border-l-emerald-700 bg-white text-slate-900'
          : 'border-slate-200 border-l-4 border-l-amber-700 bg-amber-50/60 text-amber-950',
      ].join(' ')}
    >
      <div className="space-y-0.5">
        <p className="text-sm font-semibold">
          {summary.balanced ? 'Journal balanced' : 'Out of balance'}
        </p>
        <p className="text-xs text-slate-600">
          {summary.balanced
            ? 'Total debits equal total credits.'
            : `Variance: ${formatMoneyDisplay(summary.difference)}`}
        </p>
      </div>
      <dl className="flex items-center gap-6 text-right font-mono text-sm tabular-nums">
        <div>
          <dt className="text-xs font-sans uppercase tracking-wider text-slate-500">Debits</dt>
          <dd className="font-semibold text-slate-950">
            {formatMoneyDisplay(summary.totalDebits)}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-sans uppercase tracking-wider text-slate-500">Credits</dt>
          <dd className="font-semibold text-slate-950">
            {formatMoneyDisplay(summary.totalCredits)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export interface PosCartItem {
  readonly id: string;
  readonly name: string;
  readonly quantity: string;
  readonly unitPrice: string;
}

export interface PosCartDrawerProps {
  readonly open: boolean;
  readonly currency: string;
  readonly items: readonly PosCartItem[];
  readonly taxAmount?: string;
  readonly receiptNumber?: string;
  readonly isOffline?: boolean;
  readonly onClose: () => void;
  readonly onCheckout: () => void;
}

/**
 * Accessible POS cart & receipt drawer with Escape-key dismissal and exact Money totals.
 */
export function PosCartDrawer({
  open,
  currency,
  items,
  taxAmount = '0.00',
  receiptNumber,
  isOffline = false,
  onClose,
  onCheckout,
}: PosCartDrawerProps) {
  const titleId = useId();
  if (!open) return null;

  const subtotal = computeLinesSubtotal(
    items.map((i) => ({ id: i.id, description: i.name, quantity: i.quantity, unitPrice: i.unitPrice })),
    currency,
  );
  const taxParsed = parseDecimalMoney(taxAmount, currency);
  const tax = taxParsed.ok ? taxParsed.money : Money.zero(currency);
  const total = subtotal.add(tax);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      onKeyDown={handleKeyDown}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex h-full w-full max-w-md flex-col justify-between border-l border-slate-200 bg-white p-6"
      >
        <div className="space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 id={titleId} className="text-lg font-semibold text-slate-950">
              {receiptNumber ? `Receipt #${receiptNumber}` : 'POS Cart'}
            </h2>
            <Button variant="ghost" size="sm" aria-label="Close POS cart" onClick={onClose}>
              ✕
            </Button>
          </div>

          {items.length === 0 ? (
            <p className="py-6 text-sm text-slate-600">No items in cart.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map((item) => {
                const lineTotal = computeLineTotal(
                  { id: item.id, description: item.name, quantity: item.quantity, unitPrice: item.unitPrice },
                  currency,
                );
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="font-mono text-xs tabular-nums text-slate-600">
                        {item.quantity} × {item.unitPrice}
                      </p>
                    </div>
                    <span className="font-mono font-medium tabular-nums text-slate-950">
                      {formatMoneyDisplay(lineTotal)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-4 border-t border-slate-200 pt-4">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Subtotal</dt>
              <dd className="font-mono tabular-nums text-slate-900">{formatMoneyDisplay(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Tax</dt>
              <dd className="font-mono tabular-nums text-slate-900">{formatMoneyDisplay(tax)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold">
              <dt className="text-slate-950">Total</dt>
              <dd className="font-mono tabular-nums text-slate-950">{formatMoneyDisplay(total)}</dd>
            </div>
          </dl>

          <Button
            variant="primary"
            size="md"
            className="w-full"
            disabled={items.length === 0}
            onClick={onCheckout}
          >
            {isOffline ? 'Queue offline sale intent' : 'Complete sale'}
          </Button>
        </div>
      </aside>
    </div>
  );
}

export type OfflineSyncState = 'online-synced' | 'offline-pending' | 'conflict';

export interface OfflinePosBannerProps {
  readonly status: OfflineSyncState;
  readonly pendingCount?: number;
  readonly conflictCount?: number;
  readonly conflictSummary?: string;
  readonly onAction?: () => void;
}

/**
 * §26.3 Offline POS sync & conflict banner (never silently overwrites server state).
 */
export function OfflinePosBanner({
  status,
  pendingCount = 0,
  conflictCount = 0,
  conflictSummary,
  onAction,
}: OfflinePosBannerProps) {
  const isConflict = status === 'conflict';
  const isPending = status === 'offline-pending';

  const title = isConflict
    ? `${String(conflictCount)} offline sync conflict${conflictCount === 1 ? '' : 's'} require review`
    : isPending
      ? `Offline mode — ${String(pendingCount)} provisional sale${pendingCount === 1 ? '' : 's'} queued`
      : 'POS terminal online & synced';

  const description = isConflict
    ? (conflictSummary ??
      'Server stock, price, or fiscal period rules conflicted with queued sales. Review the resolution queue; server state was not overwritten.')
    : isPending
      ? 'Provisional sale intents are stored with device sequence IDs and will be validated by the server on reconnect.'
      : 'All queued operations are reconciled.';

  return (
    <div
      role={isConflict ? 'alert' : 'status'}
      aria-live={isConflict ? 'assertive' : 'polite'}
      data-sync-state={status}
      className={[
        'flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3',
        isConflict
          ? 'border-slate-200 border-l-4 border-l-red-700 bg-red-50/70 text-red-950'
          : isPending
            ? 'border-slate-200 border-l-4 border-l-amber-700 bg-amber-50/70 text-amber-950'
            : 'border-slate-200 border-l-4 border-l-emerald-700 bg-white text-slate-900',
      ].join(' ')}
    >
      <div className="space-y-0.5">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs">{description}</p>
      </div>
      {onAction ? (
        <Button variant="secondary" size="sm" onClick={onAction}>
          {isConflict ? 'Resolve conflicts' : isPending ? 'Retry sync' : 'Refresh'}
        </Button>
      ) : null}
    </div>
  );
}
