import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Query, Req } from '@nestjs/common';
import { createTaxRuleRequestSchema, type ProblemDetailsFieldError } from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { TaxService } from './tax.service.js';

@Controller('api/v1/tax')
export class TaxController {
  constructor(
    private readonly taxService: TaxService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('rules')
  @HttpCode(HttpStatus.CREATED)
  async createRule(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    if (!session.activeTenantId) {
      throw new ContractValidationException([
        { field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Switch to a tenant first' },
      ]);
    }
    const parsed = createTaxRuleRequestSchema.safeParse(body);
    if (!parsed.success) {
      const errors: ProblemDetailsFieldError[] = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        code: issue.code,
        message: issue.message,
      }));
      throw new ContractValidationException(errors, 'Invalid tax rule payload');
    }
    return this.taxService.createTaxRule(session.activeTenantId, parsed.data);
  }

  @Get('resolve')
  async resolve(
    @Req() req: FastifyRequest,
    @Query('code') code?: string,
    @Query('jurisdiction') jurisdiction?: string,
    @Query('asOfDate') asOfDate?: string,
    @Query('taxableAmount') taxableAmount?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    if (!session.activeTenantId || !code || !jurisdiction || !asOfDate) {
      throw new ContractValidationException([
        { field: 'query', code: 'INVALID_PARAMS', message: 'code, jurisdiction, and asOfDate are required' },
      ]);
    }
    return this.taxService.resolveTaxSnapshot({
      tenantId: session.activeTenantId,
      code,
      jurisdiction,
      asOfDate,
      ...(taxableAmount ? { taxableAmount } : {}),
    });
  }
}
