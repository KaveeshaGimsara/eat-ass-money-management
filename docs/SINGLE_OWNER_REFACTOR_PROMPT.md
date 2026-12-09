# Refactor Prompt — Make This a Private Single-Owner Money Manager

> Copy everything below this line into the coding agent working in the existing `eat-ass-money-management` repository. Do not start a new project or replace the existing app with a mockup.

---

You are a senior full-stack engineer and product-minded database architect. Refactor the **existing repository** for **(Eat Ass) Money Management and Tracking App** into a private, single-owner personal finance application.

## 1. Product definition — follow exactly

This is a personal money management and tracking application for ONE owner: me.

I need to manage:
- My Personal finances.
- Business A, Business B and any additional businesses that I personally own/manage.
- Multiple bank accounts, cash wallets, savings accounts, credit cards and digital wallets under each of those financial profiles.
- Transfers between my own accounts, including Personal → Business, Business A → Business B and account-to-account movements.

**Personal, Business A and Business B are financial profiles/ledgers belonging to the same owner. They are NOT separate users, tenants, organisations, customers or shared workspaces.**

This is NOT a SaaS platform and NOT a multi-user application.

## 2. Strictly remove these concepts everywhere

Remove from the code, UI, API, database target schema, navigation, tests and documentation:

- Public sign-up / registration.
- Multiple end-user accounts.
- Admin panel or super-admin panel.
- User directory, user management or customer management.
- Members, invitations, roles and permissions for other people.
- Workspace membership and workspace role authorization.
- Multi-tenant or organisation architecture.
- Shared household/trip/project ledgers and collaborative expense splitting.
- Family member logins or shared access to my financial records.
- SaaS subscription plans, customer billing and per-user limits.

Do not rename the admin panel to another name. Do not build one at all. The normal finance dashboard is the owner's dashboard and must remain.

## 3. Keep private owner authentication

The hosted app must still be protected. Implement one private owner login, not an open registration system.

- Keep a simple sign-in page only.
- Remove the sign-up toggle, create-account link, registration form and public sign-up API.
- Provision the single owner through a one-time CLI/bootstrap script or secure deployment-only command.
- Restrict sign-in server-side to an allow-listed environment variable such as `OWNER_EMAIL`.
- Do not hard-code a password or secret. Use Better Auth securely and store secrets only in environment variables.
- If a database user table is required by Better Auth, it must contain only the provisioned owner account. Do not expose user creation to the public.
- Every finance API request must require a valid session and verify the session email against `OWNER_EMAIL` on the server.
- Derive identity from the verified session. Never trust `userId`, `ownerId` or profile ownership from client payloads.
- Add rate limiting and safe error messages for login.
- Do not add admin routes, user settings for other people, invites, or roles.

## 4. Replace workspaces with financial profiles

Refactor the current `workspace` concept to `financial profile` in code and visible UI.

Suggested profile types:
- `personal`
- `business`

Examples:
- Personal
- Business A
- Business B
- Athals / any other business profile I create

Requirements:
- I can create, rename, recolour, reorder, archive and select my own financial profiles.
- Every profile belongs to the single configured owner.
- Each profile has a base currency, locale/timezone, icon, colour and sort order.
- Profile switching changes the selected ledger/report context; it never changes the logged-in person.
- Provide an `All Finances` view aggregating only my own profiles.
- Cross-profile transfers must be supported.
- Do not create a member table, profile invite or role field.

Database guidance:
- Prefer `finance_profiles` as the table name and `profile_id` as the foreign-key name instead of `workspaces` / `workspace_id`.
- Remove `workspace_members` and `member_role` from the target schema.
- Remove workspace membership and role authorization code.
- If the database may already contain real records, create a data-preserving migration mapping existing workspaces to finance profiles and preserving all account, transaction, transfer and ledger relationships. Never silently delete financial data.
- If it is confirmed that the database is empty and disposable, a clean migration may be used; document why.

## 5. Preserve and improve the financial functionality

Do not remove existing money-management features just because the user model is simplified. Keep and improve:

### Core daily use
- Dashboard with total balances by currency, income, expenses, net cash flow, recent transactions and charts.
- Fast add expense, income and transfer.
- Amount calculator, quick templates, recent payees/categories and useful keyboard shortcuts.
- Transactions with date/time, account, category/subcategory, payee, payment method, note, tags and attachments.
- Search, filters, saved views, bulk edit, duplicate, undo and recoverable trash.
- Split transactions and partial/full refunds.

### Accounts and transfers
- Bank, cash, savings, credit-card, digital-wallet and external-balance accounts.
- Account groups, custom icons/colours, opening balance and running balance.
- Credit-card limit, statement date, due date and liability/payment tracking.
- Transfers between any two accounts belonging to me, including across financial profiles.
- A transfer is one record with two linked ledger movements committed atomically.
- Transfers must not inflate income or expenses. Cross-profile transfers must be eliminated from consolidated All Finances totals.
- Support manual FX rate and fees for cross-currency transfers; store the rate and both currency amounts.
- Never execute real bank transfers or payments.

### Everyday planning
- Budgets with weekly/monthly/yearly/custom periods, rollover and alerts.
- Recurring transactions, scheduled payments, bills calendar and subscription reminders.
- Savings goals, sinking funds and contribution history.
- Loans/debts and repayment schedules for money I borrow or lend.
- Counterparty names can be plain text records only. They do not get logins or access.
- Business profiles with income sources, payees, projects/tags, operating expenses, owner contributions/draws and business reports.

### Import/export and recovery
- Wallet by BudgetBakers CSV import compatibility.
- Generic CSV and Excel import with column mapping, validation and preview.
- Detect duplicates and transfer pairs; flag uncertain/unmatched rows for my review.
- Atomic import batches and rollback.
- CSV, XLSX and PDF exports.
- Full-fidelity JSON backup/restore including profiles, accounts, categories, transactions, transfers, tags, splits, schedules and relationships.
- Reconciliation against bank statements and running-balance checks.
- PDF statement OCR can be a later-stage optional feature; always require preview and confirmation.

### Privacy and offline use
- Manual entry and file import must work without bank sync, SMS reading, contact access or AI.
- Plan IndexedDB offline cache and sync outbox with idempotency keys.
- Show pending/synced/conflict status clearly.
- No silent conflict overwrite.
- Keep the owner's data exportable and restorable.

## 6. UI direction

Keep the selected **light theme**: clean, minimal, premium and calm.

- White/off-white surfaces, soft neutral borders, restrained blue or indigo accent, subtle status colours.
- Lucide icons, consistent spacing, responsive layouts and smooth but restrained transitions.
- No excessive neon, clutter, giant cards or decorative effects.
- Left navigation: Overview, Transactions, Accounts, Transfers, Budgets, Calendar, Savings & Goals, Debts & Loans, Business Profiles, Reports, Import/Export.
- A compact profile switcher for Personal / Business A / Business B / All Finances.
- Quick-add action for Expense / Income / Transfer.
- Settings should cover only the owner's app preferences, profiles, categories, accounts, backup, privacy and security.
- Do not show Users, Members, Roles, Invitations, Admin, Organisation, Team, Shared Spaces or SaaS Billing anywhere.
- The dashboard is a finance dashboard, not an admin panel.

## 7. Database and financial integrity

Use Neon PostgreSQL + Drizzle ORM. Keep monetary values as `NUMERIC`, not JavaScript floating-point values in storage.

The target model should include the necessary tables for:
- Better Auth single owner/session.
- `owner_settings` (singleton settings).
- `finance_profiles`.
- `account_groups`, `accounts`, `categories`.
- `payees`, `income_sources`, `tags`, `transaction_tags`.
- `transactions`, `transaction_splits`, `refunds`.
- `transfers`, `ledger_entries`.
- `budgets`, `budget_allocations`.
- `recurrence_rules`, `scheduled_occurrences`, `bills`, `subscriptions`.
- `savings_goals`, `savings_goal_contributions`.
- `loans`, `loan_repayments`, `reimbursement_claims`.
- `account_statements`, `reconciliation_sessions`, `reconciliation_matches`.
- `import_batches`, `import_rows`, `import_mappings`, `import_match_candidates`.
- `transaction_templates`, `attachments`, `exchange_rates`.
- `backup_snapshots`, `deleted_records`, `device_sync_state`, `sync_operations`, `notifications`, `audit_logs`.

Do not add `workspace_members`, `workspace_invites`, `member_role`, shared expense/member split tables, tenant tables or SaaS billing tables.

Enforce:
- All financial records belong to one owner and one financial profile where appropriate.
- Account and category references are valid for the transaction's profile.
- Transfer source and destination accounts belong to this owner; they may be in different profiles.
- Transfer source and destination cannot be the same account.
- Transfer row and both ledger movements are committed in one database transaction.
- Split line amounts sum exactly to the parent transaction amount.
- Refunds link to the original transaction and do not erase it.
- Credit-card purchases and payments do not double-count expenses.
- Currency conversions store dated rates and source/destination amounts.
- Import duplicate detection is deterministic and safe.

## 8. Refactor the existing repository — do not only write a plan

Inspect and update the actual existing files, including at least:

- `src/app/login/page.tsx`
- `src/app/api/auth/[...all]/route.ts`
- `src/lib/auth.ts`
- `src/lib/auth-client.ts`
- `src/lib/db/schema.ts`
- `src/app/api/finance/route.ts`
- `src/components/finance-app.tsx`
- `src/app/page.tsx`
- `README.md`
- `docs/ARCHITECTURE.md`
- `docs/IMPLEMENTATION_STATUS.md`
- `docs/RESEARCH_NOTES.md`

Also inspect all other routes, scripts, config and docs for user/member/role/workspace/shared/SaaS concepts. Update every relevant reference consistently.

Do not simply hide a sign-up button while leaving public sign-up endpoints active. Do not simply rename `workspace` in visible text while retaining unused membership and role infrastructure. Refactor the real data model and server authorization.

## 9. Testing and verification

Add or update tests for:

1. Non-allow-listed email cannot sign in or access finance APIs.
2. Public sign-up endpoint is disabled/unavailable.
3. Owner can sign in and access only their own finance profiles.
4. Owner can create Personal and multiple Business profiles without extra user accounts.
5. Cross-profile transfer changes exactly the source and destination balances.
6. Transfers do not change consolidated income/expense totals.
7. Transfer creation is atomic; failed writes leave no partial ledger movements.
8. Split amounts equal the parent amount.
9. Refunds preserve the original transaction and correctly reduce net expense.
10. Credit-card purchase/payment logic does not double-count.
11. CSV/Wallet import flags duplicates and unmatched transfer rows for review.
12. JSON backup/restore preserves all financial relationships.
13. No user/member/role/admin/invite/shared-ledger UI or API remains.

Run and report:
- `npm run typecheck`
- `npm run build`
- database migration generation and migration checks
- all available unit/integration tests
- existing Wallet CSV verification script

If a command cannot run because dependencies, credentials or network are unavailable, state that honestly. Do not claim it passed.

## 10. Documentation must agree with the implementation

Update all Markdown documentation so that it consistently describes a **private single-owner app**. Remove any target requirements for members, roles, invitations, shared household/trip ledgers, collaborative access, admin panels or SaaS billing. If research notes mention such competitor features, label them as observed but explicitly out of scope.

Add a concise change summary and list of files changed. Clearly separate implemented, partially implemented and planned features. Do not describe planned features as completed.

## 11. Definition of done

The result is successful only when:

- It remains the same existing Next.js application and preserves useful current functionality.
- Only one configured owner can authenticate.
- There is no public registration, admin panel, member/role/invite system or shared-user feature.
- Personal and Business profiles work as ledgers for that one owner.
- Same-profile and cross-profile transfers are financially correct.
- The light UI remains polished, responsive and minimalist.
- Documentation and code agree.
- Typecheck/build/tests are run and results are reported accurately.

Start by inspecting the repository and current schema. Then implement the refactor in coherent steps. Do not stop after producing another architecture document or mockup; modify the actual application.
