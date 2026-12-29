import {
  createProjectRequestSchema,
  createProjectTaskRequestSchema,
  logTimeEntryRequestSchema,
  updateProjectTaskStatusRequestSchema,
  type ProjectTaskStatus,
  type TimeEntryStatus,
} from '@bizzos/contracts';
import {
  computeLinesSubtotal,
  formatMoneyDisplay,
  type KanbanCardItem,
} from '@bizzos/ui';

export type OpsViewerRole = 'ops_manager' | 'contributor';

export interface ProjectRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly billingRate: string;
  readonly currencyCode: string;
}

export interface TimeEntryRecord {
  readonly id: string;
  readonly projectId: string;
  readonly employeeName: string;
  readonly workDate: string;
  readonly hours: string;
  readonly billable: boolean;
  readonly status: TimeEntryStatus;
  readonly idempotencyKey: string;
}

export function validateNewProject(payload: unknown) {
  return createProjectRequestSchema.safeParse(payload);
}

export function validateNewTask(payload: unknown) {
  return createProjectTaskRequestSchema.safeParse(payload);
}

export function moveKanbanTask(
  cards: readonly KanbanCardItem[],
  cardId: string,
  targetColumnId: ProjectTaskStatus,
): { readonly ok: boolean; readonly next?: readonly KanbanCardItem[]; readonly error?: string } {
  const parsed = updateProjectTaskStatusRequestSchema.safeParse({ status: targetColumnId });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid task status.' };
  }
  return {
    ok: true,
    next: cards.map((card) =>
      card.id === cardId ? { ...card, columnId: parsed.data.status } : card,
    ),
  };
}

export function validateTimeEntry(
  payload: unknown,
  existingKeys: ReadonlySet<string>,
): { readonly ok: boolean; readonly error?: string } {
  const parsed = logTimeEntryRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid time entry.' };
  }
  if (existingKeys.has(parsed.data.idempotencyKey)) {
    return { ok: false, error: 'Duplicate time entry idempotency key blocked.' };
  }
  return { ok: true };
}

export function approveAndBillTimeEntry(
  entry: TimeEntryRecord,
  role: OpsViewerRole,
  action: 'approve' | 'bill',
): { readonly ok: boolean; readonly next?: TimeEntryRecord; readonly error?: string } {
  if (role !== 'ops_manager') {
    return { ok: false, error: 'Only Operations Manager can approve or bill time entries.' };
  }
  if (action === 'approve') {
    if (entry.status !== 'submitted') {
      return { ok: false, error: `Cannot approve entry in status ${entry.status}.` };
    }
    return { ok: true, next: { ...entry, status: 'approved' } };
  }
  if (entry.status === 'billed') {
    return { ok: false, error: 'Time entry is already billed (duplicate billing blocked).' };
  }
  if (entry.status !== 'approved') {
    return { ok: false, error: 'Time entry must be approved before billing.' };
  }
  return { ok: true, next: { ...entry, status: 'billed' } };
}

/** Compute exact formatted billable amount for approved/billed entries via @bizzos/ui Money helpers. */
export function computeBillableTimeTotal(
  entries: readonly TimeEntryRecord[],
  hourlyRate: string,
  currencyCode: string,
): string {
  const billableLines = entries
    .filter((entry) => entry.billable && (entry.status === 'approved' || entry.status === 'billed'))
    .map((entry) => ({
      id: entry.id,
      description: entry.workDate,
      quantity: entry.hours,
      unitPrice: hourlyRate,
    }));
  return formatMoneyDisplay(computeLinesSubtotal(billableLines, currencyCode));
}
