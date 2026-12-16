import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');

export const moduleIdSchema = z
  .string()
  .trim()
  .regex(/^MOD-(0[0-2][0-9]|030)$/, 'Must be a valid module identifier (MOD-001..MOD-030)');
export type ModuleId = z.infer<typeof moduleIdSchema>;

export const uiPresentationModeSchema = z.enum(['essential', 'professional', 'enterprise']);
export type UiPresentationMode = z.infer<typeof uiPresentationModeSchema>;

export const moduleActivationStatusSchema = z.enum(['recommended', 'active', 'disabled']);
export type ModuleActivationStatus = z.infer<typeof moduleActivationStatusSchema>;

export const businessScaleSchema = z.enum(['micro', 'small', 'medium', 'enterprise']);
export type BusinessScale = z.infer<typeof businessScaleSchema>;

export const onboardingRecommendationRequestSchema = z.strictObject({
  businessCategory: z.string().trim().min(2).max(80),
  scale: businessScaleSchema,
  salesChannels: z.array(z.enum(['pos', 'online', 'b2b', 'marketplace', 'services'])).min(1),
  needs: z.array(z.string().trim().min(1).max(64)).max(30),
});
export type OnboardingRecommendationRequest = z.infer<typeof onboardingRecommendationRequestSchema>;

export const moduleRecommendationItemSchema = z.strictObject({
  moduleId: moduleIdSchema,
  recommended: z.boolean(),
  requiredDependencies: z.array(moduleIdSchema),
  entitled: z.boolean(),
  reason: z.string().trim().min(1).max(240),
});
export type ModuleRecommendationItem = z.infer<typeof moduleRecommendationItemSchema>;

export const onboardingRecommendationResponseSchema = z.strictObject({
  suggestedUiMode: uiPresentationModeSchema,
  recommendations: z.array(moduleRecommendationItemSchema),
});
export type OnboardingRecommendationResponse = z.infer<
  typeof onboardingRecommendationResponseSchema
>;

export const moduleActivationPlanRequestSchema = z.strictObject({
  activate: z.array(moduleIdSchema).max(30),
  disable: z.array(moduleIdSchema).max(30),
  uiMode: uiPresentationModeSchema.optional(),
});
export type ModuleActivationPlanRequest = z.infer<typeof moduleActivationPlanRequestSchema>;

export const moduleActivationRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  moduleId: moduleIdSchema,
  status: moduleActivationStatusSchema,
  uiMode: uiPresentationModeSchema,
  configVersion: z.number().int().min(1),
  activatedAt: z.string().datetime().nullable(),
  disabledAt: z.string().datetime().nullable(),
});
export type ModuleActivationRecord = z.infer<typeof moduleActivationRecordSchema>;
