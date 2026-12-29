import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  createDocumentRequestSchema,
  createDocumentShareRequestSchema,
  createDocumentVersionRequestSchema,
  createFileObjectRequestSchema,
  createFolderRequestSchema,
  createRetentionHoldRequestSchema,
  decideDocumentApprovalRequestSchema,
  releaseRetentionHoldRequestSchema,
  requestDocumentApprovalRequestSchema,
  revokeDocumentShareRequestSchema,
  updateFileScanStatusRequestSchema,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyRequest } from 'fastify';
import { requireAuthenticatedSession } from '../common/auth-guard.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { SESSION_STORE, type SessionStore } from '../sessions/session.store.js';
import { DocumentsService } from './documents.service.js';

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
    throw new ContractValidationException(errors, 'Invalid documents payload');
  }
  return parsed.data;
}

function requireActiveTenant(tenantId: string | null): string {
  if (!tenantId) {
    throw new ContractValidationException(
      [{ field: 'activeTenantId', code: 'TENANT_REQUIRED', message: 'Switch to a tenant first' }],
      'Active tenant is required',
    );
  }
  return tenantId;
}

function parseShareAccessBody(body: unknown): { tokenHash: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ContractValidationException(
      [{ field: 'body', code: 'invalid_type', message: 'Expected object body' }],
      'Invalid share access payload',
    );
  }
  const tokenHash = (body as { tokenHash?: unknown }).tokenHash;
  if (typeof tokenHash !== 'string' || !/^[a-fA-F0-9]{64}$/.test(tokenHash.trim())) {
    throw new ContractValidationException(
      [
        {
          field: 'tokenHash',
          code: 'invalid_string',
          message: 'tokenHash must be a 64-character SHA-256 hex digest',
        },
      ],
      'Invalid share access payload',
    );
  }
  return { tokenHash: tokenHash.trim() };
}

@Controller('api/v1/documents')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    @Inject(SESSION_STORE) private readonly sessions: SessionStore,
  ) {}

  @Post('folders')
  @HttpCode(HttpStatus.CREATED)
  async createFolder(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createFolderRequestSchema, body);
    return this.documents.createFolder(tenantId, input);
  }

  @Get('folders')
  async listFolders(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireActiveTenant(session.activeTenantId);
    return { items: this.documents.listFolders(tenantId) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createDocument(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createDocumentRequestSchema, body);
    return this.documents.createDocument(tenantId, session.userId, input);
  }

  @Get()
  async listDocuments(@Req() req: FastifyRequest) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireActiveTenant(session.activeTenantId);
    return { items: this.documents.listDocuments(tenantId) };
  }

  @Post('file-objects')
  @HttpCode(HttpStatus.CREATED)
  async registerFileObject(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createFileObjectRequestSchema, body);
    return this.documents.registerFileObject(tenantId, session.userId, input);
  }

  @Patch('file-objects/:fileObjectId/scan')
  async updateFileScanStatus(
    @Req() req: FastifyRequest,
    @Param('fileObjectId') fileObjectId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(updateFileScanStatusRequestSchema, body);
    return this.documents.updateFileScanStatus(tenantId, fileObjectId, input);
  }

  @Post('versions')
  @HttpCode(HttpStatus.CREATED)
  async createDocumentVersion(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createDocumentVersionRequestSchema, body);
    return this.documents.createDocumentVersion(tenantId, session.userId, input);
  }

  @Post('shares')
  @HttpCode(HttpStatus.CREATED)
  async createDocumentShare(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createDocumentShareRequestSchema, body);
    return this.documents.createDocumentShare(tenantId, session.userId, input);
  }

  @Post('shares/:shareId/access')
  @HttpCode(HttpStatus.OK)
  async accessDocumentShare(
    @Req() req: FastifyRequest,
    @Param('shareId') shareId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const { tokenHash } = parseShareAccessBody(body);
    return this.documents.accessDocumentShare(tenantId, shareId, tokenHash);
  }

  @Post('shares/:shareId/revoke')
  @HttpCode(HttpStatus.OK)
  async revokeDocumentShare(
    @Req() req: FastifyRequest,
    @Param('shareId') shareId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(revokeDocumentShareRequestSchema, body);
    return this.documents.revokeDocumentShare(tenantId, shareId, input);
  }

  @Post('approvals')
  @HttpCode(HttpStatus.CREATED)
  async requestApproval(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(requestDocumentApprovalRequestSchema, body);
    return this.documents.requestApproval(tenantId, input);
  }

  @Post('approvals/:approvalId/decide')
  @HttpCode(HttpStatus.OK)
  async decideApproval(
    @Req() req: FastifyRequest,
    @Param('approvalId') approvalId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(decideDocumentApprovalRequestSchema, body);
    return this.documents.decideApproval(tenantId, approvalId, session.userId, input);
  }

  @Post('retention-holds')
  @HttpCode(HttpStatus.CREATED)
  async createRetentionHold(@Req() req: FastifyRequest, @Body() body: unknown) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(createRetentionHoldRequestSchema, body);
    return this.documents.createRetentionHold(tenantId, session.userId, input);
  }

  @Post('retention-holds/:holdId/release')
  @HttpCode(HttpStatus.OK)
  async releaseRetentionHold(
    @Req() req: FastifyRequest,
    @Param('holdId') holdId: string,
    @Body() body: unknown,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    const input = parseContract(releaseRetentionHoldRequestSchema, body);
    return this.documents.releaseRetentionHold(tenantId, holdId, input);
  }

  @Get(':documentId')
  async getDocument(@Req() req: FastifyRequest, @Param('documentId') documentId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireActiveTenant(session.activeTenantId);
    return this.documents.getDocument(tenantId, documentId);
  }

  @Get(':documentId/versions')
  async listDocumentVersions(@Req() req: FastifyRequest, @Param('documentId') documentId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireActiveTenant(session.activeTenantId);
    return { items: this.documents.listDocumentVersions(tenantId, documentId) };
  }

  @Get(':documentId/versions/:versionId/download')
  async downloadDocumentVersion(
    @Req() req: FastifyRequest,
    @Param('documentId') documentId: string,
    @Param('versionId') versionId: string,
  ) {
    const { session } = await requireAuthenticatedSession(req, this.sessions);
    const tenantId = requireActiveTenant(session.activeTenantId);
    return this.documents.downloadDocumentVersion(tenantId, documentId, versionId);
  }

  @Delete(':documentId')
  @HttpCode(HttpStatus.OK)
  async deleteDocument(@Req() req: FastifyRequest, @Param('documentId') documentId: string) {
    const { session } = await requireAuthenticatedSession(req, this.sessions, { requireCsrf: true });
    const tenantId = requireActiveTenant(session.activeTenantId);
    return this.documents.deleteDocument(tenantId, session.userId, documentId);
  }
}
