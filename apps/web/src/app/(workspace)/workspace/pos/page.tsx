'use client';

import { useState } from 'react';
import { createSalesOrderRequestSchema } from '@bizzos/contracts';
import {
  Banner,
  Button,
  computeLinesSubtotal,
  formatMoneyDisplay,
  LineItemGrid,
  OfflinePosBanner,
  PosCartDrawer,
  type EditableLineItem,
  type OfflineSyncState,
} from '@bizzos/ui';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_UNIT_ID = '0193a8b2-3000-7000-8000-000000000301';
const DEFAULT_PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000001';

const INITIAL_LINES: readonly EditableLineItem[] = [
  { id: 'line-1', description: 'Assam Leaf Tea 250g', quantity: '2', unitPrice: '240.00' },
  { id: 'line-2', description: 'Filter Coffee 500g', quantity: '1', unitPrice: '380.00' },
];

export default function PosRegisterPage() {
  const [lines, setLines] = useState<readonly EditableLineItem[]>(INITIAL_LINES);
  const [syncState, setSyncState] = useState<OfflineSyncState>('online-synced');
  const [pendingCount, setPendingCount] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [receiptNumber, setReceiptNumber] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  const currency = 'INR';
  const subtotal = computeLinesSubtotal(lines, currency);

  function updateLine(id: string, patch: Partial<Omit<EditableLineItem, 'id'>>): void {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function removeLine(id: string): void {
    setLines((prev) => prev.filter((line) => line.id !== id));
  }

  function addLine(): void {
    const nextIdx = lines.length + 1;
    setLines((prev) => [
      ...prev,
      { id: `line-${String(nextIdx)}`, description: 'New Item', quantity: '1', unitPrice: '100.00' },
    ]);
  }

  function handleCheckout(): void {
    const parsed = createSalesOrderRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      warehouseUnitId: WAREHOUSE_UNIT_ID,
      channel: 'pos',
      currencyCode: currency,
      lines: lines.map((l) => ({
        productId: DEFAULT_PRODUCT_ID,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
      })),
    });

    if (!parsed.success) {
      setNotice(parsed.error.issues[0]?.message ?? 'Check line quantities and prices.');
      return;
    }

    if (syncState === 'offline-pending') {
      const nextPending = pendingCount + 1;
      setPendingCount(nextPending);
      setReceiptNumber(`OFFLINE-${String(nextPending).padStart(4, '0')}`);
      setNotice(`Queued provisional offline sale intent (${formatMoneyDisplay(subtotal)}).`);
      return;
    }

    setReceiptNumber('POS-1001');
    setNotice(`Sale finalized (${formatMoneyDisplay(subtotal)}).`);
  }

  return (
    <div className="space-y-6" data-testid="pos-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">POS Register</h1>
          <p className="text-sm text-slate-600">
            Immediate counter checkout with exact decimal totals and offline intent queueing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSyncState((prev) =>
                prev === 'online-synced' ? 'offline-pending' : 'online-synced',
              );
            }}
          >
            {syncState === 'offline-pending' ? 'Go online' : 'Simulate offline'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setReceiptNumber(undefined);
              setDrawerOpen(true);
            }}
          >
            Open cart ({formatMoneyDisplay(subtotal)})
          </Button>
        </div>
      </header>

      <OfflinePosBanner
        status={syncState}
        pendingCount={pendingCount}
        onAction={() => {
          if (syncState === 'offline-pending') {
            setSyncState('online-synced');
            setPendingCount(0);
            setNotice('Offline provisional sales reconciled with server.');
          }
        }}
      />

      {notice ? (
        <Banner
          variant="info"
          title="Register status"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <LineItemGrid
        caption="POS register line items"
        currency={currency}
        items={lines}
        onUpdateItem={updateLine}
        onRemoveItem={removeLine}
        onAddItem={addLine}
      />

      <PosCartDrawer
        open={drawerOpen}
        currency={currency}
        items={lines.map((l) => ({
          id: l.id,
          name: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        }))}
        isOffline={syncState === 'offline-pending'}
        {...(receiptNumber ? { receiptNumber } : {})}
        onClose={() => {
          setDrawerOpen(false);
        }}
        onCheckout={handleCheckout}
      />
    </div>
  );
}
