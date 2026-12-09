# UI Design Notes — Single-Owner Edition

## Design Direction

- **Mode:** Light mode only.
- **Solid one-color theme:** Deep Slate-Blue (`#2B4C7E`) as the single primary brand color, paired with subtle slate tints (`#EEF2F8`, `#F8FAFC`, `#F1F5F9`), crisp `#FFFFFF` card surfaces, and `#E2E8F0` hairline borders.
- **Typography & spacing:** System/Inter sans-serif with tight numeric alignment, clear typographic hierarchy, generous whitespace, and compact pill badges.
- **Restrained iconography:** Clean Lucide icons only where structurally useful (navigation, quick actions, account type markers). No decorative sparkles, neon glows, multi-color rainbow icon boxes, or gradient cards.

## Component Structure

- [`src/components/ui/primitives.tsx`](../src/components/ui/primitives.tsx): Shared `PageHeading`, `MetricCard`, `EmptyState`, `ModalShell`, `ConfirmDialog`, and `StatusPill`.
- [`src/components/views/overview-view.tsx`](../src/components/views/overview-view.tsx): Home dashboard with greeting, total balance, profile-wise balance cards, income vs expenses, quick actions, monthly chart, category spending, recent transactions, recent transfers, account summary, debt/loan snapshot, upcoming bills, and savings goals.
- [`src/components/views/accounts-view.tsx`](../src/components/views/accounts-view.tsx): Full account CRUD, archive toggle, and confirm-before-delete modal with safe record reassignment.
- [`src/components/views/transactions-view.tsx`](../src/components/views/transactions-view.tsx): Search, filter, sort, edit, duplicate, splits, linked refunds, bulk reconcile, and recoverable trash.
- [`src/components/views/transfers-view.tsx`](../src/components/views/transfers-view.tsx): Own-account and cross-profile transfer register.
- [`src/components/views/debts-loans-view.tsx`](../src/components/views/debts-loans-view.tsx) & [`src/components/views/people-view.tsx`](../src/components/views/people-view.tsx): People contacts mini-ledger, person detail view, and debt/loan repayment tracking.
- [`src/components/views/analytics-view.tsx`](../src/components/views/analytics-view.tsx): Time-range filters, income vs expense bar chart, account balance trend area chart, category breakdown, transfer summary, debt/loan summary, and profile-level performance table.
- [`src/components/views/planning-view.tsx`](../src/components/views/planning-view.tsx): Budgets, recurring transactions & bills calendar, and savings goals.
- [`src/components/views/profiles-view.tsx`](../src/components/views/profiles-view.tsx), [`src/components/views/import-export-backups-view.tsx`](../src/components/views/import-export-backups-view.tsx), [`src/components/views/settings-view.tsx`](../src/components/views/settings-view.tsx): Profile management, import/export/JSON backup/reconciliation, and owner settings.
