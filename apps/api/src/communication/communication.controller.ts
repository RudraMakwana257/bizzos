import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import {
  addChannelMemberRequestSchema,
  createAnnouncementRequestSchema,
  createCalendarEventRequestSchema,
  createChannelRequestSchema,
  createMessageRequestSchema,
  createNotificationRequestSchema,
  revokeChannelMemberRequestSchema,
  upsertNotificationPreferenceRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { CommunicationService } from './communication.service.js';

interface SafeParseSchema<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | {
        success: false;
        error: {
          issues: readonly {
            path: readonly (string | number)[];
            code: string;
            message: string;
            keys?: readonly unknown[];
          }[];
        };
      };
}

function parseContract<T>(schema: SafeParseSchema<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const errors: ProblemDetailsFieldError[] = parsed.error.issues.map((issue) => ({
      field:
        issue.path.length > 0
          ? issue.path.join('.')
          : Array.isArray(issue.keys)
            ? issue.keys.map(String).join(', ')
            : 'body',
      code: issue.code,
      message: issue.message,
    }));
    throw new ContractValidationException(errors, 'Invalid communication payload');
  }
  return parsed.data;
}

function requireWorkspaceTenant(audience: string, tenantId: string | null): string {
  if (audience !== 'workspace') {
    throw new ForbiddenException({
      code: 'AUDIENCE_FORBIDDEN',
      message: 'Workspace audience is required for internal communication endpoints',
    });
  }
  if (!tenantId) {
    throw new ContractValidationException(
      [{ field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Switch to a tenant first' }],
      'Active tenant is required',
    );
  }
  return tenantId;
}

@Controller('api/v1/communication')
export class CommunicationController {
  constructor(
    private readonly communication: CommunicationService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('channels')
  @HttpCode(HttpStatus.CREATED)
  async createChannel(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createChannelRequestSchema, body);
    return this.communication.createChannel(tenantId, session.userId, input);
  }

  @Get('channels')
  async listChannels(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.communication.listChannels(tenantId) };
  }

  @Post('channels/members')
  @HttpCode(HttpStatus.CREATED)
  async addChannelMember(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(addChannelMemberRequestSchema, body);
    return this.communication.addChannelMember(tenantId, input);
  }

  @Post('channels/:channelId/members/:userId/revoke')
  @HttpCode(HttpStatus.OK)
  async revokeChannelMember(
    @Req() req: FastifyRequest,
    @Param('channelId') channelId: string,
    @Param('userId') userId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(revokeChannelMemberRequestSchema, body);
    return this.communication.revokeChannelMember(tenantId, channelId, userId, input);
  }

  @Post('messages')
  @HttpCode(HttpStatus.CREATED)
  async postMessage(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createMessageRequestSchema, body);
    return this.communication.postMessage(tenantId, session.userId, input);
  }

  @Get('channels/:channelId/messages')
  async listChannelMessages(@Req() req: FastifyRequest, @Param('channelId') channelId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.communication.listChannelMessages(tenantId, channelId, session.userId) };
  }

  @Post('announcements')
  @HttpCode(HttpStatus.CREATED)
  async createAnnouncement(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createAnnouncementRequestSchema, body);
    return this.communication.createAnnouncement(tenantId, session.userId, input);
  }

  @Get('announcements')
  async listAnnouncements(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.communication.listAnnouncements(tenantId) };
  }

  @Post('notifications')
  @HttpCode(HttpStatus.CREATED)
  async createNotification(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createNotificationRequestSchema, body);
    return this.communication.createNotification(tenantId, input);
  }

  @Get('notifications')
  async listMyNotifications(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.communication.listNotificationsForUser(tenantId, session.userId) };
  }

  @Post('notifications/:notificationId/read')
  @HttpCode(HttpStatus.OK)
  async markNotificationRead(
    @Req() req: FastifyRequest,
    @Param('notificationId') notificationId: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return this.communication.markNotificationRead(tenantId, notificationId, session.userId);
  }

  @Post('notification-preferences')
  @HttpCode(HttpStatus.OK)
  async upsertNotificationPreference(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(upsertNotificationPreferenceRequestSchema, body);
    return this.communication.upsertNotificationPreference(tenantId, input);
  }

  @Get('notification-preferences')
  async listNotificationPreferences(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.communication.listNotificationPreferences(tenantId, session.userId) };
  }

  @Post('calendar-events')
  @HttpCode(HttpStatus.CREATED)
  async createCalendarEvent(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    const input = parseContract(createCalendarEventRequestSchema, body);
    return this.communication.createCalendarEvent(tenantId, session.userId, input);
  }

  @Get('calendar-events')
  async listCalendarEvents(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireWorkspaceTenant(session.audience, session.activeTenantId);
    return { items: this.communication.listCalendarEvents(tenantId) };
  }
}
