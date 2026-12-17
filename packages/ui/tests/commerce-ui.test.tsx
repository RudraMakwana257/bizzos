import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CurrencyInput,
  evaluateJournalBalance,
  JournalBalanceIndicator,
  LIGHT_THEME_COLORS,
  LineItemGrid,
  meetsWcagAA,
  OfflinePosBanner,
  parseDecimalMoney,
  PosCartDrawer,
} from '../src/index.js';

describe('@bizzos/ui commerce decimal & Money precision', () => {
  it('parses decimal strings without float drift and rejects negative/invalid inputs', () => {
    const a = parseDecimalMoney('0.10', 'INR');
    const b = parseDecimalMoney('0.20', 'INR');
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.money.add(b.money).toDecimalString()).toBe('0.30');
    }

    expect(parseDecimalMoney('-5.00', 'INR').ok).toBe(false);
    expect(parseDecimalMoney('-5.00', 'INR', { allowNegative: true }).ok).toBe(true);
    expect(parseDecimalMoney('abc', 'INR').ok).toBe(false);
  });

  it('computes exact double-entry debit/credit balance', () => {
    const balanced = evaluateJournalBalance(
      [
        { id: '1', accountCode: '1010', accountName: 'Cash', debit: '100.00', credit: '0.00' },
        { id: '2', accountCode: '4010', accountName: 'Revenue', debit: '0.00', credit: '100.00' },
      ],
      'INR',
    );
    expect(balanced.balanced).toBe(true);
    expect(balanced.difference.toDecimalString()).toBe('0.00');

    const unbalanced = evaluateJournalBalance(
      [
        { id: '1', accountCode: '1010', accountName: 'Cash', debit: '100.00', credit: '0.00' },
        { id: '2', accountCode: '4010', accountName: 'Revenue', debit: '0.00', credit: '99.50' },
      ],
      'INR',
    );
    expect(unbalanced.balanced).toBe(false);
    expect(unbalanced.difference.toDecimalString()).toBe('0.50');
  });
});

describe('@bizzos/ui commerce components, tabular-nums, keyboard & WCAG 2.2 AA', () => {
  it('renders CurrencyInput with tabular-nums, inputMode="decimal", and validation ARIA', () => {
    const html = renderToStaticMarkup(
      <CurrencyInput
        id="invoice-total"
        label="Invoice Total"
        currency="INR"
        value="bad"
        hint="Enter exact decimal"
        onChange={() => {}}
      />,
    );
    expect(html).toContain('inputMode="decimal"');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="invoice-total-hint invoice-total-error"');
    expect(html).toContain('role="alert"');
  });

  it('renders LineItemGrid with semantic table, tabular-nums, and exact subtotal', () => {
    const html = renderToStaticMarkup(
      <LineItemGrid
        currency="INR"
        items={[
          { id: 'l1', description: 'Widget A', quantity: '2', unitPrice: '49.95' },
          { id: 'l2', description: 'Widget B', quantity: '1', unitPrice: '10.10' },
        ]}
        onUpdateItem={() => {}}
        onRemoveItem={() => {}}
        onAddItem={() => {}}
      />,
    );
    expect(html).toContain('<caption class="sr-only">Transaction line items</caption>');
    expect(html).toContain('scope="col"');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('INR 99.90');
    expect(html).toContain('INR 110.00');
  });

  it('renders JournalBalanceIndicator, PosCartDrawer, and OfflinePosBanner accessibly', () => {
    const indicatorHtml = renderToStaticMarkup(
      <JournalBalanceIndicator
        currency="USD"
        lines={[
          { id: '1', accountCode: '1000', accountName: 'Cash', debit: '50.00', credit: '0.00' },
          { id: '2', accountCode: '4000', accountName: 'Sales', debit: '0.00', credit: '50.00' },
        ]}
      />,
    );
    expect(indicatorHtml).toContain('data-balanced="true"');
    expect(indicatorHtml).toContain('USD 50.00');
    expect(indicatorHtml).toContain('tabular-nums');

    const drawerHtml = renderToStaticMarkup(
      <PosCartDrawer
        open
        currency="INR"
        items={[{ id: 'p1', name: 'Coffee', quantity: '2', unitPrice: '120.00' }]}
        taxAmount="12.00"
        isOffline
        onClose={() => {}}
        onCheckout={() => {}}
      />,
    );
    expect(drawerHtml).toContain('role="dialog"');
    expect(drawerHtml).toContain('aria-modal="true"');
    expect(drawerHtml).toContain('INR 252.00');
    expect(drawerHtml).toContain('Queue offline sale intent');

    const conflictHtml = renderToStaticMarkup(
      <OfflinePosBanner status="conflict" conflictCount={2} onAction={() => {}} />,
    );
    expect(conflictHtml).toContain('role="alert"');
    expect(conflictHtml).toContain('2 offline sync conflicts require review');
    expect(conflictHtml).toContain('Resolve conflicts');

    expect(meetsWcagAA(LIGHT_THEME_COLORS.statusSuccessText, LIGHT_THEME_COLORS.statusSuccessBg)).toBe(true);
    expect(meetsWcagAA(LIGHT_THEME_COLORS.statusErrorText, LIGHT_THEME_COLORS.statusErrorBg)).toBe(true);
  });
});
