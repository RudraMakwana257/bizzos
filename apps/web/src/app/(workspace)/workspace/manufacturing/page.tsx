'use client';

import { useState, type SyntheticEvent } from 'react';
import type { QualityCheckResult } from '@bizzos/contracts';
import {
  Banner,
  BomRevisionTree,
  Button,
  Input,
  ModeGate,
  Select,
  Table,
  WorkOrderProgressBar,
} from '@bizzos/ui';
import {
  applyQualityInspection,
  validateBomCreation,
  validateMaterialIssue,
  validateWorkOrderCompletion,
  validateWorkOrderCreation,
  type BomRevisionRecord,
  type WorkOrderRecord,
} from './manufacturing-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_UNIT_ID = '0193a8b2-3000-7000-8000-000000000302';
const FINISHED_PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000010';
const RAW_TEA_PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000001';
const TIN_PRODUCT_ID = '0193a8b2-a000-7000-8000-000000000002';

const INITIAL_BOMS: readonly BomRevisionRecord[] = [
  {
    id: '0193a8b2-5100-7000-8000-000000000001',
    finishedProductId: FINISHED_PRODUCT_ID,
    productName: 'Masala Tea Tin 500g',
    revision: 3,
    yieldQuantity: '1',
    status: 'active',
    components: [
      { id: 'c-1', sku: 'RAW-TEA-ASSAM', name: 'Loose Assam Tea', quantityPerUnit: '0.450', uom: 'kg' },
      { id: 'c-2', sku: 'RAW-SPICE-MIX', name: 'Whole Spice Blend', quantityPerUnit: '0.050', uom: 'kg' },
      { id: 'c-3', sku: 'PKG-TIN-500G', name: 'Metal Tin 500g', quantityPerUnit: '1', uom: 'unit' },
    ],
  },
];

const INITIAL_WORK_ORDERS: readonly WorkOrderRecord[] = [
  {
    id: '0193a8b2-5200-7000-8000-000000000001',
    workOrderNumber: 'WO-2026-014',
    bomId: INITIAL_BOMS[0]?.id ?? '',
    productName: 'Masala Tea Tin 500g',
    plannedQuantity: 100,
    completedQuantity: 60,
    scrapQuantity: 2,
    lotNumber: 'LOT-202612-A',
    status: 'in_progress',
    qaResult: 'pending',
  },
];

export default function ManufacturingPage() {
  const [boms, setBoms] = useState<readonly BomRevisionRecord[]>(INITIAL_BOMS);
  const [workOrders, setWorkOrders] = useState<readonly WorkOrderRecord[]>(INITIAL_WORK_ORDERS);

  const [selectedBomId, setSelectedBomId] = useState(INITIAL_BOMS[0]?.id ?? '');
  const [plannedQty, setPlannedQty] = useState('50');
  const [lotNumber, setLotNumber] = useState('LOT-202612-B');

  const [bomRevision, setBomRevision] = useState('4');
  const [teaQtyPerUnit, setTeaQtyPerUnit] = useState('0.450');

  const [issueQty, setIssueQty] = useState('22.5');
  const [producedQty, setProducedQty] = useState('40');
  const [scrapQty, setScrapQty] = useState('0');
  const [qaResult, setQaResult] = useState<QualityCheckResult>('passed');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeBom = boms.find((b) => b.id === selectedBomId) ?? boms[0];
  const activeWorkOrder = workOrders[0];

  function handleCreateBomRevision(e: SyntheticEvent): void {
    e.preventDefault();
    const revNum = Number(bomRevision);
    const parsed = validateBomCreation({
      finishedProductId: FINISHED_PRODUCT_ID,
      revision: Number.isInteger(revNum) ? revNum : 0,
      yieldQuantity: '1',
      components: [
        {
          componentProductId: RAW_TEA_PRODUCT_ID,
          quantityPerUnit: teaQtyPerUnit,
          scrapFactor: '0.02',
        },
        {
          componentProductId: TIN_PRODUCT_ID,
          quantityPerUnit: '1',
        },
      ],
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check BOM revision and component quantities.');
      return;
    }
    const seq = String(boms.length + 1).padStart(4, '0');
    const newBomId = `0193a8b2-5100-7000-8000-00000000${seq}`;
    const created: BomRevisionRecord = {
      id: newBomId,
      finishedProductId: parsed.data.finishedProductId,
      productName: 'Masala Tea Tin 500g',
      revision: parsed.data.revision,
      yieldQuantity: parsed.data.yieldQuantity,
      status: 'active',
      components: [
        {
          id: `c-${seq}-1`,
          sku: 'RAW-TEA-ASSAM',
          name: 'Loose Assam Tea',
          quantityPerUnit: teaQtyPerUnit,
          uom: 'kg',
        },
        {
          id: `c-${seq}-2`,
          sku: 'PKG-TIN-500G',
          name: 'Metal Tin 500g',
          quantityPerUnit: '1',
          uom: 'unit',
        },
      ],
    };
    setError(null);
    setBoms((prev) => [created, ...prev]);
    setSelectedBomId(newBomId);
    setNotice(`Created BOM revision REV-${String(created.revision)}.`);
  }

  function handleCreateWorkOrder(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = validateWorkOrderCreation({
      legalEntityId: LEGAL_ENTITY_ID,
      warehouseUnitId: WAREHOUSE_UNIT_ID,
      bomId: selectedBomId,
      plannedQuantity: plannedQty,
      lotNumber: lotNumber || undefined,
      idempotencyKey: `wo-create-${lotNumber || 'auto'}-${String(workOrders.length + 1)}`,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check work order quantity and lot.');
      return;
    }
    const seq = String(workOrders.length + 1).padStart(4, '0');
    const woNum = `WO-2026-${String(14 + workOrders.length).padStart(3, '0')}`;
    const created: WorkOrderRecord = {
      id: `0193a8b2-5200-7000-8000-00000000${seq}`,
      workOrderNumber: woNum,
      bomId: parsed.data.bomId,
      productName: activeBom?.productName ?? 'Masala Tea Tin 500g',
      plannedQuantity: Number(parsed.data.plannedQuantity),
      completedQuantity: 0,
      scrapQuantity: 0,
      lotNumber: parsed.data.lotNumber ?? 'LOT-UNASSIGNED',
      status: 'planned',
      qaResult: 'pending',
    };
    setError(null);
    setWorkOrders((prev) => [created, ...prev]);
    setNotice(`Created work order ${woNum} for ${parsed.data.plannedQuantity} units.`);
  }

  function handleIssueMaterial(wo: WorkOrderRecord): void {
    const parsed = validateMaterialIssue({
      componentProductId: RAW_TEA_PRODUCT_ID,
      quantity: issueQty,
      lotNumber: wo.lotNumber,
      idempotencyKey: `issue-${wo.workOrderNumber}-${issueQty}`,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid material issue quantity.');
      return;
    }
    setError(null);
    setWorkOrders((prev) =>
      prev.map((item) => (item.id === wo.id ? { ...item, status: 'in_progress' } : item)),
    );
    setNotice(`Issued ${parsed.data.quantity} units of RAW-TEA-ASSAM to ${wo.workOrderNumber}.`);
  }

  function handleCompleteOutput(wo: WorkOrderRecord): void {
    const result = validateWorkOrderCompletion(wo, {
      producedQuantity: producedQty,
      scrapQuantity: scrapQty,
      outputLotNumber: wo.lotNumber,
      idempotencyKey: `complete-${wo.workOrderNumber}-${producedQty}`,
    });
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Unable to record work-order output.');
      return;
    }
    const nextWo = result.next;
    setError(null);
    setWorkOrders((prev) => prev.map((item) => (item.id === wo.id ? nextWo : item)));
    setNotice(
      `Recorded ${producedQty} produced units on ${nextWo.workOrderNumber} (status: ${nextWo.status}).`,
    );
  }

  function handleQualityCheck(wo: WorkOrderRecord): void {
    const result = applyQualityInspection(wo, {
      workOrderId: wo.id,
      inspectionStage: 'final_release',
      result: qaResult,
      lotNumber: wo.lotNumber,
    });
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Invalid quality check.');
      return;
    }
    const nextWo = result.next;
    setError(null);
    setWorkOrders((prev) => prev.map((item) => (item.id === wo.id ? nextWo : item)));
    setNotice(`Quality check for ${nextWo.workOrderNumber}: ${nextWo.qaResult}.`);
  }

  return (
    <div className="space-y-8" data-testid="manufacturing-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Manufacturing &amp; Quality
        </h1>
        <p className="text-sm text-slate-600">
          BOM revisions, traceable work orders, material issue, and final QA release.
        </p>
      </header>

      {error ? <Banner variant="error" title="Validation error" description={error} /> : null}
      {notice ? <Banner variant="success" title="Updated" description={notice} /> : null}

      {activeBom ? (
        <BomRevisionTree
          productName={activeBom.productName}
          revisionCode={`BOM-REV-${String(activeBom.revision)}`}
          components={activeBom.components}
        />
      ) : null}

      <section aria-label="Work orders" className="space-y-4">
        <h2 className="text-base font-semibold text-slate-950">
          Active Work Orders ({String(workOrders.length)})
        </h2>
        <div className="space-y-3">
          {workOrders.map((wo) => (
            <WorkOrderProgressBar
              key={wo.id}
              workOrderNumber={`${wo.workOrderNumber} (${wo.lotNumber})`}
              completedUnits={wo.completedQuantity}
              targetUnits={wo.plannedQuantity}
              statusLabel={`${wo.status} · QA: ${wo.qaResult}`}
            />
          ))}
        </div>

        <Table
          caption="Work orders ledger"
          rows={workOrders}
          rowKey={(wo) => wo.id}
          columns={[
            {
              key: 'wo',
              header: 'Work Order',
              renderCell: (wo) => <span className="font-mono text-xs">{wo.workOrderNumber}</span>,
            },
            { key: 'product', header: 'Product', renderCell: (wo) => wo.productName },
            {
              key: 'lot',
              header: 'Lot',
              renderCell: (wo) => <span className="font-mono text-xs">{wo.lotNumber}</span>,
            },
            {
              key: 'qty',
              header: 'Produced / Planned',
              align: 'right',
              renderCell: (wo) => `${String(wo.completedQuantity)} / ${String(wo.plannedQuantity)}`,
            },
            { key: 'qa', header: 'QA', renderCell: (wo) => wo.qaResult },
          ]}
        />

        <form
          onSubmit={handleCreateWorkOrder}
          className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-4"
        >
          <Select
            label="BOM revision"
            value={selectedBomId}
            onChange={(e) => { setSelectedBomId(e.target.value); }}
            options={boms.map((b) => ({
              value: b.id,
              label: `${b.productName} (REV-${String(b.revision)})`,
            }))}
          />
          <Input
            label="Planned quantity"
            value={plannedQty}
            onChange={(e) => { setPlannedQty(e.target.value); }}
            required
          />
          <Input
            label="Output lot number"
            value={lotNumber}
            onChange={(e) => { setLotNumber(e.target.value); }}
          />
          <div className="flex items-end">
            <Button type="submit" size="sm">
              Create work order
            </Button>
          </div>
        </form>
      </section>

      <ModeGate minMode="professional">
        {activeWorkOrder ? (
          <section aria-label="Shop floor execution" className="space-y-4">
            <h2 className="text-base font-semibold text-slate-950">
              Shop Floor &amp; QA Execution ({activeWorkOrder.workOrderNumber})
            </h2>
            <div className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-4">
              <Input
                label="Issue raw tea (kg)"
                value={issueQty}
                onChange={(e) => { setIssueQty(e.target.value); }}
              />
              <Input
                label="Produced output"
                value={producedQty}
                onChange={(e) => { setProducedQty(e.target.value); }}
              />
              <Input
                label="Scrap quantity"
                value={scrapQty}
                onChange={(e) => { setScrapQty(e.target.value); }}
              />
              <Select
                label="Final QA result"
                value={qaResult}
                onChange={(e) => { setQaResult(e.target.value as QualityCheckResult); }}
                options={[
                  { value: 'passed', label: 'Passed' },
                  { value: 'hold', label: 'Hold' },
                  { value: 'failed', label: 'Failed' },
                ]}
              />
              <div className="flex flex-wrap gap-2 sm:col-span-4">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    handleIssueMaterial(activeWorkOrder);
                  }}
                >
                  Issue material
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    handleCompleteOutput(activeWorkOrder);
                  }}
                >
                  Record output
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    handleQualityCheck(activeWorkOrder);
                  }}
                >
                  Record QA release
                </Button>
              </div>
            </div>
          </section>
        ) : null}
      </ModeGate>

      <ModeGate minMode="enterprise">
        <section aria-label="BOM revision management" className="space-y-4">
          <h2 className="text-base font-semibold text-slate-950">New BOM Revision</h2>
          <form
            onSubmit={handleCreateBomRevision}
            className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-3"
          >
            <Input
              label="Revision number"
              value={bomRevision}
              onChange={(e) => { setBomRevision(e.target.value); }}
              required
            />
            <Input
              label="Assam Tea qty / unit (kg)"
              value={teaQtyPerUnit}
              onChange={(e) => { setTeaQtyPerUnit(e.target.value); }}
              required
            />
            <div className="flex items-end">
              <Button type="submit" variant="secondary" size="sm">
                Publish BOM revision
              </Button>
            </div>
          </form>
        </section>
      </ModeGate>
    </div>
  );
}
