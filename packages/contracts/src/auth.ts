import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');

export const authAudienceSchema = z.enum(['workspace', 'portal', 'admin', 'storefront']);
export type AuthAudience = z.infer<typeof authAudienceSchema>;

export const oidcPkceStartRequestSchema = z.strictObject({
  provider: z.string().trim().min(1).max(64),
  audience: authAudienceSchema,
  redirectUri: z.string().url(),
  codeChallenge: z.string().trim().min(43).max(128),
  codeChallengeMethod: z.literal('S256'),
});
export type OidcPkceStartRequest = z.infer<typeof oidcPkceStartRequestSchema>;

export const oidcPkceStartResponseSchema = z.strictObject({
  authorizationUrl: z.string().url(),
  state: z.string().min(16).max(128),
  nonce: z.string().min(16).max(128),
  expiresAt: z.string().datetime(),
});
export type OidcPkceStartResponse = z.infer<typeof oidcPkceStartResponseSchema>;

export const oidcPkceCallbackRequestSchema = z.strictObject({
  code: z.string().trim().min(1).max(2048),
  state: z.string().trim().min(16).max(128),
  codeVerifier: z.string().trim().min(43).max(128),
});
export type OidcPkceCallbackRequest = z.infer<typeof oidcPkceCallbackRequestSchema>;

export const sessionSummarySchema = z.strictObject({
  sessionId: uuidV7,
  userId: uuidV7,
  email: z.string().email(),
  displayName: z.string().trim().min(1).max(120),
  audience: authAudienceSchema,
  activeTenantId: uuidV7.nullable(),
  mfaVerified: z.boolean(),
  stepUpUntil: z.string().datetime().nullable(),
  expiresAt: z.string().datetime(),
});
export type SessionSummary = z.infer<typeof sessionSummarySchema>;

export const mfaMethodSchema = z.enum(['totp', 'webauthn']);
export type MfaMethod = z.infer<typeof mfaMethodSchema>;

export const mfaEnrollRequestSchema = z.strictObject({
  method: mfaMethodSchema,
  label: z.string().trim().min(1).max(80),
});
export type MfaEnrollRequest = z.infer<typeof mfaEnrollRequestSchema>;

export const mfaVerifyRequestSchema = z.strictObject({
  enrollmentId: uuidV7,
  codeOrAssertion: z.string().trim().min(6).max(4096),
});
export type MfaVerifyRequest = z.infer<typeof mfaVerifyRequestSchema>;

export const stepUpScopeSchema = z.enum([
  'billing_change',
  'data_export',
  'privileged_role_change',
  'payroll_approval',
  'key_rotation',
  'support_elevation',
]);
export type StepUpScope = z.infer<typeof stepUpScopeSchema>;

export const stepUpMethodSchema = z.enum(['mfa', 'passkey', 'password_reauth']);
export type StepUpMethod = z.infer<typeof stepUpMethodSchema>;

export const stepUpChallengeRequestSchema = z.strictObject({
  actionScope: stepUpScopeSchema,
  method: stepUpMethodSchema,
});
export type StepUpChallengeRequest = z.infer<typeof stepUpChallengeRequestSchema>;

export const stepUpChallengeResponseSchema = z.strictObject({
  challengeId: uuidV7,
  actionScope: stepUpScopeSchema,
  method: stepUpMethodSchema,
  expiresAt: z.string().datetime(),
});
export type StepUpChallengeResponse = z.infer<typeof stepUpChallengeResponseSchema>;

export const stepUpVerifyRequestSchema = z.strictObject({
  challengeId: uuidV7,
  proof: z.string().trim().min(6).max(4096),
});
export type StepUpVerifyRequest = z.infer<typeof stepUpVerifyRequestSchema>;

export const stepUpVerifyResponseSchema = z.strictObject({
  verified: z.literal(true),
  actionScope: stepUpScopeSchema,
  verifiedAt: z.string().datetime(),
  stepUpUntil: z.string().datetime(),
});
export type StepUpVerifyResponse = z.infer<typeof stepUpVerifyResponseSchema>;
