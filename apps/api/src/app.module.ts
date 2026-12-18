import { Module } from '@nestjs/common';
import { AccountingController } from './accounting/accounting.controller.js';
import { AccountingService } from './accounting/accounting.service.js';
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
import { CatalogController } from './catalog/catalog.controller.js';
import { CatalogService } from './catalog/catalog.service.js';
import { HealthController } from './health/health.controller.js';
import { OnboardingController } from './onboarding/onboarding.controller.js';
import { OnboardingService } from './onboarding/onboarding.service.js';
import { OrgController } from './org/org.controller.js';
import { OrgService } from './org/org.service.js';
import { InMemorySessionStore, SESSION_STORE } from './sessions/session.store.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { TaxController } from './tax/tax.controller.js';
import { TaxService } from './tax/tax.service.js';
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
    CatalogController,
    TaxController,
    AccountingController,
  ],
  providers: [
    AuthService,
    OrgService,
    OnboardingService,
    BillingService,
    AdminService,
    CatalogService,
    TaxService,
    AccountingService,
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
