import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import {
  createExternalMembershipRequestSchema,
  createPortalConfigRequestSchema,
  createPortalInvitationRequestSchema,
  createPortalResourceGrantRequestSchema,
  portalResourceGrantScopeSchema,
  revokeExternalMembershipRequestSchema,
  revokePortalResourceGrantRequestSchema,
  type PortalResourceGrantScope,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { PortalsService } from './portals.service.js';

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
    throw new ContractValidationException(errors, 'Invalid portals payload');
  }
  return parsed.data;
}

function requireWorkspaceTenant(audience: string, tenantId: string | null): string {
  if (audience !== 'workspace') {
    throw new ForbiddenException({
      code: 'AUDIENCE_FORBIDDEN',
      message: 'Workspace audience is required for portal administration endpoints',
    });
  }
  if (!tenantId) {
    throw new ContractValidationException(
      [{ field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Switch to a tenant first' }],
      'Active tenant is required',
    );
  }
  return tenantId;
}

function requireActiveTenant(tenantId: string | null): string {
  if (!tenantId) {
    throw new ContractValidationException(
      [{ field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Active tenant is required' }],
      'Active tenant is required',
    );
  }
  return tenantId;
}

function parseCheckAccessBody(body: unknown): {
  resourceType: string;
  resourceId: string;
  scope: PortalResourceGrantScope;
} {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ContractValidationException(
      [{ field: 'body', code: 'invalid_type', message: 'Expected object body' }],
      'Invalid access check payload',
    );
  }
  const obj = body as { resourceType?: unknown; resourceId?: unknown; scope?: unknown };
  if (typeof obj.resourceType !== 'string' || obj.resourceType.trim().length === 0) {
    throw new ContractValidationException(
      [{ field: 'resourceType', code: 'invalid_string', message: 'resourceType is required' }],
      'Invalid access check payload',
    );
  }
  if (typeof obj.resourceId !== 'string' || !UUID_V7_REGEX.test(obj.resourceId)) {
    throw new ContractValidationException(
      [{ field: 'resourceId', code: 'invalid_string', message: 'resourceId must be a UUIDv7' }],
      'Invalid access check payload',
    );
  }
  const scopeParsed = portalResourceGrantScopeSchema.safeParse(obj.scope ?? 'read');
  if (!scopeParsed.success) {
    throw new ContractValidationException(
      [{ field: 'scope', code: 'invalid_enum_value', message: 'Invalid grant scope' }],
      'Invalid access check payload',
    );
  }
  return {
    resourceType: obj.resourceType.trim(),
    resourceId: obj.resourceId,
    scope: scopeParsed.data,
  };
}

@Controller('api/v1/portals')
export class PortalsController {
  constructor(
    private readonly portals: PortalsService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('configs')
  @HttpCode(HttpStatus.CREATED)
  async createPortalConfig(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createPortalConfigRequestSchema, body);
    return this.portals.createPortalConfig(tenantId, input);
  }

  @Get('configs')
  async listPortalConfigs(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.portals.listPortalConfigs(tenantId) };
  }

  @Post('invitations')
  @HttpCode(HttpStatus.CREATED)
  async createInvitation(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createPortalInvitationRequestSchema, body);
    return this.portals.createInvitation(tenantId, session.userId, input);
  }

  @Post('memberships')
  @HttpCode(HttpStatus.CREATED)
  async createExternalMembership(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createExternalMembershipRequestSchema, body);
    return this.portals.createExternalMembership(tenantId, input);
  }

  @Get('memberships')
  async listExternalMemberships(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.portals.listExternalMemberships(tenantId) };
  }

  @Post('memberships/:membershipId/revoke')
  @HttpCode(HttpStatus.OK)
  async revokeExternalMembership(
    @Req() req: FastifyRequest,
    @Param('membershipId') membershipId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(revokeExternalMembershipRequestSchema, body);
    return this.portals.revokeExternalMembership(tenantId, membershipId, input);
  }

  @Post('grants')
  @HttpCode(HttpStatus.CREATED)
  async grantResourceAccess(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createPortalResourceGrantRequestSchema, body);
    return this.portals.grantResourceAccess(tenantId, session.userId, input);
  }

  @Post('grants/:grantId/revoke')
  @HttpCode(HttpStatus.OK)
  async revokeResourceGrant(
    @Req() req: FastifyRequest,
    @Param('grantId') grantId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(revokePortalResourceGrantRequestSchema, body);
    return this.portals.revokeResourceGrant(tenantId, grantId, input);
  }

  @Get('external/:portalConfigId/resources')
  async listExternalAuthorizedResources(
    @Req() req: FastifyRequest,
    @Param('portalConfigId') portalConfigId: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireActiveTenant(session.activeTenantId);
    return {
      items: this.portals.listAuthorizedResources(tenantId, session.userId, portalConfigId),
    };
  }

  @Post('external/:portalConfigId/check')
  @HttpCode(HttpStatus.OK)
  async checkExternalResourceAccess(
    @Req() req: FastifyRequest,
    @Param('portalConfigId') portalConfigId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const { resourceType, resourceId, scope } = parseCheckAccessBody(body);
    return this.portals.checkResourceAccess(
      tenantId,
      session.userId,
      portalConfigId,
      resourceType,
      resourceId,
      scope,
    );
  }
}
