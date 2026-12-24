import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be an ISO date YYYY-MM-DD');
const positiveDecimal = z
  .string()
  .regex(/^(?!0+(\.0+)?$)\d+(\.\d{1,6})?$/, 'Must be a positive decimal string');
const nonNegativeDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string');

export const projectStatusSchema = z.enum(['planned', 'active', 'on_hold', 'completed', 'canceled']);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const createProjectRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  operationalUnitId: uuidV7.nullable().optional(),
  customerPartyId: uuidV7.nullable().optional(),
  code: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(160),
  billingRate: nonNegativeDecimal.optional(),
  currencyCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, 'Must be a 3-letter ISO currency code')
    .optional(),
  startDate: isoDate.optional(),
  dueDate: isoDate.nullable().optional(),
});
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>;

export const projectTaskStatusSchema = z.enum([
  'todo',
  'in_progress',
  'blocked',
  'review',
  'done',
]);
export type ProjectTaskStatus = z.infer<typeof projectTaskStatusSchema>;

export const createProjectTaskRequestSchema = z.strictObject({
  projectId: uuidV7,
  assigneeEmployeeId: uuidV7.nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  estimatedHours: nonNegativeDecimal.optional(),
  dueDate: isoDate.nullable().optional(),
});
export type CreateProjectTaskRequest = z.infer<typeof createProjectTaskRequestSchema>;

export const updateProjectTaskStatusRequestSchema = z.strictObject({
  status: projectTaskStatusSchema,
  note: z.string().trim().max(400).optional(),
});
export type UpdateProjectTaskStatusRequest = z.infer<typeof updateProjectTaskStatusRequestSchema>;

export const timeEntryStatusSchema = z.enum(['draft', 'submitted', 'approved', 'billed', 'rejected']);
export type TimeEntryStatus = z.infer<typeof timeEntryStatusSchema>;

export const logTimeEntryRequestSchema = z.strictObject({
  projectId: uuidV7,
  taskId: uuidV7.nullable().optional(),
  employeeId: uuidV7,
  workDate: isoDate,
  hours: positiveDecimal,
  billable: z.boolean().default(true),
  description: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type LogTimeEntryRequest = z.infer<typeof logTimeEntryRequestSchema>;
