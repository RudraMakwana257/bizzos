import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const isoDatetime = z.string().datetime({ offset: true });

export const channelTypeSchema = z.enum(['public', 'private', 'direct', 'announcement', 'support']);
export type ChannelType = z.infer<typeof channelTypeSchema>;

export const createChannelRequestSchema = z.strictObject({
  legalEntityId: uuidV7.nullable().optional(),
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .min(2)
    .max(80),
  channelType: channelTypeSchema.default('private'),
  description: z.string().trim().max(500).optional(),
});
export type CreateChannelRequest = z.infer<typeof createChannelRequestSchema>;

export const channelRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  legalEntityId: uuidV7.nullable(),
  name: z.string().trim().min(1).max(120),
  slug: z.string(),
  channelType: channelTypeSchema,
  description: z.string().nullable(),
  isArchived: z.boolean(),
  createdByUserId: uuidV7,
  createdAt: isoDatetime,
  updatedAt: isoDatetime,
});
export type ChannelRecord = z.infer<typeof channelRecordSchema>;

export const channelMemberRoleSchema = z.enum(['owner', 'moderator', 'member', 'guest']);
export type ChannelMemberRole = z.infer<typeof channelMemberRoleSchema>;

export const addChannelMemberRequestSchema = z.strictObject({
  channelId: uuidV7,
  userId: uuidV7,
  role: channelMemberRoleSchema.default('member'),
});
export type AddChannelMemberRequest = z.infer<typeof addChannelMemberRequestSchema>;

export const revokeChannelMemberRequestSchema = z.strictObject({
  revokedAt: isoDatetime.optional(),
  reason: z.string().trim().min(1).max(300).optional(),
});
export type RevokeChannelMemberRequest = z.infer<typeof revokeChannelMemberRequestSchema>;

export const channelMemberRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  channelId: uuidV7,
  userId: uuidV7,
  role: channelMemberRoleSchema,
  revokedAt: isoDatetime.nullable(),
  joinedAt: isoDatetime,
});
export type ChannelMemberRecord = z.infer<typeof channelMemberRecordSchema>;

export const createMessageRequestSchema = z.strictObject({
  channelId: uuidV7,
  parentMessageId: uuidV7.nullable().optional(),
  body: z.string().trim().min(1).max(10_000),
  attachmentDocumentIds: z.array(uuidV7).max(20).default([]),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreateMessageRequest = z.infer<typeof createMessageRequestSchema>;

export const messageRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  channelId: uuidV7,
  parentMessageId: uuidV7.nullable(),
  senderUserId: uuidV7,
  body: z.string(),
  attachmentDocumentIds: z.array(uuidV7),
  idempotencyKey: z.string(),
  editedAt: isoDatetime.nullable(),
  deletedAt: isoDatetime.nullable(),
  createdAt: isoDatetime,
});
export type MessageRecord = z.infer<typeof messageRecordSchema>;

export const announcementPrioritySchema = z.enum(['normal', 'high', 'urgent']);
export type AnnouncementPriority = z.infer<typeof announcementPrioritySchema>;

export const createAnnouncementRequestSchema = z.strictObject({
  legalEntityId: uuidV7.nullable().optional(),
  channelId: uuidV7.nullable().optional(),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20_000),
  priority: announcementPrioritySchema.default('normal'),
  publishedAt: isoDatetime.nullable().optional(),
  expiresAt: isoDatetime.nullable().optional(),
});
export type CreateAnnouncementRequest = z.infer<typeof createAnnouncementRequestSchema>;

export const announcementRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  legalEntityId: uuidV7.nullable(),
  channelId: uuidV7.nullable(),
  title: z.string(),
  body: z.string(),
  priority: announcementPrioritySchema,
  publishedByUserId: uuidV7,
  publishedAt: isoDatetime.nullable(),
  expiresAt: isoDatetime.nullable(),
  createdAt: isoDatetime,
});
export type AnnouncementRecord = z.infer<typeof announcementRecordSchema>;

export const notificationDeliveryChannelSchema = z.enum(['in_app', 'email', 'sms', 'push']);
export type NotificationDeliveryChannel = z.infer<typeof notificationDeliveryChannelSchema>;

export const notificationStatusSchema = z.enum(['pending', 'sent', 'read', 'failed']);
export type NotificationStatus = z.infer<typeof notificationStatusSchema>;

export const createNotificationRequestSchema = z.strictObject({
  recipientUserId: uuidV7,
  channel: notificationDeliveryChannelSchema.default('in_app'),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(2000),
  resourceType: z.string().trim().min(1).max(80).nullable().optional(),
  resourceId: uuidV7.nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreateNotificationRequest = z.infer<typeof createNotificationRequestSchema>;

export const notificationRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  recipientUserId: uuidV7,
  channel: notificationDeliveryChannelSchema,
  title: z.string(),
  body: z.string(),
  resourceType: z.string().nullable(),
  resourceId: uuidV7.nullable(),
  status: notificationStatusSchema,
  readAt: isoDatetime.nullable(),
  idempotencyKey: z.string(),
  createdAt: isoDatetime,
});
export type NotificationRecord = z.infer<typeof notificationRecordSchema>;

export const notificationDigestFrequencySchema = z.enum(['immediate', 'daily', 'weekly', 'off']);
export type NotificationDigestFrequency = z.infer<typeof notificationDigestFrequencySchema>;

export const upsertNotificationPreferenceRequestSchema = z.strictObject({
  userId: uuidV7,
  category: z.string().trim().min(1).max(80),
  inAppEnabled: z.boolean().default(true),
  emailEnabled: z.boolean().default(true),
  smsEnabled: z.boolean().default(false),
  pushEnabled: z.boolean().default(false),
  digestFrequency: notificationDigestFrequencySchema.default('immediate'),
});
export type UpsertNotificationPreferenceRequest = z.infer<
  typeof upsertNotificationPreferenceRequestSchema
>;

export const notificationPreferenceRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  userId: uuidV7,
  category: z.string(),
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  smsEnabled: z.boolean(),
  pushEnabled: z.boolean(),
  digestFrequency: notificationDigestFrequencySchema,
  updatedAt: isoDatetime,
});
export type NotificationPreferenceRecord = z.infer<typeof notificationPreferenceRecordSchema>;

export const calendarEventStatusSchema = z.enum(['scheduled', 'canceled', 'completed']);
export type CalendarEventStatus = z.infer<typeof calendarEventStatusSchema>;

export const createCalendarEventRequestSchema = z
  .strictObject({
    legalEntityId: uuidV7.nullable().optional(),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(4000).optional(),
    startsAt: isoDatetime,
    endsAt: isoDatetime,
    timezone: z.string().trim().min(1).max(64).default('UTC'),
    location: z.string().trim().max(240).optional(),
    videoMeetingUrl: z.string().trim().url().max(512).nullable().optional(),
    attendeeUserIds: z.array(uuidV7).max(200).default([]),
  })
  .refine((data) => Date.parse(data.endsAt) > Date.parse(data.startsAt), {
    message: 'endsAt must be strictly after startsAt',
    path: ['endsAt'],
  });
export type CreateCalendarEventRequest = z.infer<typeof createCalendarEventRequestSchema>;

export const calendarEventRecordSchema = z.strictObject({
  tenantId: uuidV7,
  id: uuidV7,
  legalEntityId: uuidV7.nullable(),
  organizerUserId: uuidV7,
  title: z.string(),
  description: z.string().nullable(),
  startsAt: isoDatetime,
  endsAt: isoDatetime,
  timezone: z.string(),
  location: z.string().nullable(),
  videoMeetingUrl: z.string().nullable(),
  attendeeUserIds: z.array(uuidV7),
  status: calendarEventStatusSchema,
  createdAt: isoDatetime,
  updatedAt: isoDatetime,
});
export type CalendarEventRecord = z.infer<typeof calendarEventRecordSchema>;
