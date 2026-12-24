import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import {
  createPayrollRunRequestSchema,
  payrollAdjustmentRequestSchema,
  postPayrollRunRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { PayrollService } from './payroll.service.js';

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
    throw new ContractValidationException(errors, 'Invalid payroll payload');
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

@Controller('api/v1/payroll')
export class PayrollController {
  constructor(
    private readonly payroll: PayrollService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('runs')
  @HttpCode(HttpStatus.CREATED)
  async createRun(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.payroll.createRun(
      requireActiveTenant(session.activeTenantId),
      parseContract(createPayrollRunRequestSchema, body),
    );
  }

  @Get('runs/:runId')
  async getRun(@Req() req: FastifyRequest, @Param('runId') runId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.payroll.getRun(requireActiveTenant(session.activeTenantId), runId);
  }

  @Get('runs/:runId/payslips')
  async listPayslips(@Req() req: FastifyRequest, @Param('runId') runId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.payroll.listPayslips(requireActiveTenant(session.activeTenantId), runId);
  }

  @Post('runs/:runId/calculate')
  @HttpCode(HttpStatus.OK)
  async calculateRun(@Req() req: FastifyRequest, @Param('runId') runId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.payroll.calculateRun(requireActiveTenant(session.activeTenantId), runId);
  }

  @Post('runs/:runId/approve')
  @HttpCode(HttpStatus.OK)
  async approveRun(@Req() req: FastifyRequest, @Param('runId') runId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.payroll.approveRun(requireActiveTenant(session.activeTenantId), runId, session.userId);
  }

  @Post('runs/:runId/post')
  @HttpCode(HttpStatus.OK)
  async postRun(
    @Req() req: FastifyRequest,
    @Param('runId') runId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.payroll.postRun(
      requireActiveTenant(session.activeTenantId),
      runId,
      parseContract(postPayrollRunRequestSchema, body),
    );
  }

  @Post('runs/:runId/adjustments')
  @HttpCode(HttpStatus.CREATED)
  async addAdjustment(
    @Req() req: FastifyRequest,
    @Param('runId') runId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.payroll.addAdjustment(
      requireActiveTenant(session.activeTenantId),
      runId,
      parseContract(payrollAdjustmentRequestSchema, body),
    );
  }
}
