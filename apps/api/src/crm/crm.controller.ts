import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import {
  createCrmLeadRequestSchema,
  createCrmPartyRequestSchema,
  createCrmTicketRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { CrmService } from './crm.service.js';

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
    throw new ContractValidationException(errors, 'Invalid CRM payload');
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

@Controller('api/v1/crm')
export class CrmController {
  constructor(
    private readonly crm: CrmService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('parties')
  @HttpCode(HttpStatus.CREATED)
  async createParty(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.crm.createParty(
      requireActiveTenant(session.activeTenantId),
      parseContract(createCrmPartyRequestSchema, body),
    );
  }

  @Get('parties')
  async listParties(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    return { parties: this.crm.listParties(requireActiveTenant(session.activeTenantId)) };
  }

  @Post('leads')
  @HttpCode(HttpStatus.CREATED)
  async createLead(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.crm.createLead(
      requireActiveTenant(session.activeTenantId),
      parseContract(createCrmLeadRequestSchema, body),
    );
  }

  @Post('tickets')
  @HttpCode(HttpStatus.CREATED)
  async createTicket(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    return this.crm.createTicket(
      requireActiveTenant(session.activeTenantId),
      parseContract(createCrmTicketRequestSchema, body),
    );
  }
}
