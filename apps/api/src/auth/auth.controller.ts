import {
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  oidcPkceCallbackRequestSchema,
  oidcPkceStartRequestSchema,
  stepUpChallengeRequestSchema,
  stepUpVerifyRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { requireAuthenticatedSession, requireStepUpSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { getRequestContext } from '../common/request-context.js';
import { buildSessionCookieHeader, CSRF_HEADER_NAME } from '../sessions/cookie.js';
import { SESSION_STORE, type SessionStore, toSessionSummary } from '../sessions/session.store.js';
import { AuthService } from './auth.service.js';

interface SafeParseIssue {
  path: readonly (string | number)[];
  code: string;
  message: string;
  keys?: readonly unknown[];
}

interface SafeParseSchema<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | { success: false; error: { issues: readonly SafeParseIssue[] } };
}

function parseContract<T>(schema: SafeParseSchema<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: ProblemDetailsFieldError[] = parsed.error.issues.map((issue) => {
      const extraKeys = Array.isArray(issue.keys) ? issue.keys.map(String).join(', ') : '';
      return {
        field: issue.path.length > 0 ? issue.path.join('.') : extraKeys || 'body',
        code: issue.code,
        message: issue.message,
      };
    });
    throw new ContractValidationException(fieldErrors, 'Invalid request payload');
  }
  return parsed.data;
}

function parseRevokeBody(body: unknown): { tenantId: string; userId: string } {
  if (typeof body !== 'object' || body === null) {
    throw new ContractValidationException([{ field: 'body', code: 'INVALID_TYPE', message: 'Expected object' }]);
  }
  const record = body as Record<string, unknown>;
  const tenantId = typeof record['tenantId'] === 'string' ? record['tenantId'] : '';
  const userId = typeof record['userId'] === 'string' ? record['userId'] : '';
  const errors: ProblemDetailsFieldError[] = [];
  if (!UUID_V7_REGEX.test(tenantId)) {
    errors.push({ field: 'tenantId', code: 'INVALID_UUID_V7', message: 'tenantId must be UUIDv7' });
  }
  if (!UUID_V7_REGEX.test(userId)) {
    errors.push({ field: 'userId', code: 'INVALID_UUID_V7', message: 'userId must be UUIDv7' });
  }
  if (errors.length > 0) {
    throw new ContractValidationException(errors, 'Invalid membership revocation payload');
  }
  return { tenantId, userId };
}

function parseExecutionCheckBody(body: unknown): {
  tenantId: string;
  expectedPolicyVersion: number;
  requiredPermission: string;
  stepUpRequired: boolean;
} {
  if (typeof body !== 'object' || body === null) {
    throw new ContractValidationException([{ field: 'body', code: 'INVALID_TYPE', message: 'Expected object' }]);
  }
  const record = body as Record<string, unknown>;
  const tenantId = typeof record['tenantId'] === 'string' ? record['tenantId'] : '';
  const expectedPolicyVersion = record['expectedPolicyVersion'];
  const requiredPermission =
    typeof record['requiredPermission'] === 'string' ? record['requiredPermission'] : '';
  const stepUpRequired = record['stepUpRequired'];
  const errors: ProblemDetailsFieldError[] = [];
  if (!UUID_V7_REGEX.test(tenantId)) {
    errors.push({ field: 'tenantId', code: 'INVALID_UUID_V7', message: 'tenantId must be UUIDv7' });
  }
  if (
    typeof expectedPolicyVersion !== 'number' ||
    !Number.isInteger(expectedPolicyVersion) ||
    expectedPolicyVersion < 1
  ) {
    errors.push({
      field: 'expectedPolicyVersion',
      code: 'INVALID_NUMBER',
      message: 'expectedPolicyVersion must be a positive integer',
    });
  }
  if (requiredPermission.trim().length === 0) {
    errors.push({
      field: 'requiredPermission',
      code: 'REQUIRED',
      message: 'requiredPermission is required',
    });
  }
  if (stepUpRequired !== undefined && typeof stepUpRequired !== 'boolean') {
    errors.push({
      field: 'stepUpRequired',
      code: 'INVALID_TYPE',
      message: 'stepUpRequired must be boolean',
    });
  }
  if (errors.length > 0) {
    throw new ContractValidationException(errors, 'Invalid authority recheck payload');
  }
  return {
    tenantId,
    expectedPolicyVersion: expectedPolicyVersion as number,
    requiredPermission,
    stepUpRequired: stepUpRequired === true,
  };
}

@Controller('/api/v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  private isSecureCookie(): boolean {
    return (
      process.env['NODE_ENV'] === 'production' ||
      (process.env['APP_BASE_URL'] ?? '').startsWith('https://')
    );
  }

  @Post('oidc/start')
  @HttpCode(200)
  async startOidc(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { correlationId } = getRequestContext(req);
    const input = parseContract(oidcPkceStartRequestSchema, body);
    return this.authService.startOidcPkce(input, correlationId);
  }

  @Post('oidc/callback')
  @HttpCode(200)
  async callback(
    @Req() req: FastifyRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { correlationId } = getRequestContext(req);
    const input = parseContract(oidcPkceCallbackRequestSchema, body);
    const created = await this.authService.completeOidcPkceCallback(input, correlationId);

    void reply.header(
      'set-cookie',
      buildSessionCookieHeader(created.rawToken, 3600, this.isSecureCookie()),
    );
    void reply.header(CSRF_HEADER_NAME, created.session.csrfToken);
    void reply.header('cache-control', 'no-store');
    return toSessionSummary(created.session);
  }

  @Post('step-up/challenge')
  @HttpCode(200)
  async createStepUpChallenge(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const input = parseContract(stepUpChallengeRequestSchema, body);
    return this.authService.createStepUpChallenge(session, input);
  }

  @Post('step-up/verify')
  @HttpCode(200)
  async verifyStepUpChallenge(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { correlationId } = getRequestContext(req);
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const input = parseContract(stepUpVerifyRequestSchema, body);
    return this.authService.verifyStepUpChallenge(session, input, correlationId);
  }

  @Post('memberships/revoke')
  @HttpCode(200)
  async revokeMembership(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    requireStepUpSession(req, session, 'privileged_role_change');
    const input = parseRevokeBody(body);
    const updated = await this.authService.revokeMembership(input.tenantId, input.userId);
    return {
      revoked: true,
      policyVersion: updated?.policyVersion ?? null,
    };
  }

  @Post('authority/recheck')
  @HttpCode(200)
  async recheckAuthority(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { correlationId } = getRequestContext(req);
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const input = parseExecutionCheckBody(body);
    const decision = await this.authService.checkExecutionAuthority({
      sessionId: session.sessionId,
      tenantId: input.tenantId,
      userId: session.userId,
      expectedPolicyVersion: input.expectedPolicyVersion,
      requiredPermission: input.requiredPermission,
      stepUpRequired: input.stepUpRequired,
    });
    if (!decision.allowed) {
      throw new HttpException(
        { code: decision.reasonCode, message: decision.message, correlationId },
        HttpStatus.FORBIDDEN,
      );
    }
    return decision;
  }
}
