import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common';
import {
  createPaymentIntentRequestSchema,
  paymentWebhookReceiptSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { getRequestContext } from '../common/request-context.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { PaymentsService } from './payments.service.js';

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
    throw new ContractValidationException(errors, 'Invalid payment payload');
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

@Controller('api/v1/payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('intents')
  @HttpCode(HttpStatus.CREATED)
  async createIntent(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.payments.createIntent(
      requireActiveTenant(session.activeTenantId),
      parseContract(createPaymentIntentRequestSchema, body),
    );
  }

  @Post('webhooks/:provider')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Param('provider') provider: string,
    @Req() req: FastifyRequest,
    @Body() body: unknown,
  ) {
    const { correlationId } = getRequestContext(req);
    const receipt = parseContract(paymentWebhookReceiptSchema, body);
    const sigHeader = req.headers['x-payment-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

    return this.payments.handleWebhook({
      provider,
      rawBody: JSON.stringify(body),
      signature,
      receipt,
      correlationId,
    });
  }

  @Post('intents/:intentId/reconcile')
  @HttpCode(HttpStatus.OK)
  async reconcile(@Req() req: FastifyRequest, @Param('intentId') intentId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!UUID_V7_REGEX.test(intentId)) {
      throw new ContractValidationException([
        { field: 'intentId', code: 'INVALID_UUID_V7', message: 'intentId must be UUIDv7' },
      ]);
    }
    return this.payments.reconcileIntent(tenantId, intentId);
  }
}
