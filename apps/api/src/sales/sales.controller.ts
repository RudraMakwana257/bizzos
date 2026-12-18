import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common';
import {
  createSalesOrderRequestSchema,
  createSalesReturnRequestSchema,
  finalizeSalesOrderRequestSchema,
  recordManualPaymentRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { SalesService } from './sales.service.js';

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
    throw new ContractValidationException(errors, 'Invalid sales payload');
  }
  return parsed.data;
}

function requireActiveTenant(tenantId: string | null): string {
  if (!tenantId) {
    throw new ContractValidationException([
      { field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Switch to a tenant first' },
    ]);
  }
  return tenantId;
}

@Controller('api/v1/sales')
export class SalesController {
  constructor(
    private readonly sales: SalesService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('orders')
  @HttpCode(HttpStatus.CREATED)
  async createOrder(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.sales.createOrder(
      requireActiveTenant(session.activeTenantId),
      parseContract(createSalesOrderRequestSchema, body),
    );
  }

  @Post('orders/:orderId/finalize')
  @HttpCode(HttpStatus.OK)
  async finalizeOrder(
    @Req() req: FastifyRequest,
    @Param('orderId') orderId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    if (!UUID_V7_REGEX.test(orderId)) {
      throw new ContractValidationException([
        { field: 'orderId', code: 'INVALID_UUID_V7', message: 'orderId must be UUIDv7' },
      ]);
    }
    return this.sales.finalizeOrder(
      requireActiveTenant(session.activeTenantId),
      orderId,
      parseContract(finalizeSalesOrderRequestSchema, body),
    );
  }

  @Post('returns')
  @HttpCode(HttpStatus.CREATED)
  async recordReturn(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.sales.recordReturn(
      requireActiveTenant(session.activeTenantId),
      parseContract(createSalesReturnRequestSchema, body),
    );
  }

  @Post('payments')
  @HttpCode(HttpStatus.CREATED)
  async recordPayment(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.sales.recordManualPayment(
      requireActiveTenant(session.activeTenantId),
      parseContract(recordManualPaymentRequestSchema, body),
    );
  }
}
