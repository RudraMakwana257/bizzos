import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');

export const websiteStatusSchema = z.enum(['draft', 'published', 'unpublished']);
export type WebsiteStatus = z.infer<typeof websiteStatusSchema>;

export const websiteComponentTypeSchema = z.enum([
  'layout',
  'text',
  'media',
  'product_grid',
  'form',
  'cart',
  'checkout',
]);
export type WebsiteComponentType = z.infer<typeof websiteComponentTypeSchema>;

export const websiteComponentNodeSchema = z.strictObject({
  blockId: z.string().trim().min(1).max(64),
  type: websiteComponentTypeSchema,
  props: z.record(z.unknown()),
  localeStrings: z.record(z.record(z.string())).optional(),
});
export type WebsiteComponentNode = z.infer<typeof websiteComponentNodeSchema>;

export const createWebsiteRequestSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .min(2)
    .max(63),
  themeConfig: z.record(z.unknown()).default({}),
});
export type CreateWebsiteRequest = z.infer<typeof createWebsiteRequestSchema>;

export const verifyWebsiteDomainRequestSchema = z.strictObject({
  websiteId: uuidV7,
  hostname: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Must be a valid normalized hostname'),
});
export type VerifyWebsiteDomainRequest = z.infer<typeof verifyWebsiteDomainRequestSchema>;

export const saveWebsitePageRequestSchema = z.strictObject({
  websiteId: uuidV7,
  slug: z
    .string()
    .trim()
    .regex(/^\/[a-z0-9-/]*$/, 'Page slug must start with / and use lowercase alphanumeric/hyphens')
    .max(120),
  title: z.string().trim().min(1).max(160),
  locale: z.string().trim().min(2).max(16).default('en'),
  expectedVersion: z.number().int().min(0).default(0),
  componentTree: z.array(websiteComponentNodeSchema).max(200),
  seoMetadata: z
    .strictObject({
      metaTitle: z.string().trim().max(160).optional(),
      metaDescription: z.string().trim().max(320).optional(),
      canonicalPath: z.string().trim().max(200).optional(),
    })
    .default({}),
});
export type SaveWebsitePageRequest = z.infer<typeof saveWebsitePageRequestSchema>;

export const publishWebsiteRequestSchema = z.strictObject({
  websiteId: uuidV7,
});
export type PublishWebsiteRequest = z.infer<typeof publishWebsiteRequestSchema>;

export const rollbackWebsiteRequestSchema = z.strictObject({
  websiteId: uuidV7,
  publicationId: uuidV7,
});
export type RollbackWebsiteRequest = z.infer<typeof rollbackWebsiteRequestSchema>;
