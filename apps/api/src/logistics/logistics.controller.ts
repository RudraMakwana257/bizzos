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
  createCarrierShipmentRequestSchema,
  recordCarrierTrackingEventRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { LogisticsService } from './logistics.service.js';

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
    throw new ContractValidationException(errors, 'Invalid logistics payload');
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

@Controller('api/v1/logistics')
export class LogisticsController {
  constructor(
    private readonly logistics: LogisticsService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('shipments')
  @HttpCode(HttpStatus.CREATED)
  async createShipment(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.logistics.createShipment(
      requireActiveTenant(session.activeTenantId),
      parseContract(createCarrierShipmentRequestSchema, body),
    );
  }

  @Get('shipments')
  async listShipments(
    @Req() req: FastifyRequest,
    @Query('fulfillmentId') fulfillmentId?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.logistics.listShipments(
      requireActiveTenant(session.activeTenantId),
      fulfillmentId,
    );
  }

  @Get('shipments/:shipmentId')
  async getShipment(@Req() req: FastifyRequest, @Param('shipmentId') shipmentId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    return this.logistics.getShipment(requireActiveTenant(session.activeTenantId), shipmentId);
  }

  @Post('shipments/:shipmentId/events')
  @HttpCode(HttpStatus.CREATED)
  async recordTrackingEvent(
    @Req() req: FastifyRequest,
    @Param('shipmentId') shipmentId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.logistics.recordTrackingEvent(
      requireActiveTenant(session.activeTenantId),
      shipmentId,
      parseContract(recordCarrierTrackingEventRequestSchema, body),
    );
  }
}
