import {
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { getRequestContext } from '../common/request-context.js';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  CSRF_HEADER_NAME,
  parseCookies,
  SESSION_COOKIE_NAME,
} from './cookie.js';
import {
  SESSION_STORE,
  SessionReplayDetectedError,
  type SessionStore,
  toSessionSummary,
} from './session.store.js';

@Controller('/api/v1/sessions')
export class SessionsController {
  constructor(@Inject(SESSION_STORE) private readonly sessions: SessionStore) {}

  private isSecureCookie(): boolean {
    return (
      process.env['NODE_ENV'] === 'production' ||
      (process.env['APP_BASE_URL'] ?? '').startsWith('https://')
    );
  }

  @Get('current')
  async getCurrent(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, {
      requireCsrf: false,
    });
    void reply.header(CSRF_HEADER_NAME, session.csrfToken);
    void reply.header('cache-control', 'no-store');
    return toSessionSummary(session);
  }

  @Post('rotate')
  @HttpCode(200)
  async rotate(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { correlationId } = getRequestContext(req);
    const rawCookieToken = parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME];
    if (rawCookieToken && (await this.sessions.detectAndHandleReplay(rawCookieToken))) {
      void reply.header('set-cookie', buildClearSessionCookieHeader(this.isSecureCookie()));
      throw new HttpException(
        {
          code: 'SESSION_REPLAY_DETECTED',
          message: 'Rotated session token replay detected; active user sessions revoked',
          correlationId,
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    const { rawToken } = await requireAuthenticatedSession(req, this.sessions, {
      requireCsrf: true,
    });
    try {
      const rotated = await this.sessions.rotateSession(rawToken);
      if (!rotated) {
        throw new HttpException(
          { code: 'UNAUTHENTICATED', message: 'Session cannot be rotated', correlationId },
          HttpStatus.UNAUTHORIZED,
        );
      }
      void reply.header(
        'set-cookie',
        buildSessionCookieHeader(rotated.rawToken, 3600, this.isSecureCookie()),
      );
      void reply.header(CSRF_HEADER_NAME, rotated.session.csrfToken);
      void reply.header('cache-control', 'no-store');
      return toSessionSummary(rotated.session);
    } catch (error) {
      if (error instanceof SessionReplayDetectedError) {
        void reply.header('set-cookie', buildClearSessionCookieHeader(this.isSecureCookie()));
        throw new HttpException(
          { code: 'SESSION_REPLAY_DETECTED', message: error.message, correlationId },
          HttpStatus.UNAUTHORIZED,
        );
      }
      throw error;
    }
  }

  @Post('revoke')
  @HttpCode(200)
  async revoke(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, {
      requireCsrf: true,
    });
    await this.sessions.revokeSession(session.sessionId);
    void reply.header('set-cookie', buildClearSessionCookieHeader(this.isSecureCookie()));
    void reply.header('cache-control', 'no-store');
    return { revoked: true };
  }

  @Post('revoke-all')
  @HttpCode(200)
  async revokeAll(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, {
      requireCsrf: true,
    });
    const revokedCount = await this.sessions.revokeAllForUser(session.userId);
    void reply.header('set-cookie', buildClearSessionCookieHeader(this.isSecureCookie()));
    void reply.header('cache-control', 'no-store');
    return { revokedCount };
  }
}
