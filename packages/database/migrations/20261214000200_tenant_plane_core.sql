-- Tenant-plane core tables with composite (tenant_id, id) keys/FKs and strict non-bypass RLS.
-- Executed by migration_owner; runtime access granted strictly to business_runtime (NOBYPASSRLS).

CREATE TABLE tenant_placement_fence (
  tenant_id uuid PRIMARY KEY,
  cell_id text NOT NULL,
  placement_epoch bigint NOT NULL CHECK (placement_epoch >= 1),
  fenced boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE legal_entities (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  name text NOT NULL,
  country_code char(2) NOT NULL,
  currency_code char(3) NOT NULL,
  tax_id text,
  status text NOT NULL CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE operational_units (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  name text NOT NULL,
  unit_type text NOT NULL CHECK (unit_type IN ('branch', 'warehouse', 'department', 'store')),
  status text NOT NULL CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE TABLE idempotency_keys (
  tenant_id uuid NOT NULL,
  operation text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress', 'completed', 'failed')),
  response_status integer,
  response_body jsonb,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, operation, idempotency_key)
);

CREATE TABLE outbox_events (
  seq_id bigint GENERATED ALWAYS AS IDENTITY,
  tenant_id uuid NOT NULL,
  event_id uuid NOT NULL,
  type text NOT NULL,
  schema_version integer NOT NULL CHECK (schema_version >= 1),
  placement_epoch bigint NOT NULL CHECK (placement_epoch >= 1),
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  aggregate_version integer NOT NULL CHECK (aggregate_version >= 1),
  occurred_at timestamptz NOT NULL,
  correlation_id text NOT NULL,
  causation_id text,
  producer text NOT NULL,
  payload jsonb NOT NULL,
  trace_context jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'dead_letter')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, seq_id),
  UNIQUE (tenant_id, event_id)
);

CREATE INDEX outbox_events_pending_idx ON outbox_events (status, next_attempt_at, seq_id);

CREATE TABLE inbox_events (
  tenant_id uuid NOT NULL,
  consumer text NOT NULL,
  event_id uuid NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, consumer, event_id)
);

CREATE TABLE audit_events (
  seq_id bigint GENERATED ALWAYS AS IDENTITY,
  tenant_id uuid NOT NULL,
  event_id uuid NOT NULL,
  actor_id text NOT NULL,
  actor_type text NOT NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('allowed', 'denied', 'error')),
  correlation_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, seq_id),
  UNIQUE (tenant_id, event_id)
);

-- Enforce RLS and FORCE RLS on every tenant-owned table for business_runtime.
ALTER TABLE tenant_placement_fence ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_placement_fence FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON tenant_placement_fence
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE legal_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE legal_entities FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON legal_entities
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE operational_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_units FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON operational_units
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON idempotency_keys
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbox_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON outbox_events
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE inbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE inbox_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON inbox_events
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_boundary ON audit_events
  TO business_runtime
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

REVOKE ALL ON TABLE
  tenant_placement_fence,
  legal_entities,
  operational_units,
  idempotency_keys,
  outbox_events,
  inbox_events,
  audit_events
  FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  tenant_placement_fence,
  legal_entities,
  operational_units,
  idempotency_keys,
  outbox_events,
  inbox_events,
  audit_events
  TO business_runtime;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO business_runtime;
