'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  createPurchaseOrderRequestSchema,
  createSupplierBillRequestSchema,
  createSupplierRequestSchema,
} from '@bizzos/contracts';
import {
  Banner,
  Button,
  CurrencyInput,
  Input,
  LineItemGrid,
  ModeGate,
  Select,
  Table,
  type EditableLineItem,
} from '@bizzos/ui';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_UNIT_ID = '0193a8b2-3000-7000-8000-000000000302';
const DEFAULT_PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000001';

interface SupplierRow {
  readonly id: string;
  readonly name: string;
  readonly paymentTermsDays: number;
}

interface PurchaseOrderRow {
  readonly id: string;
  readonly poNumber: string;
  readonly supplierName: string;
  readonly status: 'draft' | 'issued' | 'received';
}

const INITIAL_SUPPLIERS: readonly SupplierRow[] = [
  {
    id: '0193a8b2-f000-7000-8000-000000000001',
    name: 'Assam Tea Estates Ltd',
    paymentTermsDays: 30,
  },
];

const INITIAL_POS: readonly PurchaseOrderRow[] = [
  {
    id: '0193a8b2-f100-7000-8000-000000000001',
    poNumber: 'PO-2026-001',
    supplierName: 'Assam Tea Estates Ltd',
    status: 'issued',
  },
];

export default function ProcurementPage() {
  const [suppliers, setSuppliers] = useState<readonly SupplierRow[]>(INITIAL_SUPPLIERS);
  const [orders, setOrders] = useState<readonly PurchaseOrderRow[]>(INITIAL_POS);
  const [selectedSupplierId, setSelectedSupplierId] = useState(INITIAL_SUPPLIERS[0]?.id ?? '');
  const [poLines, setPoLines] = useState<readonly EditableLineItem[]>([
    { id: 'po-1', description: 'Assam Leaf Tea 250g', quantity: '50', unitPrice: '150.00' },
  ]);

  const [supplierName, setSupplierName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billAmount, setBillAmount] = useState('7500.00');
  const [dueDate, setDueDate] = useState('2027-01-18');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleAddSupplier(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createSupplierRequestSchema.safeParse({
      name: supplierName,
      paymentTermsDays: 30,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter supplier name.');
      return;
    }
    setError(null);
    const seq = String(suppliers.length + 1).padStart(4, '0');
    const newId = `0193a8b2-f000-7000-8000-00000000${seq}`;
    setSuppliers((prev) => [
      ...prev,
      { id: newId, name: parsed.data.name, paymentTermsDays: parsed.data.paymentTermsDays },
    ]);
    setSupplierName('');
    setNotice(`Added supplier "${parsed.data.name}".`);
  }

  function handleCreatePo(): void {
    const parsed = createPurchaseOrderRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      warehouseUnitId: WAREHOUSE_UNIT_ID,
      supplierId: selectedSupplierId,
      currencyCode: 'INR',
      lines: poLines.map((l) => ({
        productId: DEFAULT_PRODUCT_ID,
        quantity: l.quantity,
        unitCost: l.unitPrice,
      })),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check purchase order lines.');
      return;
    }
    setError(null);
    const seq = String(orders.length + 1).padStart(3, '0');
    const supplier = suppliers.find((s) => s.id === selectedSupplierId)?.name ?? 'Supplier';
    setOrders((prev) => [
      {
        id: `0193a8b2-f100-7000-8000-000000000${seq}`,
        poNumber: `PO-2026-${seq}`,
        supplierName: supplier,
        status: 'issued',
      },
      ...prev,
    ]);
    setNotice(`Created PO-2026-${seq}. Goods receipt and supplier bill matching remain separate.`);
  }

  function handleRecordBill(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createSupplierBillRequestSchema.safeParse({
      legalEntityId: LEGAL_ENTITY_ID,
      supplierId: selectedSupplierId,
      purchaseOrderId: orders[0]?.id ?? null,
      billNumber,
      currencyCode: 'INR',
      totalAmount: billAmount,
      dueDate,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check supplier bill details.');
      return;
    }
    setError(null);
    setBillNumber('');
    setNotice(`Recorded supplier bill ${parsed.data.billNumber} (INR ${parsed.data.totalAmount}).`);
  }

  return (
    <div className="space-y-8" data-testid="procurement-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Procurement & Receiving
        </h1>
        <p className="text-sm text-slate-600">
          Manage suppliers, purchase orders, goods receipts, and supplier bills without automatic
          payment from POs.
        </p>
      </header>

      {error ? <Banner variant="error" title="Validation error" description={error} /> : null}
      {notice ? (
        <Banner
          variant="success"
          title="Procurement updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <section aria-labelledby="po-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="po-heading" className="text-base font-semibold text-slate-900">
            Create purchase order
          </h2>
          <div className="min-w-[220px]">
            <Select
              id="po-supplier"
              label="Supplier"
              value={selectedSupplierId}
              options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
              onChange={(e) => {
                setSelectedSupplierId(e.target.value);
              }}
            />
          </div>
        </div>

        <LineItemGrid
          caption="Purchase order line items"
          currency="INR"
          items={poLines}
          onUpdateItem={(id, patch) => {
            setPoLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
          }}
          onRemoveItem={(id) => {
            setPoLines((prev) => prev.filter((l) => l.id !== id));
          }}
          onAddItem={() => {
            setPoLines((prev) => [
              ...prev,
              {
                id: `po-${String(prev.length + 1)}`,
                description: 'Packaging Boxes',
                quantity: '10',
                unitPrice: '45.00',
              },
            ]);
          }}
        />

        <Button variant="primary" size="md" onClick={handleCreatePo}>
          Issue purchase order
        </Button>

        <Table
          caption="Purchase orders"
          rows={orders}
          rowKey={(o) => o.id}
          columns={[
            { key: 'num', header: 'PO Number', renderCell: (o) => <span className="font-mono text-xs">{o.poNumber}</span> },
            { key: 'supplier', header: 'Supplier', renderCell: (o) => o.supplierName },
            { key: 'status', header: 'Status', renderCell: (o) => o.status },
          ]}
        />
      </section>

      <ModeGate minMode="professional">
        <section
          aria-labelledby="bill-heading"
          className="space-y-4 border-t border-slate-200 pt-6"
        >
          <h2 id="bill-heading" className="text-base font-semibold text-slate-900">
            Supplier directory & bill matching
          </h2>
          <form onSubmit={handleAddSupplier} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
            <Input
              id="supplier-name"
              label="New supplier name"
              placeholder="Gujarat Packaging Co"
              value={supplierName}
              onChange={(e) => {
                setSupplierName(e.target.value);
              }}
              required
            />
            <Button type="submit" variant="secondary" size="md">
              Add supplier
            </Button>
          </form>

          <form onSubmit={handleRecordBill} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
            <Input
              id="bill-number"
              label="Supplier bill #"
              placeholder="INV-SUP-881"
              value={billNumber}
              onChange={(e) => {
                setBillNumber(e.target.value);
              }}
              required
            />
            <CurrencyInput
              id="bill-amount"
              label="Total amount"
              currency="INR"
              value={billAmount}
              onChange={setBillAmount}
              required
            />
            <Input
              id="bill-due"
              label="Due date"
              type="date"
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
              }}
              required
            />
            <Button type="submit" variant="secondary" size="md">
              Record supplier bill
            </Button>
          </form>
        </section>
      </ModeGate>
    </div>
  );
}
