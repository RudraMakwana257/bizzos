import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import {
  createTenantRequestSchema,
  tenantProvisioningResponseSchema,
  type ProblemDetailsFieldError,
  type TenantProvisioningResponse,
} from '@bizzos/contracts';
import type { RequestWithHeaders } from '../common/request-context.js';
import { ContractValidationException } from '../common/problem-details.filter.js';
import { getRequestContext } from '../common/request-context.js';
import { TENANT_REPOSITORY, type TenantRepository } from './tenant.repository.js';

@Controller('api/v1/tenants')
export class TenantsController {
  constructor(
    @Inject(TENANT_REPOSITORY)
    private readonly tenantRepository: TenantRepository,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async createTenant(
    @Body() body: unknown,
    @Req() request: RequestWithHeaders,
  ): Promise<TenantProvisioningResponse> {
    const parsed = createTenantRequestSchema.safeParse(body);
    if (!parsed.success) {
      const fieldErrors: ProblemDetailsFieldError[] = parsed.error.issues.map((issue) => {
        const extraKeys =
          'keys' in issue && Array.isArray(issue.keys) ? issue.keys.map(String).join(', ') : '';
        const field = issue.path.length > 0 ? issue.path.join('.') : extraKeys || 'body';
        return {
          field,
          code: issue.code,
          message: issue.message,
        };
      });
      throw new ContractValidationException(fieldErrors, 'Invalid tenant provisioning request');
    }

    const { correlationId } = getRequestContext(request);
    const created = await this.tenantRepository.createPendingTenant(parsed.data, correlationId);
    return tenantProvisioningResponseSchema.parse(created);
  }
}
