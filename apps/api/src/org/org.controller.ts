import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from '@nestjs/common';
import {
  createLegalEntityRequestSchema,
  createOperationalUnitRequestSchema,
  orgRelationshipTypeSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { OrgService } from './org.service.js';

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
    throw new ContractValidationException(errors, 'Invalid organization payload');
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

@Controller('api/v1/org')
export class OrgController {
  constructor(
    private readonly orgService: OrgService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('legal-entities')
  @HttpCode(HttpStatus.CREATED)
  async createLegalEntity(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createLegalEntityRequestSchema, body);
    return this.orgService.createLegalEntity(tenantId, input);
  }

  @Post('units')
  @HttpCode(HttpStatus.CREATED)
  async createUnit(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createOperationalUnitRequestSchema, body);
    return this.orgService.createOperationalUnit(tenantId, input);
  }

  @Post('edges')
  @HttpCode(HttpStatus.CREATED)
  async addEdge(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    if (typeof body !== 'object' || body === null) {
      throw new ContractValidationException([{ field: 'body', code: 'INVALID_TYPE', message: 'Expected object' }]);
    }
    const record = body as Record<string, unknown>;
    const parentUnitId = typeof record['parentUnitId'] === 'string' ? record['parentUnitId'] : '';
    const childUnitId = typeof record['childUnitId'] === 'string' ? record['childUnitId'] : '';
    const relParsed = orgRelationshipTypeSchema.safeParse(record['relationshipType'] ?? 'operational');
    if (!UUID_V7_REGEX.test(parentUnitId) || !UUID_V7_REGEX.test(childUnitId) || !relParsed.success) {
      throw new ContractValidationException(
        [{ field: 'body', code: 'INVALID_EDGE', message: 'Invalid parentUnitId, childUnitId, or relationshipType' }],
        'Invalid org edge',
      );
    }
    return this.orgService.addOrgEdge(tenantId, parentUnitId, childUnitId, relParsed.data);
  }

  @Get('units/:unitId/descendants')
  async getDescendants(
    @Req() req: FastifyRequest,
    @Param('unitId') unitId: string,
    @Query('relationshipType') relationshipType?: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: false });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const relParsed = orgRelationshipTypeSchema.safeParse(relationshipType ?? 'operational');
    if (!UUID_V7_REGEX.test(unitId) || !relParsed.success) {
      throw new ContractValidationException(
        [{ field: 'unitId', code: 'INVALID_PARAMS', message: 'Invalid unitId or relationshipType' }],
      );
    }
    return {
      descendants: this.orgService.getDescendants(tenantId, unitId, relParsed.data),
    };
  }
}
