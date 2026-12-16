import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateTenantRequest, TenantProvisioningResponse } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export const TENANT_REPOSITORY = Symbol('TENANT_REPOSITORY');

export interface TenantSummary {
  tenantId: string;
  slug: string;
  name: string;
  timezone: string;
  status: 'pending' | 'provisioning' | 'ready' | 'failed';
}

export interface TenantRepository {
  createPendingTenant(
    input: CreateTenantRequest,
    correlationId: string,
    ownerUserId?: string,
  ): Promise<TenantProvisioningResponse>;
  grantMembership(tenantId: string, userId: string): Promise<void>;
  listUserTenants(userId: string): Promise<readonly TenantSummary[]>;
  assertMember(tenantId: string, userId: string): Promise<TenantSummary>;
}

@Injectable()
export class InMemoryTenantRepository implements TenantRepository {
  private readonly slugs = new Set<string>();
  private readonly tenants = new Map<string, TenantSummary>();
  private readonly memberships = new Map<string, Set<string>>();

  createPendingTenant(
    input: CreateTenantRequest,
    correlationId: string,
    ownerUserId?: string,
  ): Promise<TenantProvisioningResponse> {
    if (this.slugs.has(input.slug)) {
      return Promise.reject(new ConflictException(`Tenant slug "${input.slug}" already exists`));
    }
    this.slugs.add(input.slug);
    const tenantId = generateUuidV7();
    this.tenants.set(tenantId, {
      tenantId,
      slug: input.slug,
      name: input.name,
      timezone: input.timezone,
      status: 'pending',
    });

    if (ownerUserId) {
      const set = this.memberships.get(ownerUserId) ?? new Set<string>();
      set.add(tenantId);
      this.memberships.set(ownerUserId, set);
    }

    return Promise.resolve({
      tenantId,
      status: 'pending',
      slug: input.slug,
      correlationId,
      createdAt: new Date().toISOString(),
    });
  }

  grantMembership(tenantId: string, userId: string): Promise<void> {
    if (!this.tenants.has(tenantId)) {
      return Promise.reject(new NotFoundException(`Tenant "${tenantId}" not found`));
    }
    const set = this.memberships.get(userId) ?? new Set<string>();
    set.add(tenantId);
    this.memberships.set(userId, set);
    return Promise.resolve();
  }

  listUserTenants(userId: string): Promise<readonly TenantSummary[]> {
    const ids = this.memberships.get(userId);
    if (!ids) {
      return Promise.resolve([]);
    }
    const list: TenantSummary[] = [];
    for (const id of ids) {
      const tenant = this.tenants.get(id);
      if (tenant) {
        list.push(tenant);
      }
    }
    return Promise.resolve(list);
  }

  assertMember(tenantId: string, userId: string): Promise<TenantSummary> {
    const tenant = this.tenants.get(tenantId);
    if (!tenant) {
      return Promise.reject(new NotFoundException(`Tenant "${tenantId}" not found`));
    }
    const ids = this.memberships.get(userId);
    if (!ids || !ids.has(tenantId)) {
      return Promise.reject(
        new ForbiddenException(`User does not hold active membership in tenant "${tenantId}"`),
      );
    }
    return Promise.resolve(tenant);
  }
}
