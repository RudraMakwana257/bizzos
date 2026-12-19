import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common';
import {
  addToCartRequestSchema,
  createEcommerceCheckoutRequestSchema,
  customerPortalAuthRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { EcommerceService } from './ecommerce.service.js';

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
    throw new ContractValidationException(errors, 'Invalid e-commerce payload');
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

@Controller('api/v1/ecommerce')
export class EcommerceController {
  constructor(
    private readonly ecommerce: EcommerceService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('cart/items')
  @HttpCode(HttpStatus.OK)
  async addToCart(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.ecommerce.addToCart(
      requireActiveTenant(session.activeTenantId),
      parseContract(addToCartRequestSchema, body),
    );
  }

  @Post('checkout')
  @HttpCode(HttpStatus.CREATED)
  async checkout(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.ecommerce.checkout(
      requireActiveTenant(session.activeTenantId),
      parseContract(createEcommerceCheckoutRequestSchema, body),
    );
  }

  @Post('portal/token')
  @HttpCode(HttpStatus.OK)
  async issuePortalToken(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.ecommerce.issuePortalToken(
      requireActiveTenant(session.activeTenantId),
      parseContract(customerPortalAuthRequestSchema, body),
    );
  }

  @Get('portal/orders/:orderId')
  getPortalOrder(@Req() req: FastifyRequest, @Param('orderId') orderId: string) {
    if (!UUID_V7_REGEX.test(orderId)) {
      throw new ContractValidationException([
        { field: 'orderId', code: 'INVALID_UUID_V7', message: 'orderId must be UUIDv7' },
      ]);
    }
    const header = req.headers['x-portal-token'];
    const portalToken = Array.isArray(header) ? header[0] : header;
    if (!portalToken) {
      throw new ContractValidationException([
        { field: 'x-portal-token', code: 'REQUIRED', message: 'x-portal-token header required' },
      ]);
    }
    return this.ecommerce.getPortalOrder(portalToken, orderId);
  }
}
