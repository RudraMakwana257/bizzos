import { HttpException, HttpStatus } from '@nestjs/common';
import type { StepUpScope } from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { CSRF_HEADER_NAME, parseCookies, SESSION_COOKIE_NAME, verifyCsrfToken } from '../sessions/cookie.js';
import type { ServerSession, SessionStore } from '../sessions/session.store.js';
import { getRequestContext } from './request-context.js';

/**
 * Authenticates an incoming Fastify request using the HttpOnly BFF session cookie
 * and optionally enforces the X-CSRF-Token header on state-changing requests.
 */
export async function requireAuthenticatedSession(
  req: FastifyRequest,
  sessions: SessionStore,
  options: { requireCsrf?: boolean } = {},
): Promise<{ session: ServerSession; rawToken: string }> {
  const { correlationId } = getRequestContext(req);
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    throw new HttpException(
      { code: 'UNAUTHENTICATED', message: 'Missing session cookie', correlationId },
      HttpStatus.UNAUTHORIZED,
    );
  }

  const session = await sessions.findActiveByRawToken(rawToken);
  if (!session) {
    throw new HttpException(
      {
        code: 'UNAUTHENTICATED',
        message: 'Session is invalid, expired, or revoked',
        correlationId,
      },
      HttpStatus.UNAUTHORIZED,
    );
  }

  if (options.requireCsrf) {
    const header = req.headers[CSRF_HEADER_NAME];
    const csrfValue = Array.isArray(header) ? header[0] : header;
    if (!verifyCsrfToken(session.csrfToken, csrfValue)) {
      throw new HttpException(
        { code: 'CSRF_INVALID', message: 'Missing or invalid CSRF token', correlationId },
        HttpStatus.FORBIDDEN,
      );
    }
  }

  return { session, rawToken };
}

/**
 * Enforces a fresh step-up authentication window for sensitive operations (§22.1).
 */
export function requireStepUpSession(
  req: FastifyRequest,
  session: ServerSession,
  requiredScope: StepUpScope,
  now: Date = new Date(),
): void {
  const { correlationId } = getRequestContext(req);
  if (
    !session.stepUpUntil ||
    session.stepUpUntil.getTime() <= now.getTime() ||
    session.stepUpScope !== requiredScope
  ) {
    throw new HttpException(
      {
        code: 'STEP_UP_REQUIRED',
        message: `Fresh step-up authentication is required for "${requiredScope}"`,
        correlationId,
      },
      HttpStatus.FORBIDDEN,
    );
  }
}
