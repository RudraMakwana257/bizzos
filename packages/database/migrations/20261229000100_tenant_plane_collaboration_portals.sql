-- Phase 6 tenant-plane schema: Collaboration (MOD-021), Documents & Knowledge (MOD-022), and Stakeholder Portals (MOD-026).
-- Executed by migration_owner; runtime access granted strictly to business_runtime (NOBYPASSRLS).

-- ============================================================================
-- MOD-022 Documents & Knowledge
-- ============================================================================

CREATE TABLE folders (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  parent_folder_id uuid,
  name text NOT NULL,
  visibility text NOT NULL DEFAULT 'tenant' CHECK (visibility IN ('private', 'team', 'tenant', 'portal')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, parent_folder_id) REFERENCES folders(tenant_id, id)
);

CREATE INDEX idx_folders_tenant_parent ON folders (tenant_id, parent_folder_id);

CREATE TABLE documents (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  folder_id uuid,
  title text NOT NULL,
  document_type text NOT NULL DEFAULT 'general' CHECK (
    document_type IN ('general', 'contract', 'policy', 'knowledge_base', 'invoice_attachment', 'compliance')
  ),
  classification text NOT NULL DEFAULT 'internal' CHECK (
    classification IN ('public', 'internal', 'confidential', 'restricted')
  ),
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'pending_approval', 'approved', 'archived', 'deleted')
  ),
  current_version_number integer NOT NULL DEFAULT 0 CHECK (current_version_number >= 0),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  ocr_text text,
  created_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, folder_id) REFERENCES folders(tenant_id, id)
);

CREATE INDEX idx_documents_tenant_folder_status ON documents (tenant_id, folder_id, status);

CREATE TABLE file_objects (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  object_key text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  checksum_sha256 char(64) NOT NULL,
  scan_status text NOT NULL DEFAULT 'PENDING_SCAN' CHECK (
    scan_status IN ('PENDING_SCAN', 'CLEAN', 'QUARANTINED')
  ),
  scanner_ref text,
  scanned_at timestamptz,
  created_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, object_key)
);

CREATE TABLE document_versions (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  document_id uuid NOT NULL,
  file_object_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number >= 1),
  checksum_sha256 char(64) NOT NULL,
  change_summary text,
  created_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, document_id, version_number),
  FOREIGN KEY (tenant_id, document_id) REFERENCES documents(tenant_id, id),
  FOREIGN KEY (tenant_id, file_object_id) REFERENCES file_objects(tenant_id, id)
);

CREATE TABLE document_shares (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  document_id uuid NOT NULL,
  document_version_id uuid,
  recipient_email text,
  permission text NOT NULL DEFAULT 'view' CHECK (permission IN ('view', 'download')),
  token_hash char(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  max_downloads integer CHECK (max_downloads IS NULL OR max_downloads >= 1),
  download_count integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  revoked_at timestamptz,
  revoke_reason text,
  created_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, token_hash),
  CHECK (max_downloads IS NULL OR download_count <= max_downloads),
  FOREIGN KEY (tenant_id, document_id) REFERENCES documents(tenant_id, id),
  FOREIGN KEY (tenant_id, document_version_id) REFERENCES document_versions(tenant_id, id)
);

CREATE INDEX idx_document_shares_tenant_doc ON document_shares (tenant_id, document_id, revoked_at);

CREATE TABLE document_approvals (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  document_id uuid NOT NULL,
  document_version_id uuid NOT NULL,
  approver_user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  note text,
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, document_version_id, approver_user_id),
  FOREIGN KEY (tenant_id, document_id) REFERENCES documents(tenant_id, id),
  FOREIGN KEY (tenant_id, document_version_id) REFERENCES document_versions(tenant_id, id)
);

CREATE TABLE retention_holds (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  document_id uuid NOT NULL,
  legal_hold boolean NOT NULL DEFAULT false,
  retain_until timestamptz,
  reason text NOT NULL,
  lawful_basis text NOT NULL,
  released_at timestamptz,
  release_reason text,
  created_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK (legal_hold = true OR retain_until IS NOT NULL),
  FOREIGN KEY (tenant_id, document_id) REFERENCES documents(tenant_id, id)
);

CREATE INDEX idx_retention_holds_tenant_doc ON retention_holds (tenant_id, document_id, released_at);

-- ============================================================================
-- MOD-021 Communication
-- ============================================================================

CREATE TABLE channels (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid,
  name text NOT NULL,
  slug text NOT NULL,
  channel_type text NOT NULL DEFAULT 'private' CHECK (
    channel_type IN ('public', 'private', 'direct', 'announcement', 'support')
  ),
  description text,
  is_archived boolean NOT NULL DEFAULT false,
  created_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slug),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE TABLE channel_members (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  channel_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'moderator', 'member', 'guest')),
  revoked_at timestamptz,
  revoke_reason text,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, channel_id, user_id),
  FOREIGN KEY (tenant_id, channel_id) REFERENCES channels(tenant_id, id)
);

CREATE INDEX idx_channel_members_tenant_user ON channel_members (tenant_id, user_id, revoked_at);

CREATE TABLE messages (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  channel_id uuid NOT NULL,
  parent_message_id uuid,
  sender_user_id uuid NOT NULL,
  body text NOT NULL,
  attachment_document_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  idempotency_key text NOT NULL,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, channel_id) REFERENCES channels(tenant_id, id),
  FOREIGN KEY (tenant_id, parent_message_id) REFERENCES messages(tenant_id, id)
);

CREATE INDEX idx_messages_tenant_channel_created ON messages (tenant_id, channel_id, created_at DESC);

CREATE TABLE announcements (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid,
  channel_id uuid,
  title text NOT NULL,
  body text NOT NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'urgent')),
  published_by_user_id uuid NOT NULL,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK (expires_at IS NULL OR published_at IS NULL OR expires_at >= published_at),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id),
  FOREIGN KEY (tenant_id, channel_id) REFERENCES channels(tenant_id, id)
);

CREATE TABLE notifications (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  recipient_user_id uuid NOT NULL,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email', 'sms', 'push')),
  title text NOT NULL,
  body text NOT NULL,
  resource_type text,
  resource_id uuid,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'read', 'failed')),
  read_at timestamptz,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX idx_notifications_tenant_recipient ON notifications (
  tenant_id,
  recipient_user_id,
  status,
  created_at DESC
);

CREATE TABLE notification_preferences (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  user_id uuid NOT NULL,
  category text NOT NULL,
  in_app_enabled boolean NOT NULL DEFAULT true,
  email_enabled boolean NOT NULL DEFAULT true,
  sms_enabled boolean NOT NULL DEFAULT false,
  push_enabled boolean NOT NULL DEFAULT false,
  digest_frequency text NOT NULL DEFAULT 'immediate' CHECK (
    digest_frequency IN ('immediate', 'daily', 'weekly', 'off')
  ),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, user_id, category)
);

CREATE TABLE calendar_events (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid,
  organizer_user_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  location text,
  video_meeting_url text,
  attendee_user_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'canceled', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE INDEX idx_calendar_events_tenant_window ON calendar_events (tenant_id, starts_at, ends_at);

-- ============================================================================
-- MOD-026 Stakeholder Portals
-- ============================================================================

CREATE TABLE portal_configs (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  legal_entity_id uuid,
  stakeholder_type text NOT NULL CHECK (
    stakeholder_type IN (
      'CUSTOMER',
      'EMPLOYEE',
      'SUPPLIER',
      'DISTRIBUTOR',
      'FRANCHISEE',
      'CONTRACTOR',
      'ACCOUNTANT',
      'AUDITOR',
      'INVESTOR',
      'PARTNER',
      'DEVELOPER'
    )
  ),
  slug text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  branding jsonb NOT NULL DEFAULT '{}'::jsonb,
  allowed_modules jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slug),
  UNIQUE (tenant_id, stakeholder_type, slug),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities(tenant_id, id)
);

CREATE TABLE portal_invitations (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  portal_config_id uuid NOT NULL,
  email text NOT NULL,
  stakeholder_type text NOT NULL CHECK (
    stakeholder_type IN (
      'CUSTOMER',
      'EMPLOYEE',
      'SUPPLIER',
      'DISTRIBUTOR',
      'FRANCHISEE',
      'CONTRACTOR',
      'ACCOUNTANT',
      'AUDITOR',
      'INVESTOR',
      'PARTNER',
      'DEVELOPER'
    )
  ),
  token_hash char(64) NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  invited_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, token_hash),
  FOREIGN KEY (tenant_id, portal_config_id) REFERENCES portal_configs(tenant_id, id)
);

CREATE INDEX idx_portal_invitations_tenant_config ON portal_invitations (
  tenant_id,
  portal_config_id,
  status
);

CREATE TABLE external_memberships (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  portal_config_id uuid NOT NULL,
  user_id uuid NOT NULL,
  party_id uuid,
  stakeholder_type text NOT NULL CHECK (
    stakeholder_type IN (
      'CUSTOMER',
      'EMPLOYEE',
      'SUPPLIER',
      'DISTRIBUTOR',
      'FRANCHISEE',
      'CONTRACTOR',
      'ACCOUNTANT',
      'AUDITOR',
      'INVESTOR',
      'PARTNER',
      'DEVELOPER'
    )
  ),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, portal_config_id, user_id),
  FOREIGN KEY (tenant_id, portal_config_id) REFERENCES portal_configs(tenant_id, id),
  FOREIGN KEY (tenant_id, party_id) REFERENCES crm_parties(tenant_id, id)
);

CREATE INDEX idx_external_memberships_tenant_user ON external_memberships (
  tenant_id,
  user_id,
  revoked_at
);

CREATE TABLE portal_resource_grants (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  external_membership_id uuid NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid NOT NULL,
  scope text NOT NULL DEFAULT 'read' CHECK (scope IN ('read', 'comment', 'submit', 'download', 'manage')),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text,
  granted_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, external_membership_id, resource_type, resource_id, scope),
  FOREIGN KEY (tenant_id, external_membership_id) REFERENCES external_memberships(tenant_id, id)
);

CREATE INDEX idx_portal_resource_grants_tenant_membership ON portal_resource_grants (
  tenant_id,
  external_membership_id,
  revoked_at
);

-- Enable + FORCE RLS and grant business_runtime access across all Phase 6 tenant tables.
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'folders',
    'documents',
    'file_objects',
    'document_versions',
    'document_shares',
    'document_approvals',
    'retention_holds',
    'channels',
    'channel_members',
    'messages',
    'announcements',
    'notifications',
    'notification_preferences',
    'calendar_events',
    'portal_configs',
    'portal_invitations',
    'external_memberships',
    'portal_resource_grants'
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
