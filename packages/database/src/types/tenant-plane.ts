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

export interface EmployeesTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  operational_unit_id: string | null;
  manager_employee_id: string | null;
  user_id: string | null;
  employee_code: string;
  full_name: string;
  work_email: string | null;
  restricted_pii_ref: string | null;
  status: Generated<'active' | 'on_leave' | 'terminated'>;
  hired_at: Date | string;
  terminated_at: Date | string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface EmploymentContractsTable {
  tenant_id: string;
  id: string;
  employee_id: string;
  employment_type: 'salaried' | 'daily_wage' | 'contractor';
  base_rate: string;
  currency_code: string;
  pay_frequency: 'monthly' | 'biweekly' | 'weekly' | 'daily';
  effective_from: Date | string;
  effective_to: Date | string | null;
  status: Generated<'draft' | 'active' | 'superseded' | 'ended'>;
  created_at: Generated<Date>;
}

export interface AttendanceRecordsTable {
  tenant_id: string;
  id: string;
  employee_id: string;
  work_date: Date | string;
  status: 'present' | 'absent' | 'half_day' | 'leave' | 'holiday';
  hours_worked: Generated<string>;
  overtime_hours: Generated<string>;
  timezone: Generated<string>;
  created_at: Generated<Date>;
}

export interface LeaveRequestsTable {
  tenant_id: string;
  id: string;
  employee_id: string;
  leave_type: 'annual' | 'sick' | 'unpaid' | 'parental' | 'other';
  start_date: Date | string;
  end_date: Date | string;
  total_days: string;
  reason: string | null;
  status: Generated<'pending' | 'approved' | 'rejected' | 'canceled'>;
  decided_by_user_id: string | null;
  decision_note: string | null;
  decided_at: Date | null;
  created_at: Generated<Date>;
}

export interface PayrollRunsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  period_start: Date | string;
  period_end: Date | string;
  currency_code: string;
  gross_total: Generated<string>;
  deductions_total: Generated<string>;
  net_total: Generated<string>;
  status: Generated<'draft' | 'calculated' | 'approved' | 'posted' | 'reversed'>;
  journal_entry_id: string | null;
  posting_key: string | null;
  idempotency_key: string;
  approved_by_user_id: string | null;
  approved_at: Date | null;
  posted_at: Date | null;
  created_at: Generated<Date>;
}

export interface PayslipsTable {
  tenant_id: string;
  id: string;
  payroll_run_id: string;
  employee_id: string;
  gross_amount: Generated<string>;
  deductions_amount: Generated<string>;
  net_amount: Generated<string>;
  currency_code: string;
  calculation_snapshot: Generated<Record<string, unknown>>;
  status: Generated<'calculated' | 'approved' | 'paid' | 'adjusted'>;
  adjustment_of_payslip_id: string | null;
  created_at: Generated<Date>;
}

export interface BillsOfMaterialsTable {
  tenant_id: string;
  id: string;
  finished_product_id: string;
  finished_variant_id: string | null;
  revision: Generated<number>;
  yield_quantity: string;
  components: Generated<string>;
  status: Generated<'draft' | 'active' | 'archived'>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface WorkOrdersTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  warehouse_unit_id: string;
  bom_id: string;
  order_number: string;
  planned_quantity: string;
  produced_quantity: Generated<string>;
  scrap_quantity: Generated<string>;
  lot_number: string | null;
  status: Generated<'planned' | 'in_progress' | 'qa_pending' | 'completed' | 'canceled'>;
  idempotency_key: string;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Generated<Date>;
}

export interface QualityChecksTable {
  tenant_id: string;
  id: string;
  work_order_id: string;
  inspection_stage: 'in_process' | 'final_release';
  result: Generated<'pending' | 'passed' | 'failed' | 'hold'>;
  lot_number: string | null;
  inspector_user_id: string | null;
  notes: string | null;
  inspected_at: Date | null;
  created_at: Generated<Date>;
}

export interface CarrierShipmentsTable {
  tenant_id: string;
  id: string;
  fulfillment_id: string;
  carrier_code: string;
  service_level: string;
  tracking_number: string;
  carrier_status: Generated<
    'label_created' | 'picked_up' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'exception' | 'returned'
  >;
  weight_kg: string | null;
  shipping_cost: Generated<string>;
  currency_code: Generated<string>;
  last_external_event_id: string | null;
  tracking_events: Generated<string>;
  idempotency_key: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ProjectsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  operational_unit_id: string | null;
  customer_party_id: string | null;
  code: string;
  name: string;
  status: Generated<'planned' | 'active' | 'on_hold' | 'completed' | 'canceled'>;
  billing_rate: Generated<string>;
  currency_code: Generated<string>;
  start_date: Date | string | null;
  due_date: Date | string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ProjectTasksTable {
  tenant_id: string;
  id: string;
  project_id: string;
  assignee_employee_id: string | null;
  title: string;
  description: string | null;
  status: Generated<'todo' | 'in_progress' | 'blocked' | 'review' | 'done'>;
  estimated_hours: Generated<string>;
  due_date: Date | string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface TimeEntriesTable {
  tenant_id: string;
  id: string;
  project_id: string;
  task_id: string | null;
  employee_id: string;
  work_date: Date | string;
  hours: string;
  billable: Generated<boolean>;
  description: string | null;
  status: Generated<'draft' | 'submitted' | 'approved' | 'billed' | 'rejected'>;
  approved_by_user_id: string | null;
  approved_at: Date | null;
  idempotency_key: string;
  created_at: Generated<Date>;
}

export interface MarketingCampaignsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  name: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'social' | 'web';
  budget_amount: Generated<string>;
  currency_code: string;
  send_cap: number;
  sent_count: Generated<number>;
  segment_filter: Generated<Record<string, unknown>>;
  status: Generated<
    'draft' | 'pending_approval' | 'approved' | 'scheduled' | 'sending' | 'completed' | 'paused'
  >;
  approved_by_user_id: string | null;
  scheduled_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ConsentRecordsTable {
  tenant_id: string;
  id: string;
  party_id: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'phone';
  status: 'opted_in' | 'opted_out' | 'suppressed';
  source: string;
  lawful_basis: string;
  recorded_at: Generated<Date>;
}

export interface FoldersTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  parent_folder_id: string | null;
  name: string;
  visibility: Generated<'private' | 'team' | 'tenant' | 'portal'>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface DocumentsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string;
  folder_id: string | null;
  title: string;
  document_type: Generated<
    'general' | 'contract' | 'policy' | 'knowledge_base' | 'invoice_attachment' | 'compliance'
  >;
  classification: Generated<'public' | 'internal' | 'confidential' | 'restricted'>;
  status: Generated<'draft' | 'pending_approval' | 'approved' | 'archived' | 'deleted'>;
  current_version_number: Generated<number>;
  tags: Generated<string>;
  ocr_text: string | null;
  created_by_user_id: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface FileObjectsTable {
  tenant_id: string;
  id: string;
  object_key: string;
  mime_type: string;
  size_bytes: string | number;
  checksum_sha256: string;
  scan_status: Generated<'PENDING_SCAN' | 'CLEAN' | 'QUARANTINED'>;
  scanner_ref: string | null;
  scanned_at: Date | null;
  created_by_user_id: string;
  created_at: Generated<Date>;
}

export interface DocumentVersionsTable {
  tenant_id: string;
  id: string;
  document_id: string;
  file_object_id: string;
  version_number: number;
  checksum_sha256: string;
  change_summary: string | null;
  created_by_user_id: string;
  created_at: Generated<Date>;
}

export interface DocumentSharesTable {
  tenant_id: string;
  id: string;
  document_id: string;
  document_version_id: string | null;
  recipient_email: string | null;
  permission: Generated<'view' | 'download'>;
  token_hash: string;
  expires_at: Date | string;
  max_downloads: number | null;
  download_count: Generated<number>;
  revoked_at: Date | null;
  revoke_reason: string | null;
  created_by_user_id: string;
  created_at: Generated<Date>;
}

export interface DocumentApprovalsTable {
  tenant_id: string;
  id: string;
  document_id: string;
  document_version_id: string;
  approver_user_id: string;
  status: Generated<'pending' | 'approved' | 'rejected'>;
  note: string | null;
  decision_note: string | null;
  decided_at: Date | null;
  created_at: Generated<Date>;
}

export interface RetentionHoldsTable {
  tenant_id: string;
  id: string;
  document_id: string;
  legal_hold: Generated<boolean>;
  retain_until: Date | string | null;
  reason: string;
  lawful_basis: string;
  released_at: Date | null;
  release_reason: string | null;
  created_by_user_id: string;
  created_at: Generated<Date>;
}

export interface ChannelsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string | null;
  name: string;
  slug: string;
  channel_type: Generated<'public' | 'private' | 'direct' | 'announcement' | 'support'>;
  description: string | null;
  is_archived: Generated<boolean>;
  created_by_user_id: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ChannelMembersTable {
  tenant_id: string;
  id: string;
  channel_id: string;
  user_id: string;
  role: Generated<'owner' | 'moderator' | 'member' | 'guest'>;
  revoked_at: Date | null;
  revoke_reason: string | null;
  joined_at: Generated<Date>;
}

export interface MessagesTable {
  tenant_id: string;
  id: string;
  channel_id: string;
  parent_message_id: string | null;
  sender_user_id: string;
  body: string;
  attachment_document_ids: Generated<string>;
  idempotency_key: string;
  edited_at: Date | null;
  deleted_at: Date | null;
  created_at: Generated<Date>;
}

export interface AnnouncementsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string | null;
  channel_id: string | null;
  title: string;
  body: string;
  priority: Generated<'normal' | 'high' | 'urgent'>;
  published_by_user_id: string;
  published_at: Date | string | null;
  expires_at: Date | string | null;
  created_at: Generated<Date>;
}

export interface NotificationsTable {
  tenant_id: string;
  id: string;
  recipient_user_id: string;
  channel: Generated<'in_app' | 'email' | 'sms' | 'push'>;
  title: string;
  body: string;
  resource_type: string | null;
  resource_id: string | null;
  status: Generated<'pending' | 'sent' | 'read' | 'failed'>;
  read_at: Date | null;
  idempotency_key: string;
  created_at: Generated<Date>;
}

export interface NotificationPreferencesTable {
  tenant_id: string;
  id: string;
  user_id: string;
  category: string;
  in_app_enabled: Generated<boolean>;
  email_enabled: Generated<boolean>;
  sms_enabled: Generated<boolean>;
  push_enabled: Generated<boolean>;
  digest_frequency: Generated<'immediate' | 'daily' | 'weekly' | 'off'>;
  updated_at: Generated<Date>;
}

export interface CalendarEventsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string | null;
  organizer_user_id: string;
  title: string;
  description: string | null;
  starts_at: Date | string;
  ends_at: Date | string;
  timezone: Generated<string>;
  location: string | null;
  video_meeting_url: string | null;
  attendee_user_ids: Generated<string>;
  status: Generated<'scheduled' | 'canceled' | 'completed'>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export type PortalStakeholderType =
  | 'CUSTOMER'
  | 'EMPLOYEE'
  | 'SUPPLIER'
  | 'DISTRIBUTOR'
  | 'FRANCHISEE'
  | 'CONTRACTOR'
  | 'ACCOUNTANT'
  | 'AUDITOR'
  | 'INVESTOR'
  | 'PARTNER'
  | 'DEVELOPER';

export interface PortalConfigsTable {
  tenant_id: string;
  id: string;
  legal_entity_id: string | null;
  stakeholder_type: PortalStakeholderType;
  slug: string;
  is_enabled: Generated<boolean>;
  branding: Generated<Record<string, unknown>>;
  allowed_modules: Generated<string>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PortalInvitationsTable {
  tenant_id: string;
  id: string;
  portal_config_id: string;
  email: string;
  stakeholder_type: PortalStakeholderType;
  token_hash: string;
  status: Generated<'pending' | 'accepted' | 'revoked' | 'expired'>;
  expires_at: Date | string;
  accepted_at: Date | null;
  revoked_at: Date | null;
  invited_by_user_id: string;
  created_at: Generated<Date>;
}

export interface ExternalMembershipsTable {
  tenant_id: string;
  id: string;
  portal_config_id: string;
  user_id: string;
  party_id: string | null;
  stakeholder_type: PortalStakeholderType;
  status: Generated<'active' | 'suspended' | 'revoked'>;
  revoked_at: Date | null;
  revoke_reason: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PortalResourceGrantsTable {
  tenant_id: string;
  id: string;
  external_membership_id: string;
  resource_type: string;
  resource_id: string;
  scope: Generated<'read' | 'comment' | 'submit' | 'download' | 'manage'>;
  expires_at: Date | string | null;
  revoked_at: Date | null;
  revoke_reason: string | null;
  granted_by_user_id: string;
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
  employees: EmployeesTable;
  employment_contracts: EmploymentContractsTable;
  attendance_records: AttendanceRecordsTable;
  leave_requests: LeaveRequestsTable;
  payroll_runs: PayrollRunsTable;
  payslips: PayslipsTable;
  bills_of_materials: BillsOfMaterialsTable;
  work_orders: WorkOrdersTable;
  quality_checks: QualityChecksTable;
  carrier_shipments: CarrierShipmentsTable;
  projects: ProjectsTable;
  project_tasks: ProjectTasksTable;
  time_entries: TimeEntriesTable;
  marketing_campaigns: MarketingCampaignsTable;
  consent_records: ConsentRecordsTable;
  folders: FoldersTable;
  documents: DocumentsTable;
  file_objects: FileObjectsTable;
  document_versions: DocumentVersionsTable;
  document_shares: DocumentSharesTable;
  document_approvals: DocumentApprovalsTable;
  retention_holds: RetentionHoldsTable;
  channels: ChannelsTable;
  channel_members: ChannelMembersTable;
  messages: MessagesTable;
  announcements: AnnouncementsTable;
  notifications: NotificationsTable;
  notification_preferences: NotificationPreferencesTable;
  calendar_events: CalendarEventsTable;
  portal_configs: PortalConfigsTable;
  portal_invitations: PortalInvitationsTable;
  external_memberships: ExternalMembershipsTable;
  portal_resource_grants: PortalResourceGrantsTable;
}
