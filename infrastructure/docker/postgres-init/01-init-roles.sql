-- Initialize non-privileged PostgreSQL roles for Business OS local development.
-- Matches docs/blueprint.md §21.2: runtime roles must never own tables, bypass RLS,
-- or hold superuser / role-creation privileges.

DO $$
DECLARE
  db_name text := current_database();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'migration_owner') THEN
    CREATE ROLE migration_owner WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOBYPASSRLS
      PASSWORD 'migration_owner_dev';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'control_runtime') THEN
    CREATE ROLE control_runtime WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOBYPASSRLS
      PASSWORD 'control_runtime_dev';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'business_runtime') THEN
    CREATE ROLE business_runtime WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOBYPASSRLS
      PASSWORD 'business_runtime_dev';
  END IF;

  EXECUTE format('GRANT ALL PRIVILEGES ON DATABASE %I TO migration_owner', db_name);
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO control_runtime', db_name);
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO business_runtime', db_name);
END
$$;

-- Ensure migration_owner can manage schemas while PUBLIC cannot create objects.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO migration_owner;
GRANT USAGE ON SCHEMA public TO control_runtime;
GRANT USAGE ON SCHEMA public TO business_runtime;
