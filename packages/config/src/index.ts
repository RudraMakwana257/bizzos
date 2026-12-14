import { z } from 'zod';

export const APP_NAME = 'Business OS';

export const appEnvValues = ['development', 'test', 'preview', 'staging', 'production'] as const;
export type AppEnv = (typeof appEnvValues)[number];

export const envSchema = z.object({
  APP_ENV: z.enum(appEnvValues, {
    errorMap: () => ({
      message: `APP_ENV must be one of: ${appEnvValues.join(', ')}`,
    }),
  }),
  APP_BASE_URL: z
    .string({ required_error: 'APP_BASE_URL is required' })
    .url('APP_BASE_URL must be a valid URL'),
  APP_NAME: z.string().trim().min(1, 'APP_NAME must not be empty').default(APP_NAME),
});

export type AppConfig = z.infer<typeof envSchema>;

export interface ConfigFieldError {
  field: string;
  message: string;
}

export class ConfigValidationError extends Error {
  readonly fieldErrors: readonly ConfigFieldError[];

  constructor(fieldErrors: readonly ConfigFieldError[]) {
    const details = fieldErrors.map((err) => `  - ${err.field}: ${err.message}`).join('\n');
    super(`Invalid environment configuration:\n${details}`);
    this.name = 'ConfigValidationError';
    this.fieldErrors = fieldErrors;
  }
}

/**
 * Validates runtime environment variables and fails fast with explicit field errors.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const fieldErrors: ConfigFieldError[] = parsed.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : 'env',
      message: issue.message,
    }));
    throw new ConfigValidationError(fieldErrors);
  }
  return parsed.data;
}
