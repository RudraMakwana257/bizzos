import {
  createCalendarEventRequestSchema,
  createChannelRequestSchema,
  createMessageRequestSchema,
  upsertNotificationPreferenceRequestSchema,
  type CalendarEventStatus,
  type ChannelType,
  type NotificationDigestFrequency,
} from '@bizzos/contracts';
import {
  sanitizeSafeUrl,
  type ChannelAnnouncement,
  type ChannelMember,
  type ChannelMessage,
  type NotificationPreferences,
} from '@bizzos/ui';

export type CommunicationViewerRole = 'channel_admin' | 'member' | 'guest';

export interface WorkspaceChannelItem {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly channelType: ChannelType;
  readonly topic: string;
  readonly announcement: ChannelAnnouncement | null;
  readonly members: readonly ChannelMember[];
  readonly messages: readonly ChannelMessage[];
}

export interface WorkspaceCalendarEvent {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly timezone: string;
  readonly location: string | null;
  readonly videoMeetingUrl: string | null;
  readonly status: CalendarEventStatus;
}

export function getAuthorizedRoster(members: readonly ChannelMember[]): readonly ChannelMember[] {
  return members.filter((member) => member.authorized !== false);
}

export function validateChannelCreation(input: {
  readonly legalEntityId?: string | null;
  readonly name: string;
  readonly slug: string;
  readonly channelType?: ChannelType;
  readonly description?: string;
}) {
  return createChannelRequestSchema.safeParse(input);
}

export function validateChannelMessage(input: {
  readonly channelId: string;
  readonly body: string;
  readonly idempotencyKey: string;
}) {
  return createMessageRequestSchema.safeParse(input);
}

export function validateNotificationPreferenceUpdate(input: {
  readonly userId: string;
  readonly category: string;
  readonly preferences: NotificationPreferences;
  readonly digestFrequency: NotificationDigestFrequency;
}) {
  return upsertNotificationPreferenceRequestSchema.safeParse({
    userId: input.userId,
    category: input.category,
    inAppEnabled: input.preferences.inApp,
    emailEnabled: input.preferences.email,
    smsEnabled: Boolean(input.preferences.sms),
    pushEnabled: false,
    digestFrequency: input.digestFrequency,
  });
}

export function validateCalendarEvent(input: {
  readonly legalEntityId?: string | null;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly timezone?: string;
  readonly location?: string;
  readonly videoMeetingUrl?: string | null;
}) {
  return createCalendarEventRequestSchema.safeParse(input);
}

export function sanitizeMeetingUrl(rawUrl: string | null | undefined): string {
  return sanitizeSafeUrl(rawUrl);
}

export function toCommunicationViewState(
  viewerRole: CommunicationViewerRole,
  isLoading: boolean,
  errorMessage: string | null,
  channels: readonly WorkspaceChannelItem[],
): 'ready' | 'loading' | 'empty' | 'error' | 'permission-denied' {
  if (viewerRole === 'guest') {
    return 'permission-denied';
  }
  if (isLoading) {
    return 'loading';
  }
  if (errorMessage) {
    return 'error';
  }
  if (channels.length === 0) {
    return 'empty';
  }
  return 'ready';
}
