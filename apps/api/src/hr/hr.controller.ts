import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  createEmployeeRequestSchema,
  createEmploymentContractRequestSchema,
  createLeaveRequestSchema,
  decideLeaveRequestSchema,
  recordAttendanceRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { HrService } from './hr.service.js';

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
    throw new ContractValidationException(errors, 'Invalid HR payload');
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

@Controller('api/v1/hr')
export class HrController {
  constructor(
    private readonly hr: HrService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('employees')
  @HttpCode(HttpStatus.CREATED)
  async createEmployee(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.hr.createEmployee(
      requireActiveTenant(session.activeTenantId),
      parseContract(createEmployeeRequestSchema, body),
    );
  }

  @Get('employees')
  async listEmployees(
    @Req() req: FastifyRequest,
    @Query('includePii') includePii?: string,
    @Query('managerScope') managerScope?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.hr.listEmployees(requireActiveTenant(session.activeTenantId), {
      includeRestrictedPii: includePii === 'true',
      ...(managerScope === 'true' ? { managerUserId: session.userId } : {}),
    });
  }

  @Get('employees/:employeeId')
  async getEmployee(
    @Req() req: FastifyRequest,
    @Param('employeeId') employeeId: string,
    @Query('includePii') includePii?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.hr.getEmployee(requireActiveTenant(session.activeTenantId), employeeId, {
      includeRestrictedPii: includePii === 'true',
    });
  }

  @Post('contracts')
  @HttpCode(HttpStatus.CREATED)
  async createContract(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.hr.createEmploymentContract(
      requireActiveTenant(session.activeTenantId),
      parseContract(createEmploymentContractRequestSchema, body),
    );
  }

  @Get('employees/:employeeId/contracts')
  async listContracts(@Req() req: FastifyRequest, @Param('employeeId') employeeId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.hr.listContractsForEmployee(requireActiveTenant(session.activeTenantId), employeeId);
  }

  @Post('attendance')
  @HttpCode(HttpStatus.CREATED)
  async recordAttendance(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.hr.recordAttendance(
      requireActiveTenant(session.activeTenantId),
      parseContract(recordAttendanceRequestSchema, body),
    );
  }

  @Post('leave-requests')
  @HttpCode(HttpStatus.CREATED)
  async createLeaveRequest(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.hr.createLeaveRequest(
      requireActiveTenant(session.activeTenantId),
      parseContract(createLeaveRequestSchema, body),
    );
  }

  @Post('leave-requests/:leaveId/decide')
  @HttpCode(HttpStatus.OK)
  async decideLeaveRequest(
    @Req() req: FastifyRequest,
    @Param('leaveId') leaveId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.hr.decideLeaveRequest(
      requireActiveTenant(session.activeTenantId),
      leaveId,
      session.userId,
      parseContract(decideLeaveRequestSchema, body),
    );
  }
}
