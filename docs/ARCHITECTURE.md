# Product & Technical Architecture — Single-Owner Edition

**Product:** (Eat Ass) Money Management and Tracking App  
**Product type:** private, single-owner personal money management and tracking application.  
**Owner model:** one human owner, one private login, multiple financial profiles owned by that same person.  
**Implementation status:** see [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md). This is the target architecture, not a claim that every module is already implemented.

---

## 1. Non-negotiable product definition

This application is for one person to manage their own money across personal finances and businesses they own.

- There is exactly one application owner.
- `Personal`, `Business A`, `Business B`, etc. are **financial profiles / ledgers**, not users or tenants.
- Every account, transaction, transfer, budget, report and attachment belongs to the same owner.
- The owner can switch between profiles or view an aggregated overview of all their own finances.
- No other person gets an account, login, profile, invitation, role or permission to view this financial data.

### Never build

- Public registration or self-service sign-up.
- Multiple end-user accounts, user directory or customer-facing profiles.
- Admin / super-admin panel, user management, member management or role management.
- Workspace membership, invitations, organisation tenants or multi-tenant SaaS controls.
- Shared household/trip ledgers, collaborative editing or family-member logins.
- Subscription plans, customer billing or SaaS account limits.

A secure **owner sign-in page** is allowed and required when hosted. It is not an admin panel. The normal dashboard is the owner's finance dashboard, not an administration dashboard.

## 2. Product principles

1. **Fast daily capture:** a normal income or expense should take only a few seconds to record.
2. **Accurate money movement:** transfers are linked movements between the owner's accounts, never income or expenses.
3. **Personal/business separation:** profiles keep records and reports distinct while allowing an owner-only consolidated overview.
4. **Data portability:** import and export must not trap the owner's financial history.
5. **Recoverability:** undo, trash, versioned backups and tested restore flows are first-class requirements.
6. **Privacy by default:** manual entry and file import work without bank login, SMS-reading permission or AI.
7. **Useful complexity, calm UI:** advanced features are available when needed but do not crowd the daily dashboard.
8. **Currency correctness:** never add unlike currencies without a dated exchange-rate conversion.
9. **Single-owner simplicity:** do not introduce abstractions for members, teams, tenants or external users.

## 3. Scope

### Included

- Record and analyse income, expenses, balances, transfers, budgets, debts, savings, bills and subscriptions.
- Manage one Personal profile and any number of the owner's own Business profiles.
- Track accounts and wallets inside each profile.
- Transfer records between any accounts belonging to the owner, including across profiles.
- Import/export and reporting across one profile or all owner profiles.
- Optional tracking of money owed to/from people and reimbursements as the owner's own records; those people do not get logins or shared access.
- Local/offline capture and private backup/sync when implemented.

### Excluded

- Actual payments, bank transfer execution, holding customer funds or acting as a payment processor.
- Other people's financial accounts or financial records.
- Collaborative household/trip/project spaces or settlement features that require other users.
- Lending, investment execution, tax filing or regulated financial advice.
- Mandatory bank connectivity, SMS scraping or AI processing of private financial data.

## 4. Research-informed product decisions

User feedback and established personal-finance apps repeatedly highlight:

- Fast transaction entry, reusable templates, custom categories and icons.
- Account grouping, linked accounts, credit-card statement and due-date views.
- Scheduled transaction calendar, recurring bills, reminders and subscription tracking.
- Reliable transfer recognition, savings movement visibility, undo and recoverable deletion.
- Reconciliation, statement-order sorting and running balances.
- Offline use, privacy, full backup/restore and CSV/JSON portability.
- Split transactions, partial refunds, reimbursements, tags, bulk editing and multi-currency reporting.

Some competing products also offer shared ledgers, family accounts and collaborative expense splitting. Those features are deliberately **excluded** from this single-owner application. If the owner needs to record that another person owes money, represent it as a personal receivable/payable note or loan record; do not create another user or grant access.

See `RESEARCH_NOTES.md` for source references and the distinction between observed competitor features and this app's chosen scope.

## 5. Application architecture

```text
Private Responsive Web App / Installable PWA
  ├─ Owner sign-in (no public sign-up)
  ├─ Owner finance dashboard
  ├─ Financial profile switcher: Personal / Business A / Business B / ...
  ├─ Accounts, transactions, transfers, budgets, calendar and reports
  ├─ Import / export / backup / restore
  ├─ Local cache (IndexedDB) + offline outbox (planned)
  └─ Authenticated Next.js API
       ├─ Better Auth session
       ├─ Single-owner allow-list guard (OWNER_EMAIL)
       ├─ Zod validation + idempotency keys
       ├─ Domain services
       │    ├─ Profile & account service
       │    ├─ Transaction service
       │    ├─ Transfer & ledger service
       │    ├─ Budget / schedule / bill service
       │    ├─ Import, matching & reconciliation service
       │    ├─ FX valuation & reporting service
       │    └─ Backup, restore & audit service
       └─ Drizzle ORM
            └─ Neon PostgreSQL
                 ├─ Single owner authentication record
                 ├─ Financial profiles and account records
                 ├─ Transactions, transfers and ledger
                 ├─ Planning, import and reconciliation records
                 └─ Audit / sync metadata

Private object storage (planned): receipt images, invoices, statement files and generated exports
Background jobs (planned): recurring occurrences, reminders, backup jobs, optional OCR/FX refresh
```

No workspace/tenant resolver, member authorization layer, role system or invite service is needed.

## 6. Single-owner authentication and security

- Provision exactly one owner account using a one-time CLI/bootstrap script or a controlled deployment command.
- Disable Better Auth public sign-up endpoints and remove sign-up UI completely.
- Use `OWNER_EMAIL` (or an equivalent server-side allow-list) to restrict sign-in to the configured owner identity.
- Do not hard-code the owner's password or store credentials in source control.
- Do not provide password reset or account creation flows that allow an arbitrary person to become an owner. If password recovery is supported, it must verify the preconfigured owner identity.
- All finance API routes require a valid server-side session and owner allow-list check.
- Derive owner identity from the verified session. Never trust `ownerId`, `userId` or profile ownership sent by the browser.
- Do not add user management, roles, invitations or admin routes.
- Apply rate limits to authentication, imports, exports and uploads.
- Protect secrets and private uploaded documents; never log credentials or complete bank statement contents.

## 7. Financial profile and account model

### Financial profiles (replace the old workspace concept)

A financial profile is a bookkeeping ledger owned by the one application owner. Suggested profile types:

- `personal` — personal and household finances of the owner.
- `business` — one business owned/managed by the owner; create Business A, Business B, etc. as needed.

A profile contains a name, type, base currency, timezone, icon, colour, sort order and archive state. Profiles do not have members, permissions or invitations. The owner can create, rename, reorder and archive profiles.

### Account types

- Cash / petty cash
- Bank / current account
- Savings / fixed deposit
- Credit card
- Digital wallet / prepaid wallet
- Investment / asset account (tracking only; no trade execution)
- Loan liability / other liability
- External / off-platform balance (for money moved to an account not otherwise tracked)

### Account UX

- User-defined account groups, ordering, icons, colours and archive state.
- Opening balance, running balance and account history.
- Credit-card limit, statement closing date, payment due date, billing cycle and statement balance.
- Optional links between accounts (e.g. a credit card paid from a bank account).
- Reconciliation status and statement import support.
- Hide inactive accounts without deleting history.

## 8. Functional modules

### 8.1 Owner dashboard

- Total balance by currency; never silently combine unlike currencies.
- Owner-only consolidated net worth and cash position with clear conversion assumptions.
- Income vs expense, net cash flow and savings rate.
- Spending by category, profile and account.
- Upcoming bills, subscriptions, loan repayments and scheduled transactions.
- Budget progress and safe-to-spend estimate.
- Recent activity and quick actions.
- Customisable widgets and date range.

### 8.2 Quick transactions

- One-tap expense, income and transfer actions.
- Amount calculator, recent payees, recent categories and reusable templates.
- Optional natural-language draft entry (e.g. `Lunch 1250 today`) with user review before saving.
- Date/time, account, category/subcategory, payee, payment method, note, tags, location and receipt.
- Draft, pending, cleared and reconciled states where relevant.
- Undo and recoverable trash.

### 8.3 Advanced transaction handling

- Split one transaction across categories/projects; split lines must sum exactly to parent amount.
- Partial and full refunds linked to original purchases.
- Owner-recorded reimbursements and money owed to/from people, without external accounts.
- Bulk edit, duplicate, delete/restore and saved filters.
- Search by amount, date, payee, note, category, tag, account, profile, import batch and status.
- Preserve source reference and original imported row.

### 8.4 Transfers and ledger

- Transfer between any two accounts owned by the owner, including cross-profile transfers.
- One transfer record creates two linked ledger movements atomically.
- Optional transfer fee, exchange rate, source/destination amount, date, note and transfer purpose.
- Transfer purpose labels: own-account movement, owner contribution/draw, savings movement, cash withdrawal or external-wallet movement.
- Savings transfers are visible in account movement but are not expenses.
- Cross-profile transfers are eliminated from consolidated owner income/expense totals.
- Imported transfer candidates are matched by amount, currency, date window, account and reference; uncertain matches require owner confirmation.
- No payment or bank transfer is executed.

### 8.5 Budgets

- Monthly, weekly, yearly and custom budgets.
- Category and profile budgets, account-group limits and optional overall spending limit.
- Rollover policies, target amount, alert thresholds and safe-to-spend.
- Budget history and comparison periods.

### 8.6 Recurring transactions, bills and subscriptions

- Flexible recurrence: daily, weekly, monthly, yearly and custom intervals.
- Upcoming, due, paid, skipped and overdue states.
- Bills calendar and reminders.
- Subscription amount, billing cycle, trial end and renewal date.
- Scheduled items are forecasts until the owner confirms/posts them; do not silently create actual ledger movements unless the owner explicitly enables and reviews auto-posting.

### 8.7 Savings and goals

- Savings targets with target amount, target date and linked account(s).
- Contributions and withdrawals linked to ledger movements.
- Sinking funds for planned future expenses.
- Progress, milestones and forecasted completion.

### 8.8 Debts and loans

- Record money borrowed or lent by the owner.
- Track counterparty name as plain text only; no counterparty login.
- Principal, interest, fees, due dates, instalments, partial repayments and remaining balance.
- Credit-card liability and repayment tracking.

### 8.9 Business tracking

- Separate financial profile for each business owned by the owner.
- Income sources, customers/suppliers/payees, projects and tags.
- Business expense categories and recurring operating costs.
- Owner contributions, owner draws and transfers between personal and business profiles.
- Reimbursable expenses and amounts due to/from counterparties as owner-managed records.
- Business cash-flow and income/expense reports. This is a tracking view, not statutory double-entry accounting or tax filing.

### 8.10 Import, export and backup

- Import CSV and XLSX; support Wallet by BudgetBakers CSV format and reusable column mappings.
- Design import adapters for OFX/QFX/QIF/CAMT where feasible.
- PDF statement import is a later-stage feature; OCR output must be reviewed before posting.
- Preview, validate, deduplicate, match transfers and review unmatched rows before commit.
- Atomic import batch commit and rollback.
- Export CSV, XLSX and PDF reports.
- Full-fidelity JSON backup/restore including profiles, accounts, categories, transactions, transfers, tags, splits, schedules and relationships.
- Versioned encrypted backups and restore verification.

### 8.11 Offline and privacy

- Read cached records and create basic transactions while offline.
- Use IndexedDB for the local financial cache, not localStorage as the authoritative record store.
- Queue operations with UUID idempotency keys and show pending-sync state.
- Resolve conflicts explicitly; never silently overwrite newer financial records.
- Optional sync to the owner's Neon database when online.
- No compulsory bank sync, SMS permission, contact access or AI processing.

### 8.12 Reports and analytics

- Daily, weekly, monthly, quarterly and yearly summaries.
- Profile-wise and all-profile owner overview.
- Account balance history and reconciliation differences.
- Category, payee, project and income-source breakdowns.
- Net worth, savings rate, debt balance and cash-flow forecast.
- Multi-currency reports with transparent dated FX rates.
- Custom date range and downloadable CSV/XLSX/PDF outputs.

## 9. Database design

Use PostgreSQL `NUMERIC` for monetary values. Use Drizzle migrations. Every financial record must be reachable through an owner-owned financial profile. The server must enforce the one-owner boundary.

### Core tables

| Table | Purpose |
|---|---|
| `auth_user` | One allow-listed owner login only |
| `auth_session` | Owner sessions |
| `auth_account` | Better Auth credential record |
| `auth_verification` | Auth verification tokens if needed |
| `owner_settings` | Singleton owner preferences, privacy, and dashboard widgets |
| `finance_profiles` | Personal and owner-owned business ledgers |
| `account_groups` | Account sections and ordering per profile |
| `accounts` | 15 account types including cash, bank, savings, credit card, loan, and business |
| `categories` | Hierarchical 13-group categories and 2nd/3rd-level subcategories |
| `labels` / `transaction_labels` | Custom labels, project tags, and assignments |
| `transactions` | Income, expense, adjustment, and investment-linked records |
| `transaction_splits` | Category/project split lines summing to parent amount |
| `refunds` | Partial and full refunds linked to expense purchases |
| `transfers` | Owner's own-account and cross-profile movements |
| `ledger_entries` | Signed account movements; balance source of truth |
| `people` | Counterparty contacts directory (no login capability) |
| `debts` / `debt_payments` | Owner payables and partial/full repayments |
| `loans` / `loan_repayments` | Owner receivables and collections |
| `budgets` / `budget_categories` / `budget_allocations` | Envelope and rollover budgets across periods |
| `recurrence_rules` / `scheduled_occurrences` | Recurring schedules and upcoming occurrences |
| `bills` / `subscriptions` | Scheduled bills calendar and subscription renewals |
| `savings_goals` / `savings_goal_contributions` | Savings targets and sinking funds |
| `investments` / `investment_transactions` | Portfolio holdings and realized/unrealized P&L tracking |
| `automatic_rules` / `transaction_templates` | Deterministic categorization rules and quick templates |
| `shopping_lists` / `shopping_list_items` | Planned purchase checklists with expense conversion |
| `warranties` / `attachments` | Warranty expiry tracking and receipt/invoice metadata |
| `reimbursement_claims` | Owner-tracked reimbursements |
| `account_statements` / `reconciliation_sessions` / `reconciliation_matches` | Statement verification and discrepancy resolution |
| `import_batches` / `import_rows` / `import_mappings` / `import_match_candidates` | Guided import pipeline with duplicate/transfer checks and rollback |
| `exchange_rates` / `backup_snapshots` / `deleted_records` | FX rates, `3.0-single-owner` snapshots, and soft-delete recovery |
| `device_sync_state` / `sync_operations` / `notifications` / `audit_logs` | Offline outbox sync, owner reminders, and change history |

### Excluded tables and concepts

- Any member, invitation, shared-expense, role/permission, tenant, team, or SaaS customer billing table.
- Any second end-user identity model.

### Naming and migration guidance

- All schema, API, and UI layers use `finance_profiles` (`profile_id` foreign keys) for `Personal`, `Business A`, `Business B`, and extra profiles.
- For pre-existing databases with legacy tables, [`scripts/migrate-workspaces-to-profiles.sql`](../scripts/migrate-workspaces-to-profiles.sql) provides a data-preserving migration path without dropping financial records.
- For fresh databases, the baseline and incremental migrations in [`drizzle/0000_colorful_tombstone.sql`](../drizzle/0000_colorful_tombstone.sql) and [`drizzle/0001_exotic_sasquatch.sql`](../drizzle/0001_exotic_sasquatch.sql) initialize the complete 59-table single-owner schema cleanly.
- The authenticated owner session on the server (`OWNER_EMAIL` allow-listed) is the sole owner boundary; client-supplied owner IDs are never trusted.
- Account deletion checks dependent transactions, transfers, refunds, debts, and loans (`getAccountDependencies`) and requires either archiving or reassigning dependent records before deleting the account.
- See [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md), [`CATEGORY_SYSTEM.md`](CATEGORY_SYSTEM.md), [`UI_DESIGN_SYSTEM.md`](UI_DESIGN_SYSTEM.md), and [`DEBTS_AND_LOANS.md`](DEBTS_AND_LOANS.md) for module details.

### Integrity constraints

- A transaction's account and category must belong to the same finance profile.
- A transfer's source and destination accounts must both belong to this one owner; they may belong to different profiles.
- A transfer cannot use the same account as both source and destination.
- Transfer and ledger rows are committed in one database transaction.
- A transfer has exactly two linked ledger movements, adjusted for fees and currency conversion rules.
- Split lines sum exactly to the parent transaction amount.
- Import deduplication uses stable provider IDs when available and deterministic fingerprints otherwise.
- Every currency conversion stores the rate, rate date, source and resulting amounts.

## 10. Import and reconciliation pipeline

```text
Upload file
  -> Identify format / delimiter / locale
  -> Map columns (saved profile or guided mapping)
  -> Parse rows into canonical records
  -> Resolve finance profile, account, currency, category and payee
  -> Detect duplicate candidates
  -> Detect transfer pairs / external-wallet movement
  -> Preview valid, warning, error and unmatched rows
  -> Owner confirms mapping and exceptions
  -> Commit one import batch atomically
  -> Reconcile against statement closing balance
  -> Allow batch rollback / row correction
```

- Never convert an unmatched transfer into income/expense without owner confirmation.
- Preserve original source row and import metadata.
- Reconciliation must explain every difference between statement and ledger.

## 11. Navigation and UI information architecture

**Primary 15-item left navigation**

- Overview
- Transactions (Income, Expense, and Transfers filters)
- Planned Payments
- Calendar
- Debts & Loans
- People & Contacts
- Savings & Goals
- Investments & Deposits
- Shopping List
- Reports & Analytics
- Settings (expanded/collapsed/hidden sidebar modes via `Ctrl+B`)

**Centralized Owner Settings (6 organized groups)**

- **General:** General Preferences, UI & Number Formatting, Dashboard Customization (22-card layout builder)
- **Financial Management:** Financial Profiles, Accounts & Wallets, Categories & Icons, Budgets & Envelopes, Transfer Settings, Currencies & Exchange Rates
- **Records & Organization:** People & Contacts, Quick Templates, Transaction Labels, Automatic Rules, Warranties & Documents
- **Data Management:** Import & Export, Backup & Restore, Data Recovery (Outbox & Reconciliation), Recycle Bin
- **Privacy & Security:** Owner Security, Privacy Masking & Single-Owner Session Controls
- **Notifications:** Payment Reminders, Budget Alerts, Low Balance Alerts, Debt Reminders, Fixed Deposit Maturity Alerts

Do not show: Users, Members, Roles, Invitations, Admin, Organisation, Team, Shared spaces or SaaS Billing.

The default dashboard is the owner's financial overview. Use a simple profile switcher to select Personal or a business. Provide an `All finances` view for the same owner's records only.

## 12. Delivery roadmap

### P0 — Single-owner foundation and trustworthy ledger

- Remove public sign-up and all multi-user/member/role concepts.
- Add single-owner allow-listed authentication and one-time owner bootstrap.
- Replace workspace terminology/data model with financial profiles.
- Accounts, account groups and custom categories.
- Fast income/expense/transfer entry and cross-profile transfers.
- Split transactions, refunds, tags and undo.
- Transaction register, search, filters and bulk edit.
- Credit-card account and payment model.
- Import preview, duplicate review, transfer matching and rollback.
- CSV/XLSX import/export and PDF reports.
- Soft delete, audit log and JSON backup/restore.
- Reconciliation and running balances.
- Financial integrity, auth and owner-isolation tests.

### P1 — Everyday planning

- Budgets with rollover and safe-to-spend.
- Recurring/scheduled transactions and calendar.
- Bills, subscriptions and reminders.
- Savings goals and sinking funds.
- Debt/loan repayments and credit-card statements.
- Receipts/attachments and owner-tracked reimbursements.
- Income sources, payees and business project tags.
- Multi-currency reporting and offline read/write sync.

### P2 — Advanced convenience

- Rule-based categorisation and smart import mappings.
- Optional OCR receipt/statement extraction.
- Optional AI-assisted quick entry/insights, with review before saving.
- Optional bank connectivity only where a reliable provider exists for the owner's country and banks.
- Custom dashboard/report builder, widgets and advanced forecasts.

## 13. Acceptance criteria

- Only the configured owner can sign in; public sign-up is unavailable.
- No user management, admin panel, member, role, invite, tenant or shared-ledger UI/API exists.
- Personal and business profiles all belong to the same owner.
- The owner can create multiple business profiles without creating new logins.
- A cross-profile transfer changes exactly the two relevant account balances and zero consolidated income/expense totals.
- A transfer is atomic and has two linked ledger movements.
- A split transaction's child amounts equal its parent amount exactly.
- Refunds reduce net expense without deleting the original purchase.
- Credit-card payment reduces cash and card liability without counting the purchase twice.
- Reconciliation can explain every difference between imported statement and ledger.
- A full JSON backup restores profiles, accounts, categories, transactions, transfers, tags, splits, schedules and relationships.
- Duplicate imports do not create duplicate financial movements.
- Offline operations are replay-safe and show their sync state.
- CSV/XLSX/PDF exports match the selected profile/date/filter and totals.
- No secret, password or database URL is committed to the repository.
