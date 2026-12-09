# Database Schema (59 PostgreSQL Tables)

All relational tables live in [`src/lib/db/schema.ts`](../src/lib/db/schema.ts) and generate into [`drizzle/0000_colorful_tombstone.sql`](../drizzle/0000_colorful_tombstone.sql), [`drizzle/0001_exotic_sasquatch.sql`](../drizzle/0001_exotic_sasquatch.sql), [`drizzle/0002_dark_iron_patriot.sql`](../drizzle/0002_dark_iron_patriot.sql), and [`drizzle/0003_charming_dagger.sql`](../drizzle/0003_charming_dagger.sql). All monetary amounts use PostgreSQL `NUMERIC(20, 2)` and quantities/rates use `NUMERIC(20, 4)` / `NUMERIC(24, 8)` / `NUMERIC(24, 10)`.

## Complete Table Groups

1. **Auth & Owner Config (5 tables):** `auth_user`, `auth_session`, `auth_account`, `auth_verification`, `owner_settings` (`sidebar_mode`, `dashboard_widgets`, `transfer_settings`, `ui_preferences`, `notification_preferences`).
2. **Profiles, Accounts & Categories (6 tables):** `finance_profiles` (`description`, `icon`, `icon_bg`), `account_groups`, `accounts` (15 types + `bank_name`, `account_reference`, `opened_on`, `statement_closing_day`, `interest_enabled`, `annual_interest_rate`, `interest_calc_method`, `interest_payment_frequency`, `interest_payment_day`, `minimum_balance`, `low_balance_threshold`, `balance_alerts_enabled`, `include_in_net_worth`, `exclude_from_analytics`), `categories` (`icon`, `icon_bg`, `icon_fg`, `icon_size`, `parent_id`), `labels`, `transaction_labels`.
3. **Ledger & Transactions (5 tables):** `transactions`, `transaction_splits`, `refunds`, `transfers`, `ledger_entries`.
4. **People, Debts & Loans (5 tables):** `people` (`address`, `avatar_url`, relationship labels, zero login capability), `debts`, `debt_payments`, `loans`, `loan_repayments`.
5. **Budgets, Planning & Goals (9 tables):** `budgets`, `budget_categories`, `budget_allocations`, `recurrence_rules`, `scheduled_occurrences`, `bills`, `subscriptions`, `savings_goals`, `savings_goal_contributions`.
6. **Investments, Fixed Deposits & Rules (13 tables):** `investments` (`stock`, `etf`, `mutual_fund`, `crypto`, `gold`, `bond`, `fixed_deposit`, `other`, `is_archived`), `investment_transactions`, `fixed_deposits`, `fixed_deposit_contributions`, `fixed_deposit_rate_history`, `account_interest_rate_history`, `automatic_rules`, `transaction_templates`, `shopping_lists`, `shopping_list_items`, `warranties` (`attachment_key`, `is_archived`), `reimbursement_claims`, `exchange_rates`.
7. **Attachments, Reconciliation, Import Pipeline & Offline Sync (16 tables):** `attachments` (signed-URL metadata only; zero raw binary blobs in PostgreSQL), `account_statements`, `reconciliation_sessions`, `reconciliation_matches`, `import_batches`, `import_rows`, `import_mappings`, `import_match_candidates`, `backup_snapshots`, `deleted_records`, `device_sync_state`, `sync_operations`, `notifications`, `audit_logs`, `payees`, `income_sources`.

## Key Indexes

- Owner/Profile scopes: `finance_profiles_owner_idx`, `people_owner_idx`, `accounts_profile_idx`, `accounts_profile_archived_idx`, `categories_profile_idx`, `categories_parent_idx`
- Transaction hot paths: `transactions_profile_date_idx`, `transactions_account_date_idx`, `transactions_category_idx`, `transactions_profile_status_idx`, `transactions_profile_type_date_idx`
- Debts/Loans & Fixed Deposits: `debts_person_idx`, `debts_status_idx`, `debt_payments_debt_idx`, `loans_person_idx`, `loans_status_idx`, `fixed_deposits_profile_idx`, `fixed_deposits_status_idx`, `fixed_deposit_rate_history_fd_idx`, `account_interest_rate_history_acc_idx`
