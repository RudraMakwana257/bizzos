import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from '@nestjs/common';
import {
  createPriceListRequestSchema,
  createProductRequestSchema,
  createProductVariantRequestSchema,
  createUnitRequestSchema,
  upsertPriceListItemRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { CatalogService } from './catalog.service.js';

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
    throw new ContractValidationException(errors, 'Invalid catalog payload');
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

@Controller('api/v1/catalog')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('units')
  @HttpCode(HttpStatus.CREATED)
  async createUnit(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.catalog.createUnit(
      requireActiveTenant(session.activeTenantId),
      parseContract(createUnitRequestSchema, body),
    );
  }

  @Post('products')
  @HttpCode(HttpStatus.CREATED)
  async createProduct(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.catalog.createProduct(
      requireActiveTenant(session.activeTenantId),
      parseContract(createProductRequestSchema, body),
    );
  }

  @Post('products/:productId/price')
  @HttpCode(HttpStatus.OK)
  async updatePrice(
    @Req() req: FastifyRequest,
    @Param('productId') productId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const rec = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
    const newPrice = typeof rec['price'] === 'string' ? rec['price'] : '';
    const effectiveAt = typeof rec['effectiveAt'] === 'string' ? new Date(rec['effectiveAt']) : undefined;
    if (!UUID_V7_REGEX.test(productId) || !/^\d+(\.\d{1,6})?$/.test(newPrice)) {
      throw new ContractValidationException([
        { field: 'price', code: 'INVALID_INPUT', message: 'Valid productId and decimal price required' },
      ]);
    }
    return this.catalog.updateProductPrice(tenantId, productId, newPrice, effectiveAt);
  }

  @Get('products/:productId/price-snapshot')
  async getPriceSnapshot(
    @Req() req: FastifyRequest,
    @Param('productId') productId: string,
    @Query('asOf') asOf?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!UUID_V7_REGEX.test(productId)) {
      throw new ContractValidationException([
        { field: 'productId', code: 'INVALID_UUID_V7', message: 'productId must be UUIDv7' },
      ]);
    }
    return this.catalog.getPriceSnapshot(tenantId, productId, asOf ? new Date(asOf) : undefined);
  }

  @Post('variants')
  @HttpCode(HttpStatus.CREATED)
  async createVariant(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.catalog.createVariant(
      requireActiveTenant(session.activeTenantId),
      parseContract(createProductVariantRequestSchema, body),
    );
  }

  @Post('price-lists')
  @HttpCode(HttpStatus.CREATED)
  async createPriceList(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.catalog.createPriceList(
      requireActiveTenant(session.activeTenantId),
      parseContract(createPriceListRequestSchema, body),
    );
  }

  @Post('price-lists/items')
  @HttpCode(HttpStatus.OK)
  async upsertPriceListItem(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.catalog.upsertPriceListItem(
      requireActiveTenant(session.activeTenantId),
      parseContract(upsertPriceListItemRequestSchema, body),
    );
  }
}
