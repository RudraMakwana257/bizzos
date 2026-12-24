import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const positiveDecimal = z
  .string()
  .regex(/^(?!0+(\.0+)?$)\d+(\.\d{1,6})?$/, 'Must be a positive decimal string');
const nonNegativeDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string');

export const bomStatusSchema = z.enum(['draft', 'active', 'archived']);
export type BomStatus = z.infer<typeof bomStatusSchema>;

export const bomComponentInputSchema = z.strictObject({
  componentProductId: uuidV7,
  componentVariantId: uuidV7.nullable().optional(),
  quantityPerUnit: positiveDecimal,
  scrapFactor: nonNegativeDecimal.optional(),
});
export type BomComponentInput = z.infer<typeof bomComponentInputSchema>;

export const createBomRequestSchema = z.strictObject({
  finishedProductId: uuidV7,
  finishedVariantId: uuidV7.nullable().optional(),
  revision: z.number().int().min(1).default(1),
  yieldQuantity: positiveDecimal,
  components: z.array(bomComponentInputSchema).min(1).max(200),
});
export type CreateBomRequest = z.infer<typeof createBomRequestSchema>;

export const workOrderStatusSchema = z.enum([
  'planned',
  'in_progress',
  'qa_pending',
  'completed',
  'canceled',
]);
export type WorkOrderStatus = z.infer<typeof workOrderStatusSchema>;

export const createWorkOrderRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  warehouseUnitId: uuidV7,
  bomId: uuidV7,
  plannedQuantity: positiveDecimal,
  lotNumber: z.string().trim().min(1).max(80).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreateWorkOrderRequest = z.infer<typeof createWorkOrderRequestSchema>;

export const issueWorkOrderMaterialRequestSchema = z.strictObject({
  componentProductId: uuidV7,
  componentVariantId: uuidV7.nullable().optional(),
  quantity: positiveDecimal,
  lotNumber: z.string().trim().min(1).max(80).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type IssueWorkOrderMaterialRequest = z.infer<typeof issueWorkOrderMaterialRequestSchema>;

export const completeWorkOrderRequestSchema = z.strictObject({
  producedQuantity: positiveDecimal,
  scrapQuantity: nonNegativeDecimal.optional(),
  outputLotNumber: z.string().trim().min(1).max(80).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CompleteWorkOrderRequest = z.infer<typeof completeWorkOrderRequestSchema>;

export const qualityCheckResultSchema = z.enum(['pending', 'passed', 'failed', 'hold']);
export type QualityCheckResult = z.infer<typeof qualityCheckResultSchema>;

export const recordQualityCheckRequestSchema = z.strictObject({
  workOrderId: uuidV7,
  inspectionStage: z.enum(['in_process', 'final_release']),
  result: qualityCheckResultSchema,
  lotNumber: z.string().trim().min(1).max(80).optional(),
  notes: z.string().trim().max(500).optional(),
});
export type RecordQualityCheckRequest = z.infer<typeof recordQualityCheckRequestSchema>;
