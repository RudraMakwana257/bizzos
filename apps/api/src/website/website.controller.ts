import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  createWebsiteRequestSchema,
  publishWebsiteRequestSchema,
  rollbackWebsiteRequestSchema,
  saveWebsitePageRequestSchema,
  verifyWebsiteDomainRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { WebsiteService } from './website.service.js';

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
    throw new ContractValidationException(errors, 'Invalid website engine payload');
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

@Controller('api/v1/websites')
export class WebsiteController {
  constructor(
    private readonly websites: WebsiteService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createWebsite(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.websites.createWebsite(
      requireActiveTenant(session.activeTenantId),
      parseContract(createWebsiteRequestSchema, body),
    );
  }

  @Post('domains/challenge')
  @HttpCode(HttpStatus.CREATED)
  async requestDomain(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.websites.requestDomainVerification(
      requireActiveTenant(session.activeTenantId),
      parseContract(verifyWebsiteDomainRequestSchema, body),
    );
  }

  @Post('domains/:domainId/verify')
  @HttpCode(HttpStatus.OK)
  async verifyDomain(
    @Req() req: FastifyRequest,
    @Param('domainId') domainId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const txtRecord =
      typeof body === 'object' && body !== null && typeof (body as Record<string, unknown>)['txtRecord'] === 'string'
        ? ((body as Record<string, unknown>)['txtRecord'] as string)
        : '';
    if (!UUID_V7_REGEX.test(domainId) || txtRecord.trim().length === 0) {
      throw new ContractValidationException([
        { field: 'txtRecord', code: 'INVALID_INPUT', message: 'Valid domainId and txtRecord required' },
      ]);
    }
    return this.websites.confirmDomainDnsChallenge(tenantId, domainId, txtRecord);
  }

  @Post('domains/:domainId/release')
  @HttpCode(HttpStatus.OK)
  async releaseDomain(@Req() req: FastifyRequest, @Param('domainId') domainId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    if (!UUID_V7_REGEX.test(domainId)) {
      throw new ContractValidationException([
        { field: 'domainId', code: 'INVALID_UUID_V7', message: 'domainId must be UUIDv7' },
      ]);
    }
    return this.websites.releaseDomain(requireActiveTenant(session.activeTenantId), domainId);
  }

  @Post('pages/draft')
  @HttpCode(HttpStatus.OK)
  async savePageDraft(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.websites.savePageDraft(
      requireActiveTenant(session.activeTenantId),
      parseContract(saveWebsitePageRequestSchema, body),
    );
  }

  @Post('publish')
  @HttpCode(HttpStatus.OK)
  async publish(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const input = parseContract(publishWebsiteRequestSchema, body);
    return this.websites.publishWebsite(requireActiveTenant(session.activeTenantId), input.websiteId);
  }

  @Post('rollback')
  @HttpCode(HttpStatus.OK)
  async rollback(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const input = parseContract(rollbackWebsiteRequestSchema, body);
    return this.websites.rollbackWebsite(
      requireActiveTenant(session.activeTenantId),
      input.websiteId,
      input.publicationId,
    );
  }

  @Get('public/resolve')
  resolvePublic(
    @Query('hostname') hostname: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    if (!hostname || hostname.trim().length === 0) {
      throw new ContractValidationException([
        { field: 'hostname', code: 'REQUIRED', message: 'hostname query parameter is required' },
      ]);
    }
    const resolved = this.websites.resolvePublicByHostname(hostname);
    void reply.header('x-bizzos-cache-epoch', String(resolved.cacheEpoch));
    return resolved;
  }
}
