-- Phase 4 tenant-plane schema: Website Engine, E-commerce, Payments, Fulfillment, and Customer Portal.
-- Executed by migration_owner; runtime access granted strictly to business_runtime (NOBYPASSRLS).

CREATE TABLE websites (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  name text NOT NULL,
  slug text NOT NULL,
  theme_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'unpublished')),
  active_publication_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slug)
);

CREATE TABLE website_domains (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  website_id uuid NOT NULL,
  hostname text NOT NULL,
  verification_token text NOT NULL,
  status text NOT NULL DEFAULT 'pending_dns' CHECK (status IN ('pending_dns', 'verified', 'released')),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, website_id) REFERENCES websites(tenant_id, id)
);

-- Unique active hostname binding across tenants prevents stale domain takeover (SEC-14).
CREATE UNIQUE INDEX website_domains_active_hostname_idx
  ON website_domains (hostname)
  WHERE status <> 'released';

CREATE TABLE website_pages (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  website_id uuid NOT NULL,
  slug text NOT NULL,
  title text NOT NULL,
  locale text NOT NULL DEFAULT 'en',
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, website_id, slug, locale),
  FOREIGN KEY (tenant_id, website_id) REFERENCES websites(tenant_id, id)
);

CREATE TABLE website_page_revisions (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  page_id uuid NOT NULL,
  revision_no integer NOT NULL CHECK (revision_no >= 1),
  component_tree jsonb NOT NULL,
  seo_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_draft boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, page_id, revision_no),
  FOREIGN KEY (tenant_id, page_id) REFERENCES website_pages(tenant_id, id)
);

CREATE TABLE website_publications (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  website_id uuid NOT NULL,
  manifest jsonb NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  published_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, website_id, version),
  FOREIGN KEY (tenant_id, website_id) REFERENCES websites(tenant_id, id)
);

CREATE TABLE ecommerce_carts (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  website_id uuid NOT NULL,
  customer_session_id text NOT NULL,
  currency_code char(3) NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'checked_out', 'abandoned')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, website_id) REFERENCES websites(tenant_id, id)
);

CREATE TABLE ecommerce_orders (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  website_id uuid NOT NULL,
  cart_id uuid,
  legal_entity_id uuid NOT NULL,
  order_number text NOT NULL,
  customer_email text NOT NULL,
  shipping_address jsonb NOT NULL,
  currency_code char(3) NOT NULL,
  subtotal_amount numeric(20, 6) NOT NULL CHECK (subtotal_amount >= 0),
  tax_amount numeric(20, 6) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(20, 6) NOT NULL CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'pending_payment' CHECK (
    status IN ('pending_payment', 'paid', 'fulfilling', 'fulfilled', 'canceled', 'refunded')
  ),
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, order_number),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, website_id) REFERENCES websites(tenant_id, id),
  FOREIGN KEY (tenant_id, cart_id) REFERENCES ecommerce_carts(tenant_id, id),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE TABLE payment_intents (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  ecommerce_order_id uuid NOT NULL,
  provider text NOT NULL CHECK (provider IN ('stripe', 'razorpay', 'mock_gateway')),
  external_intent_id text NOT NULL,
  amount numeric(20, 6) NOT NULL CHECK (amount > 0),
  currency_code char(3) NOT NULL,
  status text NOT NULL DEFAULT 'created' CHECK (
    status IN ('created', 'authorized', 'captured', 'failed', 'refunded')
  ),
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  UNIQUE (tenant_id, provider, external_intent_id),
  FOREIGN KEY (tenant_id, ecommerce_order_id) REFERENCES ecommerce_orders(tenant_id, id)
);

CREATE TABLE payment_webhooks (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  provider text NOT NULL CHECK (provider IN ('stripe', 'razorpay', 'mock_gateway')),
  external_event_id text NOT NULL,
  event_type text NOT NULL,
  signature_verified boolean NOT NULL,
  processing_status text NOT NULL CHECK (
    processing_status IN ('received', 'processed', 'ignored', 'failed')
  ),
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, provider, external_event_id)
);

CREATE TABLE fulfillments (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  ecommerce_order_id uuid NOT NULL,
  warehouse_unit_id uuid NOT NULL,
  carrier text NOT NULL,
  tracking_number text,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'packed', 'shipped', 'in_transit', 'delivered', 'exception')
  ),
  items jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, ecommerce_order_id) REFERENCES ecommerce_orders(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_unit_id) REFERENCES operational_units(tenant_id, id)
);

CREATE TABLE customer_portal_sessions (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  website_id uuid NOT NULL,
  customer_party_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, website_id) REFERENCES websites(tenant_id, id),
  FOREIGN KEY (tenant_id, customer_party_id) REFERENCES crm_parties(tenant_id, id)
);

-- Enable + FORCE RLS and grant business_runtime access across all Phase 4 tenant tables.
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'websites',
    'website_domains',
    'website_pages',
    'website_page_revisions',
    'website_publications',
    'ecommerce_carts',
    'ecommerce_orders',
    'payment_intents',
    'payment_webhooks',
    'fulfillments',
    'customer_portal_sessions'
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
