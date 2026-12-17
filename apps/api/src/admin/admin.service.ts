import { createHash } from 'node:crypto';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { ProductKind } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export type JitSupportScope = 'read_diagnostics' | 'read_billing';

export interface JitSupportGrant {
  readonly grantId: string;
  readonly operatorId: string;
  readonly tenantId: string;
  readonly caseId: string;
  readonly reason: string;
  readonly allowedScope: JitSupportScope;
  readonly grantedAt: Date;
  readonly expiresAt: Date;
  revokedAt: Date | null;
}

export interface TenantLifecycleRecord {
  readonly tenantId: string;
  status: 'active' | 'suspended';
  reason: string;
  updatedByOperatorId: string;
  updatedAt: Date;
}

export interface TrialExtensionRecord {
  readonly overrideId: string;
  readonly tenantId: string;
  readonly productKind: ProductKind;
  readonly extendDays: number;
  readonly reason: string;
  readonly operatorId: string;
  readonly appliedAt: Date;
}

export interface AdminAuditEvent {
  readonly seq: number;
  readonly eventId: string;
  readonly operatorId: string;
  readonly tenantId: string;
  readonly caseId: string | null;
  readonly action: string;
  readonly outcome: 'allowed' | 'denied';
  readonly reason: string;
  readonly occurredAt: string;
  readonly prevHash: string;
  readonly entryHash: string;
}

@Injectable()
export class AdminService {
  private readonly grants = new Map<string, JitSupportGrant>();
  private readonly tenantLifecycle = new Map<string, TenantLifecycleRecord>();
  private readonly trialExtensions: TrialExtensionRecord[] = [];
  private readonly auditLog: AdminAuditEvent[] = [];

  private appendAudit(params: {
    operatorId: string;
    tenantId: string;
    caseId?: string | null;
    action: string;
    outcome: 'allowed' | 'denied';
    reason: string;
  }): AdminAuditEvent {
    const seq = this.auditLog.length + 1;
    const prevHash = this.auditLog[this.auditLog.length - 1]?.entryHash ?? 'GENESIS';
    const eventId = generateUuidV7();
    const occurredAt = new Date().toISOString();
    const caseId = params.caseId ?? null;

    const canonical = JSON.stringify({
      seq,
      eventId,
      operatorId: params.operatorId,
      tenantId: params.tenantId,
      caseId,
      action: params.action,
      outcome: params.outcome,
      reason: params.reason,
      occurredAt,
      prevHash,
    });
    const entryHash = createHash('sha256').update(canonical, 'utf8').digest('hex');

    const entry: AdminAuditEvent = {
      seq,
      eventId,
      operatorId: params.operatorId,
      tenantId: params.tenantId,
      caseId,
      action: params.action,
      outcome: params.outcome,
      reason: params.reason,
      occurredAt,
      prevHash,
      entryHash,
    };
    this.auditLog.push(entry);
    return entry;
  }

  grantJitSupportAccess(params: {
    operatorId: string;
    tenantId: string;
    caseId: string;
    reason: string;
    ttlMinutes: number;
    allowedScope: JitSupportScope;
    now?: Date;
  }): JitSupportGrant {
    const grantedAt = params.now ?? new Date();
    const expiresAt = new Date(grantedAt.getTime() + params.ttlMinutes * 60 * 1000);
    const grant: JitSupportGrant = {
      grantId: generateUuidV7(),
      operatorId: params.operatorId,
      tenantId: params.tenantId,
      caseId: params.caseId,
      reason: params.reason,
      allowedScope: params.allowedScope,
      grantedAt,
      expiresAt,
      revokedAt: null,
    };
    this.grants.set(grant.grantId, grant);

    this.appendAudit({
      operatorId: params.operatorId,
      tenantId: params.tenantId,
      caseId: params.caseId,
      action: 'admin.jit_support.grant',
      outcome: 'allowed',
      reason: params.reason,
    });

    return grant;
  }

  readCaseScopedDiagnostics(params: {
    operatorId: string;
    grantId: string;
    tenantId: string;
    now?: Date;
  }): {
    grantId: string;
    caseId: string;
    tenantId: string;
    scope: JitSupportScope;
    lifecycleStatus: 'active' | 'suspended';
    note: string;
  } {
    const grant = this.grants.get(params.grantId);
    if (!grant) {
      throw new NotFoundException({
        code: 'JIT_GRANT_NOT_FOUND',
        message: 'JIT support grant not found',
      });
    }
    if (grant.operatorId !== params.operatorId || grant.tenantId !== params.tenantId) {
      this.appendAudit({
        operatorId: params.operatorId,
        tenantId: params.tenantId,
        caseId: grant.caseId,
        action: 'admin.jit_support.read',
        outcome: 'denied',
        reason: 'Operator or tenant mismatch',
      });
      throw new ForbiddenException({
        code: 'JIT_SCOPE_MISMATCH',
        message: 'JIT grant is not valid for this operator or tenant',
      });
    }
    const now = params.now ?? new Date();
    if (grant.revokedAt !== null || now.getTime() >= grant.expiresAt.getTime()) {
      this.appendAudit({
        operatorId: params.operatorId,
        tenantId: params.tenantId,
        caseId: grant.caseId,
        action: 'admin.jit_support.read',
        outcome: 'denied',
        reason: 'JIT grant expired or revoked',
      });
      throw new ForbiddenException({
        code: 'JIT_GRANT_EXPIRED',
        message: 'JIT support grant is expired or revoked',
      });
    }

    this.appendAudit({
      operatorId: params.operatorId,
      tenantId: params.tenantId,
      caseId: grant.caseId,
      action: 'admin.jit_support.read',
      outcome: 'allowed',
      reason: grant.reason,
    });

    const lifecycle = this.tenantLifecycle.get(params.tenantId);
    return {
      grantId: grant.grantId,
      caseId: grant.caseId,
      tenantId: grant.tenantId,
      scope: grant.allowedScope,
      lifecycleStatus: lifecycle?.status ?? 'active',
      note: 'Case-scoped read-only diagnostics; no standing impersonation or bulk export permitted.',
    };
  }

  revokeJitSupportAccess(operatorId: string, grantId: string): JitSupportGrant {
    const grant = this.grants.get(grantId);
    if (!grant) {
      throw new NotFoundException({
        code: 'JIT_GRANT_NOT_FOUND',
        message: 'JIT support grant not found',
      });
    }
    if (grant.revokedAt === null) {
      grant.revokedAt = new Date();
    }
    this.appendAudit({
      operatorId,
      tenantId: grant.tenantId,
      caseId: grant.caseId,
      action: 'admin.jit_support.revoke',
      outcome: 'allowed',
      reason: 'Explicit operator revocation',
    });
    return grant;
  }

  setTenantLifecycle(params: {
    operatorId: string;
    tenantId: string;
    status: 'active' | 'suspended';
    reason: string;
  }): TenantLifecycleRecord {
    const record: TenantLifecycleRecord = {
      tenantId: params.tenantId,
      status: params.status,
      reason: params.reason,
      updatedByOperatorId: params.operatorId,
      updatedAt: new Date(),
    };
    this.tenantLifecycle.set(params.tenantId, record);

    this.appendAudit({
      operatorId: params.operatorId,
      tenantId: params.tenantId,
      action: params.status === 'suspended' ? 'admin.tenant.suspend' : 'admin.tenant.reactivate',
      outcome: 'allowed',
      reason: params.reason,
    });

    return record;
  }

  extendTrial(params: {
    operatorId: string;
    tenantId: string;
    productKind: ProductKind;
    extendDays: number;
    reason: string;
  }): TrialExtensionRecord {
    const record: TrialExtensionRecord = {
      overrideId: generateUuidV7(),
      tenantId: params.tenantId,
      productKind: params.productKind,
      extendDays: params.extendDays,
      reason: params.reason,
      operatorId: params.operatorId,
      appliedAt: new Date(),
    };
    this.trialExtensions.push(record);

    this.appendAudit({
      operatorId: params.operatorId,
      tenantId: params.tenantId,
      action: 'admin.trial.extend',
      outcome: 'allowed',
      reason: `${params.productKind} +${String(params.extendDays)}d: ${params.reason}`,
    });

    return record;
  }

  listAuditEvents(tenantId?: string): readonly AdminAuditEvent[] {
    if (!tenantId) {
      return [...this.auditLog];
    }
    return this.auditLog.filter((e) => e.tenantId === tenantId);
  }

  verifyAuditChain(): boolean {
    let expectedPrev = 'GENESIS';
    for (const entry of this.auditLog) {
      if (entry.prevHash !== expectedPrev) {
        return false;
      }
      const canonical = JSON.stringify({
        seq: entry.seq,
        eventId: entry.eventId,
        operatorId: entry.operatorId,
        tenantId: entry.tenantId,
        caseId: entry.caseId,
        action: entry.action,
        outcome: entry.outcome,
        reason: entry.reason,
        occurredAt: entry.occurredAt,
        prevHash: entry.prevHash,
      });
      const recomputed = createHash('sha256').update(canonical, 'utf8').digest('hex');
      if (recomputed !== entry.entryHash) {
        return false;
      }
      expectedPrev = entry.entryHash;
    }
    return true;
  }
}
