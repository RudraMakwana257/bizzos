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
import { CommunicationController } from './communication/communication.controller.js';
import { CommunicationService } from './communication/communication.service.js';
import { CrmController } from './crm/crm.controller.js';
import { CrmService } from './crm/crm.service.js';
import { DocumentsController } from './documents/documents.controller.js';
import { DocumentsService } from './documents/documents.service.js';
import { EcommerceController } from './ecommerce/ecommerce.controller.js';
import { EcommerceService } from './ecommerce/ecommerce.service.js';
import { FulfillmentController } from './fulfillment/fulfillment.controller.js';
import { FulfillmentService } from './fulfillment/fulfillment.service.js';
import { HealthController } from './health/health.controller.js';
import { HrController } from './hr/hr.controller.js';
import { HrService } from './hr/hr.service.js';
import { InventoryController } from './inventory/inventory.controller.js';
import { InventoryService } from './inventory/inventory.service.js';
import { LogisticsController } from './logistics/logistics.controller.js';
import { LogisticsService } from './logistics/logistics.service.js';
import { ManufacturingController } from './manufacturing/manufacturing.controller.js';
import { ManufacturingService } from './manufacturing/manufacturing.service.js';
import { MarketingController } from './marketing/marketing.controller.js';
import { MarketingService } from './marketing/marketing.service.js';
import { OnboardingController } from './onboarding/onboarding.controller.js';
import { OnboardingService } from './onboarding/onboarding.service.js';
import { OperationsController } from './operations/operations.controller.js';
import { OperationsService } from './operations/operations.service.js';
import { OrgController } from './org/org.controller.js';
import { OrgService } from './org/org.service.js';
import {
  MockPaymentGatewayAdapter,
  PAYMENT_GATEWAY_ADAPTER,
} from './payments/payment-gateway.js';
import { PaymentsController } from './payments/payments.controller.js';
import { PaymentsService } from './payments/payments.service.js';
import { PayrollController } from './payroll/payroll.controller.js';
import { PayrollService } from './payroll/payroll.service.js';
import { PortalsController } from './portals/portals.controller.js';
import { PortalsService } from './portals/portals.service.js';
import { ProcurementController } from './procurement/procurement.controller.js';
import { ProcurementService } from './procurement/procurement.service.js';
import { SalesController } from './sales/sales.controller.js';
import { SalesService } from './sales/sales.service.js';
import { InMemorySessionStore, SESSION_STORE } from './sessions/session.store.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { TaxController } from './tax/tax.controller.js';
import { TaxService } from './tax/tax.service.js';
import { InMemoryTenantRepository, TENANT_REPOSITORY } from './tenants/tenant.repository.js';
import { TenantsController } from './tenants/tenants.controller.js';
import { WebsiteController } from './website/website.controller.js';
import { WebsiteService } from './website/website.service.js';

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
    InventoryController,
    SalesController,
    ProcurementController,
    CrmController,
    WebsiteController,
    EcommerceController,
    PaymentsController,
    FulfillmentController,
    HrController,
    PayrollController,
    ManufacturingController,
    LogisticsController,
    OperationsController,
    MarketingController,
    DocumentsController,
    CommunicationController,
    PortalsController,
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
    InventoryService,
    SalesService,
    ProcurementService,
    CrmService,
    WebsiteService,
    EcommerceService,
    PaymentsService,
    FulfillmentService,
    HrService,
    PayrollService,
    ManufacturingService,
    LogisticsService,
    OperationsService,
    MarketingService,
    DocumentsService,
    CommunicationService,
    PortalsService,
    {
      provide: PAYMENT_GATEWAY_ADAPTER,
      useClass: MockPaymentGatewayAdapter,
    },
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
