# Centralized Settings Structure

Configuration and administration modules are consolidated inside **Settings** ([`src/components/views/settings-view.tsx`](../src/components/views/settings-view.tsx)) rather than appearing as separate primary sidebar links. Keeping operational modules in the sidebar and moving configuration modules into Settings eliminates sidebar duplication while preserving deep-linking (`?tab=...` / internal route mapping in [`src/components/finance-app.tsx`](../src/components/finance-app.tsx)).

## Primary Sidebar vs. Centralized Settings

- **Primary Operational Sidebar (`MAIN_NAV_ITEMS` + `BOTTOM_NAV_ITEMS`):** Overview, Transactions, Planned Payments, Calendar, Debts & Loans, People & Contacts, Savings & Goals, Investments & Deposits, Shopping List, Reports & Analytics, and **Settings**.
- **Sidebar Visibility Modes (`SidebarVisibilityMode`):** `expanded` (`w-64`), `collapsed` (`w-[70px]` icon rail with hover tooltips), and `hidden` (full-width workspace with desktop `Sidebar` reopen button and `Ctrl+B` / `Cmd+B` shortcut). Persisted in `localStorage` (`ea_sidebar_mode`) and PostgreSQL `owner_settings.sidebar_mode`.
- **Removed from Main Sidebar (Now Inside Settings):**
  1. **Accounts & Wallets** → `Settings → Financial Management → Accounts & Wallets`
  2. **Financial Profiles** → `Settings → Financial Management → Financial Profiles`
  3. **Categories & Icons** → `Settings → Financial Management → Categories & Icons`
  4. **Budgets & Envelopes** → `Settings → Financial Management → Budgets & Envelopes`
  5. **Warranties & Documents** → `Settings → Records & Organization → Warranties & Documents`
  6. **Import & Export** → `Settings → Data Management → Import & Export`
  7. **Backup & Restore** → `Settings → Data Management → Backup & Restore`

Financial balances, profile switching (`All Profiles`, `Personal`, `Business A`, `Business B`), transactions, and net worth remain accessible at all times from the Sidebar Profile Switcher, Overview dashboard cards, Transactions, and Analytics.

## 6 Settings Groups

### 1. General
- **General Preferences & Formatting (`general`):** Sidebar default visibility (`expanded` | `collapsed` | `hidden`), UI preferences (`compactDensity`, `numberFormat`: `compact` | `exact`), primary reporting currency (`defaultCurrency`), locale, timezone, and date format.
- **Dashboard Customization (`dashboard`):** Embeds [`DashboardCustomizerPanel`](../src/components/ui/dashboard-customizer.tsx) to manage all 22 dashboard cards, layout presets, widths, display layouts, and per-card filters.

### 2. Financial Management
- **Financial Profiles (`profiles`):** Full CRUD via [`ProfilesView`](../src/components/views/profiles-view.tsx).
- **Accounts & Wallets (`accounts`):** Full CRUD, optional interest calculation, balance adjustment, reconciliation, and safe deletion via [`AccountsView`](../src/components/views/accounts-view.tsx).
- **Categories & Icons (`categories`):** Full hierarchical taxonomy CRUD, Lucide icon customization, details breakdown, drag reorder, and safe delete with transaction reassignment via [`SettingsCategoriesView`](../src/components/views/settings-categories-view.tsx).
- **Budgets & Envelopes (`budgets`):** Full CRUD, copy, rollover toggle, alert thresholds, search, and archive filters via [`BudgetsView`](../src/components/views/planning-view.tsx).
- **Transfer Settings (`transfers`):** Default source/destination accounts, confirmation toggle, default fee, and feed visibility.
- **Currencies & Exchange Rates (`currencies`):** Manual dated FX conversion rates (`exchange_rates`).

### 3. Records & Organization
- **People & Contacts (`people`):** Counterparty contact management via [`PeopleView`](../src/components/views/people-view.tsx).
- **Quick Templates (`templates`):** Reusable transaction presets via [`SettingsTemplatesView`](../src/components/views/settings-templates-view.tsx).
- **Transaction Labels (`labels`):** Full CRUD (`label.create`, `label.update`, `label.delete`) with color tags.
- **Automatic Rules (`rules`):** Deterministic rule matching preview and batch apply with full CRUD (`rule.create`, `rule.update`, `rule.delete`).
- **Warranties & Documents (`warranties`):** Search, archive/restore, full edit modal, signed-URL attachment replacement (`/api/attachments/presign`), and safe delete via [`WarrantiesView`](../src/components/views/shopping-warranties-view.tsx).

### 4. Data Management
- **Import & Export (`import_export`):** Guided CSV/Excel import, AI import analysis (`/api/ai/import-analyze`), batch rollback, and CSV/Excel/PDF exports.
- **Backup & Restore (`backup_restore`):** Versioned `3.0-single-owner` full JSON export and schema-validated restore (`src/lib/finance/backup.ts`).
- **Data Recovery (`data_recovery`):** Offline sync outbox queue inspection/retry, bank statement reconciliation history, and import batch recovery.
- **Recycle Bin (`recycle_bin`):** Inspect soft-deleted transactions (`isDeleted: true`), restore back to the active ledger (`transaction.restore`), or permanently remove (`transaction.permanentDelete`).

### 5. Privacy & Security
- **Owner Security (`security`):** Privacy amount masking (`privacyHideAmounts`), active single-owner session status (`OWNER_EMAIL`), and sign-out controls.

### 6. Notifications
- **Reminders & Alerts (`notifications`):** Independent toggles for `paymentReminders`, `budgetAlerts`, `lowBalanceAlerts`, `debtReminders`, and `fdMaturityAlerts` persisted in `owner_settings.notification_preferences` alongside backup reminder preferences (`autoBackupReminders`).
