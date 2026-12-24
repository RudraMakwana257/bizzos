import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  BomComponentInput,
  BomStatus,
  CompleteWorkOrderRequest,
  CreateBomRequest,
  CreateWorkOrderRequest,
  IssueWorkOrderMaterialRequest,
  QualityCheckResult,
  RecordQualityCheckRequest,
  WorkOrderStatus,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { InventoryService } from '../inventory/inventory.service.js';

export interface BomRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly finishedProductId: string;
  readonly finishedVariantId: string | null;
  readonly revision: number;
  status: BomStatus;
  readonly yieldQuantity: string;
  readonly components: readonly BomComponentInput[];
}

export interface MaterialConsumptionRecord {
  readonly id: string;
  readonly componentProductId: string;
  readonly componentVariantId: string | null;
  readonly quantity: string;
  readonly lotNumber: string | null;
  readonly movementId: string;
  readonly idempotencyKey: string;
  readonly issuedAt: string;
}

export interface QualityCheckRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly workOrderId: string;
  readonly inspectionStage: 'in_process' | 'final_release';
  readonly result: QualityCheckResult;
  readonly lotNumber: string | null;
  readonly notes: string | null;
  readonly checkedByUserId: string;
  readonly checkedAt: string;
}

export interface WorkOrderRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly warehouseUnitId: string;
  readonly bomId: string;
  readonly bomRevision: number;
  readonly finishedProductId: string;
  readonly finishedVariantId: string | null;
  readonly plannedQuantity: string;
  producedQuantity: string;
  scrapQuantity: string;
  readonly lotNumber: string | null;
  outputLotNumber: string | null;
  status: WorkOrderStatus;
  readonly idempotencyKey: string;
  readonly consumptions: MaterialConsumptionRecord[];
  readonly qualityChecks: QualityCheckRecord[];
  completedAt: string | null;
}

@Injectable()
export class ManufacturingService {
  private readonly boms = new Map<string, BomRecord>();
  private readonly workOrders = new Map<string, WorkOrderRecord>();
  private readonly workOrderIdem = new Map<string, WorkOrderRecord>();
  private readonly issueIdem = new Map<string, MaterialConsumptionRecord>();
  private readonly completeIdem = new Map<string, WorkOrderRecord>();

  constructor(private readonly inventory: InventoryService) {}

  createBom(tenantId: string, input: CreateBomRequest): BomRecord {
    const finishedVariantId = input.finishedVariantId ?? null;
    for (const bom of this.boms.values()) {
      if (
        bom.tenantId === tenantId &&
        bom.finishedProductId === input.finishedProductId &&
        bom.finishedVariantId === finishedVariantId &&
        bom.revision === input.revision
      ) {
        throw new ConflictException(
          `BOM revision ${String(input.revision)} already exists for product ${input.finishedProductId}`,
        );
      }
    }

    const bom: BomRecord = {
      tenantId,
      id: generateUuidV7(),
      finishedProductId: input.finishedProductId,
      finishedVariantId,
      revision: input.revision,
      status: 'active',
      yieldQuantity: input.yieldQuantity,
      components: input.components,
    };
    this.boms.set(`${tenantId}:${bom.id}`, bom);
    return bom;
  }

  getBom(tenantId: string, bomId: string): BomRecord {
    const bom = this.boms.get(`${tenantId}:${bomId}`);
    if (!bom) {
      throw new NotFoundException(`BOM ${bomId} not found`);
    }
    return bom;
  }

  createWorkOrder(tenantId: string, input: CreateWorkOrderRequest): WorkOrderRecord {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.workOrderIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const bom = this.getBom(tenantId, input.bomId);
    if (bom.status === 'archived') {
      throw new ConflictException(`BOM ${input.bomId} is archived`);
    }

    const wo: WorkOrderRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      warehouseUnitId: input.warehouseUnitId,
      bomId: bom.id,
      bomRevision: bom.revision,
      finishedProductId: bom.finishedProductId,
      finishedVariantId: bom.finishedVariantId,
      plannedQuantity: input.plannedQuantity,
      producedQuantity: '0.000000',
      scrapQuantity: '0.000000',
      lotNumber: input.lotNumber ?? null,
      outputLotNumber: null,
      status: 'planned',
      idempotencyKey: input.idempotencyKey,
      consumptions: [],
      qualityChecks: [],
      completedAt: null,
    };
    this.workOrders.set(`${tenantId}:${wo.id}`, wo);
    this.workOrderIdem.set(idemKey, wo);
    return wo;
  }

  getWorkOrder(tenantId: string, workOrderId: string): WorkOrderRecord {
    const wo = this.workOrders.get(`${tenantId}:${workOrderId}`);
    if (!wo) {
      throw new NotFoundException(`Work order ${workOrderId} not found`);
    }
    return wo;
  }

  async issueMaterial(
    tenantId: string,
    workOrderId: string,
    input: IssueWorkOrderMaterialRequest,
  ): Promise<{ workOrder: WorkOrderRecord; consumption: MaterialConsumptionRecord }> {
    const wo = this.getWorkOrder(tenantId, workOrderId);
    const idemKey = `${tenantId}:${workOrderId}:${input.idempotencyKey}`;
    const existing = this.issueIdem.get(idemKey);
    if (existing) {
      return { workOrder: wo, consumption: existing };
    }

    if (wo.status !== 'planned' && wo.status !== 'in_progress') {
      throw new ConflictException(`Cannot issue material to work order in "${wo.status}" status`);
    }

    const bom = this.getBom(tenantId, wo.bomId);
    const componentVariantId = input.componentVariantId ?? null;
    const inBom = bom.components.some(
      (c) =>
        c.componentProductId === input.componentProductId &&
        (c.componentVariantId ?? null) === componentVariantId,
    );
    if (!inBom) {
      throw new UnprocessableEntityException(
        `Component ${input.componentProductId} is not part of BOM ${bom.id} rev ${String(bom.revision)}`,
      );
    }

    const { movement } = await this.inventory.recordMovement(tenantId, {
      warehouseUnitId: wo.warehouseUnitId,
      productId: input.componentProductId,
      variantId: componentVariantId,
      movementType: 'adjustment',
      quantityDelta: `-${input.quantity}`,
      unitCost: '0',
      sourceType: 'work_order_issue',
      sourceId: wo.id,
      reason: `Material issue for WO ${wo.id}`,
      allowNegativeStock: false,
    });

    const consumption: MaterialConsumptionRecord = {
      id: generateUuidV7(),
      componentProductId: input.componentProductId,
      componentVariantId,
      quantity: input.quantity,
      lotNumber: input.lotNumber ?? null,
      movementId: movement.id,
      idempotencyKey: input.idempotencyKey,
      issuedAt: new Date().toISOString(),
    };
    wo.consumptions.push(consumption);
    if (wo.status === 'planned') {
      wo.status = 'in_progress';
    }
    this.issueIdem.set(idemKey, consumption);
    return { workOrder: wo, consumption };
  }

  recordQualityCheck(
    tenantId: string,
    checkedByUserId: string,
    input: RecordQualityCheckRequest,
  ): QualityCheckRecord {
    const wo = this.getWorkOrder(tenantId, input.workOrderId);
    if (wo.status === 'canceled' || wo.status === 'completed') {
      throw new ConflictException(`Cannot record quality check for "${wo.status}" work order`);
    }

    const qc: QualityCheckRecord = {
      tenantId,
      id: generateUuidV7(),
      workOrderId: wo.id,
      inspectionStage: input.inspectionStage,
      result: input.result,
      lotNumber: input.lotNumber ?? wo.lotNumber,
      notes: input.notes ?? null,
      checkedByUserId,
      checkedAt: new Date().toISOString(),
    };
    wo.qualityChecks.push(qc);
    if (input.inspectionStage === 'final_release' && input.result === 'hold') {
      wo.status = 'qa_pending';
    }
    return qc;
  }

  async completeWorkOrder(
    tenantId: string,
    workOrderId: string,
    input: CompleteWorkOrderRequest,
  ): Promise<WorkOrderRecord> {
    const idemKey = `${tenantId}:${workOrderId}:${input.idempotencyKey}`;
    const existing = this.completeIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const wo = this.getWorkOrder(tenantId, workOrderId);
    if (wo.status !== 'in_progress' && wo.status !== 'qa_pending') {
      throw new ConflictException(`Cannot complete work order in "${wo.status}" status`);
    }

    const finalChecks = wo.qualityChecks.filter((q) => q.inspectionStage === 'final_release');
    const latestFinal = finalChecks[finalChecks.length - 1];
    if (!latestFinal || latestFinal.result !== 'passed') {
      throw new ConflictException(
        `Work order ${wo.id} requires a passed final_release quality check before completion`,
      );
    }

    await this.inventory.recordMovement(tenantId, {
      warehouseUnitId: wo.warehouseUnitId,
      productId: wo.finishedProductId,
      variantId: wo.finishedVariantId,
      movementType: 'receipt',
      quantityDelta: input.producedQuantity,
      unitCost: '0',
      sourceType: 'work_order_output',
      sourceId: wo.id,
      reason: `Finished output for WO ${wo.id}`,
      allowNegativeStock: false,
    });

    wo.producedQuantity = input.producedQuantity;
    wo.scrapQuantity = input.scrapQuantity ?? '0.000000';
    wo.outputLotNumber = input.outputLotNumber ?? wo.lotNumber;
    wo.status = 'completed';
    wo.completedAt = new Date().toISOString();
    this.completeIdem.set(idemKey, wo);
    return wo;
  }
}
