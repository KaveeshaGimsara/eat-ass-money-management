-- Data-preserving migration from legacy workspaces + workspace_members
-- to single-owner finance_profiles (run only against databases created
-- from the pre-refactor schema).
-- Fresh databases should use the Drizzle migrations generated in ./drizzle.

BEGIN;

-- 1. Rename workspace_type enum to profile_type if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'workspace_type')
     AND NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'profile_type') THEN
    ALTER TYPE workspace_type RENAME TO profile_type;
  END IF;
END $$;

-- 2. Rename workspaces table -> finance_profiles (preserving all UUIDs and owner_id)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'workspaces')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'finance_profiles') THEN
    ALTER TABLE workspaces RENAME TO finance_profiles;
  END IF;
END $$;

-- 3. Add single-owner profile metadata columns if missing
ALTER TABLE finance_profiles
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en-LK',
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Colombo',
  ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT 'wallet',
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

-- 4. Rename workspace_id foreign-key columns -> profile_id across domain tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'accounts',
    'categories',
    'transactions',
    'ledger_entries',
    'budgets',
    'recurring_transactions',
    'savings_goals',
    'import_batches',
    'transaction_templates',
    'loans',
    'tags',
    'attachments',
    'audit_logs'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = tbl AND column_name = 'workspace_id'
    ) THEN
      EXECUTE format('ALTER TABLE %I RENAME COLUMN workspace_id TO profile_id', tbl);
    END IF;
  END LOOP;
END $$;

-- 5. Rename transfers source/destination workspace columns -> profile columns
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transfers' AND column_name = 'source_workspace_id') THEN
    ALTER TABLE transfers RENAME COLUMN source_workspace_id TO source_profile_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transfers' AND column_name = 'destination_workspace_id') THEN
    ALTER TABLE transfers RENAME COLUMN destination_workspace_id TO destination_profile_id;
  END IF;
END $$;

-- 6. Remove multi-user membership table and member_role enum
DROP TABLE IF EXISTS workspace_members;
DROP TYPE IF EXISTS member_role;

COMMIT;
