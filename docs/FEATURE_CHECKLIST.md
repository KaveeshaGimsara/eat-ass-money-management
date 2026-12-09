# Feature Checklist (Single-Owner Architecture)

| Module | Implemented Features |
|---|---|
| **Overview** | 22-card customizable dashboard (`DashboardCustomizerPanel`), 4 presets, drag-and-drop reorder, show/hide/enable, size/layout/per-card filters, Net Worth / Assets / Liabilities / Income / Net Expenses / Cash Flow KPIs with `K`/`M`/`B` formatting & tooltips, privacy hide balances, quick actions. |
| **Transactions** | 4-way filter (`All`, `Income`, `Expense`, `Transfers`), debounced search, account/status/sort filters, Active/Archived/Trash modes, bulk reconcile/delete, clickable **Quick Templates** bar (pre-fill without auto-saving), unified `Income | Expense | Transfer` entry (`N` shortcut), signed-URL attachment uploads with progress & retry, `<ActionMenu />`. |
| **Accounts** *(in Settings)* | 15 account types, progressive disclosure for optional bank interest, low/minimum balance alerts, net worth & analytics exclusions, Account Detail view, Edit, Adjust Balance, Reconcile, Archive/Restore, Safe Delete with reassignment (`<ActionMenu />`). |
| **Financial Profiles** *(in Settings)* | Full CRUD (`Personal`, `Business A`, `Business B`, etc.), Lucide `<IconPicker />`, description, preferred currency, display ordering, Profile Detail ledger & history, archive/restore, safe delete. |
| **Budgets** *(in Settings)* | Search & archive filters, Daily/Weekly/Monthly/Quarterly/Yearly budgets, Edit modal, duplicate, copy, rollover tracking, Safe Delete (`<ConfirmDialog />`). |
| **Planned Payments** | Bills, subscriptions, recurring schedules; Edit & Delete (`<ConfirmDialog />`), mark paid, skip cycle, post now, pause/resume. |
| **Calendar** | Monthly financial schedule showing upcoming bills, subscriptions, recurring entries, and debt/loan due dates. |
| **Debts & Loans** | Payables vs receivables, search, Details & Payment History modal, Edit modal, Delete (`<ConfirmDialog />`), partial payments, full settlement, forgive/close, overdue badges. |
| **People** | Contact search, relationship filters, initials avatar, optional address/phone/email/notes, archive/restore, full Person Detail ledger & timeline, Edit & Safe Delete. |
| **Savings & Goals** | Goals & sinking funds, monthly targets, linked accounts, contribute, Edit target/name, Safe Delete (`<ConfirmDialog />`). |
| **Investments & Deposits** | Fixed Deposits & Monthly Recurring Deposits (`View Details`, Edit metadata, rate change, contribute, early withdraw, Delete) + Holdings (`trade`, Update Valuation, Delete). |
| **Shopping List** | Estimated purchase lists + add/delete items, delete list confirmation, conversion into expense transactions. |
| **Warranties & Docs** *(in Settings)* | Search & archive filters, Details modal, Edit metadata modal, signed-URL attachment replacement (`/api/attachments/presign`), Archive/Restore, Safe Delete. |
| **Reports & Analytics** | Period comparisons, monthly trends, category/payee rankings, profile P&L table, Excel `.xlsx` & PDF exports. |
| **Settings** *(6 Groups)* | **General** (Preferences, Sidebar Mode, Number Formatting, 22-Card Dashboard Customization), **Financial Management** (Profiles, Accounts, Categories, Budgets, Transfer Settings, Currencies), **Records & Organization** (People, Templates, Labels, Rules, Warranties), **Data Management** (Import & Export, Backup & Restore, Data Recovery, Recycle Bin), **Privacy & Security**, and **Notifications**. |
| **AI Finance Assistant** | `Ctrl+K` / `/` compact command interface (`/api/ai/command`) supporting zero-key local NLP & optional server-side `OPENAI_API_KEY`, clarification prompts on ambiguous accounts, preview confirmation before saving, and clean routing across 13 target modules. |
