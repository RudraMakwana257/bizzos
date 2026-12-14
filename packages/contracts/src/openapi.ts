import { z } from 'zod';

export const openApi31DocumentSchema = z.strictObject({
  openapi: z.string().regex(/^3\.1\.\d+$/, 'OpenAPI version must be 3.1.x'),
  info: z.strictObject({
    title: z.string().min(1),
    version: z.string().min(1),
  }),
  paths: z.record(z.string().startsWith('/'), z.record(z.string(), z.unknown())),
  components: z
    .strictObject({
      schemas: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

export type OpenApi31Document = z.infer<typeof openApi31DocumentSchema>;

export function validateOpenApi31Document(doc: unknown): OpenApi31Document {
  return openApi31DocumentSchema.parse(doc);
}
