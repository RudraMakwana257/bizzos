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
} from '@nestjs/common';
import {
  consentChannelSchema,
  createMarketingCampaignRequestSchema,
  recordConsentRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { MarketingService } from './marketing.service.js';

function parseDispatchBody(body: unknown): { recipientPartyIds: string[] } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ContractValidationException(
      [{ field: 'body', code: 'invalid_type', message: 'Expected object body' }],
      'Invalid marketing payload',
    );
  }
  const raw = (body as { recipientPartyIds?: unknown }).recipientPartyIds;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10_000) {
    throw new ContractValidationException(
      [
        {
          field: 'recipientPartyIds',
          code: 'invalid_type',
          message: 'recipientPartyIds must be a non-empty array of UUIDv7s',
        },
      ],
      'Invalid marketing payload',
    );
  }
  const recipientPartyIds: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !UUID_V7_REGEX.test(item)) {
      throw new ContractValidationException(
        [
          {
            field: 'recipientPartyIds',
            code: 'invalid_string',
            message: 'Each recipientPartyId must be a valid UUIDv7',
          },
        ],
        'Invalid marketing payload',
      );
    }
    recipientPartyIds.push(item);
  }
  return { recipientPartyIds };
}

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
    throw new ContractValidationException(errors, 'Invalid marketing payload');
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

@Controller('api/v1/marketing')
export class MarketingController {
  constructor(
    private readonly marketing: MarketingService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('consents')
  @HttpCode(HttpStatus.OK)
  async recordConsent(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.marketing.recordConsent(
      requireActiveTenant(session.activeTenantId),
      parseContract(recordConsentRequestSchema, body),
    );
  }

  @Get('consents/:partyId')
  async getConsent(
    @Req() req: FastifyRequest,
    @Param('partyId') partyId: string,
    @Query('channel') channel: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const parsedChannel = parseContract(consentChannelSchema, channel);
    return this.marketing.getConsent(
      requireActiveTenant(session.activeTenantId),
      partyId,
      parsedChannel,
    );
  }

  @Post('campaigns')
  @HttpCode(HttpStatus.CREATED)
  async createCampaign(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.marketing.createCampaign(
      requireActiveTenant(session.activeTenantId),
      parseContract(createMarketingCampaignRequestSchema, body),
    );
  }

  @Post('campaigns/:campaignId/approve')
  @HttpCode(HttpStatus.OK)
  async approveCampaign(@Req() req: FastifyRequest, @Param('campaignId') campaignId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.marketing.approveCampaign(
      requireActiveTenant(session.activeTenantId),
      campaignId,
      session.userId,
    );
  }

  @Post('campaigns/:campaignId/dispatch')
  @HttpCode(HttpStatus.OK)
  async dispatchCampaign(
    @Req() req: FastifyRequest,
    @Param('campaignId') campaignId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const parsed = parseDispatchBody(body);
    return this.marketing.dispatchCampaign(
      requireActiveTenant(session.activeTenantId),
      campaignId,
      parsed.recipientPartyIds,
    );
  }
}
