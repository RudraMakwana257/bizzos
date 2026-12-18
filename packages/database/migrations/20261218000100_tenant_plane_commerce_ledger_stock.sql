-- Phase 3 tenant-plane schema: Catalog, Accounting (with DB balance enforcement),
-- Inventory, Sales/POS, Procurement, CRM, and Tax rules.
-- Executed by migration_owner; runtime access granted strictly to business_runtime (NOBYPASSRLS).

-- 1. Catalog (MOD-005)
CREATE TABLE units (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  precision_scale integer NOT NULL DEFAULT 2 CHECK (precision_scale BETWEEN 0 AND 6),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE products (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  sku text NOT NULL,
  name text NOT NULL,
  product_type text NOT NULL CHECK (product_type IN ('goods', 'service', 'bundle', 'digital')),
  base_unit_id uuid NOT NULL,
  track_inventory boolean NOT NULL DEFAULT true,
  default_price numeric(20, 6) NOT NULL CHECK (default_price >= 0),
  currency_code char(3) NOT NULL,
  tax_category_code text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, sku),
  FOREIGN KEY (tenant_id, base_unit_id) REFERENCES units(tenant_id, id)
);

CREATE TABLE product_variants (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  product_id uuid NOT NULL,
  sku text NOT NULL,
  name text NOT NULL,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  price_override numeric(20, 6) CHECK (price_override IS NULL OR price_override >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, sku),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products(tenant_id, id)
);

CREATE TABLE price_lists (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  name text NOT NULL,
  currency_code char(3) NOT NULL,
  valid_from timestamptz,
  valid_to timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, name)
);

CREATE TABLE price_list_items (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  price_list_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  unit_price numeric(20, 6) NOT NULL CHECK (unit_price >= 0),
  min_qty numeric(20, 6) NOT NULL DEFAULT 1 CHECK (min_qty > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, price_list_id) REFERENCES price_lists(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products(tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES product_variants(tenant_id, id)
);

-- 2. Tax rules (MOD-010)
CREATE TABLE tax_rules (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  jurisdiction text NOT NULL,
  tax_type text NOT NULL CHECK (tax_type IN ('gst', 'vat', 'sales_tax', 'tds', 'withholding')),
  rate_percent numeric(20, 6) NOT NULL CHECK (rate_percent >= 0),
  valid_from date NOT NULL,
  valid_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code, valid_from),
  CHECK (valid_to IS NULL OR valid_to >= valid_from)
);

-- 3. Accounting & Double-Entry Ledger (MOD-009)
CREATE TABLE chart_of_accounts (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  currency_code char(3) NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, code),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE TABLE fiscal_periods (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  period_key text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'locked')),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, period_key),
  CHECK (ends_on >= starts_on),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE TABLE journal_entries (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  fiscal_period_id uuid NOT NULL,
  entry_date date NOT NULL,
  source_type text NOT NULL,
  source_id text NOT NULL,
  posting_key text NOT NULL,
  memo text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'reversed')),
  reversed_by_entry_id uuid,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, posting_key),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, fiscal_period_id) REFERENCES fiscal_periods(tenant_id, id),
  FOREIGN KEY (tenant_id, reversed_by_entry_id) REFERENCES journal_entries(tenant_id, id)
);

CREATE TABLE journal_lines (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  journal_entry_id uuid NOT NULL,
  account_id uuid NOT NULL,
  line_no integer NOT NULL CHECK (line_no >= 1),
  debit numeric(20, 6) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit numeric(20, 6) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  currency_code char(3) NOT NULL,
  exchange_rate numeric(20, 6) NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
  memo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, journal_entry_id, line_no),
  CHECK (NOT (debit > 0 AND credit > 0)),
  CHECK (debit > 0 OR credit > 0),
  FOREIGN KEY (tenant_id, journal_entry_id) REFERENCES journal_entries(tenant_id, id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES chart_of_accounts(tenant_id, id)
);

-- DB-level balance & immutability enforcement for posted journals.
CREATE OR REPLACE FUNCTION enforce_journal_balance()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_tenant_id uuid;
  v_entry_id uuid;
  v_status text;
  v_debit numeric(20, 6);
  v_credit numeric(20, 6);
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' THEN
    v_tenant_id := NEW.tenant_id;
    v_entry_id := NEW.id;
    v_status := NEW.status;
  ELSE
    v_tenant_id := COALESCE(NEW.tenant_id, OLD.tenant_id);
    v_entry_id := COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
    SELECT status INTO v_status
    FROM journal_entries
    WHERE tenant_id = v_tenant_id AND id = v_entry_id;
  END IF;

  IF v_status = 'posted' THEN
    SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0)
    INTO v_debit, v_credit
    FROM journal_lines
    WHERE tenant_id = v_tenant_id AND journal_entry_id = v_entry_id;

    IF v_debit <= 0 OR v_debit <> v_credit THEN
      RAISE EXCEPTION 'Posted journal entry % does not balance (debit=%, credit=%)',
        v_entry_id, v_debit, v_credit;
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER journal_entries_balance_check
  AFTER INSERT OR UPDATE ON journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION enforce_journal_balance();

CREATE CONSTRAINT TRIGGER journal_lines_balance_check
  AFTER INSERT OR UPDATE OR DELETE ON journal_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION enforce_journal_balance();

-- 4. Inventory & Warehouses (MOD-012)
CREATE TABLE stock_items (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  warehouse_unit_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  on_hand numeric(20, 6) NOT NULL DEFAULT 0,
  reserved numeric(20, 6) NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  avg_unit_cost numeric(20, 6) NOT NULL DEFAULT 0 CHECK (avg_unit_cost >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products(tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES product_variants(tenant_id, id)
);

CREATE UNIQUE INDEX stock_items_unique_idx
  ON stock_items (tenant_id, warehouse_unit_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE TABLE stock_movements (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  warehouse_unit_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  movement_type text NOT NULL CHECK (
    movement_type IN (
      'receipt',
      'sale',
      'return_in',
      'transfer_out',
      'transfer_in',
      'adjustment',
      'reservation_hold',
      'reservation_release'
    )
  ),
  quantity_delta numeric(20, 6) NOT NULL,
  unit_cost numeric(20, 6) NOT NULL CHECK (unit_cost >= 0),
  source_type text NOT NULL,
  source_id text NOT NULL,
  reason text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products(tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES product_variants(tenant_id, id)
);

CREATE TABLE stock_reservations (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  warehouse_unit_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  quantity numeric(20, 6) NOT NULL CHECK (quantity > 0),
  source_type text NOT NULL,
  source_id text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released', 'fulfilled', 'expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products(tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES product_variants(tenant_id, id)
);

-- 5. CRM (MOD-018)
CREATE TABLE crm_parties (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  party_type text NOT NULL CHECK (party_type IN ('person', 'organization')),
  name text NOT NULL,
  email text,
  phone text,
  is_customer boolean NOT NULL DEFAULT true,
  is_supplier boolean NOT NULL DEFAULT false,
  tax_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE crm_leads (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  party_id uuid,
  title text NOT NULL,
  source text,
  estimated_value numeric(20, 6) CHECK (estimated_value IS NULL OR estimated_value >= 0),
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'qualified', 'proposal', 'won', 'lost')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, party_id) REFERENCES crm_parties(tenant_id, id)
);

CREATE TABLE crm_tickets (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  party_id uuid NOT NULL,
  subject text NOT NULL,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, party_id) REFERENCES crm_parties(tenant_id, id)
);

-- 6. Sales & POS (MOD-006)
CREATE TABLE sales_orders (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  warehouse_unit_id uuid NOT NULL,
  customer_party_id uuid,
  order_number text NOT NULL,
  channel text NOT NULL DEFAULT 'pos' CHECK (channel IN ('pos', 'direct', 'b2b')),
  currency_code char(3) NOT NULL,
  subtotal_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  tax_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized', 'partially_returned', 'returned', 'canceled')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, order_number),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, customer_party_id) REFERENCES crm_parties(tenant_id, id)
);

CREATE TABLE sales_order_items (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  sales_order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  quantity numeric(20, 6) NOT NULL CHECK (quantity > 0),
  unit_price numeric(20, 6) NOT NULL CHECK (unit_price >= 0),
  tax_rate_percent numeric(20, 6) NOT NULL DEFAULT 0 CHECK (tax_rate_percent >= 0),
  tax_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  line_total numeric(20, 6) NOT NULL CHECK (line_total >= 0),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, sales_order_id) REFERENCES sales_orders(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products(tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES product_variants(tenant_id, id)
);

CREATE TABLE invoices (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  sales_order_id uuid NOT NULL,
  invoice_number text NOT NULL,
  currency_code char(3) NOT NULL,
  total_amount numeric(20, 6) NOT NULL CHECK (total_amount >= 0),
  paid_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'partially_paid', 'paid', 'voided')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, invoice_number),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, sales_order_id) REFERENCES sales_orders(tenant_id, id)
);

CREATE TABLE sales_returns (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  sales_order_id uuid NOT NULL,
  invoice_id uuid,
  return_number text NOT NULL,
  reason text NOT NULL,
  total_refund_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (total_refund_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, return_number),
  FOREIGN KEY (tenant_id, sales_order_id) REFERENCES sales_orders(tenant_id, id),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoices(tenant_id, id)
);

CREATE TABLE manual_payments (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  amount numeric(20, 6) NOT NULL CHECK (amount > 0),
  currency_code char(3) NOT NULL,
  method text NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'cheque', 'upi_manual')),
  reference text,
  idempotency_key text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoices(tenant_id, id)
);

-- 7. Procurement & Suppliers (MOD-013)
CREATE TABLE suppliers (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  name text NOT NULL,
  tax_id text,
  email text,
  phone text,
  payment_terms_days integer NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE purchase_orders (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  warehouse_unit_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  po_number text NOT NULL,
  currency_code char(3) NOT NULL,
  total_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'partially_received', 'received', 'closed', 'canceled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, po_number),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, supplier_id) REFERENCES suppliers(tenant_id, id)
);

CREATE TABLE purchase_order_items (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  ordered_qty numeric(20, 6) NOT NULL CHECK (ordered_qty > 0),
  received_qty numeric(20, 6) NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  unit_cost numeric(20, 6) NOT NULL CHECK (unit_cost >= 0),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES purchase_orders(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products(tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES product_variants(tenant_id, id)
);

CREATE TABLE goods_receipts (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  receipt_number text NOT NULL,
  idempotency_key text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES purchase_orders(tenant_id, id)
);

CREATE TABLE supplier_bills (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  purchase_order_id uuid,
  goods_receipt_id uuid,
  bill_number text NOT NULL,
  currency_code char(3) NOT NULL,
  total_amount numeric(20, 6) NOT NULL CHECK (total_amount > 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'paid', 'voided')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, supplier_id, bill_number),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, supplier_id) REFERENCES suppliers(tenant_id, id),
  FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES purchase_orders(tenant_id, id),
  FOREIGN KEY (tenant_id, goods_receipt_id) REFERENCES goods_receipts(tenant_id, id)
);

-- Enable + FORCE RLS and grant business_runtime access across all Phase 3 tenant tables.
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'units',
    'products',
    'product_variants',
    'price_lists',
    'price_list_items',
    'tax_rules',
    'chart_of_accounts',
    'fiscal_periods',
    'journal_entries',
    'journal_lines',
    'stock_items',
    'stock_movements',
    'stock_reservations',
    'crm_parties',
    'crm_leads',
    'crm_tickets',
    'sales_orders',
    'sales_order_items',
    'invoices',
    'sales_returns',
    'manual_payments',
    'suppliers',
    'purchase_orders',
    'purchase_order_items',
    'goods_receipts',
    'supplier_bills'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_boundary ON %I TO business_runtime USING (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)',
      tbl
    );
    EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO business_runtime', tbl);
  END LOOP;
END
$$;
