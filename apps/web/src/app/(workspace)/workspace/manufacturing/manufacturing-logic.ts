import {
  completeWorkOrderRequestSchema,
  createBomRequestSchema,
  createWorkOrderRequestSchema,
  issueWorkOrderMaterialRequestSchema,
  recordQualityCheckRequestSchema,
  type BomStatus,
  type QualityCheckResult,
  type WorkOrderStatus,
} from '@bizzos/contracts';
import type { BomComponentNode } from '@bizzos/ui';

export interface BomRevisionRecord {
  readonly id: string;
  readonly finishedProductId: string;
  readonly productName: string;
  readonly revision: number;
  readonly yieldQuantity: string;
  readonly status: BomStatus;
  readonly components: readonly BomComponentNode[];
}

export interface WorkOrderRecord {
  readonly id: string;
  readonly workOrderNumber: string;
  readonly bomId: string;
  readonly productName: string;
  readonly plannedQuantity: number;
  readonly completedQuantity: number;
  readonly scrapQuantity: number;
  readonly lotNumber: string;
  readonly status: WorkOrderStatus;
  readonly qaResult: QualityCheckResult;
}

export function validateBomCreation(payload: unknown) {
  return createBomRequestSchema.safeParse(payload);
}

export function validateWorkOrderCreation(payload: unknown) {
  return createWorkOrderRequestSchema.safeParse(payload);
}

export function validateMaterialIssue(payload: unknown) {
  return issueWorkOrderMaterialRequestSchema.safeParse(payload);
}

export function validateWorkOrderCompletion(
  workOrder: WorkOrderRecord,
  payload: unknown,
): { readonly ok: boolean; readonly next?: WorkOrderRecord; readonly error?: string } {
  if (workOrder.status === 'completed' || workOrder.status === 'canceled') {
    return { ok: false, error: `Work order ${workOrder.workOrderNumber} is already ${workOrder.status}.` };
  }
  const parsed = completeWorkOrderRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid completion quantities.' };
  }
  const produced = Number(parsed.data.producedQuantity);
  const scrap = Number(parsed.data.scrapQuantity ?? '0');
  const nextCompleted = workOrder.completedQuantity + produced;

  return {
    ok: true,
    next: {
      ...workOrder,
      completedQuantity: nextCompleted,
      scrapQuantity: workOrder.scrapQuantity + scrap,
      lotNumber: parsed.data.outputLotNumber ?? workOrder.lotNumber,
      status: nextCompleted >= workOrder.plannedQuantity ? 'qa_pending' : 'in_progress',
    },
  };
}

export function applyQualityInspection(
  workOrder: WorkOrderRecord,
  payload: unknown,
): { readonly ok: boolean; readonly next?: WorkOrderRecord; readonly error?: string } {
  const parsed = recordQualityCheckRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid quality check payload.' };
  }
  const nextStatus: WorkOrderStatus =
    parsed.data.inspectionStage === 'final_release' && parsed.data.result === 'passed'
      ? 'completed'
      : workOrder.status;

  return {
    ok: true,
    next: {
      ...workOrder,
      qaResult: parsed.data.result,
      status: nextStatus,
    },
  };
}
