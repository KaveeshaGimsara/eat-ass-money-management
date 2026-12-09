import type { DashboardWidgetConfig } from "./types";

/**
 * Complete 22-card catalog for Dashboard customization.
 * Every card maps safely to computed ledger projections — hiding/removing a card
 * never alters or deletes underlying financial data.
 */
export const ALL_DASHBOARD_CARDS: DashboardWidgetConfig[] = [
  { id: "total_assets", label: "Total Assets", visible: true, enabled: true, order: 0, size: "sm", layout: "compact" },
  { id: "total_liabilities", label: "Total Liabilities", visible: true, enabled: true, order: 1, size: "sm", layout: "compact" },
  { id: "net_worth", label: "Net Worth", visible: true, enabled: true, order: 2, size: "sm", layout: "compact" },
  { id: "total_income", label: "Total Income", visible: true, enabled: true, order: 3, size: "sm", layout: "compact" },
  { id: "total_expenses", label: "Total Expenses", visible: true, enabled: true, order: 4, size: "sm", layout: "compact" },
  { id: "net_cash_flow", label: "Net Cash Flow", visible: true, enabled: true, order: 5, size: "sm", layout: "compact" },
  { id: "savings_rate", label: "Savings Rate", visible: false, enabled: true, order: 6, size: "sm", layout: "compact" },
  { id: "financial_profile_summary", label: "Financial Profile Summary", visible: true, enabled: true, order: 7, size: "full", layout: "detailed" },
  { id: "monthly_trends", label: "Monthly Trends", visible: true, enabled: true, order: 8, size: "lg", layout: "chart" },
  { id: "category_spending", label: "Category Spending", visible: true, enabled: true, order: 9, size: "md", layout: "chart" },
  { id: "account_balances", label: "Account Balances", visible: true, enabled: true, order: 10, size: "md", layout: "detailed" },
  { id: "recent_transactions", label: "Recent Transactions", visible: true, enabled: true, order: 11, size: "lg", layout: "detailed" },
  { id: "recent_transfers", label: "Recent Transfers", visible: true, enabled: true, order: 12, size: "md", layout: "compact" },
  { id: "income_breakdown", label: "Income Breakdown", visible: false, enabled: true, order: 13, size: "md", layout: "detailed" },
  { id: "expense_breakdown", label: "Expense Breakdown", visible: false, enabled: true, order: 14, size: "md", layout: "detailed" },
  { id: "upcoming_bills", label: "Upcoming Bills", visible: true, enabled: true, order: 15, size: "md", layout: "compact" },
  { id: "debt_summary", label: "Debt Summary", visible: true, enabled: true, order: 16, size: "md", layout: "compact" },
  { id: "loan_summary", label: "Loan Summary", visible: true, enabled: true, order: 17, size: "md", layout: "compact" },
  { id: "investment_portfolio", label: "Investment Portfolio", visible: false, enabled: true, order: 18, size: "md", layout: "detailed" },
  { id: "fixed_deposit_summary", label: "Fixed Deposit Summary", visible: false, enabled: true, order: 19, size: "md", layout: "detailed" },
  { id: "savings_goals", label: "Savings Goals", visible: true, enabled: true, order: 20, size: "md", layout: "compact" },
  { id: "budget_progress", label: "Budget Progress", visible: false, enabled: true, order: 21, size: "md", layout: "compact" },
];

export const DASHBOARD_LAYOUT_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  visibleIds: string[];
}> = [
  {
    id: "balanced",
    label: "Balanced Overview",
    description: "Core KPIs, profile summary, trends, category spending, accounts, recent activity & planning.",
    visibleIds: [
      "total_assets",
      "total_liabilities",
      "net_worth",
      "total_income",
      "total_expenses",
      "net_cash_flow",
      "financial_profile_summary",
      "monthly_trends",
      "category_spending",
      "account_balances",
      "recent_transactions",
      "recent_transfers",
      "upcoming_bills",
      "debt_summary",
      "loan_summary",
      "savings_goals",
    ],
  },
  {
    id: "cash_flow",
    label: "Cash Flow & Spending",
    description: "Focused on daily income, expenses, budgets, bills, and category breakdowns.",
    visibleIds: [
      "total_income",
      "total_expenses",
      "net_cash_flow",
      "savings_rate",
      "monthly_trends",
      "category_spending",
      "income_breakdown",
      "expense_breakdown",
      "budget_progress",
      "upcoming_bills",
      "recent_transactions",
    ],
  },
  {
    id: "wealth",
    label: "Wealth & Net Worth",
    description: "Highlights assets, liabilities, investments, fixed deposits, savings goals, and accounts.",
    visibleIds: [
      "total_assets",
      "total_liabilities",
      "net_worth",
      "savings_rate",
      "account_balances",
      "investment_portfolio",
      "fixed_deposit_summary",
      "savings_goals",
      "debt_summary",
      "loan_summary",
      "monthly_trends",
    ],
  },
  {
    id: "minimalist",
    label: "Minimalist",
    description: "Calm essentials: Net Worth, Income, Expenses, Accounts & Recent Transactions.",
    visibleIds: ["net_worth", "total_income", "total_expenses", "account_balances", "recent_transactions"],
  },
];

export function mergeDashboardWidgets(saved?: DashboardWidgetConfig[] | null): DashboardWidgetConfig[] {
  const byId = new Map<string, DashboardWidgetConfig>();
  if (saved && saved.length > 0) {
    // Migrate legacy grouped IDs smoothly if present
    const legacyVisible = new Map(saved.map((s) => [s.id, s.visible]));
    for (const item of saved) {
      if (ALL_DASHBOARD_CARDS.some((c) => c.id === item.id)) {
        byId.set(item.id, { enabled: true, size: "md", layout: "compact", ...item });
      }
    }
    if (byId.size === 0 && legacyVisible.size > 0) {
      return ALL_DASHBOARD_CARDS.map((card) => ({ ...card }));
    }
  }

  const merged = ALL_DASHBOARD_CARDS.map((def, idx) => {
    const existing = byId.get(def.id);
    if (!existing) return { ...def, order: byId.size + idx };
    return {
      ...def,
      ...existing,
      label: existing.label || def.label,
    };
  });

  return merged.sort((a, b) => a.order - b.order).map((w, idx) => ({ ...w, order: idx }));
}

export function applyDashboardPreset(presetId: string): DashboardWidgetConfig[] {
  const preset = DASHBOARD_LAYOUT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return ALL_DASHBOARD_CARDS.map((c) => ({ ...c }));
  const set = new Set(preset.visibleIds);
  const orderMap = new Map(preset.visibleIds.map((id, idx) => [id, idx]));
  return ALL_DASHBOARD_CARDS.map((card, idx) => ({
    ...card,
    visible: set.has(card.id),
    enabled: true,
    order: orderMap.has(card.id) ? orderMap.get(card.id)! : preset.visibleIds.length + idx,
  })).sort((a, b) => a.order - b.order);
}
