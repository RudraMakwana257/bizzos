import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { productKindSchema, type ProblemDetailsFieldError } from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession, requireStepUpSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { getRequestContext } from '../common/request-context.js';
import { SESSION_STORE, type ServerSession, type SessionStore } from '../sessions/session.store.js';
import { AdminService, type JitSupportScope } from './admin.service.js';

function assertAdminOperator(req: FastifyRequest, session: ServerSession): void {
  const { correlationId } = getRequestContext(req);
  if (session.audience !== 'admin') {
    throw new HttpException(
      {
        code: 'ADMIN_AUDIENCE_REQUIRED',
        message: 'Platform admin routes require an admin-audience session',
        correlationId,
      },
      HttpStatus.FORBIDDEN,
    );
  }
  if (!session.mfaVerified) {
    throw new HttpException(
      {
        code: 'MFA_REQUIRED',
        message: 'MFA verification is mandatory for platform operators',
        correlationId,
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

function asObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null) {
    throw new ContractValidationException([
      { field: 'body', code: 'INVALID_TYPE', message: 'Expected JSON object' },
    ]);
  }
  return body as Record<string, unknown>;
}

@Controller('api/v1/admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('support-grants')
  @HttpCode(HttpStatus.CREATED)
  async createSupportGrant(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    assertAdminOperator(req, session);
    requireStepUpSession(req, session, 'support_elevation');

    const rec = asObject(body);
    const tenantId = typeof rec['tenantId'] === 'string' ? rec['tenantId'] : '';
    const caseId = typeof rec['caseId'] === 'string' ? rec['caseId'].trim() : '';
    const reason = typeof rec['reason'] === 'string' ? rec['reason'].trim() : '';
    const ttlMinutes = rec['ttlMinutes'];
    const scope = rec['allowedScope'];

    const errors: ProblemDetailsFieldError[] = [];
    if (!UUID_V7_REGEX.test(tenantId)) {
      errors.push({ field: 'tenantId', code: 'INVALID_UUID_V7', message: 'tenantId must be UUIDv7' });
    }
    if (caseId.length < 3 || caseId.length > 64) {
      errors.push({ field: 'caseId', code: 'INVALID_CASE_ID', message: 'caseId (3-64 chars) is required' });
    }
    if (reason.length < 5 || reason.length > 240) {
      errors.push({ field: 'reason', code: 'INVALID_REASON', message: 'reason (5-240 chars) is required' });
    }
    if (
      typeof ttlMinutes !== 'number' ||
      !Number.isInteger(ttlMinutes) ||
      ttlMinutes < 1 ||
      ttlMinutes > 240
    ) {
      errors.push({
        field: 'ttlMinutes',
        code: 'INVALID_TTL',
        message: 'ttlMinutes must be an integer between 1 and 240',
      });
    }
    if (scope !== 'read_diagnostics' && scope !== 'read_billing') {
      errors.push({
        field: 'allowedScope',
        code: 'INVALID_SCOPE',
        message: 'allowedScope must be read_diagnostics or read_billing',
      });
    }
    if (errors.length > 0) {
      throw new ContractValidationException(errors, 'Invalid JIT support grant request');
    }

    const grant = this.adminService.grantJitSupportAccess({
      operatorId: session.userId,
      tenantId,
      caseId,
      reason,
      ttlMinutes: ttlMinutes as number,
      allowedScope: scope as JitSupportScope,
    });
    return {
      ...grant,
      grantedAt: grant.grantedAt.toISOString(),
      expiresAt: grant.expiresAt.toISOString(),
      revokedAt: null,
    };
  }

  @Get('tenants/:tenantId/diagnostics')
  async readDiagnostics(
    @Req() req: FastifyRequest,
    @Param('tenantId') tenantId: string,
    @Query('grantId') grantId?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    assertAdminOperator(req, session);

    if (!UUID_V7_REGEX.test(tenantId) || !grantId || !UUID_V7_REGEX.test(grantId)) {
      throw new ContractValidationException([
        { field: 'grantId', code: 'JIT_GRANT_REQUIRED', message: 'Valid tenantId and grantId are required' },
      ]);
    }
    return this.adminService.readCaseScopedDiagnostics({
      operatorId: session.userId,
      grantId,
      tenantId,
    });
  }

  @Post('support-grants/:grantId/revoke')
  @HttpCode(HttpStatus.OK)
  async revokeGrant(@Req() req: FastifyRequest, @Param('grantId') grantId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    assertAdminOperator(req, session);
    if (!UUID_V7_REGEX.test(grantId)) {
      throw new ContractValidationException([
        { field: 'grantId', code: 'INVALID_UUID_V7', message: 'grantId must be UUIDv7' },
      ]);
    }
    const revoked = this.adminService.revokeJitSupportAccess(session.userId, grantId);
    return {
      grantId: revoked.grantId,
      revokedAt: revoked.revokedAt?.toISOString() ?? null,
    };
  }

  @Post('tenants/:tenantId/suspend')
  @HttpCode(HttpStatus.OK)
  async suspendTenant(
    @Req() req: FastifyRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    assertAdminOperator(req, session);
    requireStepUpSession(req, session, 'support_elevation');

    const rec = asObject(body);
    const reason = typeof rec['reason'] === 'string' ? rec['reason'].trim() : '';
    if (!UUID_V7_REGEX.test(tenantId) || reason.length < 5) {
      throw new ContractValidationException([
        { field: 'reason', code: 'INVALID_REQUEST', message: 'Valid tenantId and reason (>=5 chars) required' },
      ]);
    }
    return this.adminService.setTenantLifecycle({
      operatorId: session.userId,
      tenantId,
      status: 'suspended',
      reason,
    });
  }

  @Post('tenants/:tenantId/reactivate')
  @HttpCode(HttpStatus.OK)
  async reactivateTenant(
    @Req() req: FastifyRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    assertAdminOperator(req, session);
    requireStepUpSession(req, session, 'support_elevation');

    const rec = asObject(body);
    const reason = typeof rec['reason'] === 'string' ? rec['reason'].trim() : '';
    if (!UUID_V7_REGEX.test(tenantId) || reason.length < 5) {
      throw new ContractValidationException([
        { field: 'reason', code: 'INVALID_REQUEST', message: 'Valid tenantId and reason (>=5 chars) required' },
      ]);
    }
    return this.adminService.setTenantLifecycle({
      operatorId: session.userId,
      tenantId,
      status: 'active',
      reason,
    });
  }

  @Post('tenants/:tenantId/trial-extensions')
  @HttpCode(HttpStatus.OK)
  async extendTrial(
    @Req() req: FastifyRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    assertAdminOperator(req, session);
    requireStepUpSession(req, session, 'support_elevation');

    const rec = asObject(body);
    const productParsed = productKindSchema.safeParse(rec['productKind']);
    const extendDays = rec['extendDays'];
    const reason = typeof rec['reason'] === 'string' ? rec['reason'].trim() : '';

    const errors: ProblemDetailsFieldError[] = [];
    if (!UUID_V7_REGEX.test(tenantId)) {
      errors.push({ field: 'tenantId', code: 'INVALID_UUID_V7', message: 'tenantId must be UUIDv7' });
    }
    if (!productParsed.success) {
      errors.push({ field: 'productKind', code: 'INVALID_ENUM', message: 'productKind must be platform or website' });
    }
    if (typeof extendDays !== 'number' || !Number.isInteger(extendDays) || extendDays < 1 || extendDays > 90) {
      errors.push({ field: 'extendDays', code: 'INVALID_DAYS', message: 'extendDays must be integer 1..90' });
    }
    if (reason.length < 5 || reason.length > 240) {
      errors.push({ field: 'reason', code: 'INVALID_REASON', message: 'reason (5-240 chars) is required' });
    }
    if (errors.length > 0 || !productParsed.success) {
      throw new ContractValidationException(errors, 'Invalid trial extension request');
    }

    return this.adminService.extendTrial({
      operatorId: session.userId,
      tenantId,
      productKind: productParsed.data,
      extendDays: extendDays as number,
      reason,
    });
  }

  @Get('audit-events')
  async listAuditEvents(@Req() req: FastifyRequest, @Query('tenantId') tenantId?: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    assertAdminOperator(req, session);
    if (tenantId !== undefined && !UUID_V7_REGEX.test(tenantId)) {
      throw new ContractValidationException([
        { field: 'tenantId', code: 'INVALID_UUID_V7', message: 'tenantId must be UUIDv7' },
      ]);
    }
    return {
      events: this.adminService.listAuditEvents(tenantId),
      chainValid: this.adminService.verifyAuditChain(),
    };
  }
}
