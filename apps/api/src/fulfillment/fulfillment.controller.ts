import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import {
  createFulfillmentRequestSchema,
  updateFulfillmentStatusRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { FulfillmentService } from './fulfillment.service.js';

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
    throw new ContractValidationException(errors, 'Invalid fulfillment payload');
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

@Controller('api/v1/fulfillment')
export class FulfillmentController {
  constructor(
    private readonly fulfillment: FulfillmentService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('shipments')
  @HttpCode(HttpStatus.CREATED)
  async create(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.fulfillment.createFulfillment(
      requireActiveTenant(session.activeTenantId),
      parseContract(createFulfillmentRequestSchema, body),
    );
  }

  @Patch('shipments/:id/status')
  async updateStatus(
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!UUID_V7_REGEX.test(id)) {
      throw new ContractValidationException([
        { field: 'id', code: 'INVALID_UUID_V7', message: 'id must be UUIDv7' },
      ]);
    }
    const eventHeader = req.headers['x-carrier-event-id'];
    const externalEventId = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
    return this.fulfillment.updateStatus(
      tenantId,
      id,
      parseContract(updateFulfillmentStatusRequestSchema, body),
      externalEventId,
    );
  }

  @Get('orders/:orderId/shipments')
  async listByOrder(@Req() req: FastifyRequest, @Param('orderId') orderId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!UUID_V7_REGEX.test(orderId)) {
      throw new ContractValidationException([
        { field: 'orderId', code: 'INVALID_UUID_V7', message: 'orderId must be UUIDv7' },
      ]);
    }
    return { shipments: this.fulfillment.listByOrder(tenantId, orderId) };
  }
}
