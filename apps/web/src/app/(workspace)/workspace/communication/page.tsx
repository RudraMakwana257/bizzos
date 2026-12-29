'use client';

import { useState, type SyntheticEvent } from 'react';
import type { ChannelType, NotificationDigestFrequency } from '@bizzos/contracts';
import {
  Banner,
  Button,
  ChannelThreadView,
  Input,
  Select,
  StateView,
  type NotificationPreferences,
} from '@bizzos/ui';
import {
  getAuthorizedRoster,
  sanitizeMeetingUrl,
  toCommunicationViewState,
  validateCalendarEvent,
  validateChannelCreation,
  validateChannelMessage,
  type CommunicationViewerRole,
  type WorkspaceCalendarEvent,
  type WorkspaceChannelItem,
} from './communication-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';

const INITIAL_CHANNELS: readonly WorkspaceChannelItem[] = [
  {
    id: '0193a8b2-6200-7000-8000-000000000001',
    name: '#finance-close',
    slug: 'finance-close',
    channelType: 'private',
    topic: 'Month-end close, GST reconciliation, and audit sign-off',
    announcement: {
      title: 'FY26 Close Freeze',
      body: 'Journal postings lock at 18:00 IST on 31 Dec.',
      postedBy: 'Controller',
    },
    members: [
      { id: 'm1', name: 'Asha Patel', role: 'Owner', authorized: true },
      { id: 'm2', name: 'Rohan Mehta', role: 'Member', authorized: true },
      { id: 'm3', name: 'Revoked Contractor', role: 'Guest', authorized: false },
    ],
    messages: [
      {
        id: 'msg-1',
        authorName: 'Asha Patel',
        authorRole: 'Controller',
        body: 'Trial balance reconciliation uploaded to Statutory & Audit folder.',
        createdAt: '2026-12-28T11:00:00Z',
      },
    ],
  },
  {
    id: '0193a8b2-6200-7000-8000-000000000002',
    name: '#company-announcements',
    slug: 'company-announcements',
    channelType: 'announcement',
    topic: 'Tenant-wide operational notices',
    announcement: null,
    members: [{ id: 'm1', name: 'Asha Patel', role: 'Owner', authorized: true }],
    messages: [],
  },
];

const INITIAL_EVENTS: readonly WorkspaceCalendarEvent[] = [
  {
    id: 'evt-1',
    title: 'FY26 Statutory Audit Kickoff',
    startsAt: '2026-12-30T10:00:00Z',
    endsAt: '2026-12-30T11:00:00Z',
    timezone: 'Asia/Kolkata',
    location: 'Boardroom A',
    videoMeetingUrl: 'https://meet.bizzos.example/fy26-audit',
    status: 'scheduled',
  },
];

export default function CommunicationWorkspacePage() {
  const [viewerRole, setViewerRole] = useState<CommunicationViewerRole>('channel_admin');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [channels, setChannels] = useState<readonly WorkspaceChannelItem[]>(INITIAL_CHANNELS);
  const [activeChannelId, setActiveChannelId] = useState<string>(INITIAL_CHANNELS[0]?.id ?? '');
  const [events, setEvents] = useState<readonly WorkspaceCalendarEvent[]>(INITIAL_EVENTS);

  const [prefs, setPrefs] = useState<NotificationPreferences>({
    inApp: true,
    email: true,
    sms: false,
    mentionsOnly: false,
  });
  const [digestFrequency, setDigestFrequency] =
    useState<NotificationDigestFrequency>('immediate');

  const [channelName, setChannelName] = useState('');
  const [channelSlug, setChannelSlug] = useState('');
  const [channelType, setChannelType] = useState<ChannelType>('private');

  const [eventTitle, setEventTitle] = useState('');
  const [eventStartsAt, setEventStartsAt] = useState('2026-12-31T10:00:00Z');
  const [eventEndsAt, setEventEndsAt] = useState('2026-12-31T11:00:00Z');
  const [eventMeetingUrl, setEventMeetingUrl] = useState('');

  const activeChannel =
    channels.find((c) => c.id === activeChannelId) ?? channels[0] ?? null;
  const viewState = toCommunicationViewState(viewerRole, isLoading, error, channels);

  function handleCreateChannel(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const parsed = validateChannelCreation({
      legalEntityId: LEGAL_ENTITY_ID,
      name: channelName,
      slug: channelSlug,
      channelType,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid channel configuration.');
      return;
    }
    const nextId = `0193a8b2-6200-7000-8000-${String(channels.length + 1).padStart(12, '0')}`;
    const created: WorkspaceChannelItem = {
      id: nextId,
      name: parsed.data.name,
      slug: parsed.data.slug,
      channelType: parsed.data.channelType,
      topic: 'Team channel',
      announcement: null,
      members: [{ id: 'm1', name: 'Asha Patel', role: 'Owner', authorized: true }],
      messages: [],
    };
    setChannels((prev) => [...prev, created]);
    setActiveChannelId(nextId);
    setChannelName('');
    setChannelSlug('');
    setError(null);
    setNotice(`Channel "${created.name}" created.`);
  }

  function handleSendMessage(body: string): void {
    if (!activeChannel) {
      return;
    }
    const parsed = validateChannelMessage({
      channelId: activeChannel.id,
      body,
      idempotencyKey: `msg-${String(Date.now())}`,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid message.');
      return;
    }
    setChannels((prev) =>
      prev.map((c) =>
        c.id === activeChannel.id
          ? {
              ...c,
              messages: [
                ...c.messages,
                {
                  id: `msg-${String(Date.now())}`,
                  authorName: 'Asha Patel',
                  authorRole: 'Owner',
                  body: parsed.data.body,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : c,
      ),
    );
    setError(null);
    setNotice(`Message posted to ${activeChannel.name}.`);
  }

  function handleCreateEvent(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const parsed = validateCalendarEvent({
      legalEntityId: LEGAL_ENTITY_ID,
      title: eventTitle,
      startsAt: eventStartsAt,
      endsAt: eventEndsAt,
      timezone: 'Asia/Kolkata',
      videoMeetingUrl: eventMeetingUrl.trim() ? eventMeetingUrl.trim() : null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid calendar event.');
      return;
    }
    const created: WorkspaceCalendarEvent = {
      id: `evt-${String(events.length + 1)}`,
      title: parsed.data.title,
      startsAt: parsed.data.startsAt,
      endsAt: parsed.data.endsAt,
      timezone: parsed.data.timezone,
      location: null,
      videoMeetingUrl: parsed.data.videoMeetingUrl ?? null,
      status: 'scheduled',
    };
    setEvents((prev) => [...prev, created]);
    setEventTitle('');
    setEventMeetingUrl('');
    setError(null);
    setNotice(`Calendar event "${created.title}" scheduled.`);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-950">Communication &amp; Calendar</h1>
          <p className="text-sm text-slate-600">
            Authorized channel threads, announcements, notification preferences, and scheduled events.
          </p>
        </div>
        <Select
          label="Role context"
          value={viewerRole}
          options={[
            { value: 'channel_admin', label: 'Channel Admin' },
            { value: 'member', label: 'Member' },
            { value: 'guest', label: 'Guest (Denied)' },
          ]}
          onChange={(e) => {
            setViewerRole(e.target.value as CommunicationViewerRole);
          }}
        />
      </header>

      {error ? (
        <Banner
          variant="error"
          title="Communication action blocked"
          description={error}
          onDismiss={() => {
            setError(null);
          }}
        />
      ) : null}

      {notice ? (
        <Banner
          variant="success"
          title="Updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      {viewState !== 'ready' ? (
        <StateView
          state={viewState}
          {...(viewState === 'error'
            ? {
                onAction: () => {
                  setError(null);
                  setIsLoading(false);
                },
              }
            : {})}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <aside className="space-y-4 lg:col-span-1">
            <nav
              aria-label="Communication channels"
              className="space-y-2 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Channels
              </h2>
              <ul className="space-y-1">
                {channels.map((ch) => (
                  <li key={ch.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChannelId(ch.id);
                      }}
                      className={[
                        'flex min-h-[44px] w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm font-medium',
                        activeChannel?.id === ch.id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-800 hover:bg-slate-100',
                      ].join(' ')}
                    >
                      <span className="truncate">{ch.name}</span>
                      <span className="text-xs opacity-80">{ch.channelType}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>

            <form
              onSubmit={handleCreateChannel}
              className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="text-sm font-semibold text-slate-950">New channel</h2>
              <Input
                label="Channel name"
                value={channelName}
                onChange={(e) => {
                  setChannelName(e.target.value);
                }}
                placeholder="e.g. #audit-2026"
              />
              <Input
                label="Channel slug"
                value={channelSlug}
                onChange={(e) => {
                  setChannelSlug(e.target.value);
                }}
                placeholder="audit-2026"
              />
              <Select
                label="Channel type"
                value={channelType}
                options={[
                  { value: 'private', label: 'Private' },
                  { value: 'public', label: 'Public' },
                  { value: 'announcement', label: 'Announcement' },
                ]}
                onChange={(e) => {
                  setChannelType(e.target.value as ChannelType);
                }}
              />
              <Button type="submit" variant="secondary" size="sm" className="w-full">
                Create channel
              </Button>
            </form>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <Select
                label="Notification digest"
                value={digestFrequency}
                options={[
                  { value: 'immediate', label: 'Immediate' },
                  { value: 'daily', label: 'Daily digest' },
                  { value: 'weekly', label: 'Weekly digest' },
                  { value: 'off', label: 'Off' },
                ]}
                onChange={(e) => {
                  setDigestFrequency(e.target.value as NotificationDigestFrequency);
                  setNotice(`Digest frequency set to ${e.target.value}.`);
                }}
              />
            </div>
          </aside>

          <div className="space-y-6 lg:col-span-3">
            {activeChannel ? (
              <ChannelThreadView
                channelName={activeChannel.name}
                channelTopic={activeChannel.topic}
                announcement={activeChannel.announcement}
                members={getAuthorizedRoster(activeChannel.members)}
                messages={activeChannel.messages}
                notificationPreferences={prefs}
                onToggleNotification={(key, nextValue) => {
                  setPrefs((prev) => ({ ...prev, [key]: nextValue }));
                  setNotice(`Notification preference "${key}" ${nextValue ? 'enabled' : 'disabled'}.`);
                }}
                onSendMessage={handleSendMessage}
                onDismissAnnouncement={() => {
                  setChannels((prev) =>
                    prev.map((c) =>
                      c.id === activeChannel.id ? { ...c, announcement: null } : c,
                    ),
                  );
                }}
              />
            ) : null}

            <section
              aria-label="Calendar events"
              className="space-y-4 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="text-base font-semibold text-slate-950">Calendar events</h2>
              <ul className="divide-y divide-slate-200">
                {events.map((evt) => {
                  const safeUrl = sanitizeMeetingUrl(evt.videoMeetingUrl);
                  return (
                    <li
                      key={evt.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-950">{evt.title}</p>
                        <p className="text-xs text-slate-600">
                          {evt.startsAt} → {evt.endsAt} ({evt.timezone}) · {evt.status}
                        </p>
                      </div>
                      {safeUrl !== '#' ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50"
                        >
                          Join meeting
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <form
                onSubmit={handleCreateEvent}
                className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2"
              >
                <Input
                  label="Event title"
                  value={eventTitle}
                  onChange={(e) => {
                    setEventTitle(e.target.value);
                  }}
                  placeholder="e.g. Monthly Close Review"
                />
                <Input
                  label="Video meeting URL"
                  value={eventMeetingUrl}
                  onChange={(e) => {
                    setEventMeetingUrl(e.target.value);
                  }}
                  placeholder="https://meet.bizzos.example/close"
                />
                <Input
                  label="Starts at (ISO)"
                  value={eventStartsAt}
                  onChange={(e) => {
                    setEventStartsAt(e.target.value);
                  }}
                />
                <Input
                  label="Ends at (ISO)"
                  value={eventEndsAt}
                  onChange={(e) => {
                    setEventEndsAt(e.target.value);
                  }}
                />
                <div className="sm:col-span-2">
                  <Button type="submit" variant="secondary" size="sm">
                    Schedule event
                  </Button>
                </div>
              </form>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
