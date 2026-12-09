# Dashboard Customization Guide

The Overview dashboard ([`src/components/views/overview-view.tsx`](../src/components/views/overview-view.tsx)) uses a declarative 22-card architecture configured via [`src/lib/finance/dashboard-widgets.ts`](../src/lib/finance/dashboard-widgets.ts) and edited interactively through [`DashboardCustomizerPanel`](../src/components/ui/dashboard-customizer.tsx) (available both from **Customize Dashboard** on Overview and **Settings → General → Dashboard Customization**).

> **Data Safety Guarantee:** Hiding, disabling, reordering, or resetting dashboard cards modifies only `owner_settings.dashboard_widgets`. It never alters or deletes underlying transactions, accounts, budgets, debts, loans, investments, or fixed deposits.

## Complete 22-Card Catalog (`ALL_DASHBOARD_CARDS`)

| ID | Default Label | Default Size | Default Layout | Default Visible |
|---|---|---|---|---|
| `total_assets` | Total Assets | `sm` | `compact` | `true` |
| `total_liabilities` | Total Liabilities | `sm` | `compact` | `true` |
| `net_worth` | Net Worth | `sm` | `compact` | `true` |
| `total_income` | Total Income | `sm` | `compact` | `true` |
| `total_expenses` | Total Expenses | `sm` | `compact` | `true` |
| `net_cash_flow` | Net Cash Flow | `sm` | `compact` | `true` |
| `savings_rate` | Savings Rate | `sm` | `compact` | `false` |
| `financial_profile_summary` | Financial Profile Summary | `full` | `detailed` | `true` |
| `monthly_trends` | Monthly Trends | `lg` | `chart` | `true` |
| `category_spending` | Category Spending | `md` | `chart` | `true` |
| `account_balances` | Account Balances | `md` | `detailed` | `true` |
| `recent_transactions` | Recent Transactions | `lg` | `detailed` | `true` |
| `recent_transfers` | Recent Transfers | `md` | `compact` | `true` |
| `income_breakdown` | Income Breakdown | `md` | `detailed` | `false` |
| `expense_breakdown` | Expense Breakdown | `md` | `detailed` | `false` |
| `upcoming_bills` | Upcoming Bills | `md` | `compact` | `true` |
| `debt_summary` | Debt Summary | `md` | `compact` | `true` |
| `loan_summary` | Loan Summary | `md` | `compact` | `true` |
| `investment_portfolio` | Investment Portfolio | `md` | `detailed` | `false` |
| `fixed_deposit_summary` | Fixed Deposit Summary | `md` | `detailed` | `false` |
| `savings_goals` | Savings Goals | `md` | `compact` | `true` |
| `budget_progress` | Budget Progress | `md` | `compact` | `false` |

## Per-Card Configuration (`DashboardWidgetConfig`)

Each card stores:
- `id` and `label`
- `visible: boolean` — show or hide on Overview
- `enabled?: boolean` — enable/disable card activation cleanly without removing configuration
- `order: number` — display position (HTML5 drag-and-drop and up/down buttons)
- `size?: "sm" | "md" | "lg" | "full"` — responsive 12-column grid span
- `layout?: "compact" | "detailed" | "chart"` — visual presentation style
- `range?: TimeRangePreset` — per-card date scope override (`today`, `week`, `month`, `last_month`, `quarter`, `year`, `last_year`, `custom`, `all`)
- `profileId?: string` — optional card-level profile filter (`Personal`, `Business A`, etc.)
- `accountId?: string` — optional card-level account filter
- `category?: string` — optional category scoping

## Layout Presets (`DASHBOARD_LAYOUT_PRESETS`)

1. **`balanced` (Balanced Overview):** Core KPIs, Profile Summary, Monthly Trends, Category Spending, Account Balances, Recent Transactions & Transfers, Upcoming Bills, Debts/Loans, Savings Goals.
2. **`cash_flow` (Cash Flow & Spending):** Income/Expense KPIs, Cash Flow, Savings Rate, Monthly Trends, Category/Income/Expense Breakdowns, Budget Progress, Upcoming Bills, Recent Transactions.
3. **`wealth` (Wealth & Net Worth):** Assets, Liabilities, Net Worth, Savings Rate, Account Balances, Investment Portfolio, Fixed Deposit Summary, Savings Goals, Debts/Loans, Monthly Trends.
4. **`minimalist` (Minimalist):** Calm 5-card layout (`net_worth`, `total_income`, `total_expenses`, `account_balances`, `recent_transactions`).

## Helper Functions & Persistence

- `mergeDashboardWidgets(saved)` (`src/lib/finance/dashboard-widgets.ts`) merges saved configurations with newly introduced cards and sorts sequentially by `order`.
- `applyDashboardPreset(presetId)` applies one of the 4 built-in presets non-destructively.
- Saved configurations persist in PostgreSQL `owner_settings.dashboard_widgets`, offline IndexedDB snapshots, and `3.0-single-owner` JSON backups ([`src/lib/finance/backup.ts`](../src/lib/finance/backup.ts)).
