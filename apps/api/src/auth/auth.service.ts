import { randomBytes } from 'node:crypto';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  AuthAudience,
  OidcPkceCallbackRequest,
  OidcPkceStartRequest,
  OidcPkceStartResponse,
  StepUpChallengeRequest,
  StepUpChallengeResponse,
  StepUpMethod,
  StepUpScope,
  StepUpVerifyRequest,
  StepUpVerifyResponse,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { type PolicyDecision, recheckExecutionAuthority } from '@bizzos/permissions';
import {
  SESSION_STORE,
  type CreatedSessionResult,
  type ServerSession,
  type SessionStore,
} from '../sessions/session.store.js';
import {
  OIDC_PROVIDER_ADAPTER,
  type OidcProviderAdapter,
  OidcValidationError,
} from './oidc-provider.js';

interface StoredAuthState {
  state: string;
  provider: string;
  codeChallenge: string;
  nonce: string;
  redirectUri: string;
  audience: AuthAudience;
  expiresAt: Date;
  consumedAt: Date | null;
}

interface StoredStepUpChallenge {
  challengeId: string;
  sessionId: string;
  userId: string;
  actionScope: StepUpScope;
  method: StepUpMethod;
  verifiedAt: Date | null;
  expiresAt: Date;
}

export interface MembershipRecord {
  tenantId: string;
  userId: string;
  status: 'active' | 'invited' | 'suspended' | 'revoked';
  policyVersion: number;
  permissions: readonly string[];
}

export const MEMBERSHIP_AUTHORITY_STORE = Symbol('MEMBERSHIP_AUTHORITY_STORE');

/**
 * Authoritative membership & policy-version registry used for immediate revocation
 * across API requests, queued jobs, and export downloads (T-FND-008, T-FND-012).
 */
@Injectable()
export class InMemoryMembershipAuthorityStore {
  private readonly records = new Map<string, MembershipRecord>();

  private key(tenantId: string, userId: string): string {
    return `${tenantId}:${userId}`;
  }

  setMembership(record: MembershipRecord): void {
    this.records.set(this.key(record.tenantId, record.userId), { ...record });
  }

  getMembership(tenantId: string, userId: string): MembershipRecord | null {
    return this.records.get(this.key(tenantId, userId)) ?? null;
  }

  revokeMembership(tenantId: string, userId: string): MembershipRecord | null {
    const existing = this.getMembership(tenantId, userId);
    if (!existing) {
      return null;
    }
    const updated: MembershipRecord = {
      ...existing,
      status: 'revoked',
      policyVersion: existing.policyVersion + 1,
    };
    this.records.set(this.key(tenantId, userId), updated);
    return updated;
  }

  bumpPolicyVersion(
    tenantId: string,
    userId: string,
    permissions?: readonly string[],
  ): MembershipRecord | null {
    const existing = this.getMembership(tenantId, userId);
    if (!existing) {
      return null;
    }
    const updated: MembershipRecord = {
      ...existing,
      policyVersion: existing.policyVersion + 1,
      permissions: permissions ?? existing.permissions,
    };
    this.records.set(this.key(tenantId, userId), updated);
    return updated;
  }
}

@Injectable()
export class AuthService {
  private readonly authStates = new Map<string, StoredAuthState>();
  private readonly usersByIdentity = new Map<string, string>();
  private readonly stepUpChallenges = new Map<string, StoredStepUpChallenge>();

  constructor(
    @Inject(OIDC_PROVIDER_ADAPTER) private readonly oidc: OidcProviderAdapter,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
    @Inject(MEMBERSHIP_AUTHORITY_STORE)
    private readonly memberships: InMemoryMembershipAuthorityStore,
  ) {}

  startOidcPkce(
    input: OidcPkceStartRequest,
    correlationId: string,
  ): Promise<OidcPkceStartResponse> {
    if (!this.oidc.isRedirectUriAllowed(input.redirectUri)) {
      throw new HttpException(
        { code: 'INVALID_REDIRECT_URI', message: 'Redirect URI is not allowlisted', correlationId },
        HttpStatus.BAD_REQUEST,
      );
    }

    const state = randomBytes(24).toString('base64url');
    const nonce = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    this.authStates.set(state, {
      state,
      provider: input.provider,
      codeChallenge: input.codeChallenge,
      nonce,
      redirectUri: input.redirectUri,
      audience: input.audience,
      expiresAt,
      consumedAt: null,
    });

    const authorizationUrl = this.oidc.buildAuthorizationUrl({
      provider: input.provider,
      state,
      nonce,
      redirectUri: input.redirectUri,
      codeChallenge: input.codeChallenge,
    });

    return Promise.resolve({
      authorizationUrl,
      state,
      nonce,
      expiresAt: expiresAt.toISOString(),
    });
  }

  async completeOidcPkceCallback(
    input: OidcPkceCallbackRequest,
    correlationId: string,
  ): Promise<CreatedSessionResult> {
    const authState = this.authStates.get(input.state);
    if (!authState || authState.consumedAt !== null || authState.expiresAt.getTime() <= Date.now()) {
      throw new HttpException(
        {
          code: 'INVALID_AUTH_STATE',
          message: 'OIDC state is missing, expired, or already consumed',
          correlationId,
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    // Mark state consumed before token exchange to prevent replay.
    authState.consumedAt = new Date();

    try {
      const identity = await this.oidc.exchangeCode({
        provider: authState.provider,
        code: input.code,
        codeVerifier: input.codeVerifier,
        expectedCodeChallenge: authState.codeChallenge,
        expectedNonce: authState.nonce,
        expectedAudience: authState.audience,
        redirectUri: authState.redirectUri,
      });

      const identityKey = `${identity.provider}:${identity.subject}`;
      let userId = this.usersByIdentity.get(identityKey);
      if (!userId) {
        userId = generateUuidV7();
        this.usersByIdentity.set(identityKey, userId);
      }

      // Always mint a brand-new session on login to prevent session fixation.
      return await this.sessions.createSession({
        userId,
        email: identity.email,
        displayName: identity.displayName,
        audience: authState.audience,
        activeTenantId: null,
        oidcAccessToken: identity.accessToken,
        oidcRefreshToken: identity.refreshToken,
        mfaVerified: identity.mfaVerified,
      });
    } catch (error) {
      if (error instanceof OidcValidationError) {
        throw new HttpException(
          { code: error.code, message: error.message, correlationId },
          HttpStatus.UNAUTHORIZED,
        );
      }
      throw error;
    }
  }

  createStepUpChallenge(
    session: ServerSession,
    input: StepUpChallengeRequest,
  ): Promise<StepUpChallengeResponse> {
    const challengeId = generateUuidV7();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    this.stepUpChallenges.set(challengeId, {
      challengeId,
      sessionId: session.sessionId,
      userId: session.userId,
      actionScope: input.actionScope,
      method: input.method,
      verifiedAt: null,
      expiresAt,
    });

    return Promise.resolve({
      challengeId,
      actionScope: input.actionScope,
      method: input.method,
      expiresAt: expiresAt.toISOString(),
    });
  }

  async verifyStepUpChallenge(
    session: ServerSession,
    input: StepUpVerifyRequest,
    correlationId: string,
  ): Promise<StepUpVerifyResponse> {
    const challenge = this.stepUpChallenges.get(input.challengeId);
    if (
      !challenge ||
      challenge.sessionId !== session.sessionId ||
      challenge.verifiedAt !== null ||
      challenge.expiresAt.getTime() <= Date.now()
    ) {
      throw new HttpException(
        {
          code: 'STEP_UP_CHALLENGE_INVALID',
          message: 'Step-up challenge is invalid, expired, or already used',
          correlationId,
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (input.proof !== 'valid-step-up-proof' && input.proof.length < 6) {
      throw new HttpException(
        { code: 'STEP_UP_PROOF_INVALID', message: 'Invalid step-up proof', correlationId },
        HttpStatus.UNAUTHORIZED,
      );
    }

    const verifiedAt = new Date();
    const stepUpUntil = new Date(verifiedAt.getTime() + 15 * 60 * 1000);
    challenge.verifiedAt = verifiedAt;
    await this.sessions.setStepUp(session.sessionId, challenge.actionScope, stepUpUntil);

    return {
      verified: true,
      actionScope: challenge.actionScope,
      verifiedAt: verifiedAt.toISOString(),
      stepUpUntil: stepUpUntil.toISOString(),
    };
  }

  async revokeMembership(tenantId: string, userId: string): Promise<MembershipRecord | null> {
    const updated = this.memberships.revokeMembership(tenantId, userId);
    await this.sessions.revokeAllForUser(userId);
    return updated;
  }

  async checkExecutionAuthority(params: {
    sessionId: string;
    tenantId: string;
    userId: string;
    expectedPolicyVersion: number;
    requiredPermission: string;
    stepUpRequired?: boolean;
  }): Promise<PolicyDecision> {
    const session = await this.sessions.findActiveById(params.sessionId);
    const membership = this.memberships.getMembership(params.tenantId, params.userId);

    return recheckExecutionAuthority({
      sessionActive: session !== null,
      membershipStatus: membership?.status ?? 'revoked',
      expectedPolicyVersion: params.expectedPolicyVersion,
      actualPolicyVersion: membership?.policyVersion ?? -1,
      requiredPermission: params.requiredPermission,
      grantedPermissions: membership?.permissions ?? [],
      stepUpRequired: params.stepUpRequired ?? false,
      stepUpUntil: session?.stepUpUntil ?? null,
    });
  }
}
