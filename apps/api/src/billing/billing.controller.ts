import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common';
import {
  billingWebhookEventSchema,
  productKindSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { getRequestContext } from '../common/request-context.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { BillingService } from './billing.service.js';

function requireActiveTenant(tenantId: string | null): string {
  if (!tenantId) {
    throw new ContractValidationException(
      [{ field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Switch to a tenant first' }],
      'Active tenant is required',
    );
  }
  return tenantId;
}

@Controller('api/v1/billing')
export class BillingController {
  constructor(
    private readonly billingService: BillingService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('trials/activate')
  @HttpCode(HttpStatus.OK)
  async activateTrial(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (typeof body !== 'object' || body === null) {
      throw new ContractValidationException([{ field: 'body', code: 'INVALID_TYPE', message: 'Expected object' }]);
    }
    const record = body as Record<string, unknown>;
    const productParsed = productKindSchema.safeParse(record['productKind']);
    const billingTimezone =
      typeof record['billingTimezone'] === 'string' && record['billingTimezone'].trim().length > 0
        ? record['billingTimezone'].trim()
        : 'UTC';

    if (!productParsed.success) {
      throw new ContractValidationException(
        [{ field: 'productKind', code: 'INVALID_ENUM', message: 'productKind must be platform or website' }],
      );
    }

    const activatedAt =
      typeof record['activatedAt'] === 'string' ? new Date(record['activatedAt']) : undefined;
    return this.billingService.activateTrial({
      tenantId,
      productKind: productParsed.data,
      billingTimezone,
      ...(activatedAt ? { activatedAt } : {}),
    });
  }

  @Get('entitlements')
  async getEntitlements(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    const tenantId = requireActiveTenant(session.activeTenantId);
    return this.billingService.evaluateAccess(tenantId);
  }

  @Post('webhooks/:provider')
  @HttpCode(HttpStatus.OK)
  handleWebhook(
    @Param('provider') provider: string,
    @Req() req: FastifyRequest,
    @Body() body: unknown,
  ) {
    const { correlationId } = getRequestContext(req);
    const parsed = billingWebhookEventSchema.safeParse(body);
    if (!parsed.success) {
      const errors: ProblemDetailsFieldError[] = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        code: issue.code,
        message: issue.message,
      }));
      throw new ContractValidationException(errors, 'Invalid billing webhook payload');
    }

    const sigHeader = req.headers['x-billing-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    return this.billingService.handleWebhook({
      provider,
      rawBody: JSON.stringify(body),
      signature,
      event: parsed.data,
      correlationId,
    });
  }

  @Post('reconcile')
  @HttpCode(HttpStatus.OK)
  async reconcile(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const productParsed = productKindSchema.safeParse(
      typeof body === 'object' && body !== null ? (body as Record<string, unknown>)['productKind'] : undefined,
    );
    if (!productParsed.success) {
      throw new ContractValidationException([
        { field: 'productKind', code: 'INVALID_ENUM', message: 'productKind must be platform or website' },
      ]);
    }
    const reconciled = await this.billingService.reconcileFromProvider(tenantId, productParsed.data);
    return { reconciled };
  }
}
