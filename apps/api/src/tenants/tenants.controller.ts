import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import {
  createTenantRequestSchema,
  tenantProvisioningResponseSchema,
  type ProblemDetailsFieldError,
  type TenantProvisioningResponse,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { getRequestContext } from '../common/request-context.js';
import { parseCookies, SESSION_COOKIE_NAME } from '../sessions/cookie.js';
import { SESSION_STORE, type SessionStore, toSessionSummary } from '../sessions/session.store.js';
import { TENANT_REPOSITORY, type TenantRepository } from './tenant.repository.js';

@Controller('api/v1/tenants')
export class TenantsController {
  constructor(
    @Inject(TENANT_REPOSITORY)
    private readonly tenantRepository: TenantRepository,
    @Inject(SESSION_STORE)
    private readonly sessions: SessionStore,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async createTenant(
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ): Promise<TenantProvisioningResponse> {
    const parsed = createTenantRequestSchema.safeParse(body);
    if (!parsed.success) {
      const fieldErrors: ProblemDetailsFieldError[] = parsed.error.issues.map((issue) => {
        const extraKeys =
          'keys' in issue && Array.isArray(issue.keys) ? issue.keys.map(String).join(', ') : '';
        const field = issue.path.length > 0 ? issue.path.join('.') : extraKeys || 'body';
        return {
          field,
          code: issue.code,
          message: issue.message,
        };
      });
      throw new ContractValidationException(fieldErrors, 'Invalid tenant provisioning request');
    }

    const { correlationId } = getRequestContext(request);
    const rawToken = parseCookies(request.headers.cookie)[SESSION_COOKIE_NAME];
    const activeSession = rawToken ? await this.sessions.findActiveByRawToken(rawToken) : null;
    const created = await this.tenantRepository.createPendingTenant(
      parsed.data,
      correlationId,
      activeSession?.userId,
    );
    return tenantProvisioningResponseSchema.parse(created);
  }

  @Get('mine')
  async listMyTenants(@Req() request: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(request, this.sessions, {
      requireCsrf: false,
    });
    const tenants = await this.tenantRepository.listUserTenants(session.userId);
    return { tenants };
  }

  @Post(':tenantId/switch')
  @HttpCode(HttpStatus.OK)
  async switchTenant(@Param('tenantId') tenantId: string, @Req() request: FastifyRequest) {
    if (!UUID_V7_REGEX.test(tenantId)) {
      throw new ContractValidationException(
        [{ field: 'tenantId', code: 'INVALID_UUID_V7', message: 'tenantId must be UUIDv7' }],
        'Invalid tenant ID',
      );
    }
    const { session } = await requireAuthenticatedSession(request, this.sessions, {
      requireCsrf: true,
    });
    await this.tenantRepository.assertMember(tenantId, session.userId);
    const updated = await this.sessions.setActiveTenant(session.sessionId, tenantId);
    if (!updated) {
      throw new ContractValidationException(
        [{ field: 'session', code: 'SESSION_INACTIVE', message: 'Session is no longer active' }],
        'Session inactive',
      );
    }
    return toSessionSummary(updated);
  }
}
