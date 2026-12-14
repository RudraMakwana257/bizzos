import { ConflictException, Injectable } from '@nestjs/common';
import type { CreateTenantRequest, TenantProvisioningResponse } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export const TENANT_REPOSITORY = Symbol('TENANT_REPOSITORY');

export interface TenantRepository {
  createPendingTenant(
    input: CreateTenantRequest,
    correlationId: string,
  ): Promise<TenantProvisioningResponse>;
}

@Injectable()
export class InMemoryTenantRepository implements TenantRepository {
  private readonly slugs = new Set<string>();

  createPendingTenant(
    input: CreateTenantRequest,
    correlationId: string,
  ): Promise<TenantProvisioningResponse> {
    if (this.slugs.has(input.slug)) {
      return Promise.reject(new ConflictException(`Tenant slug "${input.slug}" already exists`));
    }
    this.slugs.add(input.slug);

    return Promise.resolve({
      tenantId: generateUuidV7(),
      status: 'pending',
      slug: input.slug,
      correlationId,
      createdAt: new Date().toISOString(),
    });
  }
}
