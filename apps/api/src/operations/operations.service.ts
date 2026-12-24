import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  CreateProjectRequest,
  CreateProjectTaskRequest,
  LogTimeEntryRequest,
  ProjectStatus,
  ProjectTaskStatus,
  TimeEntryStatus,
  UpdateProjectTaskStatusRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { formatDecimal6, parseDecimal6 } from '../inventory/inventory.service.js';

export interface ProjectRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly operationalUnitId: string | null;
  readonly customerPartyId: string | null;
  readonly code: string;
  readonly name: string;
  readonly billingRate: string;
  readonly currencyCode: string | null;
  readonly startDate: string | null;
  readonly dueDate: string | null;
  status: ProjectStatus;
}

export interface ProjectTaskRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly projectId: string;
  readonly assigneeEmployeeId: string | null;
  readonly title: string;
  readonly description: string | null;
  readonly estimatedHours: string | null;
  readonly dueDate: string | null;
  status: ProjectTaskStatus;
  lastNote: string | null;
}

export interface TimeEntryRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly projectId: string;
  readonly taskId: string | null;
  readonly employeeId: string;
  readonly workDate: string;
  readonly hours: string;
  readonly billable: boolean;
  readonly description: string | null;
  readonly idempotencyKey: string;
  status: TimeEntryStatus;
  approvedByUserId: string | null;
  approvedAt: string | null;
  billingKey: string | null;
  billedAt: string | null;
}

export interface TimeBillingBatchRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly projectId: string;
  readonly billingKey: string;
  readonly entryIds: readonly string[];
  readonly totalHours: string;
  readonly totalAmount: string;
  readonly currencyCode: string | null;
  readonly billedAt: string;
}

@Injectable()
export class OperationsService {
  private readonly projects = new Map<string, ProjectRecord>();
  private readonly tasks = new Map<string, ProjectTaskRecord>();
  private readonly timeEntries = new Map<string, TimeEntryRecord>();
  private readonly timeEntryIdem = new Map<string, TimeEntryRecord>();
  private readonly billingBatches = new Map<string, TimeBillingBatchRecord>();

  createProject(tenantId: string, input: CreateProjectRequest): ProjectRecord {
    for (const p of this.projects.values()) {
      if (p.tenantId === tenantId && p.code === input.code) {
        throw new ConflictException(`Project code "${input.code}" already exists`);
      }
    }
    if (input.startDate && input.dueDate && input.dueDate < input.startDate) {
      throw new UnprocessableEntityException('Project dueDate must be >= startDate');
    }

    const project: ProjectRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      operationalUnitId: input.operationalUnitId ?? null,
      customerPartyId: input.customerPartyId ?? null,
      code: input.code,
      name: input.name,
      billingRate: input.billingRate ?? '0.000000',
      currencyCode: input.currencyCode ?? null,
      startDate: input.startDate ?? null,
      dueDate: input.dueDate ?? null,
      status: 'active',
    };
    this.projects.set(`${tenantId}:${project.id}`, project);
    return project;
  }

  getProject(tenantId: string, projectId: string): ProjectRecord {
    const project = this.projects.get(`${tenantId}:${projectId}`);
    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found`);
    }
    return project;
  }

  createTask(tenantId: string, input: CreateProjectTaskRequest): ProjectTaskRecord {
    this.getProject(tenantId, input.projectId);
    const task: ProjectTaskRecord = {
      tenantId,
      id: generateUuidV7(),
      projectId: input.projectId,
      assigneeEmployeeId: input.assigneeEmployeeId ?? null,
      title: input.title,
      description: input.description ?? null,
      estimatedHours: input.estimatedHours ?? null,
      dueDate: input.dueDate ?? null,
      status: 'todo',
      lastNote: null,
    };
    this.tasks.set(`${tenantId}:${task.id}`, task);
    return task;
  }

  listTasks(
    tenantId: string,
    projectId: string,
    options: { assigneeEmployeeId?: string } = {},
  ): ProjectTaskRecord[] {
    this.getProject(tenantId, projectId);
    return [...this.tasks.values()].filter(
      (t) =>
        t.tenantId === tenantId &&
        t.projectId === projectId &&
        (!options.assigneeEmployeeId || t.assigneeEmployeeId === options.assigneeEmployeeId),
    );
  }

  updateTaskStatus(
    tenantId: string,
    taskId: string,
    input: UpdateProjectTaskStatusRequest,
    actorEmployeeId?: string,
  ): ProjectTaskRecord {
    const task = this.tasks.get(`${tenantId}:${taskId}`);
    if (!task) {
      throw new NotFoundException(`Project task ${taskId} not found`);
    }
    if (actorEmployeeId && task.assigneeEmployeeId && task.assigneeEmployeeId !== actorEmployeeId) {
      throw new ForbiddenException('Only the assigned employee may update this task');
    }

    task.status = input.status;
    task.lastNote = input.note ?? task.lastNote;
    return task;
  }

  logTimeEntry(tenantId: string, input: LogTimeEntryRequest): TimeEntryRecord {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.timeEntryIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    this.getProject(tenantId, input.projectId);
    if (input.taskId) {
      const task = this.tasks.get(`${tenantId}:${input.taskId}`);
      if (!task || task.projectId !== input.projectId) {
        throw new NotFoundException(`Task ${input.taskId} not found in project ${input.projectId}`);
      }
    }

    const entry: TimeEntryRecord = {
      tenantId,
      id: generateUuidV7(),
      projectId: input.projectId,
      taskId: input.taskId ?? null,
      employeeId: input.employeeId,
      workDate: input.workDate,
      hours: input.hours,
      billable: input.billable,
      description: input.description ?? null,
      idempotencyKey: input.idempotencyKey,
      status: 'draft',
      approvedByUserId: null,
      approvedAt: null,
      billingKey: null,
      billedAt: null,
    };
    this.timeEntries.set(`${tenantId}:${entry.id}`, entry);
    this.timeEntryIdem.set(idemKey, entry);
    return entry;
  }

  approveTimeEntry(tenantId: string, entryId: string, approverUserId: string): TimeEntryRecord {
    const entry = this.timeEntries.get(`${tenantId}:${entryId}`);
    if (!entry) {
      throw new NotFoundException(`Time entry ${entryId} not found`);
    }
    if (entry.status !== 'draft' && entry.status !== 'submitted') {
      throw new ConflictException(`Time entry ${entryId} is already "${entry.status}"`);
    }

    entry.status = 'approved';
    entry.approvedByUserId = approverUserId;
    entry.approvedAt = new Date().toISOString();
    return entry;
  }

  billTimeEntries(
    tenantId: string,
    projectId: string,
    entryIds: readonly string[],
    billingKey: string,
  ): TimeBillingBatchRecord {
    const batchKey = `${tenantId}:${billingKey}`;
    const existing = this.billingBatches.get(batchKey);
    if (existing) {
      return existing;
    }

    const project = this.getProject(tenantId, projectId);
    const entries: TimeEntryRecord[] = [];
    const seen = new Set<string>();

    for (const id of entryIds) {
      if (seen.has(id)) {
        throw new ConflictException(`Duplicate time entry id ${id} in billing request`);
      }
      seen.add(id);

      const entry = this.timeEntries.get(`${tenantId}:${id}`);
      if (!entry || entry.projectId !== projectId) {
        throw new NotFoundException(`Time entry ${id} not found in project ${projectId}`);
      }
      if (!entry.billable) {
        throw new UnprocessableEntityException(`Time entry ${id} is non-billable`);
      }
      if (entry.status === 'billed' || entry.billingKey !== null) {
        throw new ConflictException(`Time entry ${id} has already been billed`);
      }
      if (entry.status !== 'approved') {
        throw new ConflictException(`Time entry ${id} must be approved before billing`);
      }
      entries.push(entry);
    }

    let totalHoursScaled = 0n;
    for (const entry of entries) {
      totalHoursScaled += parseDecimal6(entry.hours);
    }
    const rateScaled = parseDecimal6(project.billingRate);
    const totalAmountScaled = (totalHoursScaled * rateScaled) / 1_000_000n;
    const billedAt = new Date().toISOString();

    for (const entry of entries) {
      entry.status = 'billed';
      entry.billingKey = billingKey;
      entry.billedAt = billedAt;
    }

    const batch: TimeBillingBatchRecord = {
      tenantId,
      id: generateUuidV7(),
      projectId,
      billingKey,
      entryIds: [...entryIds],
      totalHours: formatDecimal6(totalHoursScaled),
      totalAmount: formatDecimal6(totalAmountScaled),
      currencyCode: project.currencyCode,
      billedAt,
    };
    this.billingBatches.set(batchKey, batch);
    return batch;
  }
}
