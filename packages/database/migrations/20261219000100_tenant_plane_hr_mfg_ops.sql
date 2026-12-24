-- Phase 5 tenant-plane schema: HR/Payroll, Manufacturing/QA, Logistics, Projects/Operations, and Marketing/Consent.
-- Executed by migration_owner; runtime access granted strictly to business_runtime (NOBYPASSRLS).

-- ============================================================================
-- MOD-016 Human Resources
-- ============================================================================

CREATE TABLE employees (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  operational_unit_id uuid,
  manager_employee_id uuid,
  user_id uuid,
  employee_code text NOT NULL,
  full_name text NOT NULL,
  work_email text,
  restricted_pii_ref text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'terminated')),
  hired_at date NOT NULL,
  terminated_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, employee_code),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, operational_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, manager_employee_id) REFERENCES employees(tenant_id, id)
);

CREATE TABLE employment_contracts (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  employee_id uuid NOT NULL,
  employment_type text NOT NULL CHECK (employment_type IN ('salaried', 'daily_wage', 'contractor')),
  base_rate numeric(20, 6) NOT NULL CHECK (base_rate >= 0),
  currency_code char(3) NOT NULL,
  pay_frequency text NOT NULL CHECK (pay_frequency IN ('monthly', 'biweekly', 'weekly', 'daily')),
  effective_from date NOT NULL,
  effective_to date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'superseded', 'ended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  FOREIGN KEY (tenant_id, employee_id) REFERENCES employees(tenant_id, id)
);

CREATE TABLE attendance_records (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  employee_id uuid NOT NULL,
  work_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'half_day', 'leave', 'holiday')),
  hours_worked numeric(20, 6) NOT NULL DEFAULT 0 CHECK (hours_worked >= 0),
  overtime_hours numeric(20, 6) NOT NULL DEFAULT 0 CHECK (overtime_hours >= 0),
  timezone text NOT NULL DEFAULT 'UTC',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, employee_id, work_date),
  FOREIGN KEY (tenant_id, employee_id) REFERENCES employees(tenant_id, id)
);

CREATE TABLE leave_requests (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  employee_id uuid NOT NULL,
  leave_type text NOT NULL CHECK (leave_type IN ('annual', 'sick', 'unpaid', 'parental', 'other')),
  start_date date NOT NULL,
  end_date date NOT NULL,
  total_days numeric(20, 6) NOT NULL CHECK (total_days > 0),
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'canceled')),
  decided_by_user_id uuid,
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK (end_date >= start_date),
  FOREIGN KEY (tenant_id, employee_id) REFERENCES employees(tenant_id, id)
);

-- ============================================================================
-- MOD-017 Payroll & Compensation
-- ============================================================================

CREATE TABLE payroll_runs (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  currency_code char(3) NOT NULL,
  gross_total numeric(20, 6) NOT NULL DEFAULT 0 CHECK (gross_total >= 0),
  deductions_total numeric(20, 6) NOT NULL DEFAULT 0 CHECK (deductions_total >= 0),
  net_total numeric(20, 6) NOT NULL DEFAULT 0 CHECK (net_total >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'calculated', 'approved', 'posted', 'reversed')),
  journal_entry_id uuid,
  posting_key text,
  idempotency_key text NOT NULL,
  approved_by_user_id uuid,
  approved_at timestamptz,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  UNIQUE (tenant_id, posting_key),
  CHECK (period_end >= period_start),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, journal_entry_id) REFERENCES journal_entries(tenant_id, id)
);

CREATE TABLE payslips (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  payroll_run_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  gross_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
  deductions_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (deductions_amount >= 0),
  net_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (net_amount >= 0),
  currency_code char(3) NOT NULL,
  calculation_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'calculated' CHECK (status IN ('calculated', 'approved', 'paid', 'adjusted')),
  adjustment_of_payslip_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, payroll_run_id, employee_id),
  FOREIGN KEY (tenant_id, payroll_run_id) REFERENCES payroll_runs(tenant_id, id),
  FOREIGN KEY (tenant_id, employee_id) REFERENCES employees(tenant_id, id),
  FOREIGN KEY (tenant_id, adjustment_of_payslip_id) REFERENCES payslips(tenant_id, id)
);

-- ============================================================================
-- MOD-014 Manufacturing & Quality
-- ============================================================================

CREATE TABLE bills_of_materials (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  finished_product_id uuid NOT NULL,
  finished_variant_id uuid,
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  yield_quantity numeric(20, 6) NOT NULL CHECK (yield_quantity > 0),
  components jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, finished_product_id) REFERENCES products(tenant_id, id),
  FOREIGN KEY (tenant_id, finished_variant_id) REFERENCES product_variants(tenant_id, id)
);

CREATE UNIQUE INDEX bills_of_materials_revision_idx
  ON bills_of_materials (tenant_id, finished_product_id, COALESCE(finished_variant_id, '00000000-0000-0000-0000-000000000000'::uuid), revision);

CREATE TABLE work_orders (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  warehouse_unit_id uuid NOT NULL,
  bom_id uuid NOT NULL,
  order_number text NOT NULL,
  planned_quantity numeric(20, 6) NOT NULL CHECK (planned_quantity > 0),
  produced_quantity numeric(20, 6) NOT NULL DEFAULT 0 CHECK (produced_quantity >= 0),
  scrap_quantity numeric(20, 6) NOT NULL DEFAULT 0 CHECK (scrap_quantity >= 0),
  lot_number text,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'qa_pending', 'completed', 'canceled')),
  idempotency_key text NOT NULL,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, order_number),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, bom_id) REFERENCES bills_of_materials(tenant_id, id)
);

CREATE TABLE quality_checks (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  work_order_id uuid NOT NULL,
  inspection_stage text NOT NULL CHECK (inspection_stage IN ('in_process', 'final_release')),
  result text NOT NULL DEFAULT 'pending' CHECK (result IN ('pending', 'passed', 'failed', 'hold')),
  lot_number text,
  inspector_user_id uuid,
  notes text,
  inspected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, work_order_id) REFERENCES work_orders(tenant_id, id)
);

-- ============================================================================
-- MOD-015 Supply Chain & Logistics
-- ============================================================================

CREATE TABLE carrier_shipments (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  fulfillment_id uuid NOT NULL,
  carrier_code text NOT NULL,
  service_level text NOT NULL,
  tracking_number text NOT NULL,
  carrier_status text NOT NULL DEFAULT 'label_created' CHECK (
    carrier_status IN ('label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'exception', 'returned')
  ),
  weight_kg numeric(20, 6) CHECK (weight_kg IS NULL OR weight_kg > 0),
  shipping_cost numeric(20, 6) NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
  currency_code char(3) NOT NULL DEFAULT 'USD',
  last_external_event_id text,
  tracking_events jsonb NOT NULL DEFAULT '[]'::jsonb,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  UNIQUE (tenant_id, carrier_code, tracking_number),
  FOREIGN KEY (tenant_id, fulfillment_id) REFERENCES fulfillments(tenant_id, id)
);

-- ============================================================================
-- MOD-020 Projects & Operations
-- ============================================================================

CREATE TABLE projects (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  operational_unit_id uuid,
  customer_party_id uuid,
  code text NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'on_hold', 'completed', 'canceled')),
  billing_rate numeric(20, 6) NOT NULL DEFAULT 0 CHECK (billing_rate >= 0),
  currency_code char(3) NOT NULL DEFAULT 'USD',
  start_date date,
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  CHECK (due_date IS NULL OR start_date IS NULL OR due_date >= start_date),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, operational_unit_id) REFERENCES operational_units(tenant_id, id),
  FOREIGN KEY (tenant_id, customer_party_id) REFERENCES crm_parties(tenant_id, id)
);

CREATE TABLE project_tasks (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  assignee_employee_id uuid,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'blocked', 'review', 'done')),
  estimated_hours numeric(20, 6) NOT NULL DEFAULT 0 CHECK (estimated_hours >= 0),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES projects(tenant_id, id),
  FOREIGN KEY (tenant_id, assignee_employee_id) REFERENCES employees(tenant_id, id)
);

CREATE TABLE time_entries (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid,
  employee_id uuid NOT NULL,
  work_date date NOT NULL,
  hours numeric(20, 6) NOT NULL CHECK (hours > 0),
  billable boolean NOT NULL DEFAULT true,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'billed', 'rejected')),
  approved_by_user_id uuid,
  approved_at timestamptz,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, project_id) REFERENCES projects(tenant_id, id),
  FOREIGN KEY (tenant_id, task_id) REFERENCES project_tasks(tenant_id, id),
  FOREIGN KEY (tenant_id, employee_id) REFERENCES employees(tenant_id, id)
);

-- ============================================================================
-- MOD-019 Marketing & Growth
-- ============================================================================

CREATE TABLE marketing_campaigns (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  name text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp', 'social', 'web')),
  budget_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (budget_amount >= 0),
  currency_code char(3) NOT NULL,
  send_cap integer NOT NULL CHECK (send_cap >= 1),
  sent_count integer NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  segment_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'pending_approval', 'approved', 'scheduled', 'sending', 'completed', 'paused')
  ),
  approved_by_user_id uuid,
  scheduled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE TABLE consent_records (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  party_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp', 'phone')),
  status text NOT NULL CHECK (status IN ('opted_in', 'opted_out', 'suppressed')),
  source text NOT NULL,
  lawful_basis text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, party_id, channel),
  FOREIGN KEY (tenant_id, party_id) REFERENCES crm_parties(tenant_id, id)
);

-- Enable + FORCE RLS and grant business_runtime access across all Phase 5 tenant tables.
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'employees',
    'employment_contracts',
    'attendance_records',
    'leave_requests',
    'payroll_runs',
    'payslips',
    'bills_of_materials',
    'work_orders',
    'quality_checks',
    'carrier_shipments',
    'projects',
    'project_tasks',
    'time_entries',
    'marketing_campaigns',
    'consent_records'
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
