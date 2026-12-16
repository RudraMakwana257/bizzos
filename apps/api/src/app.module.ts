import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller.js';
import {
  AuthService,
  InMemoryMembershipAuthorityStore,
  MEMBERSHIP_AUTHORITY_STORE,
} from './auth/auth.service.js';
import { MockOidcProviderAdapter, OIDC_PROVIDER_ADAPTER } from './auth/oidc-provider.js';
import { HealthController } from './health/health.controller.js';
import { InMemorySessionStore, SESSION_STORE } from './sessions/session.store.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { InMemoryTenantRepository, TENANT_REPOSITORY } from './tenants/tenant.repository.js';
import { TenantsController } from './tenants/tenants.controller.js';

@Module({
  controllers: [HealthController, TenantsController, AuthController, SessionsController],
  providers: [
    AuthService,
    {
      provide: TENANT_REPOSITORY,
      useClass: InMemoryTenantRepository,
    },
    {
      provide: SESSION_STORE,
      useClass: InMemorySessionStore,
    },
    {
      provide: OIDC_PROVIDER_ADAPTER,
      useClass: MockOidcProviderAdapter,
    },
    {
      provide: MEMBERSHIP_AUTHORITY_STORE,
      useClass: InMemoryMembershipAuthorityStore,
    },
  ],
})
export class AppModule {
  readonly service = 'api';
}
