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
  completeWorkOrderRequestSchema,
  createBomRequestSchema,
  createWorkOrderRequestSchema,
  issueWorkOrderMaterialRequestSchema,
  recordQualityCheckRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { ManufacturingService } from './manufacturing.service.js';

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
    throw new ContractValidationException(errors, 'Invalid manufacturing payload');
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

@Controller('api/v1/manufacturing')
export class ManufacturingController {
  constructor(
    private readonly manufacturing: ManufacturingService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('boms')
  @HttpCode(HttpStatus.CREATED)
  async createBom(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.manufacturing.createBom(
      requireActiveTenant(session.activeTenantId),
      parseContract(createBomRequestSchema, body),
    );
  }

  @Post('work-orders')
  @HttpCode(HttpStatus.CREATED)
  async createWorkOrder(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.manufacturing.createWorkOrder(
      requireActiveTenant(session.activeTenantId),
      parseContract(createWorkOrderRequestSchema, body),
    );
  }

  @Get('work-orders/:workOrderId')
  async getWorkOrder(@Req() req: FastifyRequest, @Param('workOrderId') workOrderId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.manufacturing.getWorkOrder(requireActiveTenant(session.activeTenantId), workOrderId);
  }

  @Post('work-orders/:workOrderId/issue-material')
  @HttpCode(HttpStatus.OK)
  async issueMaterial(
    @Req() req: FastifyRequest,
    @Param('workOrderId') workOrderId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.manufacturing.issueMaterial(
      requireActiveTenant(session.activeTenantId),
      workOrderId,
      parseContract(issueWorkOrderMaterialRequestSchema, body),
    );
  }

  @Post('quality-checks')
  @HttpCode(HttpStatus.CREATED)
  async recordQualityCheck(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.manufacturing.recordQualityCheck(
      requireActiveTenant(session.activeTenantId),
      session.userId,
      parseContract(recordQualityCheckRequestSchema, body),
    );
  }

  @Post('work-orders/:workOrderId/complete')
  @HttpCode(HttpStatus.OK)
  async completeWorkOrder(
    @Req() req: FastifyRequest,
    @Param('workOrderId') workOrderId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.manufacturing.completeWorkOrder(
      requireActiveTenant(session.activeTenantId),
      workOrderId,
      parseContract(completeWorkOrderRequestSchema, body),
    );
  }
}
