import { createHash } from 'node:crypto';
import type { AuthAudience } from '@bizzos/contracts';

export const OIDC_PROVIDER_ADAPTER = Symbol('OIDC_PROVIDER_ADAPTER');

export interface OidcTokenExchangeInput {
  provider: string;
  code: string;
  codeVerifier: string;
  expectedCodeChallenge: string;
  expectedNonce: string;
  expectedAudience: AuthAudience;
  redirectUri: string;
}

export interface OidcVerifiedIdentity {
  provider: string;
  subject: string;
  email: string;
  displayName: string;
  mfaVerified: boolean;
  accessToken: string;
  refreshToken: string | null;
}

export class OidcValidationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'OidcValidationError';
    this.code = code;
  }
}

export interface OidcProviderAdapter {
  isRedirectUriAllowed(redirectUri: string): boolean;
  buildAuthorizationUrl(params: {
    provider: string;
    state: string;
    nonce: string;
    redirectUri: string;
    codeChallenge: string;
  }): string;
  exchangeCode(input: OidcTokenExchangeInput): Promise<OidcVerifiedIdentity>;
}

/**
 * Computes S256 PKCE code_challenge from a code_verifier (RFC 7636).
 */
export function computePkceS256Challenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

export interface MockOidcFixture {
  subject: string;
  email: string;
  displayName: string;
  mfaVerified: boolean;
  issuer: string;
  audience: AuthAudience;
  nonce?: string;
  expiresAt?: Date;
}

/**
 * Deterministic mock OIDC IdP adapter for tests and local dev.
 * Enforces redirect allowlist, S256 PKCE verification, issuer, audience, nonce, and expiry.
 */
export class MockOidcProviderAdapter implements OidcProviderAdapter {
  private readonly allowedRedirects = new Set<string>([
    'https://app.bizzos.example.com/auth/callback',
    'http://localhost:3000/auth/callback',
  ]);
  private readonly expectedIssuer = 'https://idp.bizzos.example.com';
  private readonly codes = new Map<string, MockOidcFixture>();

  registerAuthCode(code: string, fixture: MockOidcFixture): void {
    this.codes.set(code, fixture);
  }

  allowRedirectUri(uri: string): void {
    this.allowedRedirects.add(uri);
  }

  isRedirectUriAllowed(redirectUri: string): boolean {
    return this.allowedRedirects.has(redirectUri);
  }

  buildAuthorizationUrl(params: {
    provider: string;
    state: string;
    nonce: string;
    redirectUri: string;
    codeChallenge: string;
  }): string {
    const url = new URL(`${this.expectedIssuer}/authorize`);
    url.searchParams.set('provider', params.provider);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', params.state);
    url.searchParams.set('nonce', params.nonce);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  exchangeCode(input: OidcTokenExchangeInput): Promise<OidcVerifiedIdentity> {
    if (!this.isRedirectUriAllowed(input.redirectUri)) {
      throw new OidcValidationError('INVALID_REDIRECT_URI', 'Redirect URI is not allowlisted');
    }

    const computedChallenge = computePkceS256Challenge(input.codeVerifier);
    if (computedChallenge !== input.expectedCodeChallenge) {
      throw new OidcValidationError('PKCE_MISMATCH', 'PKCE code_verifier does not match challenge');
    }

    const fixture = this.codes.get(input.code);
    if (!fixture) {
      throw new OidcValidationError('INVALID_AUTH_CODE', 'Authorization code is invalid or expired');
    }
    this.codes.delete(input.code);

    if (fixture.issuer !== this.expectedIssuer) {
      throw new OidcValidationError('INVALID_ISSUER', 'ID token issuer mismatch');
    }
    if (fixture.audience !== input.expectedAudience) {
      throw new OidcValidationError('AUDIENCE_MISMATCH', 'ID token audience mismatch');
    }
    if (fixture.nonce !== undefined && fixture.nonce !== input.expectedNonce) {
      throw new OidcValidationError('NONCE_MISMATCH', 'ID token nonce mismatch');
    }
    if (fixture.expiresAt && fixture.expiresAt.getTime() <= Date.now()) {
      throw new OidcValidationError('TOKEN_EXPIRED', 'ID token is expired');
    }

    return Promise.resolve({
      provider: input.provider,
      subject: fixture.subject,
      email: fixture.email,
      displayName: fixture.displayName,
      mfaVerified: fixture.mfaVerified,
      accessToken: `mock-access-${fixture.subject}`,
      refreshToken: `mock-refresh-${fixture.subject}`,
    });
  }
}
