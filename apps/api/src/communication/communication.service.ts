import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AddChannelMemberRequest,
  AnnouncementRecord,
  CalendarEventRecord,
  ChannelMemberRecord,
  ChannelRecord,
  CreateAnnouncementRequest,
  CreateCalendarEventRequest,
  CreateChannelRequest,
  CreateMessageRequest,
  CreateNotificationRequest,
  MessageRecord,
  NotificationDeliveryChannel,
  NotificationPreferenceRecord,
  NotificationRecord,
  RevokeChannelMemberRequest,
  UpsertNotificationPreferenceRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface FanoutNotificationInput {
  readonly channelId: string;
  readonly category: string;
  readonly deliveryChannel: NotificationDeliveryChannel;
  readonly title: string;
  readonly body: string;
  readonly resourceType?: string | null;
  readonly resourceId?: string | null;
  readonly excludeUserId?: string;
}

@Injectable()
export class CommunicationService {
  private readonly channels = new Map<string, ChannelRecord>();
  private readonly channelMembers = new Map<string, ChannelMemberRecord>();
  private readonly messages = new Map<string, MessageRecord>();
  private readonly messageIdem = new Map<string, MessageRecord>();
  private readonly announcements = new Map<string, AnnouncementRecord>();
  private readonly notifications = new Map<string, NotificationRecord>();
  private readonly notificationIdem = new Map<string, NotificationRecord>();
  private readonly preferences = new Map<string, NotificationPreferenceRecord>();
  private readonly calendarEvents = new Map<string, CalendarEventRecord>();

  createChannel(tenantId: string, userId: string, input: CreateChannelRequest): ChannelRecord {
    for (const c of this.channels.values()) {
      if (c.tenantId === tenantId && c.slug === input.slug) {
        throw new ConflictException(`Channel slug "${input.slug}" already exists`);
      }
    }

    const now = new Date().toISOString();
    const channel: ChannelRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId ?? null,
      name: input.name,
      slug: input.slug,
      channelType: input.channelType,
      description: input.description ?? null,
      isArchived: false,
      createdByUserId: userId,
      createdAt: now,
      updatedAt: now,
    };
    this.channels.set(channel.id, channel);

    // Creator becomes active owner member
    const ownerMember: ChannelMemberRecord = {
      tenantId,
      id: generateUuidV7(),
      channelId: channel.id,
      userId,
      role: 'owner',
      revokedAt: null,
      joinedAt: now,
    };
    this.channelMembers.set(ownerMember.id, ownerMember);

    return channel;
  }

  listChannels(tenantId: string): ChannelRecord[] {
    return Array.from(this.channels.values()).filter((c) => c.tenantId === tenantId);
  }

  addChannelMember(tenantId: string, input: AddChannelMemberRequest): ChannelMemberRecord {
    this.requireChannel(tenantId, input.channelId);

    for (const m of this.channelMembers.values()) {
      if (m.tenantId === tenantId && m.channelId === input.channelId && m.userId === input.userId) {
        if (m.revokedAt === null) {
          throw new ConflictException('User is already an active member of this channel');
        }
        const reactivated: ChannelMemberRecord = {
          ...m,
          role: input.role,
          revokedAt: null,
          joinedAt: new Date().toISOString(),
        };
        this.channelMembers.set(reactivated.id, reactivated);
        return reactivated;
      }
    }

    const member: ChannelMemberRecord = {
      tenantId,
      id: generateUuidV7(),
      channelId: input.channelId,
      userId: input.userId,
      role: input.role,
      revokedAt: null,
      joinedAt: new Date().toISOString(),
    };
    this.channelMembers.set(member.id, member);
    return member;
  }

  revokeChannelMember(
    tenantId: string,
    channelId: string,
    userId: string,
    input: RevokeChannelMemberRequest,
  ): ChannelMemberRecord {
    this.requireChannel(tenantId, channelId);
    for (const m of this.channelMembers.values()) {
      if (m.tenantId === tenantId && m.channelId === channelId && m.userId === userId) {
        const revoked: ChannelMemberRecord = {
          ...m,
          revokedAt: m.revokedAt ?? input.revokedAt ?? new Date().toISOString(),
        };
        this.channelMembers.set(revoked.id, revoked);
        return revoked;
      }
    }
    throw new NotFoundException('Channel member not found');
  }

  listActiveChannelMembers(tenantId: string, channelId: string): ChannelMemberRecord[] {
    this.requireChannel(tenantId, channelId);
    return Array.from(this.channelMembers.values()).filter(
      (m) => m.tenantId === tenantId && m.channelId === channelId && m.revokedAt === null,
    );
  }

  postMessage(
    tenantId: string,
    senderUserId: string,
    input: CreateMessageRequest,
  ): { message: MessageRecord; fanoutRecipients: string[] } {
    const channel = this.requireChannel(tenantId, input.channelId);
    this.assertActiveChannelMember(tenantId, channel.id, senderUserId);

    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.messageIdem.get(idemKey);
    if (existing) {
      return {
        message: existing,
        fanoutRecipients: this.computeAuthorizedFanoutRecipients(
          tenantId,
          channel.id,
          'channel_messages',
          'in_app',
          senderUserId,
        ),
      };
    }

    if (input.parentMessageId) {
      const parent = this.messages.get(input.parentMessageId);
      if (!parent || parent.tenantId !== tenantId || parent.channelId !== channel.id) {
        throw new NotFoundException('Parent message not found in channel');
      }
    }

    const message: MessageRecord = {
      tenantId,
      id: generateUuidV7(),
      channelId: channel.id,
      parentMessageId: input.parentMessageId ?? null,
      senderUserId,
      body: input.body,
      attachmentDocumentIds: [...input.attachmentDocumentIds],
      idempotencyKey: input.idempotencyKey,
      editedAt: null,
      deletedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.messages.set(message.id, message);
    this.messageIdem.set(idemKey, message);

    const fanoutRecipients = this.fanoutChannelNotification(tenantId, {
      channelId: channel.id,
      category: 'channel_messages',
      deliveryChannel: 'in_app',
      title: `New message in ${channel.name}`,
      body: input.body.slice(0, 240),
      resourceType: 'channel_message',
      resourceId: message.id,
      excludeUserId: senderUserId,
    }).map((n) => n.recipientUserId);

    return { message, fanoutRecipients };
  }

  listChannelMessages(tenantId: string, channelId: string, actorUserId: string): MessageRecord[] {
    const channel = this.requireChannel(tenantId, channelId);
    if (channel.channelType !== 'public') {
      this.assertActiveChannelMember(tenantId, channel.id, actorUserId);
    } else {
      // Even on public channels, explicitly revoked members are blocked.
      this.assertNotRevokedMember(tenantId, channel.id, actorUserId);
    }

    return Array.from(this.messages.values())
      .filter((m) => m.tenantId === tenantId && m.channelId === channelId && m.deletedAt === null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  createAnnouncement(
    tenantId: string,
    userId: string,
    input: CreateAnnouncementRequest,
  ): AnnouncementRecord {
    if (input.channelId) {
      this.requireChannel(tenantId, input.channelId);
    }

    const announcement: AnnouncementRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId ?? null,
      channelId: input.channelId ?? null,
      title: input.title,
      body: input.body,
      priority: input.priority,
      publishedByUserId: userId,
      publishedAt: input.publishedAt ?? new Date().toISOString(),
      expiresAt: input.expiresAt ?? null,
      createdAt: new Date().toISOString(),
    };
    this.announcements.set(announcement.id, announcement);
    return announcement;
  }

  listAnnouncements(tenantId: string): AnnouncementRecord[] {
    return Array.from(this.announcements.values()).filter((a) => a.tenantId === tenantId);
  }

  createNotification(tenantId: string, input: CreateNotificationRequest): NotificationRecord {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.notificationIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const notification: NotificationRecord = {
      tenantId,
      id: generateUuidV7(),
      recipientUserId: input.recipientUserId,
      channel: input.channel,
      title: input.title,
      body: input.body,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
      status: 'sent',
      readAt: null,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date().toISOString(),
    };
    this.notifications.set(notification.id, notification);
    this.notificationIdem.set(idemKey, notification);
    return notification;
  }

  fanoutChannelNotification(tenantId: string, input: FanoutNotificationInput): NotificationRecord[] {
    const recipients = this.computeAuthorizedFanoutRecipients(
      tenantId,
      input.channelId,
      input.category,
      input.deliveryChannel,
      input.excludeUserId,
    );

    const dispatched: NotificationRecord[] = [];
    for (const userId of recipients) {
      const notif = this.createNotification(tenantId, {
        recipientUserId: userId,
        channel: input.deliveryChannel,
        title: input.title,
        body: input.body,
        resourceType: input.resourceType ?? null,
        resourceId: input.resourceId ?? null,
        idempotencyKey: `fanout:${input.channelId}:${input.resourceId ?? generateUuidV7()}:${userId}:${input.deliveryChannel}`,
      });
      dispatched.push(notif);
    }
    return dispatched;
  }

  listNotificationsForUser(tenantId: string, userId: string): NotificationRecord[] {
    return Array.from(this.notifications.values()).filter(
      (n) => n.tenantId === tenantId && n.recipientUserId === userId,
    );
  }

  markNotificationRead(
    tenantId: string,
    notificationId: string,
    actorUserId: string,
  ): NotificationRecord {
    const notif = this.notifications.get(notificationId);
    if (!notif || notif.tenantId !== tenantId) {
      throw new NotFoundException('Notification not found');
    }
    if (notif.recipientUserId !== actorUserId) {
      throw new ForbiddenException('Cannot mark another user notification as read');
    }
    const updated: NotificationRecord = {
      ...notif,
      status: 'read',
      readAt: notif.readAt ?? new Date().toISOString(),
    };
    this.notifications.set(updated.id, updated);
    return updated;
  }

  upsertNotificationPreference(
    tenantId: string,
    input: UpsertNotificationPreferenceRequest,
  ): NotificationPreferenceRecord {
    const key = `${tenantId}:${input.userId}:${input.category}`;
    const existing = this.preferences.get(key);
    const pref: NotificationPreferenceRecord = {
      tenantId,
      id: existing?.id ?? generateUuidV7(),
      userId: input.userId,
      category: input.category,
      inAppEnabled: input.inAppEnabled,
      emailEnabled: input.emailEnabled,
      smsEnabled: input.smsEnabled,
      pushEnabled: input.pushEnabled,
      digestFrequency: input.digestFrequency,
      updatedAt: new Date().toISOString(),
    };
    this.preferences.set(key, pref);
    return pref;
  }

  listNotificationPreferences(tenantId: string, userId: string): NotificationPreferenceRecord[] {
    return Array.from(this.preferences.values()).filter(
      (p) => p.tenantId === tenantId && p.userId === userId,
    );
  }

  createCalendarEvent(
    tenantId: string,
    organizerUserId: string,
    input: CreateCalendarEventRequest,
  ): CalendarEventRecord {
    const now = new Date().toISOString();
    const event: CalendarEventRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId ?? null,
      organizerUserId,
      title: input.title,
      description: input.description ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      timezone: input.timezone,
      location: input.location ?? null,
      videoMeetingUrl: input.videoMeetingUrl ?? null,
      attendeeUserIds: [...input.attendeeUserIds],
      status: 'scheduled',
      createdAt: now,
      updatedAt: now,
    };
    this.calendarEvents.set(event.id, event);
    return event;
  }

  listCalendarEvents(tenantId: string): CalendarEventRecord[] {
    return Array.from(this.calendarEvents.values()).filter((e) => e.tenantId === tenantId);
  }

  private computeAuthorizedFanoutRecipients(
    tenantId: string,
    channelId: string,
    category: string,
    deliveryChannel: NotificationDeliveryChannel,
    excludeUserId?: string,
  ): string[] {
    const activeMembers = this.listActiveChannelMembers(tenantId, channelId);
    const recipients: string[] = [];

    for (const member of activeMembers) {
      if (excludeUserId && member.userId === excludeUserId) {
        continue;
      }
      if (!this.isDeliveryAllowedByPreference(tenantId, member.userId, category, deliveryChannel)) {
        continue;
      }
      recipients.push(member.userId);
    }

    return recipients;
  }

  private isDeliveryAllowedByPreference(
    tenantId: string,
    userId: string,
    category: string,
    deliveryChannel: NotificationDeliveryChannel,
  ): boolean {
    const pref = this.preferences.get(`${tenantId}:${userId}:${category}`);
    if (!pref) {
      return true;
    }
    if (pref.digestFrequency === 'off') {
      return false;
    }
    switch (deliveryChannel) {
      case 'in_app':
        return pref.inAppEnabled;
      case 'email':
        return pref.emailEnabled;
      case 'sms':
        return pref.smsEnabled;
      case 'push':
        return pref.pushEnabled;
    }
  }

  private requireChannel(tenantId: string, channelId: string): ChannelRecord {
    const channel = this.channels.get(channelId);
    if (!channel || channel.tenantId !== tenantId) {
      throw new NotFoundException('Channel not found');
    }
    return channel;
  }

  private assertActiveChannelMember(tenantId: string, channelId: string, userId: string): void {
    let found: ChannelMemberRecord | undefined;
    for (const m of this.channelMembers.values()) {
      if (m.tenantId === tenantId && m.channelId === channelId && m.userId === userId) {
        found = m;
        break;
      }
    }
    if (!found) {
      throw new ForbiddenException({
        code: 'CHANNEL_MEMBERSHIP_REQUIRED',
        message: 'User is not a member of this channel',
      });
    }
    if (found.revokedAt !== null) {
      throw new ForbiddenException({
        code: 'CHANNEL_ACCESS_REVOKED',
        message: 'Channel membership has been revoked',
      });
    }
  }

  private assertNotRevokedMember(tenantId: string, channelId: string, userId: string): void {
    for (const m of this.channelMembers.values()) {
      if (
        m.tenantId === tenantId &&
        m.channelId === channelId &&
        m.userId === userId &&
        m.revokedAt !== null
      ) {
        throw new ForbiddenException({
          code: 'CHANNEL_ACCESS_REVOKED',
          message: 'Channel membership has been revoked',
        });
      }
    }
  }
}
