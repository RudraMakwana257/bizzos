import { createHash, randomBytes } from 'node:crypto';
import type { AuthAudience, SessionSummary, StepUpScope } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export const SESSION_STORE = Symbol('SESSION_STORE');

export interface ServerSession {
  readonly sessionId: string;
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly audience: AuthAudience;
  activeTenantId: string | null;
  readonly tokenHash: string;
  readonly csrfToken: string;
  // Tokens are stored strictly server-side behind the BFF boundary.
  readonly oidcAccessToken: string;
  readonly oidcRefreshToken: string | null;
  mfaVerified: boolean;
  stepUpScope: StepUpScope | null;
  stepUpUntil: Date | null;
  readonly expiresAt: Date;
  revokedAt: Date | null;
  rotatedToSessionId: string | null;
  readonly createdAt: Date;
  updatedAt: Date;
}

export interface CreateSessionInput {
  userId: string;
  email: string;
  displayName: string;
  audience: AuthAudience;
  activeTenantId: string | null;
  oidcAccessToken: string;
  oidcRefreshToken: string | null;
  mfaVerified: boolean;
  ttlSeconds?: number;
}

export interface CreatedSessionResult {
  session: ServerSession;
  rawToken: string;
}

export class SessionReplayDetectedError extends Error {
  constructor() {
    super('Rotated session token replay detected; active user sessions revoked');
    this.name = 'SessionReplayDetectedError';
  }
}

export interface SessionStore {
  createSession(input: CreateSessionInput): Promise<CreatedSessionResult>;
  findActiveByRawToken(rawToken: string, now?: Date): Promise<ServerSession | null>;
  detectAndHandleReplay(rawToken: string): Promise<boolean>;
  findActiveById(sessionId: string, now?: Date): Promise<ServerSession | null>;
  rotateSession(rawToken: string, now?: Date): Promise<CreatedSessionResult | null>;
  setStepUp(sessionId: string, scope: StepUpScope, until: Date): Promise<ServerSession | null>;
  setActiveTenant(sessionId: string, tenantId: string | null): Promise<ServerSession | null>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<number>;
}

export function hashSessionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function toSessionSummary(session: ServerSession): SessionSummary {
  return {
    sessionId: session.sessionId,
    userId: session.userId,
    email: session.email,
    displayName: session.displayName,
    audience: session.audience,
    activeTenantId: session.activeTenantId,
    mfaVerified: session.mfaVerified,
    stepUpUntil: session.stepUpUntil ? session.stepUpUntil.toISOString() : null,
    expiresAt: session.expiresAt.toISOString(),
  };
}

export class InMemorySessionStore implements SessionStore {
  private readonly byId = new Map<string, ServerSession>();
  private readonly idByTokenHash = new Map<string, string>();
  private readonly idsByUser = new Map<string, Set<string>>();

  createSession(input: CreateSessionInput): Promise<CreatedSessionResult> {
    const now = new Date();
    const ttlMs = (input.ttlSeconds ?? 3600) * 1000;
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(rawToken);
    const csrfToken = randomBytes(24).toString('base64url');
    const sessionId = generateUuidV7();

    const session: ServerSession = {
      sessionId,
      userId: input.userId,
      email: input.email,
      displayName: input.displayName,
      audience: input.audience,
      activeTenantId: input.activeTenantId,
      tokenHash,
      csrfToken,
      oidcAccessToken: input.oidcAccessToken,
      oidcRefreshToken: input.oidcRefreshToken,
      mfaVerified: input.mfaVerified,
      stepUpScope: null,
      stepUpUntil: null,
      expiresAt: new Date(now.getTime() + ttlMs),
      revokedAt: null,
      rotatedToSessionId: null,
      createdAt: now,
      updatedAt: now,
    };

    this.byId.set(sessionId, session);
    this.idByTokenHash.set(tokenHash, sessionId);
    const userSet = this.idsByUser.get(input.userId) ?? new Set<string>();
    userSet.add(sessionId);
    this.idsByUser.set(input.userId, userSet);

    return Promise.resolve({ session, rawToken });
  }

  async findActiveByRawToken(rawToken: string, now: Date = new Date()): Promise<ServerSession | null> {
    const tokenHash = hashSessionToken(rawToken);
    const sessionId = this.idByTokenHash.get(tokenHash);
    if (!sessionId) {
      return null;
    }
    return this.findActiveById(sessionId, now);
  }

  async detectAndHandleReplay(rawToken: string): Promise<boolean> {
    const tokenHash = hashSessionToken(rawToken);
    const sessionId = this.idByTokenHash.get(tokenHash);
    if (!sessionId) {
      return false;
    }
    const existing = this.byId.get(sessionId);
    if (existing && existing.rotatedToSessionId !== null) {
      await this.revokeAllForUser(existing.userId);
      return true;
    }
    return false;
  }

  findActiveById(sessionId: string, now: Date = new Date()): Promise<ServerSession | null> {
    const session = this.byId.get(sessionId);
    if (!session) {
      return Promise.resolve(null);
    }
    if (session.revokedAt !== null || session.expiresAt.getTime() <= now.getTime()) {
      return Promise.resolve(null);
    }
    return Promise.resolve(session);
  }

  async rotateSession(
    rawToken: string,
    now: Date = new Date(),
  ): Promise<CreatedSessionResult | null> {
    const tokenHash = hashSessionToken(rawToken);
    const sessionId = this.idByTokenHash.get(tokenHash);
    if (!sessionId) {
      return null;
    }
    const existing = this.byId.get(sessionId);
    if (!existing) {
      return null;
    }

    // Replay of an already-rotated token indicates theft: revoke all user sessions.
    if (existing.rotatedToSessionId !== null) {
      await this.revokeAllForUser(existing.userId);
      throw new SessionReplayDetectedError();
    }
    if (existing.revokedAt !== null || existing.expiresAt.getTime() <= now.getTime()) {
      return null;
    }

    const rotated = await this.createSession({
      userId: existing.userId,
      email: existing.email,
      displayName: existing.displayName,
      audience: existing.audience,
      activeTenantId: existing.activeTenantId,
      oidcAccessToken: existing.oidcAccessToken,
      oidcRefreshToken: existing.oidcRefreshToken,
      mfaVerified: existing.mfaVerified,
    });
    rotated.session.stepUpScope = existing.stepUpScope;
    rotated.session.stepUpUntil = existing.stepUpUntil;

    existing.revokedAt = now;
    existing.rotatedToSessionId = rotated.session.sessionId;
    existing.updatedAt = now;

    return rotated;
  }

  async setStepUp(
    sessionId: string,
    scope: StepUpScope,
    until: Date,
  ): Promise<ServerSession | null> {
    const session = await this.findActiveById(sessionId);
    if (!session) {
      return null;
    }
    session.stepUpScope = scope;
    session.stepUpUntil = until;
    session.updatedAt = new Date();
    return session;
  }

  async setActiveTenant(sessionId: string, tenantId: string | null): Promise<ServerSession | null> {
    const session = await this.findActiveById(sessionId);
    if (!session) {
      return null;
    }
    session.activeTenantId = tenantId;
    session.updatedAt = new Date();
    return session;
  }

  revokeSession(sessionId: string): Promise<void> {
    const session = this.byId.get(sessionId);
    if (session && session.revokedAt === null) {
      session.revokedAt = new Date();
      session.updatedAt = session.revokedAt;
    }
    return Promise.resolve();
  }

  revokeAllForUser(userId: string): Promise<number> {
    const ids = this.idsByUser.get(userId);
    if (!ids) {
      return Promise.resolve(0);
    }
    const now = new Date();
    let count = 0;
    for (const id of ids) {
      const session = this.byId.get(id);
      if (session && session.revokedAt === null) {
        session.revokedAt = now;
        session.updatedAt = now;
        count += 1;
      }
    }
    return Promise.resolve(count);
  }
}
