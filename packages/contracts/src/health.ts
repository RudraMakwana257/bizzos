import { z } from 'zod';

export const healthCheckStateSchema = z.enum(['pass', 'fail']);
export type HealthCheckState = z.infer<typeof healthCheckStateSchema>;

export const healthStatusSchema = z.strictObject({
  status: z.enum(['ok', 'degraded', 'unavailable']),
  service: z.string().min(1),
  version: z.string().min(1),
  timestamp: z.string().datetime(),
  checks: z.record(z.string().min(1), healthCheckStateSchema).optional(),
});

export type HealthStatus = z.infer<typeof healthStatusSchema>;
