import type { ColumnType, Generated, GeneratedAlways } from 'kysely';

export interface TenantPlacementFenceTable {
  tenant_id: string;
  cell_id: string;
  placement_epoch: string;
  fenced: Generated<boolean>;
  updated_at: Generated<Date>;
}

export interface LegalEntitiesTable {
  tenant_id: string;
  id: string;
  name: string;
  country_code: string;
  currency_code: string;
  tax_id: string | null;
  status: 'active' | 'inactive';
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface OperationalUnitsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  name: string;
  unit_type: 'branch' | 'warehouse' | 'department' | 'store';
  status: 'active' | 'inactive';
  created_at: Generated<Date>;
}

export interface IdempotencyKeysTable {
  tenant_id: string;
  operation: string;
  idempotency_key: string;
  request_hash: string;
  status: 'in_progress' | 'completed' | 'failed';
  response_status: number | null;
  response_body: Record<string, unknown> | null;
  expires_at: Date;
  created_at: Generated<Date>;
}

export interface OutboxEventsTable {
  seq_id: GeneratedAlways<string>;
  tenant_id: string;
  event_id: string;
  type: string;
  schema_version: number;
  placement_epoch: string;
  aggregate_type: string;
  aggregate_id: string;
  aggregate_version: number;
  occurred_at: Date;
  correlation_id: string;
  causation_id: string | null;
  producer: string;
  payload: Record<string, unknown>;
  trace_context: Record<string, unknown> | null;
  status: Generated<'pending' | 'published' | 'dead_letter'>;
  attempts: Generated<number>;
  next_attempt_at: Generated<Date>;
  created_at: Generated<Date>;
}

export interface InboxEventsTable {
  tenant_id: string;
  consumer: string;
  event_id: string;
  processed_at: Generated<Date>;
}

export interface AuditEventsTable {
  seq_id: GeneratedAlways<string>;
  tenant_id: string;
  event_id: string;
  actor_id: string;
  actor_type: string;
  action: string;
  resource_type: string;
  resource_id: string;
  outcome: 'allowed' | 'denied' | 'error';
  correlation_id: string;
  metadata: Generated<Record<string, unknown>>;
  occurred_at: Generated<Date>;
}

export interface RolesTable {
  tenant_id: string;
  id: string;
  role_key: string;
  name: string;
  description: string | null;
  is_system: Generated<boolean>;
  policy_version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PermissionsTable {
  tenant_id: string;
  id: string;
  permission_key: string;
  module_id: string;
  description: string | null;
  created_at: Generated<Date>;
}

export interface RolePermissionsTable {
  tenant_id: string;
  role_id: string;
  permission_id: string;
  created_at: Generated<Date>;
}

export interface DelegationsTable {
  tenant_id: string;
  id: string;
  delegator_membership_id: string;
  delegate_membership_id: string;
  org_unit_id: string | null;
  permissions: ColumnType<string[], string, string>;
  reason: string;
  status: 'active' | 'revoked' | 'expired';
  valid_from: Date;
  valid_to: Date;
  revoked_at: Date | null;
  created_at: Generated<Date>;
}

export interface OrgEdgesTable {
  tenant_id: string;
  parent_unit_id: string;
  child_unit_id: string;
  relationship_type: 'ownership' | 'operational' | 'reporting';
  valid_from: Generated<Date>;
  valid_to: Date | null;
  created_at: Generated<Date>;
}

export interface OrgClosureTable {
  tenant_id: string;
  ancestor_unit_id: string;
  descendant_unit_id: string;
  depth: number;
  relationship_type: 'ownership' | 'operational' | 'reporting';
}

export interface ModuleActivationsTable {
  tenant_id: string;
  id: string;
  module_id: string;
  status: 'recommended' | 'active' | 'disabled';
  ui_mode: 'essential' | 'professional' | 'enterprise';
  config: Generated<Record<string, unknown>>;
  config_version: Generated<number>;
  activated_by_actor_id: string | null;
  activated_at: Date | null;
  disabled_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface UnitsTable {
  tenant_id: string;
  id: string;
  code: string;
  name: string;
  precision_scale: Generated<number>;
  created_at: Generated<Date>;
}

export interface ProductsTable {
  tenant_id: string;
  id: string;
  sku: string;
  name: string;
  product_type: 'goods' | 'service' | 'bundle' | 'digital';
  base_unit_id: string;
  track_inventory: Generated<boolean>;
  default_price: string;
  currency_code: string;
  tax_category_code: string | null;
  status: Generated<'active' | 'archived'>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ProductVariantsTable {
  tenant_id: string;
  id: string;
  product_id: string;
  sku: string;
  name: string;
  attributes: Generated<Record<string, unknown>>;
  price_override: string | null;
  status: Generated<'active' | 'archived'>;
  created_at: Generated<Date>;
}

export interface PriceListsTable {
  tenant_id: string;
  id: string;
  name: string;
  currency_code: string;
  valid_from: Date | null;
  valid_to: Date | null;
  status: Generated<'active' | 'inactive'>;
  created_at: Generated<Date>;
}

export interface PriceListItemsTable {
  tenant_id: string;
  id: string;
  price_list_id: string;
  product_id: string;
  variant_id: string | null;
  unit_price: string;
  min_qty: Generated<string>;
  created_at: Generated<Date>;
}

export interface TaxRulesTable {
  tenant_id: string;
  id: string;
  code: string;
  name: string;
  jurisdiction: string;
  tax_type: 'gst' | 'vat' | 'sales_tax' | 'tds' | 'withholding';
  rate_percent: string;
  valid_from: Date;
  valid_to: Date | null;
  created_at: Generated<Date>;
}

export interface ChartOfAccountsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  code: string;
  name: string;
  account_type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  currency_code: string;
  status: Generated<'active' | 'inactive'>;
  created_at: Generated<Date>;
}

export interface FiscalPeriodsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  period_key: string;
  starts_on: Date;
  ends_on: Date;
  status: Generated<'open' | 'closed' | 'locked'>;
  closed_at: Date | null;
  created_at: Generated<Date>;
}

export interface JournalEntriesTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  fiscal_period_id: string;
  entry_date: Date;
  source_type: string;
  source_id: string;
  posting_key: string;
  memo: string | null;
  status: Generated<'draft' | 'posted' | 'reversed'>;
  reversed_by_entry_id: string | null;
  posted_at: Date | null;
  created_at: Generated<Date>;
}

export interface JournalLinesTable {
  tenant_id: string;
  id: string;
  journal_entry_id: string;
  account_id: string;
  line_no: number;
  debit: Generated<string>;
  credit: Generated<string>;
  currency_code: string;
  exchange_rate: Generated<string>;
  memo: string | null;
  created_at: Generated<Date>;
}

export interface StockItemsTable {
  tenant_id: string;
  id: string;
  warehouse_unit_id: string;
  product_id: string;
  variant_id: string | null;
  on_hand: Generated<string>;
  reserved: Generated<string>;
  avg_unit_cost: Generated<string>;
  updated_at: Generated<Date>;
}

export interface StockMovementsTable {
  tenant_id: string;
  id: string;
  warehouse_unit_id: string;
  product_id: string;
  variant_id: string | null;
  movement_type:
    | 'receipt'
    | 'sale'
    | 'return_in'
    | 'transfer_out'
    | 'transfer_in'
    | 'adjustment'
    | 'reservation_hold'
    | 'reservation_release';
  quantity_delta: string;
  unit_cost: string;
  source_type: string;
  source_id: string;
  reason: string | null;
  occurred_at: Generated<Date>;
}

export interface StockReservationsTable {
  tenant_id: string;
  id: string;
  warehouse_unit_id: string;
  product_id: string;
  variant_id: string | null;
  quantity: string;
  source_type: string;
  source_id: string;
  status: Generated<'active' | 'released' | 'fulfilled' | 'expired'>;
  expires_at: Date;
  created_at: Generated<Date>;
}

export interface CrmPartiesTable {
  tenant_id: string;
  id: string;
  party_type: 'person' | 'organization';
  name: string;
  email: string | null;
  phone: string | null;
  is_customer: Generated<boolean>;
  is_supplier: Generated<boolean>;
  tax_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface CrmLeadsTable {
  tenant_id: string;
  id: string;
  party_id: string | null;
  title: string;
  source: string | null;
  estimated_value: string | null;
  stage: Generated<'new' | 'qualified' | 'proposal' | 'won' | 'lost'>;
  created_at: Generated<Date>;
}

export interface CrmTicketsTable {
  tenant_id: string;
  id: string;
  party_id: string;
  subject: string;
  priority: Generated<'low' | 'medium' | 'high' | 'urgent'>;
  description: string;
  status: Generated<'open' | 'in_progress' | 'resolved' | 'closed'>;
  created_at: Generated<Date>;
}

export interface SalesOrdersTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  warehouse_unit_id: string;
  customer_party_id: string | null;
  order_number: string;
  channel: Generated<'pos' | 'direct' | 'b2b'>;
  currency_code: string;
  subtotal_amount: Generated<string>;
  tax_amount: Generated<string>;
  discount_amount: Generated<string>;
  total_amount: Generated<string>;
  status: Generated<'draft' | 'finalized' | 'partially_returned' | 'returned' | 'canceled'>;
  version: Generated<number>;
  finalized_at: Date | null;
  created_at: Generated<Date>;
}

export interface SalesOrderItemsTable {
  tenant_id: string;
  id: string;
  sales_order_id: string;
  product_id: string;
  variant_id: string | null;
  quantity: string;
  unit_price: string;
  tax_rate_percent: Generated<string>;
  tax_amount: Generated<string>;
  discount_amount: Generated<string>;
  line_total: string;
}

export interface InvoicesTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  sales_order_id: string;
  invoice_number: string;
  currency_code: string;
  total_amount: string;
  paid_amount: Generated<string>;
  status: Generated<'issued' | 'partially_paid' | 'paid' | 'voided'>;
  issued_at: Generated<Date>;
}

export interface SalesReturnsTable {
  tenant_id: string;
  id: string;
  sales_order_id: string;
  invoice_id: string | null;
  return_number: string;
  reason: string;
  total_refund_amount: Generated<string>;
  created_at: Generated<Date>;
}

export interface ManualPaymentsTable {
  tenant_id: string;
  id: string;
  invoice_id: string;
  amount: string;
  currency_code: string;
  method: 'cash' | 'bank_transfer' | 'cheque' | 'upi_manual';
  reference: string | null;
  idempotency_key: string;
  received_at: Generated<Date>;
}

export interface SuppliersTable {
  tenant_id: string;
  id: string;
  name: string;
  tax_id: string | null;
  email: string | null;
  phone: string | null;
  payment_terms_days: Generated<number>;
  status: Generated<'active' | 'inactive'>;
  created_at: Generated<Date>;
}

export interface PurchaseOrdersTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  warehouse_unit_id: string;
  supplier_id: string;
  po_number: string;
  currency_code: string;
  total_amount: Generated<string>;
  status: Generated<'draft' | 'approved' | 'partially_received' | 'received' | 'closed' | 'canceled'>;
  created_at: Generated<Date>;
}

export interface PurchaseOrderItemsTable {
  tenant_id: string;
  id: string;
  purchase_order_id: string;
  product_id: string;
  variant_id: string | null;
  ordered_qty: string;
  received_qty: Generated<string>;
  unit_cost: string;
}

export interface GoodsReceiptsTable {
  tenant_id: string;
  id: string;
  purchase_order_id: string;
  receipt_number: string;
  idempotency_key: string;
  received_at: Generated<Date>;
}

export interface SupplierBillsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  supplier_id: string;
  purchase_order_id: string | null;
  goods_receipt_id: string | null;
  bill_number: string;
  currency_code: string;
  total_amount: string;
  due_date: Date;
  status: Generated<'open' | 'approved' | 'paid' | 'voided'>;
  created_at: Generated<Date>;
}

export interface WebsitesTable {
  tenant_id: string;
  id: string;
  name: string;
  slug: string;
  theme_config: Generated<Record<string, unknown>>;
  status: Generated<'draft' | 'published' | 'unpublished'>;
  active_publication_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface WebsiteDomainsTable {
  tenant_id: string;
  id: string;
  website_id: string;
  hostname: string;
  verification_token: string;
  status: Generated<'pending_dns' | 'verified' | 'released'>;
  verified_at: Date | null;
  created_at: Generated<Date>;
}

export interface WebsitePagesTable {
  tenant_id: string;
  id: string;
  website_id: string;
  slug: string;
  title: string;
  locale: Generated<string>;
  version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface WebsitePageRevisionsTable {
  tenant_id: string;
  id: string;
  page_id: string;
  revision_no: number;
  component_tree: string;
  seo_metadata: Generated<Record<string, unknown>>;
  is_draft: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface WebsitePublicationsTable {
  tenant_id: string;
  id: string;
  website_id: string;
  manifest: Record<string, unknown>;
  version: number;
  published_at: Generated<Date>;
}

export interface EcommerceCartsTable {
  tenant_id: string;
  id: string;
  website_id: string;
  customer_session_id: string;
  currency_code: string;
  items: Generated<string>;
  status: Generated<'active' | 'checked_out' | 'abandoned'>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface EcommerceOrdersTable {
  tenant_id: string;
  id: string;
  website_id: string;
  cart_id: string | null;
  legal_entity_id: string;
  order_number: string;
  customer_email: string;
  shipping_address: Record<string, unknown>;
  currency_code: string;
  subtotal_amount: string;
  tax_amount: Generated<string>;
  total_amount: string;
  status: Generated<'pending_payment' | 'paid' | 'fulfilling' | 'fulfilled' | 'canceled' | 'refunded'>;
  idempotency_key: string;
  created_at: Generated<Date>;
}

export interface PaymentIntentsTable {
  tenant_id: string;
  id: string;
  ecommerce_order_id: string;
  provider: 'stripe' | 'razorpay' | 'mock_gateway';
  external_intent_id: string;
  amount: string;
  currency_code: string;
  status: Generated<'created' | 'authorized' | 'captured' | 'failed' | 'refunded'>;
  idempotency_key: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PaymentWebhooksTable {
  tenant_id: string;
  id: string;
  provider: 'stripe' | 'razorpay' | 'mock_gateway';
  external_event_id: string;
  event_type: string;
  signature_verified: boolean;
  processing_status: 'received' | 'processed' | 'ignored' | 'failed';
  payload: Record<string, unknown>;
  received_at: Generated<Date>;
}

export interface FulfillmentsTable {
  tenant_id: string;
  id: string;
  ecommerce_order_id: string;
  warehouse_unit_id: string;
  carrier: string;
  tracking_number: string | null;
  status: Generated<'pending' | 'packed' | 'shipped' | 'in_transit' | 'delivered' | 'exception'>;
  items: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface CustomerPortalSessionsTable {
  tenant_id: string;
  id: string;
  website_id: string;
  customer_party_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Generated<Date>;
}

export interface TenantDatabase {
  tenant_placement_fence: TenantPlacementFenceTable;
  legal_entities: LegalEntitiesTable;
  operational_units: OperationalUnitsTable;
  idempotency_keys: IdempotencyKeysTable;
  outbox_events: OutboxEventsTable;
  inbox_events: InboxEventsTable;
  audit_events: AuditEventsTable;
  roles: RolesTable;
  permissions: PermissionsTable;
  role_permissions: RolePermissionsTable;
  delegations: DelegationsTable;
  org_edges: OrgEdgesTable;
  org_closure: OrgClosureTable;
  module_activations: ModuleActivationsTable;
  units: UnitsTable;
  products: ProductsTable;
  product_variants: ProductVariantsTable;
  price_lists: PriceListsTable;
  price_list_items: PriceListItemsTable;
  tax_rules: TaxRulesTable;
  chart_of_accounts: ChartOfAccountsTable;
  fiscal_periods: FiscalPeriodsTable;
  journal_entries: JournalEntriesTable;
  journal_lines: JournalLinesTable;
  stock_items: StockItemsTable;
  stock_movements: StockMovementsTable;
  stock_reservations: StockReservationsTable;
  crm_parties: CrmPartiesTable;
  crm_leads: CrmLeadsTable;
  crm_tickets: CrmTicketsTable;
  sales_orders: SalesOrdersTable;
  sales_order_items: SalesOrderItemsTable;
  invoices: InvoicesTable;
  sales_returns: SalesReturnsTable;
  manual_payments: ManualPaymentsTable;
  suppliers: SuppliersTable;
  purchase_orders: PurchaseOrdersTable;
  purchase_order_items: PurchaseOrderItemsTable;
  goods_receipts: GoodsReceiptsTable;
  supplier_bills: SupplierBillsTable;
  websites: WebsitesTable;
  website_domains: WebsiteDomainsTable;
  website_pages: WebsitePagesTable;
  website_page_revisions: WebsitePageRevisionsTable;
  website_publications: WebsitePublicationsTable;
  ecommerce_carts: EcommerceCartsTable;
  ecommerce_orders: EcommerceOrdersTable;
  payment_intents: PaymentIntentsTable;
  payment_webhooks: PaymentWebhooksTable;
  fulfillments: FulfillmentsTable;
  customer_portal_sessions: CustomerPortalSessionsTable;
}
