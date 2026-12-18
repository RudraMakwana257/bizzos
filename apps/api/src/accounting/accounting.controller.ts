import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  createAccountRequestSchema,
  createFiscalPeriodRequestSchema,
  createJournalEntryRequestSchema,
  journalLineInputSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { AccountingService } from './accounting.service.js';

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
    throw new ContractValidationException(errors, 'Invalid accounting payload');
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

@Controller('api/v1/accounting')
export class AccountingController {
  constructor(
    private readonly accounting: AccountingService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('accounts')
  @HttpCode(HttpStatus.CREATED)
  async createAccount(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.accounting.createAccount(
      requireActiveTenant(session.activeTenantId),
      parseContract(createAccountRequestSchema, body),
    );
  }

  @Post('periods')
  @HttpCode(HttpStatus.CREATED)
  async createPeriod(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.accounting.createFiscalPeriod(
      requireActiveTenant(session.activeTenantId),
      parseContract(createFiscalPeriodRequestSchema, body),
    );
  }

  @Post('periods/:periodId/close')
  @HttpCode(HttpStatus.OK)
  async closePeriod(
    @Req() req: FastifyRequest,
    @Param('periodId') periodId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!UUID_V7_REGEX.test(periodId)) {
      throw new ContractValidationException([
        { field: 'periodId', code: 'INVALID_UUID_V7', message: 'periodId must be UUIDv7' },
      ]);
    }
    const lock = typeof body === 'object' && body !== null && (body as Record<string, unknown>)['lock'] === true;
    return this.accounting.closeFiscalPeriod(tenantId, periodId, lock ? 'locked' : 'closed');
  }

  @Post('journals')
  @HttpCode(HttpStatus.CREATED)
  async createJournal(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.accounting.createDraftJournalEntry(
      requireActiveTenant(session.activeTenantId),
      parseContract(createJournalEntryRequestSchema, body),
    );
  }

  @Patch('journals/:entryId')
  async updateDraft(
    @Req() req: FastifyRequest,
    @Param('entryId') entryId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!UUID_V7_REGEX.test(entryId) || typeof body !== 'object' || body === null) {
      throw new ContractValidationException([
        { field: 'entryId', code: 'INVALID_REQUEST', message: 'Valid entryId and body required' },
      ]);
    }
    const rec = body as Record<string, unknown>;
    const memo = typeof rec['memo'] === 'string' ? rec['memo'] : undefined;
    const rawLines = Array.isArray(rec['lines'])
      ? rec['lines'].map((l) => parseContract(journalLineInputSchema, l))
      : undefined;

    return this.accounting.updateDraftJournalEntry(tenantId, entryId, {
      ...(memo !== undefined ? { memo } : {}),
      ...(rawLines !== undefined ? { lines: rawLines } : {}),
    });
  }

  @Post('journals/:entryId/post')
  @HttpCode(HttpStatus.OK)
  async postJournal(@Req() req: FastifyRequest, @Param('entryId') entryId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!UUID_V7_REGEX.test(entryId)) {
      throw new ContractValidationException([
        { field: 'entryId', code: 'INVALID_UUID_V7', message: 'entryId must be UUIDv7' },
      ]);
    }
    return this.accounting.postJournalEntry(tenantId, entryId);
  }

  @Post('journals/:entryId/reverse')
  @HttpCode(HttpStatus.OK)
  async reverseJournal(
    @Req() req: FastifyRequest,
    @Param('entryId') entryId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const rec = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
    const reason = typeof rec['reason'] === 'string' ? rec['reason'].trim() : '';
    const targetPeriodId =
      typeof rec['targetFiscalPeriodId'] === 'string' ? rec['targetFiscalPeriodId'] : undefined;

    if (!UUID_V7_REGEX.test(entryId) || reason.length < 3) {
      throw new ContractValidationException([
        { field: 'reason', code: 'INVALID_REQUEST', message: 'Valid entryId and reason (>=3 chars) required' },
      ]);
    }
    return this.accounting.reverseJournalEntry(tenantId, entryId, reason, targetPeriodId);
  }

  @Get('trial-balance')
  async getTrialBalance(
    @Req() req: FastifyRequest,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (!legalEntityId || !UUID_V7_REGEX.test(legalEntityId)) {
      throw new ContractValidationException([
        { field: 'legalEntityId', code: 'INVALID_UUID_V7', message: 'legalEntityId must be UUIDv7' },
      ]);
    }
    return this.accounting.getTrialBalance(tenantId, legalEntityId);
  }
}
