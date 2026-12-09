# Product research notes — user feedback and competitor patterns

Research date: 2026-12-05. This is qualitative product research, not a statistically representative survey. Reddit posts and store listings show individual requests and feature patterns; they should guide validation, not be treated as universal requirements.

**Scope filter:** research is used to improve one person's private finance tracker. Features that require other people to register, log in, share a ledger or receive permissions are deliberately excluded, even if competitor apps offer them.

## 1. Reddit: Wallet by BudgetBakers

### Customisation and account structure
A Wallet user requested fully customisable top-level categories, custom uploaded category/account icons, distinct credit-card account views, account hierarchy/linking, and a better upcoming bill outlook that includes recurring bills, EMIs and loans. The same post also proposed family/group tracking, savings visibility and income-source reporting.

Product decisions for this app:
- Allow the owner to create, rename, archive, reorder and recolour parent categories and subcategories.
- Support account groups and linked accounts within the owner's profiles.
- Separate credit-card liability and due-date views from liquid cash balances.
- Add an upcoming obligations calendar and income-source reports.
- **Exclude family/group accounts and shared access**; they do not fit the single-owner scope.

Source: https://www.reddit.com/r/BudgetBakers/comments/1m9zi4r/feature_request_for_wallet_app/

### Transfer classification and savings visibility
A Wallet user reported that transfers between linked accounts were sometimes classified as income/unknown, and that moving money into savings was not clearly represented in expense reporting. This reinforces the need for first-class transfer records, explicit savings movements and a review queue for uncertain imported transfer pairs.

Source: https://www.reddit.com/r/BudgetBakers/comments/1omvdvy/i_very_much_like_this_app_1010_would_buy_lifetime/

### Restore and deletion recovery
A user reported that a backup restore did not fully recreate category data and that deleted accounts had no clear recovery path. This motivates full-fidelity backups, restore verification, import rollback and a recoverable trash area.

Source: https://www.reddit.com/r/BudgetBakers/comments/1t0dbof/wallet-by-budgetbakers-deleted-inapp-account/

## 2. Reddit: YNAB and daily workflow requests

A feature-wishlist thread includes requests for an undo action, a monthly calendar of scheduled transactions, target tracking, and transaction ordering that follows the bank statement sequence to make reconciliation easier. Account grouping and user-defined account ordering also appear in the discussion.

Product decisions:
- Add undo and recoverable delete.
- Show upcoming scheduled entries in a calendar.
- Preserve transaction timestamp/order and provide reconciliation tools.
- Let the owner group and reorder accounts.

Source: https://www.reddit.com/r/ynab/comments/1jf5fh6/whats_a_feature_you_wish_ynab_had/

A separate scheduling discussion describes using scheduled transactions for reminders, easier budgeting, and knowing where recurring card payments need updating after a card replacement.

Source: https://www.reddit.com/r/ynab/comments/1thh9cb/ive_never_scheduled_monthly_transactions_am_i/

## 3. Reddit: privacy, offline mode and data portability

In an expense-tracker feedback thread, users specifically raised CSV/JSON import and export as protection against data lock-in, offline use and privacy. Some users prefer manual entry and do not want SMS access or bank syncing; another comment highlighted cross-device sync that preserves privacy.

Product decisions:
- Manual entry and file import must be complete without bank sync or SMS permissions.
- Offer full-fidelity JSON backup as well as CSV/XLSX exports.
- Plan an offline-first PWA with a transparent sync queue.
- Any bank/SMS/AI feature must be optional and separately consented to.

Sources:
- https://www.reddit.com/r/Frugal_Ind/comments/1mn7712/building_a_new_custom_expense_tracker_need_your/
- https://www.reddit.com/r/androidapps/comments/1akyten/money_manager_app/

## 4. Reddit: scheduling, undo and transaction safety patterns

Actuali community release notes show requests being translated into a bills/schedules calendar, transaction history with undo, budget automations, credit-card statement/due-date handling, scheduled transactions and transfer support in split transactions. These are useful examples of how daily workflows can be made safer and more visible.

Source: https://www.reddit.com/r/actualbudgeting/comments/1wmrp0r/actuali_ios_app_v1012/

## 5. Other platforms: App Store and Google Play feature sets

MoneyTrack's App Store listing describes quick entry, multiple asset types, multiple ledgers, recurring transactions, budgets, backup/sync, reimbursement management, linked refunds, bulk editing, tags, multi-currency and widgets. These support the proposed modular feature catalogue, especially reimbursements, partial refunds, tags and bulk actions. Its shared-ledger capabilities are not included in this project.

Source: https://apps.apple.com/us/app/moneytrack-expense-tracker/id1473785373

Another expense-tracker listing describes two-tap entry, expense splitting, offline operation, templates, recurring bills, transfers, subscription reminders, savings goals, debts, net worth, calendar heat-map and PDF/Excel/JSON exports. The personal tracking features are relevant; shared-space and collaborative functions are excluded.

Source: https://apps.apple.com/sg/app/expense-tracker-money-manager/id1470211125

Google Play's Finance Tracker listing includes multiple currencies, recurring transfers and bills, budget rollover, receipts, reminders, transaction status, backup/restore, search and CSV/XLS export/import.

Source: https://play.google.com/store/apps/details?id=com.siri.expensemanagerlite

## 6. Other platforms: Actual Budget and open-source ecosystem

Actual Budget documents file import formats including CSV, QIF, OFX, QFX and CAMT, and describes duplicate avoidance based on provider IDs and fallback transaction matching. This is a strong reference for import architecture and reconciliation-friendly matching.

Sources:
- https://actualbudget.org/docs/transactions/importing/
- https://github.com/actualbudget/actual

Actual's issue tracker also shows ongoing real-world work around reconciliation, background sync, mobile UX, scheduled transactions and preserving local data. This reinforces the need to design sync and reconciliation explicitly rather than treating them as later cosmetic additions.

Source: https://github.com/actualbudget/actual/issues

## 7. Product recommendations for this single-owner app

### Highest-priority improvements
1. Private single-owner access; no public registration or member system.
2. Full backup and restore (`3.0-single-owner`), guided column-mapped CSV/XLSX import with rollback, and recoverable trash.
3. First-class transfers between the owner's accounts, with reliable matching and savings visibility.
4. Reconciliation, statement-order transaction sorting and running balances.
5. 13-group hierarchical categories with searchable picker, custom icons, account groups and dedicated credit-card handling.
6. Scheduled transactions, bills calendar, subscription reminders and budget rollover.
7. Offline capability, transparent sync and data portability.
8. Split transactions, partial refunds, owner-tracked reimbursements, tags and bulk edit.
9. Multi-currency reports with transparent exchange rates.

### Excluded & Optional Patterns
- Rule-based deterministic categorisation and reusable import mappings are implemented locally; bank scraping/SMS access remain excluded.
- Plain-text counterparty records (`people`) for money owed to/from contacts; no counterparty login or shared access.
- Multi-user accounts, shared ledgers, household spaces, invitations, RBAC, admin panels, and SaaS subscription billing remain strictly excluded.

### Important product caution
Do not add every competitor feature just because it exists. Keep this app focused on the owner's personal and own-business money tracking. Do not implement payments, lending, investment execution, tax filing or compulsory AI/bank/SMS integrations as part of this scope.
