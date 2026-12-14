import { z } from 'zod';

export const problemDetailsFieldErrorSchema = z.strictObject({
  field: z.string().min(1),
  code: z.string().min(1),
  message: z.string().min(1),
});

export type ProblemDetailsFieldError = z.infer<typeof problemDetailsFieldErrorSchema>;

export const problemDetailsSchema = z.strictObject({
  type: z.union([z.literal('about:blank'), z.string().url()]),
  title: z.string().min(1),
  status: z.number().int().min(400).max(599),
  detail: z.string().min(1),
  instance: z.string().min(1).optional(),
  code: z.string().min(1),
  correlationId: z.string().min(1),
  errors: z.array(problemDetailsFieldErrorSchema).optional(),
});

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

/**
 * Validates and returns an RFC 9457 Problem Details payload (ADR-019).
 */
export function formatProblemDetails(input: ProblemDetails): ProblemDetails {
  return problemDetailsSchema.parse(input);
}
