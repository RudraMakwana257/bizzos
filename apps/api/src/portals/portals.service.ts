import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  CreateExternalMembershipRequest,
  CreatePortalConfigRequest,
  CreatePortalInvitationRequest,
  CreatePortalResourceGrantRequest,
  ExternalMembershipRecord,
  PortalConfigRecord,
  PortalInvitationRecord,
  PortalResourceGrantRecord,
  PortalResourceGrantScope,
  RevokeExternalMembershipRequest,
  RevokePortalResourceGrantRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

@Injectable()
export class PortalsService {
  private readonly configs = new Map<string, PortalConfigRecord>();
  private readonly invitations = new Map<string, PortalInvitationRecord>();
  private readonly memberships = new Map<string, ExternalMembershipRecord>();
  private readonly grants = new Map<string, PortalResourceGrantRecord>();

  createPortalConfig(tenantId: string, input: CreatePortalConfigRequest): PortalConfigRecord {
    for (const c of this.configs.values()) {
      if (c.tenantId === tenantId && c.slug === input.slug) {
        throw new ConflictException(`Portal slug "${input.slug}" already exists`);
      }
    }

    const now = new Date().toISOString();
    const config: PortalConfigRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId ?? null,
      stakeholderType: input.stakeholderType,
      slug: input.slug,
      isEnabled: input.isEnabled,
      branding: input.branding,
      allowedModules: [...input.allowedModules],
      createdAt: now,
      updatedAt: now,
    };
    this.configs.set(config.id, config);
    return config;
  }

  listPortalConfigs(tenantId: string): PortalConfigRecord[] {
    return Array.from(this.configs.values()).filter((c) => c.tenantId === tenantId);
  }

  createInvitation(
    tenantId: string,
    invitedByUserId: string,
    input: CreatePortalInvitationRequest,
    now: Date = new Date(),
  ): PortalInvitationRecord {
    const config = this.requirePortalConfig(tenantId, input.portalConfigId);
    if (Date.parse(input.expiresAt) <= now.getTime()) {
      throw new UnprocessableEntityException('Invitation expiresAt must be in the future');
    }

    const normalizedHash = input.tokenHash.toLowerCase();
    for (const inv of this.invitations.values()) {
      if (inv.tenantId === tenantId && inv.tokenHash === normalizedHash) {
        throw new ConflictException('Invitation tokenHash already exists');
      }
    }

    const invitation: PortalInvitationRecord = {
      tenantId,
      id: generateUuidV7(),
      portalConfigId: config.id,
      email: input.email,
      stakeholderType: input.stakeholderType,
      tokenHash: normalizedHash,
      status: 'pending',
      expiresAt: input.expiresAt,
      acceptedAt: null,
      revokedAt: null,
      invitedByUserId,
      createdAt: now.toISOString(),
    };
    this.invitations.set(invitation.id, invitation);
    return invitation;
  }

  acceptInvitation(
    tenantId: string,
    invitationId: string,
    userId: string,
    tokenHash: string,
    now: Date = new Date(),
  ): { invitation: PortalInvitationRecord; membership: ExternalMembershipRecord } {
    const inv = this.invitations.get(invitationId);
    if (!inv || inv.tenantId !== tenantId) {
      throw new NotFoundException('Portal invitation not found');
    }
    if (inv.tokenHash !== tokenHash.toLowerCase()) {
      throw new ForbiddenException('Invalid invitation token');
    }
    if (inv.status === 'revoked' || inv.revokedAt !== null) {
      throw new ForbiddenException('Portal invitation has been revoked');
    }
    if (inv.status !== 'pending') {
      throw new ConflictException('Portal invitation has already been used');
    }
    if (Date.parse(inv.expiresAt) <= now.getTime()) {
      throw new ForbiddenException('Portal invitation has expired');
    }

    const acceptedAt = now.toISOString();
    const updatedInv: PortalInvitationRecord = {
      ...inv,
      status: 'accepted',
      acceptedAt,
    };
    this.invitations.set(updatedInv.id, updatedInv);

    const membership = this.createExternalMembership(tenantId, {
      portalConfigId: inv.portalConfigId,
      userId,
      stakeholderType: inv.stakeholderType,
    });

    return { invitation: updatedInv, membership };
  }

  createExternalMembership(
    tenantId: string,
    input: CreateExternalMembershipRequest,
  ): ExternalMembershipRecord {
    this.requirePortalConfig(tenantId, input.portalConfigId);

    for (const m of this.memberships.values()) {
      if (
        m.tenantId === tenantId &&
        m.portalConfigId === input.portalConfigId &&
        m.userId === input.userId
      ) {
        if (m.status === 'active' && m.revokedAt === null) {
          throw new ConflictException('External membership already exists for user');
        }
        const now = new Date().toISOString();
        const reactivated: ExternalMembershipRecord = {
          ...m,
          partyId: input.partyId ?? m.partyId,
          stakeholderType: input.stakeholderType,
          status: 'active',
          revokedAt: null,
          updatedAt: now,
        };
        this.memberships.set(reactivated.id, reactivated);
        return reactivated;
      }
    }

    const now = new Date().toISOString();
    const membership: ExternalMembershipRecord = {
      tenantId,
      id: generateUuidV7(),
      portalConfigId: input.portalConfigId,
      userId: input.userId,
      partyId: input.partyId ?? null,
      stakeholderType: input.stakeholderType,
      status: 'active',
      revokedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.memberships.set(membership.id, membership);
    return membership;
  }

  revokeExternalMembership(
    tenantId: string,
    membershipId: string,
    input: RevokeExternalMembershipRequest,
  ): ExternalMembershipRecord {
    const membership = this.requireMembership(tenantId, membershipId);
    const now = new Date().toISOString();
    const revoked: ExternalMembershipRecord = {
      ...membership,
      status: 'revoked',
      revokedAt: membership.revokedAt ?? input.revokedAt ?? now,
      updatedAt: now,
    };
    this.memberships.set(revoked.id, revoked);
    return revoked;
  }

  listExternalMemberships(tenantId: string): ExternalMembershipRecord[] {
    return Array.from(this.memberships.values()).filter((m) => m.tenantId === tenantId);
  }

  grantResourceAccess(
    tenantId: string,
    grantedByUserId: string,
    input: CreatePortalResourceGrantRequest,
  ): PortalResourceGrantRecord {
    const membership = this.requireMembership(tenantId, input.externalMembershipId);
    if (membership.status !== 'active' || membership.revokedAt !== null) {
      throw new ForbiddenException('Cannot grant resources to a revoked or suspended membership');
    }

    for (const g of this.grants.values()) {
      if (
        g.tenantId === tenantId &&
        g.externalMembershipId === membership.id &&
        g.resourceType === input.resourceType &&
        g.resourceId === input.resourceId &&
        g.scope === input.scope &&
        g.revokedAt === null
      ) {
        throw new ConflictException('Active resource grant already exists');
      }
    }

    const grant: PortalResourceGrantRecord = {
      tenantId,
      id: generateUuidV7(),
      externalMembershipId: membership.id,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      scope: input.scope,
      expiresAt: input.expiresAt ?? null,
      revokedAt: null,
      grantedByUserId,
      createdAt: new Date().toISOString(),
    };
    this.grants.set(grant.id, grant);
    return grant;
  }

  revokeResourceGrant(
    tenantId: string,
    grantId: string,
    input: RevokePortalResourceGrantRequest,
  ): PortalResourceGrantRecord {
    const grant = this.grants.get(grantId);
    if (!grant || grant.tenantId !== tenantId) {
      throw new NotFoundException('Portal resource grant not found');
    }
    const revoked: PortalResourceGrantRecord = {
      ...grant,
      revokedAt: grant.revokedAt ?? input.revokedAt ?? new Date().toISOString(),
    };
    this.grants.set(revoked.id, revoked);
    return revoked;
  }

  listAuthorizedResources(
    tenantId: string,
    userId: string,
    portalConfigId: string,
    now: Date = new Date(),
  ): PortalResourceGrantRecord[] {
    const membership = this.assertActivePortalMembership(tenantId, userId, portalConfigId);

    return Array.from(this.grants.values()).filter(
      (g) =>
        g.tenantId === tenantId &&
        g.externalMembershipId === membership.id &&
        g.revokedAt === null &&
        (g.expiresAt === null || Date.parse(g.expiresAt) > now.getTime()),
    );
  }

  checkResourceAccess(
    tenantId: string,
    userId: string,
    portalConfigId: string,
    resourceType: string,
    resourceId: string,
    requiredScope: PortalResourceGrantScope,
    now: Date = new Date(),
  ): { authorized: true; grant: PortalResourceGrantRecord; membership: ExternalMembershipRecord } {
    const membership = this.assertActivePortalMembership(tenantId, userId, portalConfigId);

    for (const g of this.grants.values()) {
      if (
        g.tenantId === tenantId &&
        g.externalMembershipId === membership.id &&
        g.resourceType === resourceType &&
        g.resourceId === resourceId &&
        g.revokedAt === null &&
        (g.expiresAt === null || Date.parse(g.expiresAt) > now.getTime()) &&
        (g.scope === requiredScope || g.scope === 'manage')
      ) {
        return { authorized: true, grant: g, membership };
      }
    }

    throw new ForbiddenException({
      code: 'PORTAL_RESOURCE_ACCESS_DENIED',
      message: 'External user does not have an active grant for this resource',
    });
  }

  private assertActivePortalMembership(
    tenantId: string,
    userId: string,
    portalConfigId: string,
  ): ExternalMembershipRecord {
    const config = this.requirePortalConfig(tenantId, portalConfigId);
    if (!config.isEnabled) {
      throw new ForbiddenException({
        code: 'PORTAL_DISABLED',
        message: 'Portal is currently disabled',
      });
    }

    let membership: ExternalMembershipRecord | undefined;
    for (const m of this.memberships.values()) {
      if (m.tenantId === tenantId && m.portalConfigId === portalConfigId && m.userId === userId) {
        membership = m;
        break;
      }
    }

    if (!membership) {
      throw new ForbiddenException({
        code: 'PORTAL_MEMBERSHIP_REQUIRED',
        message: 'User does not have membership for this portal',
      });
    }
    if (membership.status !== 'active' || membership.revokedAt !== null) {
      throw new ForbiddenException({
        code: 'PORTAL_MEMBERSHIP_REVOKED',
        message: 'External portal membership has been revoked or suspended',
      });
    }
    return membership;
  }

  private requirePortalConfig(tenantId: string, portalConfigId: string): PortalConfigRecord {
    const config = this.configs.get(portalConfigId);
    if (!config || config.tenantId !== tenantId) {
      throw new NotFoundException('Portal config not found');
    }
    return config;
  }

  private requireMembership(tenantId: string, membershipId: string): ExternalMembershipRecord {
    const membership = this.memberships.get(membershipId);
    if (!membership || membership.tenantId !== tenantId) {
      throw new NotFoundException('External membership not found');
    }
    return membership;
  }
}
