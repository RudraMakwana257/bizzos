import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from '@nestjs/common';
import {
  createStockReservationRequestSchema,
  recordStockMovementRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { InventoryService } from './inventory.service.js';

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
    throw new ContractValidationException(errors, 'Invalid inventory payload');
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

@Controller('api/v1/inventory')
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('movements')
  @HttpCode(HttpStatus.CREATED)
  async recordMovement(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.inventory.recordMovement(
      requireActiveTenant(session.activeTenantId),
      parseContract(recordStockMovementRequestSchema, body),
    );
  }

  @Post('reservations')
  @HttpCode(HttpStatus.CREATED)
  async createReservation(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.inventory.createReservation(
      requireActiveTenant(session.activeTenantId),
      parseContract(createStockReservationRequestSchema, body),
    );
  }

  @Post('reservations/:id/release')
  @HttpCode(HttpStatus.OK)
  async releaseReservation(@Req() req: FastifyRequest, @Param('id') id: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    if (!UUID_V7_REGEX.test(id)) {
      throw new ContractValidationException([
        { field: 'id', code: 'INVALID_UUID_V7', message: 'id must be UUIDv7' },
      ]);
    }
    return this.inventory.releaseReservation(requireActiveTenant(session.activeTenantId), id);
  }

  @Get('items')
  async getItem(
    @Req() req: FastifyRequest,
    @Query('warehouseUnitId') warehouseUnitId?: string,
    @Query('productId') productId?: string,
    @Query('variantId') variantId?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!warehouseUnitId || !productId || !UUID_V7_REGEX.test(warehouseUnitId) || !UUID_V7_REGEX.test(productId)) {
      throw new ContractValidationException([
        { field: 'query', code: 'INVALID_PARAMS', message: 'Valid warehouseUnitId and productId required' },
      ]);
    }
    return this.inventory.getStockItem(tenantId, warehouseUnitId, productId, variantId ?? null);
  }
}
