"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Printer,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AccountIcon,
  CategoryIcon,
  EmptyState,
  fmtDate,
  fmtMoney,
  formatCompactAxis,
  formatCompactCurrency,
  formatExactCurrency,
  PageHeading,
} from "@/components/ui/primitives";
import {
  buildTimeSeries,
  computeAdvancedAnalytics,
  type CategoryBreakdownNode,
} from "@/lib/finance/analytics-engine";
import { computeDebtLoanAnalytics } from "@/lib/finance/people-ledger";
import type {
  Account,
  Budget,
  Category,
  Debt,
  FinanceProfile,
  Investment,
  Loan,
  Refund,
  TimeRangePreset,
  Transaction,
  TransactionFilterState,
  Transfer,
} from "@/lib/finance/types";

type AnalyticsTab = "overview" | "categories" | "income" | "expenses" | "time" | "accounts";
type TimeGranularity = "daily" | "weekly" | "monthly" | "quarterly" | "yearly";

// Monochrome Black & White Financial Chart Palette
const COLORS = {
  income: "#08090B",
  incomeDark: "#08090B",
  incomeSoft: "rgba(8, 9, 11, 0.08)",
  expense: "#626A75",
  expenseSoft: "rgba(98, 106, 117, 0.12)",
  transfer: "#3B424D",
  investment: "#272B32",
  savings: "#9299A3",
  liability: "#78808C",
  ink: "#111318",
  muted: "#626A75",
  grid: "#E1E5EA",
};

const COMPOSED_PIE_PALETTE = ["#08090B", "#272B32", "#4B5563", "#626A75", "#9299A3", "#BCC4CE", "#CBD5E1"];

interface AnalyticsViewProps {
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  budgets: Budget[];
  debts: Debt[];
  loans: Loan[];
  investments: Investment[];
  selectedProfileId: string;
  reportingCurrency: string;
  hideAmounts: boolean;
  onExportExcel: () => void;
  onExportPdf: () => void;
  onDrillToTransactions: (partialFilters: Partial<TransactionFilterState>, breadcrumbLabel: string) => void;
}

function DeltaBadge({ deltaPct }: { deltaPct: number | null }) {
  if (deltaPct === null) return <span className="text-[11px] text-[var(--ink-muted)]">—</span>;
  const rounded = Math.round(deltaPct * 10) / 10;
  const up = rounded > 0;
  const down = rounded < 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums ${
        up ? "text-[#15803D]" : down ? "text-[var(--expense)]" : "text-[var(--ink-muted)]"
      }`}
    >
      {up ? <TrendingUp size={11} /> : down ? <TrendingDown size={11} /> : null}
      {up ? `+${rounded}%` : `${rounded}%`}
    </span>
  );
}

export function AnalyticsView(props: AnalyticsViewProps) {
  const {
    profiles,
    accounts,
    categories,
    transactions,
    refunds,
    transfers,
    budgets,
    debts,
    loans,
    investments,
    selectedProfileId,
    reportingCurrency,
    hideAmounts,
    onExportExcel,
    onExportPdf,
    onDrillToTransactions,
  } = props;

  const activeProfiles = useMemo(() => profiles.filter((p) => !p.isArchived), [profiles]);
  const availableCurrencies = useMemo(() => {
    const set = new Set<string>([reportingCurrency]);
    for (const a of accounts) {
      if (!a.isArchived) set.add(a.currency);
    }
    return Array.from(set);
  }, [accounts, reportingCurrency]);

  const [tab, setTab] = useState<AnalyticsTab>("overview");
  const [range, setRange] = useState<TimeRangePreset>("month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [localProfileId, setLocalProfileId] = useState<string>(selectedProfileId);
  const [localAccountId, setLocalAccountId] = useState<string>("all");
  const [localCurrency, setLocalCurrency] = useState<string>(reportingCurrency);

  // Category tab states
  const [catKind, setCatKind] = useState<"expense" | "income">("expense");
  const [selectedParentCatName, setSelectedParentCatName] = useState<string | null>(null);

  // Time tab granularity
  const [granularity, setGranularity] = useState<TimeGranularity>("monthly");

  const visibleProfileIds = useMemo(
    () => (localProfileId === "all" ? activeProfiles.map((p) => p.id) : [localProfileId]),
    [activeProfiles, localProfileId],
  );

  const data = useMemo(
    () =>
      computeAdvancedAnalytics({
        profiles,
        accounts,
        categories,
        transactions,
        refunds,
        transfers,
        budgets,
        debts,
        loans,
        investments,
        selectedProfileId: localProfileId,
        selectedAccountId: localAccountId,
        reportingCurrency: localCurrency,
        range,
        customStart,
        customEnd,
      }),
    [
      profiles,
      accounts,
      categories,
      transactions,
      refunds,
      transfers,
      budgets,
      debts,
      loans,
      investments,
      localProfileId,
      localAccountId,
      localCurrency,
      range,
      customStart,
      customEnd,
    ],
  );

  const timeSeries = useMemo(
    () =>
      buildTimeSeries({
        accounts,
        transactions,
        refunds,
        transfers,
        visibleProfileIds,
        accountId: localAccountId,
        reportingCurrency: localCurrency,
        granularity,
      }),
    [accounts, transactions, refunds, transfers, visibleProfileIds, localAccountId, localCurrency, granularity],
  );

  const monthlySeries = useMemo(
    () =>
      buildTimeSeries({
        accounts,
        transactions,
        refunds,
        transfers,
        visibleProfileIds,
        accountId: localAccountId,
        reportingCurrency: localCurrency,
        granularity: "monthly",
      }),
    [accounts, transactions, refunds, transfers, visibleProfileIds, localAccountId, localCurrency],
  );

  const debtLoanStats = useMemo(
    () => computeDebtLoanAnalytics(debts, loans, visibleProfileIds),
    [debts, loans, visibleProfileIds],
  );

  const openFilteredTransactions = (
    extra: Partial<TransactionFilterState>,
    breadcrumbSuffix: string,
  ) => {
    onDrillToTransactions(
      {
        profileId: localProfileId,
        accountId: localAccountId,
        range,
        customStart,
        customEnd,
        currency: localCurrency,
        ...extra,
      },
      `Filtered from Analytics (${data.currentPeriodLabel}) · ${breadcrumbSuffix}`,
    );
  };

  const activeCategoryList: CategoryBreakdownNode[] =
    catKind === "income" ? data.incomeCategories : data.expenseCategories;
  const activeParentNode =
    selectedParentCatName
      ? activeCategoryList.find((c) => c.name === selectedParentCatName) ?? null
      : null;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Reports & Analytics"
        subtitle="Multi-dimensional financial analysis calculated from verified ledger totals. Internal transfers never inflate income or expenses."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="secondary-btn !text-xs" onClick={() => window.print()}>
              <Printer size={13} /> Print
            </button>
            <button type="button" className="secondary-btn !text-xs" onClick={onExportExcel}>
              <FileSpreadsheet size={13} /> Excel
            </button>
            <button type="button" className="secondary-btn !text-xs" onClick={onExportPdf}>
              <FileText size={13} /> PDF
            </button>
          </div>
        }
      />

      {/* Global Analytics Filter Bar */}
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-0.5">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "categories", label: "Categories" },
              { id: "income", label: "Income" },
              { id: "expenses", label: "Expenses" },
              { id: "time", label: "Time & Trends" },
              { id: "accounts", label: "Accounts & Profiles" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === t.id
                  ? "bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-2xs"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Analytics period"
            className="field !w-auto !py-1.5 !text-xs"
            value={range}
            onChange={(e) => setRange(e.target.value as TimeRangePreset)}
          >
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="quarter">This Quarter</option>
            <option value="year">This Year</option>
            <option value="last_year">Last Year</option>
            <option value="custom">Custom Range</option>
            <option value="all">All Time</option>
          </select>

          {range === "custom" && (
            <>
              <input
                type="date"
                className="field !w-auto !py-1 !text-xs"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <input
                type="date"
                className="field !w-auto !py-1 !text-xs"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </>
          )}

          <select
            aria-label="Analytics financial profile"
            className="field !w-auto !py-1.5 !text-xs"
            value={localProfileId}
            onChange={(e) => {
              setLocalProfileId(e.target.value);
              setLocalAccountId("all");
            }}
          >
            <option value="all">All Profiles</option>
            {activeProfiles.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            aria-label="Analytics account"
            className="field !w-auto !py-1.5 !text-xs"
            value={localAccountId}
            onChange={(e) => setLocalAccountId(e.target.value)}
          >
            <option value="all">All Accounts</option>
            {accounts
              .filter((a) => !a.isArchived && visibleProfileIds.includes(a.profileId))
              .map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
          </select>

          {availableCurrencies.length > 1 && (
            <select
              aria-label="Analytics currency"
              className="field !w-auto !py-1.5 !text-xs"
              value={localCurrency}
              onChange={(e) => setLocalCurrency(e.target.value)}
            >
              {availableCurrencies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* TAB 1: ANALYTICS OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          {/* Open Hairline KPI Summary Grid (Not 8 separate heavy floating boxes) */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl divide-y divide-[#253038]">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#253038]">
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">Total Income</span>
                  <DeltaBadge deltaPct={data.comparison.incomeDeltaPct} />
                </div>
                <div
                  className="text-xl font-bold text-[#111318] tabular-nums mt-1"
                  title={formatExactCurrency(data.overview.totalIncome, localCurrency, "en-US", hideAmounts)}
                >
                  {formatCompactCurrency(data.overview.totalIncome, localCurrency, "en-US", hideAmounts)}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  vs {formatCompactCurrency(data.comparison.prevIncome, localCurrency, "en-US", hideAmounts)} ({data.previousPeriodLabel})
                </div>
              </div>

              <div className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">Total Expenses</span>
                  <DeltaBadge deltaPct={data.comparison.expenseDeltaPct} />
                </div>
                <div
                  className="text-xl font-bold text-[var(--expense)] tabular-nums mt-1"
                  title={formatExactCurrency(data.overview.totalExpenses, localCurrency, "en-US", hideAmounts)}
                >
                  {formatCompactCurrency(data.overview.totalExpenses, localCurrency, "en-US", hideAmounts)}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  vs {formatCompactCurrency(data.comparison.prevExpenses, localCurrency, "en-US", hideAmounts)} ({data.previousPeriodLabel})
                </div>
              </div>

              <div className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">Net Cash Flow</span>
                  <DeltaBadge deltaPct={data.comparison.cashFlowDeltaPct} />
                </div>
                <div
                  className={`text-xl font-bold tabular-nums mt-1 ${
                    data.overview.netCashFlow >= 0 ? "text-[var(--ink)]" : "text-[var(--expense)]"
                  }`}
                  title={formatExactCurrency(data.overview.netCashFlow, localCurrency, "en-US", hideAmounts)}
                >
                  {formatCompactCurrency(data.overview.netCashFlow, localCurrency, "en-US", hideAmounts)}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  Savings rate: <strong className="text-[var(--ink)]">{data.overview.savingsRate.toFixed(1)}%</strong>
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-[var(--ink-muted)]">Highest Spending Category</div>
                <div className="text-base font-bold text-[var(--ink)] truncate mt-1">
                  {data.overview.highestSpendingCategory?.name ?? "None"}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                  {data.overview.highestSpendingCategory
                    ? formatExactCurrency(data.overview.highestSpendingCategory.amount, localCurrency, "en-US", hideAmounts)
                    : "No expenses in range"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E1E5EA] bg-[#F5F6F8]">
              <div className="px-4 py-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Average Daily Spending</div>
                <div className="text-sm font-semibold text-[var(--ink)] tabular-nums mt-0.5">
                  {formatCompactCurrency(data.overview.avgDailySpending, localCurrency, "en-US", hideAmounts)}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Average Monthly Income</div>
                <div className="text-sm font-semibold text-[#111318] tabular-nums mt-0.5">
                  {formatCompactCurrency(data.overview.avgMonthlyIncome, localCurrency, "en-US", hideAmounts)}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Average Monthly Expenses</div>
                <div className="text-sm font-semibold text-[var(--expense)] tabular-nums mt-0.5">
                  {formatCompactCurrency(data.overview.avgMonthlyExpenses, localCurrency, "en-US", hideAmounts)}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Net Worth</div>
                <div
                  className="text-sm font-semibold text-[var(--ink)] tabular-nums mt-0.5"
                  title={formatExactCurrency(data.overview.netWorth, localCurrency, "en-US", hideAmounts)}
                >
                  {formatCompactCurrency(data.overview.netWorth, localCurrency, "en-US", hideAmounts)}
                </div>
              </div>
            </div>
          </section>

          {/* Charts: Income vs Expenses (Bar) + Cash Flow & Balance (Line) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Income vs Expenses Comparison</h2>
              <p className="text-xs text-[var(--ink-muted)] mb-4">6-month breakdown ({localCurrency})</p>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlySeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: COLORS.muted }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                    <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="income" name="Income" fill={COLORS.income} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill={COLORS.expense} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Cash Flow & Net Balance Trajectory</h2>
              <p className="text-xs text-[var(--ink-muted)] mb-4">Month-end balance progression ({localCurrency})</p>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlySeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: COLORS.muted }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                    <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="balance" name="Total Balance" stroke={COLORS.incomeDark} strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="cashFlow" name="Net Cash Flow" stroke={COLORS.transfer} strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Calculated Financial Indicators Table (100% Real Stored Data) */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--line)] flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-sm text-[var(--ink)]">Calculated Financial Indicators</h2>
                <p className="text-xs text-[var(--ink-muted)]">Derived solely from real ledger transactions and balances in {localCurrency}.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#253038] text-xs">
              <div className="divide-y divide-[#E1E5EA]">
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Savings Rate</span>
                  <strong className="text-[var(--ink)] tabular-nums">{data.indicators.savingsRatePct.toFixed(1)}%</strong>
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Income Growth vs {data.previousPeriodLabel}</span>
                  <DeltaBadge deltaPct={data.indicators.incomeGrowthRatePct} />
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Expense Growth vs {data.previousPeriodLabel}</span>
                  <DeltaBadge deltaPct={data.indicators.expenseGrowthRatePct} />
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Average Transaction Amount</span>
                  <strong className="text-[var(--ink)] tabular-nums">{fmtMoney(data.indicators.averageTransactionAmount, localCurrency, hideAmounts)}</strong>
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Monthly Burn Rate</span>
                  <strong className="text-[var(--expense)] tabular-nums">{fmtMoney(data.indicators.monthlyBurnRate, localCurrency, hideAmounts)} / mo</strong>
                </div>
              </div>

              <div className="divide-y divide-[#E1E5EA]">
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Emergency Fund Coverage</span>
                  <strong className="text-[var(--ink)] tabular-nums">
                    {data.indicators.emergencyFundCoverageMonths !== null
                      ? `${data.indicators.emergencyFundCoverageMonths.toFixed(1)} months`
                      : "—"}
                  </strong>
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Budget Utilization</span>
                  <strong className="text-[var(--ink)] tabular-nums">
                    {data.indicators.budgetUtilizationPct !== null
                      ? `${data.indicators.budgetUtilizationPct.toFixed(1)}%`
                      : "No active budgets"}
                  </strong>
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Largest Single Expense</span>
                  <strong className="text-[var(--ink)] tabular-nums text-right">
                    {data.indicators.largestExpense
                      ? `${fmtMoney(data.indicators.largestExpense.amount, localCurrency, hideAmounts)} (${data.indicators.largestExpense.category})`
                      : "—"}
                  </strong>
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Most Frequent Category</span>
                  <strong className="text-[var(--ink)]">
                    {data.indicators.mostFrequentCategory
                      ? `${data.indicators.mostFrequentCategory.name} (${data.indicators.mostFrequentCategory.count} tx)`
                      : "—"}
                  </strong>
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Top Spending Merchant</span>
                  <strong className="text-[var(--ink)] tabular-nums">
                    {data.indicators.topMerchant
                      ? `${data.indicators.topMerchant.name} · ${fmtMoney(data.indicators.topMerchant.amount, localCurrency, hideAmounts)}`
                      : "—"}
                  </strong>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: INTERACTIVE CATEGORY-WISE ANALYSIS & SUBCATEGORY DRILL-DOWN */}
      {tab === "categories" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Breadcrumb Navigation */}
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectedParentCatName(null)}
                className={`font-semibold ${!activeParentNode ? "text-[var(--ink)]" : "text-[var(--brand)] hover:underline"}`}
              >
                All {catKind === "income" ? "Income" : "Expense"} Categories
              </button>
              {activeParentNode && (
                <>
                  <ChevronRight size={13} className="text-[var(--ink-muted)]" />
                  <span className="font-semibold text-[var(--ink)]">{activeParentNode.name}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[var(--surface)] border border-[var(--line)] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => {
                  setCatKind("expense");
                  setSelectedParentCatName(null);
                }}
                className={`px-3 py-1 rounded-[8px] text-xs font-medium ${
                  catKind === "expense" ? "bg-[#08090B] text-white font-semibold" : "text-[var(--ink-muted)]"
                }`}
              >
                Expense Categories ({data.expenseCategories.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatKind("income");
                  setSelectedParentCatName(null);
                }}
                className={`px-3 py-1 rounded-[8px] text-xs font-medium ${
                  catKind === "income" ? "bg-[#08090B] text-white font-semibold" : "text-[var(--ink-muted)]"
                }`}
              >
                Income Categories ({data.incomeCategories.length})
              </button>
            </div>
          </div>

          {!activeParentNode ? (
            activeCategoryList.length > 0 ? (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
                {/* Category Table (2 cols) */}
                <section className="xl:col-span-2 bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
                  <div className="hidden sm:grid grid-cols-[minmax(160px,2fr)_110px_70px_65px_120px_90px] gap-3 px-4 py-2.5 bg-[var(--surface-elevated)] border-b border-[var(--line)] text-xs font-semibold text-[var(--ink-muted)]">
                    <span>Category (Click to Drill Down)</span>
                    <span className="text-right">Amount</span>
                    <span className="text-right">Share</span>
                    <span className="text-right">Tx</span>
                    <span className="text-right">vs {data.previousPeriodLabel}</span>
                    <span className="text-right">Ledger</span>
                  </div>
                  <div className="divide-y divide-[#E1E5EA]">
                    {activeCategoryList.map((cat) => (
                      <div
                        key={cat.name}
                        className="px-4 py-3 hover:bg-[#F5F6F8] grid grid-cols-1 sm:grid-cols-[minmax(160px,2fr)_110px_70px_65px_120px_90px] gap-2 sm:gap-3 items-center text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedParentCatName(cat.name)}
                          className="flex items-center gap-2.5 text-left font-semibold text-[var(--ink)] hover:text-[var(--brand)] min-w-0"
                        >
                          <CategoryIcon name={cat.icon} kind={catKind} size={14} withBadge />
                          <span className="truncate">{cat.name}</span>
                          {cat.subcategories.length > 0 && (
                            <span className="text-[10px] text-[var(--ink-muted)] font-normal shrink-0">
                              ({cat.subcategories.length} sub)
                            </span>
                          )}
                        </button>

                        <div className="text-right font-semibold tabular-nums text-[var(--ink)]">
                          {fmtMoney(cat.total, localCurrency, hideAmounts)}
                        </div>
                        <div className="text-right tabular-nums text-[var(--ink-muted)]">
                          {cat.pctOfTotal.toFixed(1)}%
                        </div>
                        <div className="text-right tabular-nums text-[var(--ink-muted)]">{cat.txCount}</div>
                        <div className="text-right flex items-center justify-end gap-1.5">
                          <DeltaBadge deltaPct={cat.deltaPct} />
                        </div>
                        <div className="text-right">
                          <button
                            type="button"
                            onClick={() =>
                              openFilteredTransactions(
                                { kind: catKind, category: cat.name, subcategory: "all" },
                                cat.name,
                              )
                            }
                            className="text-[11px] font-semibold text-[var(--brand)] hover:underline inline-flex items-center gap-0.5"
                          >
                            View <ArrowRight size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Category Bar Visual Comparison */}
                <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
                  <h2 className="font-semibold text-sm text-[var(--ink)] mb-1">
                    Top {catKind === "income" ? "Income" : "Expense"} Categories
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)] mb-4">{localCurrency} comparison</p>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={activeCategoryList.slice(0, 7)} layout="vertical">
                        <CartesianGrid stroke={COLORS.grid} horizontal={false} strokeDasharray="3 3" />
                        <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                        <YAxis dataKey="name" type="category" width={92} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: COLORS.ink }} />
                        <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                        <Bar
                          dataKey="total"
                          name="Total"
                          fill={catKind === "income" ? COLORS.income : COLORS.expense}
                          radius={[0, 4, 4, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>
            ) : (
              <EmptyState text={`No ${catKind} transactions recorded in ${data.currentPeriodLabel}.`} />
            )
          ) : (
            /* Subcategory Drill-Down View for Selected Category (e.g. Shopping -> Electronics) */
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
              <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CategoryIcon name={activeParentNode.icon} kind={catKind} size={16} withBadge />
                  <div>
                    <h2 className="font-bold text-base text-[var(--ink)]">
                      {activeParentNode.name} — {fmtMoney(activeParentNode.total, localCurrency, hideAmounts)}
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {activeParentNode.txCount} transaction(s) · {activeParentNode.pctOfTotal.toFixed(1)}% of total {catKind}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="primary-btn !text-xs"
                  onClick={() =>
                    openFilteredTransactions(
                      { kind: catKind, category: activeParentNode.name, subcategory: "all" },
                      activeParentNode.name,
                    )
                  }
                >
                  Open all {activeParentNode.name} transactions <ArrowRight size={13} />
                </button>
              </div>

              <div className="hidden sm:grid grid-cols-[minmax(160px,2fr)_120px_80px_70px_110px_130px] gap-3 px-4 py-2.5 bg-[var(--surface-elevated)] border-b border-[var(--line)] text-xs font-semibold text-[var(--ink-muted)]">
                <span>Subcategory</span>
                <span className="text-right">Amount</span>
                <span className="text-right">% of {activeParentNode.name}</span>
                <span className="text-right">Tx</span>
                <span className="text-right">vs {data.previousPeriodLabel}</span>
                <span className="text-right">Drill-Through</span>
              </div>

              <div className="divide-y divide-[#E1E5EA]">
                {activeParentNode.subcategories.map((sub) => (
                  <div
                    key={sub.name}
                    className="px-4 py-3 hover:bg-[#F5F6F8] grid grid-cols-1 sm:grid-cols-[minmax(160px,2fr)_120px_80px_70px_110px_130px] gap-2 sm:gap-3 items-center text-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        openFilteredTransactions(
                          {
                            kind: catKind,
                            category: activeParentNode.name,
                            subcategory: sub.name === "General" ? "all" : sub.name,
                          },
                          `${activeParentNode.name} / ${sub.name}`,
                        )
                      }
                      className="font-semibold text-[var(--ink)] hover:text-[var(--brand)] text-left"
                    >
                      {sub.name}
                    </button>
                    <div className="text-right font-semibold tabular-nums">
                      {fmtMoney(sub.total, localCurrency, hideAmounts)}
                    </div>
                    <div className="text-right tabular-nums text-[var(--ink-muted)]">{sub.pctOfParent.toFixed(1)}%</div>
                    <div className="text-right tabular-nums text-[var(--ink-muted)]">{sub.txCount}</div>
                    <div className="text-right">
                      <DeltaBadge deltaPct={sub.deltaPct} />
                    </div>
                    <div className="text-right">
                      <button
                        type="button"
                        onClick={() =>
                          openFilteredTransactions(
                            {
                              kind: catKind,
                              category: activeParentNode.name,
                              subcategory: sub.name === "General" ? "all" : sub.name,
                            },
                            `${activeParentNode.name} / ${sub.name}`,
                          )
                        }
                        className="text-xs font-semibold text-[var(--brand)] hover:underline inline-flex items-center gap-1"
                      >
                        Show transactions <ArrowRight size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INCOME ANALYTICS */}
      {tab === "income" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Income Over Time</h2>
              <p className="text-xs text-[var(--ink-muted)] mb-4">Monthly progression ({localCurrency})</p>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlySeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: COLORS.muted }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                    <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                    <Line type="monotone" dataKey="income" name="Income" stroke={COLORS.income} strokeWidth={2.2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Income by Financial Profile</h2>
              <p className="text-xs text-[var(--ink-muted)] mb-4">Personal & Business income sources</p>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.incomeByProfile}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: COLORS.muted }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                    <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                    <Bar dataKey="income" name="Income" fill={COLORS.income} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--line)]">
                <h2 className="font-semibold text-sm text-[var(--ink)]">Income Sources & Categories</h2>
              </div>
              {data.incomeCategories.length > 0 ? (
                <div className="divide-y divide-[#E1E5EA] text-xs">
                  {data.incomeCategories.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => openFilteredTransactions({ kind: "income", category: c.name }, c.name)}
                      className="w-full px-5 py-3 hover:bg-[#F5F6F8] flex items-center justify-between text-left"
                    >
                      <span className="font-medium text-[var(--ink)] flex items-center gap-2">
                        <CategoryIcon name={c.icon} size={13} />
                        {c.name} <span className="text-[var(--ink-muted)] font-normal">({c.txCount})</span>
                      </span>
                      <span className="font-semibold text-[var(--brand)] tabular-nums">
                        {fmtMoney(c.total, localCurrency, hideAmounts)} ({c.pctOfTotal.toFixed(1)}%)
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState text="No income entries recorded for this selection." />
              )}
            </section>

            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--line)]">
                <h2 className="font-semibold text-sm text-[var(--ink)]">Income by Account</h2>
              </div>
              {data.incomeByAccount.length > 0 ? (
                <div className="divide-y divide-[#E1E5EA] text-xs">
                  {data.incomeByAccount.map((acc) => (
                    <button
                      key={acc.accountId}
                      type="button"
                      onClick={() => openFilteredTransactions({ kind: "income", accountId: acc.accountId }, acc.name)}
                      className="w-full px-5 py-3 hover:bg-[#F5F6F8] flex items-center justify-between text-left"
                    >
                      <div>
                        <div className="font-semibold text-[var(--ink)]">{acc.name}</div>
                        <div className="text-[var(--ink-muted)]">{acc.profileName} · {acc.txCount} deposits</div>
                      </div>
                      <div className="font-semibold text-[var(--brand)] tabular-nums">
                        {fmtMoney(acc.income, localCurrency, hideAmounts)} ({acc.pct.toFixed(1)}%)
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState text="No account deposits recorded in this period." />
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: EXPENSE ANALYTICS */}
      {tab === "expenses" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Monthly Expense Trend</h2>
              <p className="text-xs text-[var(--ink-muted)] mb-4">Net expenses over 6 months ({localCurrency})</p>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlySeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: COLORS.muted }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                    <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                    <Line type="monotone" dataKey="expenses" name="Expenses" stroke={COLORS.expense} strokeWidth={2.2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Expense Composition Share</h2>
              <p className="text-xs text-[var(--ink-muted)] mb-3">Proportion across major spending groups</p>
              {data.expenseCategories.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div className="h-[210px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.expenseCategories.slice(0, 6)}
                          dataKey="total"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={80}
                          paddingAngle={2}
                        >
                          {data.expenseCategories.slice(0, 6).map((_, i) => (
                            <Cell key={i} fill={COMPOSED_PIE_PALETTE[i % COMPOSED_PIE_PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {data.expenseCategories.slice(0, 6).map((c, idx) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setCatKind("expense");
                          setSelectedParentCatName(c.name);
                          setTab("categories");
                        }}
                        className="w-full flex items-center justify-between hover:underline"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="w-2.5 h-2.5 rounded-[2px] shrink-0" style={{ backgroundColor: COMPOSED_PIE_PALETTE[idx % COMPOSED_PIE_PALETTE.length] }} />
                          <span className="truncate text-[var(--ink)]">{c.name}</span>
                        </span>
                        <span className="font-semibold text-[var(--ink)] tabular-nums">{c.pctOfTotal.toFixed(1)}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <EmptyState text="No expenses recorded in this period." />
              )}
            </section>
          </div>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--line)]">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Top Spending Merchants & Payees</h2>
            </div>
            {data.topMerchants.length > 0 ? (
              <div className="divide-y divide-[#E1E5EA] text-xs">
                {data.topMerchants.map((m) => (
                  <button
                    key={m.payee}
                    type="button"
                    onClick={() => openFilteredTransactions({ kind: "expense", payee: m.payee }, m.payee)}
                    className="w-full px-5 py-3 hover:bg-[#F5F6F8] flex items-center justify-between text-left"
                  >
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{m.payee}</div>
                      <div className="text-[var(--ink-muted)]">{m.topCategory} · {m.txCount} transaction(s)</div>
                    </div>
                    <div className="font-semibold text-[var(--expense)] tabular-nums">
                      {fmtMoney(m.total, localCurrency, hideAmounts)}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState text="No payees recorded in this period." />
            )}
          </section>
        </div>
      )}

      {/* TAB 5: TIME-BASED ANALYTICS & PERIOD COMPARISON */}
      {tab === "time" && (
        <div className="space-y-5">
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-sm text-[var(--ink)]">Income, Expenses & Cash Flow Over Time</h2>
                <p className="text-xs text-[var(--ink-muted)]">Switch time buckets dynamically ({localCurrency}).</p>
              </div>
              <div className="flex items-center gap-1 bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-0.5">
                {(["daily", "weekly", "monthly", "quarterly", "yearly"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGranularity(g)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize ${
                      granularity === g ? "bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-2xs" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[270px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeSeries}>
                  <CartesianGrid stroke={COLORS.grid} vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: COLORS.muted }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                  <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="income" name="Income" fill={COLORS.income} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill={COLORS.expense} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cashFlow" name="Cash Flow" fill={COLORS.transfer} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--line)]">
              <h2 className="font-semibold text-sm text-[var(--ink)]">
                Period Comparison: <span className="capitalize">{data.currentPeriodLabel}</span> vs {data.previousPeriodLabel}
              </h2>
            </div>
            <div className="divide-y divide-[#E1E5EA] text-xs">
              {[
                {
                  label: "Total Income",
                  cur: data.overview.totalIncome,
                  prev: data.comparison.prevIncome,
                  delta: data.comparison.incomeDelta,
                  pct: data.comparison.incomeDeltaPct,
                },
                {
                  label: "Net Expenses",
                  cur: data.overview.totalExpenses,
                  prev: data.comparison.prevExpenses,
                  delta: data.comparison.expenseDelta,
                  pct: data.comparison.expenseDeltaPct,
                },
                {
                  label: "Net Cash Flow",
                  cur: data.overview.netCashFlow,
                  prev: data.comparison.prevCashFlow,
                  delta: data.comparison.cashFlowDelta,
                  pct: data.comparison.cashFlowDeltaPct,
                },
              ].map((row) => (
                <div key={row.label} className="px-5 py-3 grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
                  <span className="font-semibold text-[var(--ink)]">{row.label}</span>
                  <span className="text-right tabular-nums">{fmtMoney(row.cur, localCurrency, hideAmounts)}</span>
                  <span className="text-right tabular-nums text-[var(--ink-muted)]">
                    prev {fmtMoney(row.prev, localCurrency, hideAmounts)}
                  </span>
                  <span className="text-right tabular-nums font-medium">
                    {row.delta >= 0 ? "+" : "−"}
                    {fmtMoney(Math.abs(row.delta), localCurrency, hideAmounts)}
                  </span>
                  <span className="text-right"><DeltaBadge deltaPct={row.pct} /></span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: ACCOUNTS, PROFILES & TRANSFER ACTIVITY */}
      {tab === "accounts" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Personal vs Business Income & Expenses</h2>
              <p className="text-xs text-[var(--ink-muted)] mb-4">Separated ledger comparison ({localCurrency})</p>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.personalVsBusiness}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="group" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: COLORS.ink }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORS.muted }} tickFormatter={(v) => formatCompactAxis(Number(v))} />
                    <Tooltip contentStyle={{ backgroundColor: "#111318", borderColor: "#272B32", borderRadius: 12, color: "#FFFFFF", fontSize: 12 }} formatter={(v: number | string) => fmtMoney(Number(v), localCurrency, hideAmounts)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="income" name="Income" fill={COLORS.income} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill={COLORS.expense} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-5 space-y-3">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Transfer Activity & Obligations Summary</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Own-account and cross-profile transfers move balances without distorting income or spending.
              </p>
              <div className="divide-y divide-[#E1E5EA] text-xs pt-1">
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Transfers in Period</span>
                  <strong className="text-[#111318]">{data.transferSummary.totalCount} ({data.transferSummary.crossProfileCount} cross-profile)</strong>
                </div>
                {data.transferSummary.byPurpose.map((p) => (
                  <div key={p.purpose} className="py-2.5 flex justify-between">
                    <span className="text-[var(--ink-muted)] capitalize">{p.purpose.replaceAll("_", " ")}</span>
                    <strong className="tabular-nums text-[#111318]">{fmtMoney(p.totalSourceAmount, localCurrency, hideAmounts)}</strong>
                  </div>
                ))}
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Receivable Loans Outstanding</span>
                  <strong className="tabular-nums text-[var(--income)]">{fmtMoney(debtLoanStats.totalLentOutstanding, localCurrency, hideAmounts)}</strong>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--ink-muted)]">Payable Debts Outstanding</span>
                  <strong className="tabular-nums text-[#B91C1C]">{fmtMoney(debtLoanStats.totalBorrowedOutstanding, localCurrency, hideAmounts)}</strong>
                </div>
              </div>
            </section>
          </div>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--line)]">
              <h2 className="font-semibold text-sm text-[var(--ink)]">Account Balance & Contribution to Net Worth</h2>
            </div>
            <div className="hidden sm:grid grid-cols-[minmax(150px,2fr)_110px_130px_110px_110px_85px] gap-3 px-4 py-2.5 bg-[var(--surface-elevated)] border-b border-[var(--line)] text-xs font-semibold text-[var(--ink-muted)]">
              <span>Account</span>
              <span>Profile</span>
              <span className="text-right">Balance</span>
              <span className="text-right">Income</span>
              <span className="text-right">Expenses</span>
              <span className="text-right">Net Worth %</span>
            </div>
            <div className="divide-y divide-[#E1E5EA] text-xs">
              {data.accountStats.map((acc) => {
                const fullAcc = accounts.find((a) => a.id === acc.accountId);
                return (
                <div
                  key={acc.accountId}
                  className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[minmax(150px,2fr)_110px_130px_110px_110px_85px] gap-2 sm:gap-3 items-center"
                >
                  <button
                    type="button"
                    onClick={() => openFilteredTransactions({ accountId: acc.accountId }, acc.name)}
                    className="inline-flex items-center gap-2 font-semibold text-[var(--ink)] hover:text-[var(--brand)] text-left truncate min-w-0"
                  >
                    {fullAcc && (
                      <AccountIcon
                        accountType={fullAcc.type}
                        name={fullAcc.name}
                        icon={fullAcc.icon}
                        color={fullAcc.color}
                        iconBg={fullAcc.iconBg}
                        size={14}
                        withBadge
                      />
                    )}
                    <span className="truncate">{acc.name}</span>
                  </button>
                  <span className="text-[var(--ink-muted)] truncate">{acc.profileName}</span>
                  <span className="sm:text-right font-semibold tabular-nums">{fmtMoney(acc.balance, acc.currency, hideAmounts)}</span>
                  <span className="sm:text-right tabular-nums text-[var(--income)]">{fmtMoney(acc.periodIncome, acc.currency, hideAmounts)}</span>
                  <span className="sm:text-right tabular-nums text-[var(--expense)]">{fmtMoney(acc.periodExpenses, acc.currency, hideAmounts)}</span>
                  <span className="sm:text-right tabular-nums text-[var(--ink-muted)]">{acc.netWorthSharePct.toFixed(1)}%</span>
                </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
