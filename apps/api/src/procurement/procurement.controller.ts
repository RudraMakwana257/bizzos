import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common';
import {
  createPurchaseOrderRequestSchema,
  createSupplierBillRequestSchema,
  createSupplierRequestSchema,
  recordGoodsReceiptRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { ProcurementService } from './procurement.service.js';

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
    throw new ContractValidationException(errors, 'Invalid procurement payload');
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

@Controller('api/v1/procurement')
export class ProcurementController {
  constructor(
    private readonly procurement: ProcurementService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('suppliers')
  @HttpCode(HttpStatus.CREATED)
  async createSupplier(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.procurement.createSupplier(
      requireActiveTenant(session.activeTenantId),
      parseContract(createSupplierRequestSchema, body),
    );
  }

  @Post('purchase-orders')
  @HttpCode(HttpStatus.CREATED)
  async createPO(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.procurement.createPurchaseOrder(
      requireActiveTenant(session.activeTenantId),
      parseContract(createPurchaseOrderRequestSchema, body),
    );
  }

  @Post('purchase-orders/:poId/approve')
  @HttpCode(HttpStatus.OK)
  async approvePO(@Req() req: FastifyRequest, @Param('poId') poId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    if (!UUID_V7_REGEX.test(poId)) {
      throw new ContractValidationException([
        { field: 'poId', code: 'INVALID_UUID_V7', message: 'poId must be UUIDv7' },
      ]);
    }
    return this.procurement.approvePurchaseOrder(requireActiveTenant(session.activeTenantId), poId);
  }

  @Post('goods-receipts')
  @HttpCode(HttpStatus.CREATED)
  async recordReceipt(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.procurement.recordGoodsReceipt(
      requireActiveTenant(session.activeTenantId),
      parseContract(recordGoodsReceiptRequestSchema, body),
    );
  }

  @Post('bills')
  @HttpCode(HttpStatus.CREATED)
  async createBill(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.procurement.createSupplierBill(
      requireActiveTenant(session.activeTenantId),
      parseContract(createSupplierBillRequestSchema, body),
    );
  }
}
