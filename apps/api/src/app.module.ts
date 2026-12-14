import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { InMemoryTenantRepository, TENANT_REPOSITORY } from './tenants/tenant.repository.js';
import { TenantsController } from './tenants/tenants.controller.js';

@Module({
  controllers: [HealthController, TenantsController],
  providers: [
    {
      provide: TENANT_REPOSITORY,
      useClass: InMemoryTenantRepository,
    },
  ],
})
export class AppModule {
  readonly service = 'api';
}
