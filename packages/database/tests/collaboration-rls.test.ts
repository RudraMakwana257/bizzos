import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Kysely } from 'kysely';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPgPool,
  createTenantDb,
  runMigrations,
  type TenantDatabase,
  withTenantTransaction,
} from '../src/index.js';

const INIT_ROLES_SQL_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../infrastructure/docker/postgres-init/01-init-roles.sql',
);

const PHASE6_TABLES = [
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
  'portal_resource_grants',
];

describe('PostgreSQL 17 RLS isolation for Phase 6 Collaboration, Documents & Portals', () => {
  let container: StartedPostgreSqlContainer | undefined;
  let adminPool: Pool | undefined;
  let migrationPool: Pool | undefined;
  let runtimePool: Pool | undefined;
  let tenantDb: Kysely<TenantDatabase> | undefined;

  function db(): Kysely<TenantDatabase> {
    if (!tenantDb) {
      throw new Error('tenantDb not initialized');
    }
    return tenantDb;
  }

  function pool(): Pool {
    if (!runtimePool) {
      throw new Error('runtimePool not initialized');
    }
    return runtimePool;
  }

  const tenantA = generateUuidV7();
  const tenantB = generateUuidV7();
  const entityA = generateUuidV7();
  const entityB = generateUuidV7();
  const userA = generateUuidV7();
  const userB = generateUuidV7();

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('bizzos_test')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();

    const host = container.getHost();
    const port = container.getPort();
    const database = container.getDatabase();

    adminPool = createPgPool({
      host,
      port,
      database,
      user: container.getUsername(),
      password: container.getPassword(),
    });

    const initRolesSql = await readFile(INIT_ROLES_SQL_PATH, 'utf8');
    await adminPool.query(initRolesSql);

    migrationPool = createPgPool({
      host,
      port,
      database,
      user: 'migration_owner',
      password: 'migration_owner_dev',
    });

    await runMigrations(migrationPool);

    runtimePool = createPgPool({
      host,
      port,
      database,
      user: 'business_runtime',
      password: 'business_runtime_dev',
      max: 1,
    });
    tenantDb = createTenantDb(runtimePool);

    await withTenantTransaction(db(), tenantA, async (trx) => {
      await trx
        .insertInto('legal_entities')
        .values({
          tenant_id: tenantA,
          id: entityA,
          name: 'Tenant A Corp',
          country_code: 'US',
          currency_code: 'USD',
          tax_id: null,
          status: 'active',
        })
        .execute();
    });

    await withTenantTransaction(db(), tenantB, async (trx) => {
      await trx
        .insertInto('legal_entities')
        .values({
          tenant_id: tenantB,
          id: entityB,
          name: 'Tenant B Corp',
          country_code: 'IN',
          currency_code: 'INR',
          tax_id: null,
          status: 'active',
        })
        .execute();
    });
  }, 120_000);

  afterAll(async () => {
    await runtimePool?.end();
    await migrationPool?.end();
    await adminPool?.end();
    await container?.stop();
  });

  it('enables and forces RLS on all 18 Phase 6 tables', async () => {
    if (!adminPool) {
      throw new Error('adminPool not initialized');
    }
    const rlsRes = await adminPool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ANY($1::text[])`,
      [PHASE6_TABLES],
    );

    expect(rlsRes.rows).toHaveLength(PHASE6_TABLES.length);
    for (const row of rlsRes.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }
  });

  it('isolates documents, communication, and portal records across tenants and blocks cross-tenant FKs', async () => {
    const folderA = generateUuidV7();
    const docA = generateUuidV7();
    const fileA = generateUuidV7();
    const versionA = generateUuidV7();
    const channelA = generateUuidV7();
    const portalA = generateUuidV7();
    const membershipA = generateUuidV7();
    const sha256 = 'b'.repeat(64);
    const tokenHash = 'c'.repeat(64);

    await withTenantTransaction(db(), tenantA, async (trx) => {
      await trx
        .insertInto('folders')
        .values({
          tenant_id: tenantA,
          id: folderA,
          legal_entity_id: entityA,
          parent_folder_id: null,
          name: 'Contracts',
        })
        .execute();

      await trx
        .insertInto('documents')
        .values({
          tenant_id: tenantA,
          id: docA,
          legal_entity_id: entityA,
          folder_id: folderA,
          title: 'NDA Tenant A',
          ocr_text: null,
          created_by_user_id: userA,
        })
        .execute();

      await trx
        .insertInto('file_objects')
        .values({
          tenant_id: tenantA,
          id: fileA,
          object_key: `tenants/${tenantA}/docs/nda.pdf`,
          mime_type: 'application/pdf',
          size_bytes: 1024,
          checksum_sha256: sha256,
          scanner_ref: null,
          scanned_at: null,
          created_by_user_id: userA,
        })
        .execute();

      await trx
        .insertInto('document_versions')
        .values({
          tenant_id: tenantA,
          id: versionA,
          document_id: docA,
          file_object_id: fileA,
          version_number: 1,
          checksum_sha256: sha256,
          change_summary: 'v1',
          created_by_user_id: userA,
        })
        .execute();

      await trx
        .insertInto('document_shares')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          document_id: docA,
          document_version_id: versionA,
          recipient_email: 'partner@example.com',
          token_hash: tokenHash,
          expires_at: new Date('2027-01-01T00:00:00Z'),
          max_downloads: 5,
          revoked_at: null,
          revoke_reason: null,
          created_by_user_id: userA,
        })
        .execute();

      await trx
        .insertInto('retention_holds')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          document_id: docA,
          legal_hold: true,
          retain_until: null,
          reason: 'Litigation hold',
          lawful_basis: 'legal_obligation',
          released_at: null,
          release_reason: null,
          created_by_user_id: userA,
        })
        .execute();

      await trx
        .insertInto('channels')
        .values({
          tenant_id: tenantA,
          id: channelA,
          legal_entity_id: entityA,
          name: 'General',
          slug: 'general',
          description: null,
          created_by_user_id: userA,
        })
        .execute();

      await trx
        .insertInto('channel_members')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          channel_id: channelA,
          user_id: userA,
          revoked_at: null,
          revoke_reason: null,
        })
        .execute();

      await trx
        .insertInto('messages')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          channel_id: channelA,
          parent_message_id: null,
          sender_user_id: userA,
          body: 'Confidential tenant A message',
          idempotency_key: 'msg-a-1',
          edited_at: null,
          deleted_at: null,
        })
        .execute();

      await trx
        .insertInto('portal_configs')
        .values({
          tenant_id: tenantA,
          id: portalA,
          legal_entity_id: entityA,
          stakeholder_type: 'AUDITOR',
          slug: 'auditor-portal',
          branding: { displayName: 'Tenant A Audit Portal' },
        })
        .execute();

      await trx
        .insertInto('external_memberships')
        .values({
          tenant_id: tenantA,
          id: membershipA,
          portal_config_id: portalA,
          user_id: userA,
          party_id: null,
          stakeholder_type: 'AUDITOR',
          revoked_at: null,
          revoke_reason: null,
        })
        .execute();

      await trx
        .insertInto('portal_resource_grants')
        .values({
          tenant_id: tenantA,
          id: generateUuidV7(),
          external_membership_id: membershipA,
          resource_type: 'document',
          resource_id: docA,
          scope: 'read',
          expires_at: null,
          revoked_at: null,
          revoke_reason: null,
          granted_by_user_id: userA,
        })
        .execute();
    });

    // Tenant B sees zero rows from Tenant A on the same pooled connection
    await withTenantTransaction(db(), tenantB, async (trx) => {
      expect(await trx.selectFrom('folders').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('documents').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('file_objects').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('document_versions').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('document_shares').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('retention_holds').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('channels').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('channel_members').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('messages').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('portal_configs').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('external_memberships').selectAll().execute()).toEqual([]);
      expect(await trx.selectFrom('portal_resource_grants').selectAll().execute()).toEqual([]);
    });

    // Fail-closed when app.tenant_id context is missing
    const client = await pool().connect();
    try {
      const noCtxRes = await client.query<{ cnt: number }>(
        'SELECT count(*)::int AS cnt FROM documents',
      );
      expect(noCtxRes.rows[0]?.cnt).toBe(0);
    } finally {
      client.release();
    }

    // Cross-tenant composite FK rejection: Tenant B cannot reference Tenant A's document or channel or membership
    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('document_versions')
          .values({
            tenant_id: tenantB,
            id: generateUuidV7(),
            document_id: docA,
            file_object_id: fileA,
            version_number: 1,
            checksum_sha256: sha256,
            change_summary: null,
            created_by_user_id: userB,
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('messages')
          .values({
            tenant_id: tenantB,
            id: generateUuidV7(),
            channel_id: channelA,
            parent_message_id: null,
            sender_user_id: userB,
            body: 'Cross-tenant hijack',
            idempotency_key: 'msg-b-hijack',
            edited_at: null,
            deleted_at: null,
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantTransaction(db(), tenantB, async (trx) => {
        await trx
          .insertInto('portal_resource_grants')
          .values({
            tenant_id: tenantB,
            id: generateUuidV7(),
            external_membership_id: membershipA,
            resource_type: 'document',
            resource_id: docA,
            scope: 'download',
            expires_at: null,
            revoked_at: null,
            revoke_reason: null,
            granted_by_user_id: userB,
          })
          .execute();
      }),
    ).rejects.toThrow(/foreign key constraint/i);
  });
});
