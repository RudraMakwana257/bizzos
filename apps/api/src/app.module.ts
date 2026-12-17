import { Module } from '@nestjs/common';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { AuthController } from './auth/auth.controller.js';
import {
  AuthService,
  InMemoryMembershipAuthorityStore,
  MEMBERSHIP_AUTHORITY_STORE,
} from './auth/auth.service.js';
import { MockOidcProviderAdapter, OIDC_PROVIDER_ADAPTER } from './auth/oidc-provider.js';
import { BillingController } from './billing/billing.controller.js';
import {
  BILLING_PROVIDER_ADAPTER,
  MockBillingProviderAdapter,
} from './billing/billing-provider.js';
import { BillingService } from './billing/billing.service.js';
import { HealthController } from './health/health.controller.js';
import { OnboardingController } from './onboarding/onboarding.controller.js';
import { OnboardingService } from './onboarding/onboarding.service.js';
import { OrgController } from './org/org.controller.js';
import { OrgService } from './org/org.service.js';
import { InMemorySessionStore, SESSION_STORE } from './sessions/session.store.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { InMemoryTenantRepository, TENANT_REPOSITORY } from './tenants/tenant.repository.js';
import { TenantsController } from './tenants/tenants.controller.js';

@Module({
  controllers: [
    HealthController,
    TenantsController,
    AuthController,
    SessionsController,
    OrgController,
    OnboardingController,
    BillingController,
    AdminController,
  ],
  providers: [
    AuthService,
    OrgService,
    OnboardingService,
    BillingService,
    AdminService,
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
    {
      provide: BILLING_PROVIDER_ADAPTER,
      useClass: MockBillingProviderAdapter,
    },
  ],
})
export class AppModule {
  readonly service = 'api';
}
