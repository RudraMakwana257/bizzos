import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  createProjectRequestSchema,
  createProjectTaskRequestSchema,
  logTimeEntryRequestSchema,
  updateProjectTaskStatusRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { OperationsService } from './operations.service.js';

function parseBillTimeEntriesBody(body: unknown): { entryIds: string[]; billingKey: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ContractValidationException(
      [{ field: 'body', code: 'invalid_type', message: 'Expected object body' }],
      'Invalid operations payload',
    );
  }
  const obj = body as { entryIds?: unknown; billingKey?: unknown };
  if (!Array.isArray(obj.entryIds) || obj.entryIds.length === 0 || obj.entryIds.length > 200) {
    throw new ContractValidationException(
      [
        {
          field: 'entryIds',
          code: 'invalid_type',
          message: 'entryIds must be a non-empty array of UUIDv7s',
        },
      ],
      'Invalid operations payload',
    );
  }
  const entryIds: string[] = [];
  for (const id of obj.entryIds) {
    if (typeof id !== 'string' || !UUID_V7_REGEX.test(id)) {
      throw new ContractValidationException(
        [{ field: 'entryIds', code: 'invalid_string', message: 'Each entryId must be a UUIDv7' }],
        'Invalid operations payload',
      );
    }
    entryIds.push(id);
  }
  if (typeof obj.billingKey !== 'string' || obj.billingKey.trim().length < 4) {
    throw new ContractValidationException(
      [
        {
          field: 'billingKey',
          code: 'invalid_string',
          message: 'billingKey must be a string of at least 4 characters',
        },
      ],
      'Invalid operations payload',
    );
  }
  return { entryIds, billingKey: obj.billingKey.trim() };
}

interface SafeParseSchema<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | {
        success: false;
        error: {
          issues: readonly {
            path: readonly (string | number)[];
            code: string;
            message: string;
            keys?: readonly unknown[];
          }[];
        };
      };
}

function parseContract<T>(schema: SafeParseSchema<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const errors: ProblemDetailsFieldError[] = parsed.error.issues.map((issue) => ({
      field:
        issue.path.length > 0
          ? issue.path.join('.')
          : Array.isArray(issue.keys)
            ? issue.keys.map(String).join(', ')
            : 'body',
      code: issue.code,
      message: issue.message,
    }));
    throw new ContractValidationException(errors, 'Invalid operations payload');
  }
  return parsed.data;
}

function requireActiveTenant(tenantId: string | null): string {
  if (!tenantId) {
    throw new ContractValidationException(
      [{ field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Switch to a tenant first' }],
      'Active tenant is required',
    );
  }
  return tenantId;
}

@Controller('api/v1/operations')
export class OperationsController {
  constructor(
    private readonly operations: OperationsService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('projects')
  @HttpCode(HttpStatus.CREATED)
  async createProject(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.operations.createProject(
      requireActiveTenant(session.activeTenantId),
      parseContract(createProjectRequestSchema, body),
    );
  }

  @Post('tasks')
  @HttpCode(HttpStatus.CREATED)
  async createTask(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.operations.createTask(
      requireActiveTenant(session.activeTenantId),
      parseContract(createProjectTaskRequestSchema, body),
    );
  }

  @Get('projects/:projectId/tasks')
  async listTasks(
    @Req() req: FastifyRequest,
    @Param('projectId') projectId: string,
    @Query('assigneeEmployeeId') assigneeEmployeeId?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.operations.listTasks(requireActiveTenant(session.activeTenantId), projectId, {
      ...(assigneeEmployeeId ? { assigneeEmployeeId } : {}),
    });
  }

  @Patch('tasks/:taskId/status')
  @HttpCode(HttpStatus.OK)
  async updateTaskStatus(
    @Req() req: FastifyRequest,
    @Param('taskId') taskId: string,
    @Body() body: unknown,
    @Query('actorEmployeeId') actorEmployeeId?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.operations.updateTaskStatus(
      requireActiveTenant(session.activeTenantId),
      taskId,
      parseContract(updateProjectTaskStatusRequestSchema, body),
      actorEmployeeId,
    );
  }

  @Post('time-entries')
  @HttpCode(HttpStatus.CREATED)
  async logTimeEntry(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.operations.logTimeEntry(
      requireActiveTenant(session.activeTenantId),
      parseContract(logTimeEntryRequestSchema, body),
    );
  }

  @Post('time-entries/:entryId/approve')
  @HttpCode(HttpStatus.OK)
  async approveTimeEntry(@Req() req: FastifyRequest, @Param('entryId') entryId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.operations.approveTimeEntry(
      requireActiveTenant(session.activeTenantId),
      entryId,
      session.userId,
    );
  }

  @Post('projects/:projectId/time-entries/bill')
  @HttpCode(HttpStatus.OK)
  async billTimeEntries(
    @Req() req: FastifyRequest,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const parsed = parseBillTimeEntriesBody(body);
    return this.operations.billTimeEntries(
      requireActiveTenant(session.activeTenantId),
      projectId,
      parsed.entryIds,
      parsed.billingKey,
    );
  }
}
