"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Eye,
  EyeOff,
  HandCoins,
  Landmark,
  PiggyBank,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DashboardCustomizerPanel } from "@/components/ui/dashboard-customizer";
import {
  AccountIcon,
  ActionMenu,
  CategoryIcon,
  EmptyState,
  fmtDate,
  fmtMoney,
  formatCompactAxis,
  formatCompactCurrency,
  formatExactCurrency,
  MetricCard,
  ModalShell,
  Sparkline,
  StatusPill,
  TransactionTypeBadge,
} from "@/components/ui/primitives";
import { mergeDashboardWidgets } from "@/lib/finance/dashboard-widgets";
import { computeFixedDepositSummary } from "@/lib/finance/interest-engine";
import {
  computeAccountBalance,
  computeAccountBalanceTrend,
  computeAllAccountBalances,
  computeConsolidatedSummary,
  getTimeRangeBounds,
  isNonOperatingTransaction,
} from "@/lib/finance/ledger";
import { computeDebtLoanAnalytics } from "@/lib/finance/people-ledger";
import {
  KPI_CARD_TONE_MAP,
  resolveTransactionIconName,
} from "@/lib/finance/theme";
import type {
  Account,
  Bill,
  Budget,
  DashboardWidgetConfig,
  Debt,
  FinanceProfile,
  FixedDeposit,
  FixedDepositContribution,
  FixedDepositRateChange,
  Investment,
  Loan,
  Person,
  Refund,
  SavingsGoal,
  Subscription,
  TimeRangePreset,
  Transaction,
  Transfer,
} from "@/lib/finance/types";

interface OverviewViewProps {
  ownerName: string;
  selectedProfileId: string;
  selectedProfileLabel: string;
  reportingCurrency: string;
  hideAmounts: boolean;
  onTogglePrivacy: () => void;
  profiles: FinanceProfile[];
  accounts: Account[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  people: Person[];
  debts: Debt[];
  loans: Loan[];
  budgets: Budget[];
  bills: Bill[];
  subscriptions: Subscription[];
  savingsGoals: SavingsGoal[];
  investments: Investment[];
  fixedDeposits?: FixedDeposit[];
  fixedDepositContributions?: FixedDepositContribution[];
  fixedDepositRateHistory?: FixedDepositRateChange[];
  widgets: DashboardWidgetConfig[];
  onUpdateWidgets: (w: DashboardWidgetConfig[]) => void;
  onResetWidgets: () => void;
  onSelectProfile: (id: string) => void;
  onNavigate: (tab: any) => void;
  onQuickExpense: () => void;
  onQuickIncome: () => void;
  onQuickTransfer: () => void;
  onQuickDebt: () => void;
  onQuickRepayment: () => void;
  onAddAccount: () => void;
}

const HERO_IDS = new Set([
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
]);

function sizeToSpanClass(size?: DashboardWidgetConfig["size"]): string {
  switch (size) {
    case "sm":
      return "col-span-12 sm:col-span-6 lg:col-span-4 xl:col-span-3";
    case "lg":
      return "col-span-12 xl:col-span-8";
    case "full":
      return "col-span-12";
    case "md":
    default:
      return "col-span-12 md:col-span-6 xl:col-span-4";
  }
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function OverviewView(props: OverviewViewProps) {
  const {
    ownerName,
    selectedProfileId,
    selectedProfileLabel,
    reportingCurrency,
    hideAmounts,
    onTogglePrivacy,
    profiles,
    accounts,
    transactions,
    refunds,
    transfers,
    people,
    debts,
    loans,
    budgets,
    bills,
    subscriptions,
    savingsGoals,
    investments,
    fixedDeposits = [],
    fixedDepositContributions = [],
    fixedDepositRateHistory = [],
    widgets,
    onUpdateWidgets,
    onSelectProfile,
    onNavigate,
    onQuickTransfer,
    onQuickDebt,
    onAddAccount,
  } = props;

  const [period, setPeriod] = useState<TimeRangePreset>("month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState<"all" | "income" | "expense">("all");
  const [sheetSearch, setSheetSearch] = useState("");
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  const bounds = useMemo(
    () => getTimeRangeBounds(period, customStart, customEnd),
    [period, customStart, customEnd],
  );

  const activeProfiles = profiles.filter((p) => !p.isArchived);
  const visibleProfileIds =
    selectedProfileId === "all" ? activeProfiles.map((p) => p.id) : [selectedProfileId];

  const mergedWidgets = useMemo(() => mergeDashboardWidgets(widgets), [widgets]);
  const activeCards = useMemo(
    () => mergedWidgets.filter((w) => w.visible && w.enabled !== false).sort((a, b) => a.order - b.order),
    [mergedWidgets],
  );
  const extraWidgets = useMemo(
    () => activeCards.filter((c) => !HERO_IDS.has(c.id)),
    [activeCards],
  );

  const globalSum = useMemo(
    () =>
      computeConsolidatedSummary({
        profiles,
        accounts,
        transactions,
        refunds,
        transfers,
        debts,
        loans,
        investments,
        selectedProfileId,
        reportingCurrency,
        periodStart: bounds.start,
        periodEnd: bounds.end,
      }),
    [profiles, accounts, transactions, refunds, transfers, debts, loans, investments, selectedProfileId, reportingCurrency, bounds],
  );

  const resolveCardScope = (card: DashboardWidgetConfig) => {
    const cProfId = card.profileId && card.profileId !== "all" ? card.profileId : selectedProfileId;
    const cBounds = card.range && card.range !== "all" ? getTimeRangeBounds(card.range) : bounds;
    const cProfIds = cProfId === "all" ? activeProfiles.map((p) => p.id) : [cProfId];
    const cSum = computeConsolidatedSummary({
      profiles,
      accounts:
        card.accountId && card.accountId !== "all"
          ? accounts.filter((a) => a.id === card.accountId)
          : accounts,
      transactions:
        card.accountId && card.accountId !== "all"
          ? transactions.filter((t) => t.accountId === card.accountId)
          : transactions,
      refunds,
      transfers,
      debts,
      loans,
      investments,
      selectedProfileId: cProfId,
      reportingCurrency,
      periodStart: cBounds.start,
      periodEnd: cBounds.end,
    });
    return { cProfId, cProfIds, cBounds, cSum };
  };

  const chartData = useMemo(
    () => computeAccountBalanceTrend(accounts, transactions, refunds, transfers, visibleProfileIds, reportingCurrency, 6),
    [accounts, transactions, refunds, transfers, visibleProfileIds, reportingCurrency],
  );

  const incomeSpark = useMemo(() => chartData.map((d) => d.income), [chartData]);
  const expenseSpark = useMemo(() => chartData.map((d) => d.expenses), [chartData]);

  const periodFilteredTxs = useMemo(() => {
    const q = sheetSearch.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (t.isDeleted || t.isArchived) return false;
        if (!visibleProfileIds.includes(t.profileId)) return false;
        const ts = new Date(t.occurredAt).getTime();
        if (bounds.start && ts < bounds.start.getTime()) return false;
        if (bounds.end && ts > bounds.end.getTime()) return false;
        if (q) {
          const accName = accounts.find((a) => a.id === t.accountId)?.name ?? "";
          const hay = `${t.description} ${t.category} ${t.payee ?? ""} ${accName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
  }, [transactions, accounts, visibleProfileIds, bounds, sheetSearch]);

  const scopedTxs = useMemo(() => {
    if (sheetTab === "all") return periodFilteredTxs;
    return periodFilteredTxs.filter((t) => t.kind === sheetTab && !isNonOperatingTransaction(t));
  }, [periodFilteredTxs, sheetTab]);

  const activeTx = useMemo(
    () => scopedTxs.find((t) => t.id === selectedTxId) ?? scopedTxs[0] ?? null,
    [scopedTxs, selectedTxId],
  );

  const categoryRows = useMemo(() => {
    const targetKind = sheetTab === "income" ? "income" : "expense";
    const map = new Map<string, number>();
    periodFilteredTxs
      .filter((t) => t.kind === targetKind && !isNonOperatingTransaction(t) && t.currency === reportingCurrency)
      .forEach((t) => map.set(t.category, (map.get(t.category) || 0) + t.amount));
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 4);
  }, [periodFilteredTxs, sheetTab, reportingCurrency]);

  const accountBalancesCard = useMemo(
    () => mergedWidgets.find((w) => w.id === "account_balances") ?? null,
    [mergedWidgets],
  );

  const showAccountBalancesHero =
    !accountBalancesCard || (accountBalancesCard.visible && accountBalancesCard.enabled !== false);

  const heroAccountBalances = useMemo(() => {
    const cProfId =
      accountBalancesCard?.profileId && accountBalancesCard.profileId !== "all"
        ? accountBalancesCard.profileId
        : selectedProfileId;
    const cProfIds = cProfId === "all" ? activeProfiles.map((p) => p.id) : [cProfId];
    const filtered = accounts.filter(
      (a) =>
        !a.isArchived &&
        cProfIds.includes(a.profileId) &&
        (!accountBalancesCard?.accountId ||
          accountBalancesCard.accountId === "all" ||
          a.id === accountBalancesCard.accountId),
    );
    return computeAllAccountBalances(filtered, transactions, refunds, transfers);
  }, [accounts, transactions, refunds, transfers, activeProfiles, selectedProfileId, accountBalancesCard]);

  const upcomingSchedule = useMemo(() => {
    const dueBills = bills
      .filter((b) => visibleProfileIds.includes(b.profileId) && b.status !== "paid" && b.status !== "skipped")
      .slice(0, 3)
      .map((b) => ({
        id: b.id,
        title: b.name,
        meta: b.dueDate ? fmtDate(b.dueDate) : "Due soon",
        amount: fmtMoney(b.amount, b.currency, hideAmounts),
        icon: "receipt",
      }));
    const activeSubs = subscriptions
      .filter((s) => visibleProfileIds.includes(s.profileId) && s.isActive)
      .slice(0, Math.max(0, 4 - dueBills.length))
      .map((s) => ({
        id: s.id,
        title: s.name,
        meta: s.nextRenewalDate ? `${s.billingCycle} · ${fmtDate(s.nextRenewalDate)}` : s.billingCycle,
        amount: fmtMoney(s.amount, s.currency, hideAmounts),
        icon: "calendar-clock",
      }));
    return [...dueBills, ...activeSubs].slice(0, 4);
  }, [bills, subscriptions, visibleProfileIds, hideAmounts]);

  const hideSingleCard = (cardId: string) => {
    onUpdateWidgets(
      mergedWidgets.map((w) => (w.id === cardId ? { ...w, visible: false } : w)),
    );
  };

  const renderCardMenu = (card: DashboardWidgetConfig, viewMoreNav?: string, viewMoreLabel = "Open records") => (
    <ActionMenu
      items={[
        ...(viewMoreNav ? [{ label: viewMoreLabel, onClick: () => onNavigate(viewMoreNav) }] : []),
        { label: "Configure widgets", onClick: () => setCustomizerOpen(true) },
        { label: "Hide card from homepage", onClick: () => hideSingleCard(card.id) },
      ]}
    />
  );

  const renderExtraWidget = (card: DashboardWidgetConfig) => {
    const spanCls = sizeToSpanClass(card.size);
    const { cProfIds, cBounds, cSum } = resolveCardScope(card);
    const cardTx = transactions.filter((t) => {
      if (t.isDeleted || t.isArchived) return false;
      if (!cProfIds.includes(t.profileId)) return false;
      if (card.accountId && card.accountId !== "all" && t.accountId !== card.accountId) return false;
      const ts = new Date(t.occurredAt).getTime();
      if (cBounds.start && ts < cBounds.start.getTime()) return false;
      if (cBounds.end && ts > cBounds.end.getTime()) return false;
      return true;
    });

    if (card.id === "savings_rate") {
      return (
        <div key={card.id} className={spanCls}>
          <MetricCard
            label={card.label}
            value={`${cSum.savingsRate.toFixed(1)}%`}
            icon={PiggyBank}
            note="Net cash flow / income"
            tone={KPI_CARD_TONE_MAP.savings_rate}
            surfaceVariant="neutral"
          />
        </div>
      );
    }

    if (card.id === "expense_breakdown" || card.id === "income_breakdown") {
      const targetKind = card.id === "income_breakdown" ? "income" : "expense";
      const map = new Map<string, number>();
      cardTx
        .filter((t) => t.kind === targetKind && t.currency === reportingCurrency)
        .forEach((t) => map.set(t.category, (map.get(t.category) || 0) + t.amount));
      const rows = Array.from(map.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
      const max = rows[0]?.value || 1;
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "reports", "Analyze Categories")}
          </div>
          {rows.length ? (
            <div className="space-y-3">
              {rows.map((r, idx) => (
                <div key={r.name}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#111318] font-medium truncate">{r.name}</span>
                    <span className="font-semibold text-[#111318] tabular-nums">{fmtMoney(r.value, reportingCurrency, hideAmounts)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(6, (r.value / max) * 100)}%`,
                        backgroundColor: idx === 0 ? "#08090B" : idx === 1 ? "#3B424D" : "#626A75",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState text={`No ${targetKind} entries in this period.`} />
          )}
        </section>
      );
    }

    if (card.id === "account_balances") {
      const accs = accounts
        .filter((a) => !a.isArchived && cProfIds.includes(a.profileId) && (!card.accountId || card.accountId === "all" || a.id === card.accountId))
        .slice(0, 5);
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "accounts", "Manage in Settings")}
          </div>
          {accs.length ? (
            <div className="space-y-2.5">
              {accs.map((acc) => {
                const bal = computeAccountBalance(acc, transactions, refunds, transfers);
                return (
                  <div key={acc.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AccountIcon accountType={acc.type} name={acc.name} icon={acc.icon} color={acc.color} iconBg={acc.iconBg} size={15} withBadge />
                      <div className="min-w-0">
                        <div className="font-medium text-[#111318] truncate">{acc.name}</div>
                        <div className="text-[11px] text-[#626A75] capitalize">{acc.type.replaceAll("_", " ")}</div>
                      </div>
                    </div>
                    <span className="font-semibold text-[#111318] tabular-nums shrink-0">
                      {acc.hideBalance ? "••••••" : fmtMoney(bal, acc.currency, hideAmounts)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState text="No accounts yet." />
          )}
        </section>
      );
    }

    if (card.id === "recent_transfers") {
      const recTr = transfers
        .filter((tr) => !tr.isDeleted && (cProfIds.includes(tr.sourceProfileId) || cProfIds.includes(tr.destinationProfileId)))
        .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
        .slice(0, 4);
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "transactions", "View Transfers")}
          </div>
          {recTr.length ? (
            <div className="divide-y divide-[#E1E5EA] text-xs">
              {recTr.map((tr) => {
                const src = accounts.find((a) => a.id === tr.sourceAccountId)?.name ?? "Source";
                const dst = accounts.find((a) => a.id === tr.destinationAccountId)?.name ?? "Destination";
                return (
                  <div key={tr.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-[#111318] truncate inline-flex items-center gap-1.5">
                        <span className="w-6 h-6 rounded-[7px] icon-3d-light inline-flex items-center justify-center shrink-0">
                          <ArrowLeftRight size={11} strokeWidth={1.7} />
                        </span>
                        <span className="truncate">{src} → {dst}</span>
                      </div>
                      <div className="text-[11px] text-[#626A75] mt-0.5">{fmtDate(tr.occurredAt)}</div>
                    </div>
                    <span className="font-semibold text-[#111318] tabular-nums shrink-0">
                      {fmtMoney(tr.sourceAmount, tr.sourceCurrency, hideAmounts)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState text="No recent transfers." />
          )}
        </section>
      );
    }

    if (card.id === "upcoming_bills") {
      const upcomingBills = bills.filter((b) => cProfIds.includes(b.profileId) && b.status !== "paid" && b.status !== "skipped").slice(0, 4);
      const upcomingSubs = subscriptions.filter((s) => cProfIds.includes(s.profileId) && s.isActive).slice(0, 3);
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "planned", "Open Planned Payments")}
          </div>
          <div className="space-y-2.5 text-xs">
            {upcomingBills.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#111318] font-medium truncate">
                  <span className="w-7 h-7 rounded-[8px] icon-3d-dark inline-flex items-center justify-center shrink-0">
                    <CalendarClock size={12} strokeWidth={1.65} />
                  </span>
                  <span className="truncate">{b.name}</span>
                </span>
                <span className="font-semibold text-[#111318] tabular-nums shrink-0">{fmtMoney(b.amount, b.currency, hideAmounts)}</span>
              </div>
            ))}
            {upcomingSubs.map((s) => (
              <div key={s.id} className="flex justify-between gap-2 text-[#626A75]">
                <span className="truncate">{s.name} (sub)</span>
                <span className="font-medium text-[#111318] tabular-nums shrink-0">{fmtMoney(s.amount, s.currency, hideAmounts)}</span>
              </div>
            ))}
            {!upcomingBills.length && !upcomingSubs.length && <p className="text-[#626A75]">No upcoming bills.</p>}
          </div>
        </section>
      );
    }

    if (card.id === "debt_summary" || card.id === "loan_summary") {
      const dlStats = computeDebtLoanAnalytics(debts, loans, cProfIds);
      const isDebt = card.id === "debt_summary";
      const overdue = isDebt ? dlStats.overdueDebtsCount : dlStats.overdueLoansCount;
      return (
        <section key={card.id} className={`${spanCls} card-neutral p-5`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "loans", "Debts & Loans Ledger")}
          </div>
          <div className="space-y-2 text-xs">
            <div className="text-xl font-bold tracking-tight text-[#111318] tabular-nums">
              {fmtMoney(isDebt ? dlStats.totalBorrowedOutstanding : dlStats.totalLentOutstanding, reportingCurrency, hideAmounts)}
            </div>
            <div className="text-[#626A75]">
              Principal: {fmtMoney(isDebt ? dlStats.totalBorrowedPrincipal : dlStats.totalLentPrincipal, reportingCurrency, hideAmounts)} · {people.length} contact(s)
            </div>
            <StatusPill
              label={overdue > 0 ? `${overdue} overdue` : "On track"}
              tone={overdue > 0 ? "danger" : "neutral"}
            />
          </div>
        </section>
      );
    }

    if (card.id === "investment_portfolio") {
      const invs = investments.filter((i) => cProfIds.includes(i.profileId)).slice(0, 5);
      if (!invs.length) return null;
      const val = invs.reduce((s, i) => s + i.quantity * i.currentPrice, 0);
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "investments", "Open Portfolio")}
          </div>
          <div className="text-xl font-bold tracking-tight text-[#111318] tabular-nums mb-2.5">{fmtMoney(val, reportingCurrency, hideAmounts)}</div>
          <div className="space-y-1.5 text-xs">
            {invs.map((inv) => (
              <div key={inv.id} className="flex justify-between">
                <span className="truncate text-[#626A75]">{inv.symbol} · {inv.name}</span>
                <span className="font-semibold text-[#111318] tabular-nums">{fmtMoney(inv.quantity * inv.currentPrice, inv.currency, hideAmounts)}</span>
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (card.id === "fixed_deposit_summary") {
      const fds = fixedDeposits.filter((f) => cProfIds.includes(f.profileId) && f.status === "active").slice(0, 4);
      if (!fds.length) return null;
      const fdSums = fds.map((f) => ({ fd: f, s: computeFixedDepositSummary(f, fixedDepositRateHistory, fixedDepositContributions) }));
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "investments", "View Fixed Deposits")}
          </div>
          <div className="space-y-2 text-xs">
            {fdSums.map(({ fd, s }) => (
              <div key={fd.id} className="flex justify-between">
                <span className="truncate text-[#626A75]">{fd.depositName} ({s.currentApplicableRate}%)</span>
                <span className="font-semibold tabular-nums text-[#111318]">{fmtMoney(s.totalPrincipalContributed, fd.currency, hideAmounts)}</span>
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (card.id === "savings_goals") {
      const goals = savingsGoals.filter((g) => cProfIds.includes(g.profileId)).slice(0, 4);
      if (!goals.length) return null;
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "savings", "Open Savings Goals")}
          </div>
          <div className="space-y-2.5 text-xs">
            {goals.map((g) => {
              const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
              return (
                <div key={g.id}>
                  <div className="flex justify-between mb-1">
                    <span className="font-medium text-[#111318] truncate">{g.name}</span>
                    <span className="tabular-nums font-semibold text-[#111318]">{pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
                    <div className="h-full rounded-full bg-[#08090B]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (card.id === "budget_progress") {
      const buds = budgets.filter((b) => !b.isArchived && b.isActive && cProfIds.includes(b.profileId)).slice(0, 4);
      if (!buds.length) return null;
      return (
        <section key={card.id} className={`${spanCls} card p-5`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm text-[#111318]">{card.label}</h2>
            {renderCardMenu(card, "budgets", "Manage in Settings")}
          </div>
          <div className="space-y-2.5 text-xs">
            {buds.map((b) => {
              const spent = cardTx
                .filter((t) => t.kind === "expense" && !isNonOperatingTransaction(t) && (!b.categoryId || t.categoryId === b.categoryId))
                .reduce((s, t) => s + t.amount, 0);
              const pct = b.amount > 0 ? Math.min(100, (spent / b.amount) * 100) : 0;
              return (
                <div key={b.id}>
                  <div className="flex justify-between mb-1">
                    <span className="font-medium text-[#111318]">{b.name}</span>
                    <span className="tabular-nums font-semibold text-[#111318]">{pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
                    <div className="h-full rounded-full bg-[#08090B]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    return null;
  };

  const countIncome = useMemo(
    () => periodFilteredTxs.filter((t) => t.kind === "income" && !isNonOperatingTransaction(t)).length,
    [periodFilteredTxs],
  );
  const countExpense = useMemo(
    () => periodFilteredTxs.filter((t) => t.kind === "expense" && !isNonOperatingTransaction(t)).length,
    [periodFilteredTxs],
  );

  return (
    <div className="space-y-5">
      {/* Page Greeting & Compact Utility Toolbar — Reference Image 1 Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#111318] leading-tight">
            {getGreeting()}, {ownerName}!
          </h1>
          <p className="text-xs text-[#626A75] mt-1">
            {selectedProfileLabel} · {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button type="button" className="secondary-btn !h-9 !text-xs justify-center" onClick={onQuickDebt}>
            <HandCoins size={14} strokeWidth={1.7} /> Debt
          </button>
          <button type="button" className="secondary-btn !h-9 !text-xs justify-center" onClick={onAddAccount}>
            <Landmark size={14} strokeWidth={1.7} /> Account
          </button>
          <button type="button" className="secondary-btn !h-9 !text-xs justify-center" onClick={onTogglePrivacy} title="Toggle hide balances">
            {hideAmounts ? <EyeOff size={14} strokeWidth={1.7} /> : <Eye size={14} strokeWidth={1.7} />}
            <span>{hideAmounts ? "Show" : "Hide"}</span>
          </button>
          <button
            type="button"
            className="secondary-btn !h-9 !text-xs justify-center"
            onClick={() => setCustomizerOpen(true)}
          >
            <SlidersHorizontal size={14} strokeWidth={1.7} /> <span className="truncate">Customize</span>
          </button>
        </div>
      </div>

      {activeCards.length > 0 ? (
        <>
          {/* Asymmetric Editorial 12-Column Grid Matching Reference Images 1 & 2 */}
          <div className="grid grid-cols-12 gap-5 items-start">
            {/* LEFT / CENTER COLUMN (8 cols) */}
            <div className="col-span-12 xl:col-span-8 space-y-4">
              {/* Top 4-Card Cool-Grey KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <MetricCard
                  label="Net worth"
                  value={formatCompactCurrency(globalSum.netWorth, reportingCurrency, "en-US", hideAmounts)}
                  exactValue={formatExactCurrency(globalSum.netWorth, reportingCurrency, "en-US", hideAmounts)}
                  note={`${activeProfiles.length} active profile${activeProfiles.length === 1 ? "" : "s"}`}
                  icon={Landmark}
                  surfaceVariant="neutral"
                  delta={{ text: globalSum.netCashFlow >= 0 ? "Positive flow" : "Net deficit", positive: globalSum.netCashFlow >= 0 }}
                />
                <MetricCard
                  label="Bank & assets"
                  value={formatCompactCurrency(globalSum.totalAssets, reportingCurrency, "en-US", hideAmounts)}
                  exactValue={formatExactCurrency(globalSum.totalAssets, reportingCurrency, "en-US", hideAmounts)}
                  note={`${accounts.filter((a) => !a.isArchived).length} active accounts`}
                  icon={Wallet}
                  surfaceVariant="neutral"
                />
                <MetricCard
                  label="Total liabilities"
                  value={formatCompactCurrency(globalSum.totalLiabilities, reportingCurrency, "en-US", hideAmounts)}
                  exactValue={formatExactCurrency(globalSum.totalLiabilities, reportingCurrency, "en-US", hideAmounts)}
                  note="Cards & loans owed"
                  icon={CreditCard}
                  surfaceVariant="neutral"
                />
                <MetricCard
                  label="Net cash flow"
                  value={formatCompactCurrency(globalSum.netCashFlow, reportingCurrency, "en-US", hideAmounts)}
                  exactValue={formatExactCurrency(globalSum.netCashFlow, reportingCurrency, "en-US", hideAmounts)}
                  note={`${globalSum.savingsRate.toFixed(1)}% savings rate`}
                  icon={TrendingUp}
                  surfaceVariant="neutral"
                  delta={{ text: `${globalSum.savingsRate.toFixed(0)}% saved`, positive: globalSum.netCashFlow >= 0 }}
                />
              </div>

              {/* Middle Row: 2 Stacked Neutral Summary Cards + Smooth Monochrome Trend Chart */}
              <div className="grid grid-cols-12 gap-4 items-stretch">
                <div className="col-span-12 md:col-span-4 flex flex-col gap-3.5 justify-between">
                  <div className="card-neutral p-4 flex-1 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#626A75]">Total Income</span>
                      <span className="w-7 h-7 rounded-[9px] icon-3d-light inline-flex items-center justify-center">
                        <TrendingUp size={13} strokeWidth={1.7} />
                      </span>
                    </div>
                    <div className="flex items-end justify-between gap-2">
                      <div
                        className="text-xl font-bold tracking-tight text-[#111318] tabular-nums truncate"
                        title={formatExactCurrency(globalSum.income, reportingCurrency, "en-US", hideAmounts)}
                      >
                        {formatCompactCurrency(globalSum.income, reportingCurrency, "en-US", hideAmounts)}
                      </div>
                      <Sparkline points={incomeSpark} color="#08090B" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#626A75]">
                      <span>{countIncome} inflows</span>
                      <span className="px-2 py-0.5 rounded-full bg-white text-[#15803D] font-semibold border border-[#E1E5EA]">
                        +{globalSum.savingsRate.toFixed(0)}%
                      </span>
                    </div>
                  </div>

                  <div className="card-neutral p-4 flex-1 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#626A75]">Total Expenses</span>
                      <span className="w-7 h-7 rounded-[9px] icon-3d-light inline-flex items-center justify-center">
                        <TrendingDown size={13} strokeWidth={1.7} />
                      </span>
                    </div>
                    <div className="flex items-end justify-between gap-2">
                      <div
                        className="text-xl font-bold tracking-tight text-[#111318] tabular-nums truncate"
                        title={formatExactCurrency(globalSum.netExpenses, reportingCurrency, "en-US", hideAmounts)}
                      >
                        {formatCompactCurrency(globalSum.netExpenses, reportingCurrency, "en-US", hideAmounts)}
                      </div>
                      <Sparkline points={expenseSpark} color="#626A75" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#626A75]">
                      <span>{countExpense} outflows</span>
                      <button
                        type="button"
                        onClick={() => onNavigate("reports")}
                        className="text-[#111318] font-medium hover:underline inline-flex items-center gap-0.5"
                      >
                        Report <ArrowUpRight size={11} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Smooth Dual-Curve Monochrome Revenue / Cash Flow Chart */}
                <section className="col-span-12 md:col-span-8 card p-5 flex flex-col justify-between gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-[#111318]">Cash Flow Overview</h2>
                      <p className="text-[11px] text-[#626A75]">Last 6 months · {reportingCurrency}</p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#626A75]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-[2.5px] rounded-sm bg-[#08090B]" /> Income
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-[2.5px] rounded-sm bg-[#9299A3]" /> Expenses
                      </span>
                    </div>
                  </div>

                  <div className="h-[195px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="bwIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#08090B" stopOpacity={0.12} />
                            <stop offset="100%" stopColor="#08090B" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="bwExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#9299A3" stopOpacity={0.08} />
                            <stop offset="100%" stopColor="#9299A3" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#E1E5EA" vertical={false} strokeDasharray="3 3" />
                        <XAxis
                          dataKey="month"
                          tickLine={false}
                          axisLine={false}
                          tick={{ fontSize: 11, fill: "#626A75" }}
                        />
                        <YAxis
                          tickLine={false}
                          axisLine={false}
                          tick={{ fontSize: 10, fill: "#9299A3" }}
                          tickFormatter={(v) => formatCompactAxis(Number(v))}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#111318",
                            borderColor: "#272B32",
                            borderRadius: 12,
                            color: "#FFFFFF",
                            fontSize: 12,
                            boxShadow: "0 12px 28px rgba(8, 9, 11, 0.25)",
                          }}
                          itemStyle={{ color: "#FFFFFF" }}
                          labelStyle={{ color: "#9299A3", marginBottom: 4 }}
                          formatter={(v: number | string) => fmtMoney(Number(v), reportingCurrency, hideAmounts)}
                        />
                        <Area
                          type="monotone"
                          dataKey="expenses"
                          name="Expenses"
                          stroke="#9299A3"
                          strokeWidth={1.85}
                          fill="url(#bwExpenseGrad)"
                          activeDot={{ r: 4, fill: "#FFFFFF", stroke: "#626A75", strokeWidth: 2 }}
                        />
                        <Area
                          type="monotone"
                          dataKey="income"
                          name="Income"
                          stroke="#08090B"
                          strokeWidth={2.25}
                          fill="url(#bwIncomeGrad)"
                          activeDot={{ r: 5, fill: "#FFFFFF", stroke: "#08090B", strokeWidth: 2.5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              {/* Active Filters Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs text-[#626A75] pr-1">
                  <span>Filters</span>
                  <span className="w-5 h-5 rounded-full bg-[#08090B] text-white font-semibold text-[10px] grid place-items-center">
                    {(selectedProfileId !== "all" ? 1 : 0) + (period !== "all" ? 1 : 0)}
                  </span>
                </div>

                <label htmlFor="overview-profile-filter" className="sr-only">Filter by financial profile</label>
                <select
                  id="overview-profile-filter"
                  aria-label="Filter by financial profile"
                  className="field !w-auto !rounded-full !py-1.5 !px-3.5 !text-xs !bg-white"
                  value={selectedProfileId}
                  onChange={(e) => onSelectProfile(e.target.value)}
                >
                  <option value="all">All Profiles</option>
                  {activeProfiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>

                <label htmlFor="overview-period-filter" className="sr-only">Reporting period</label>
                <select
                  id="overview-period-filter"
                  aria-label="Reporting period"
                  className="field !w-auto !rounded-full !py-1.5 !px-3.5 !text-xs !bg-white"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as TimeRangePreset)}
                >
                  <option value="today">Today</option>
                  <option value="week">This Week</option>
                  <option value="month">This Month</option>
                  <option value="last_month">Last Month</option>
                  <option value="quarter">This Quarter</option>
                  <option value="year">This Year</option>
                  <option value="last_year">Last Year</option>
                  <option value="custom">Custom Date Range</option>
                  <option value="all">All Time</option>
                </select>

                {period === "custom" && (
                  <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                    <input type="date" aria-label="Custom start date" className="field !w-auto !rounded-full !py-1.5 !px-3 !text-xs !bg-white" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
                    <span className="text-xs text-[#626A75]">to</span>
                    <input type="date" aria-label="Custom end date" className="field !w-auto !rounded-full !py-1.5 !px-3 !text-xs !bg-white" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
                  </div>
                )}

                <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px]">
                  <label htmlFor="overview-sheet-search" className="sr-only">Filter dashboard activity</label>
                  <Search size={13} className="absolute left-3.5 top-2.5 text-[#9299A3]" />
                  <input
                    id="overview-sheet-search"
                    aria-label="Filter dashboard activity"
                    className="field !rounded-full !pl-8 !py-1.5 !text-xs !bg-white"
                    placeholder="Filter recent activity or category..."
                    value={sheetSearch}
                    onChange={(e) => setSheetSearch(e.target.value)}
                  />
                </div>
              </div>

              {/* Recent Activity Clean White Surface */}
              <section className="card p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#E1E5EA]">
                  <div className="inline-flex items-center gap-1 rounded-[10px] bg-[#F5F6F8] border border-[#E1E5EA] p-1 max-w-full overflow-x-auto">
                    {(
                      [
                        { id: "all", label: "All Activity", count: periodFilteredTxs.length },
                        { id: "income", label: "Income", count: countIncome },
                        { id: "expense", label: "Expenses", count: countExpense },
                      ] as const
                    ).map((tab) => {
                      const active = sheetTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSheetTab(tab.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[8px] text-xs whitespace-nowrap transition-colors ${
                            active
                              ? "bg-[#08090B] text-white font-medium"
                              : "text-[#626A75] hover:text-[#111318] font-normal"
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className={`text-[10px] tabular-nums ${active ? "text-white/75" : "text-[#9299A3]"}`}>
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate("transactions")}
                    className="text-xs font-semibold text-[#111318] hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    Open full ledger <ArrowUpRight size={13} />
                  </button>
                </div>

                {scopedTxs.length > 0 ? (
                  <div className="space-y-1.5">
                    {(showAllActivity ? scopedTxs : scopedTxs.slice(0, 12)).map((t) => {
                      const selected = activeTx?.id === t.id;
                      const accName = accounts.find((a) => a.id === t.accountId)?.name;
                      const txType = t.transactionType ?? t.kind;
                      const isNonOperating = isNonOperatingTransaction(txType);
                      const subtitleLabel =
                        txType === "adjustment"
                          ? accName
                            ? `Balance Adjustment · ${accName}`
                            : "Balance Adjustment"
                          : t.category && t.category !== "Uncategorised"
                            ? accName
                              ? `${t.category} · ${accName}`
                              : t.category
                            : accName || t.category || "Uncategorised";

                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTxId(t.id)}
                          className={`w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 px-3 sm:px-3.5 py-2.5 rounded-[12px] text-left transition-colors ${
                            selected
                              ? "bg-[#EDF2F6] border border-[#111318]/20"
                              : "bg-white hover:bg-[#F5F6F8] border border-transparent"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CategoryIcon
                              name={resolveTransactionIconName({
                                category: t.category,
                                parentCategory: t.category,
                                subcategory: t.subcategory ?? null,
                                transactionType: txType,
                                kind: t.kind,
                              })}
                              categoryName={t.category}
                              subcategoryName={t.subcategory ?? null}
                              transactionType={txType}
                              kind={t.kind}
                              size={15}
                              withBadge
                            />
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold truncate text-[#111318]">
                                {t.description || t.category}
                              </div>
                              <div className="text-[11px] truncate text-[#626A75]">
                                {fmtDate(t.occurredAt)} · {subtitleLabel}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-12 sm:pl-0 shrink-0">
                            <TransactionTypeBadge type={txType} />
                            <span
                              className={`text-[13px] font-semibold tabular-nums ${
                                isNonOperating
                                  ? "text-[#111318]"
                                  : t.kind === "income"
                                    ? "text-[#15803D]"
                                    : "text-[#111318]"
                              }`}
                            >
                              {t.kind === "income" ? "+" : "−"}
                              {fmtMoney(t.amount, t.currency, hideAmounts)}
                            </span>
                          </div>
                        </button>
                      );
                    })}

                    {scopedTxs.length > 12 && (
                      <div className="pt-2 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setShowAllActivity((v) => !v)}
                          className="secondary-btn !h-8 !px-3.5 !text-xs"
                        >
                          {showAllActivity ? "Show recent 12" : `Show all ${scopedTxs.length} entries`}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-[12px] border border-[#E1E5EA] bg-[#F5F6F8] p-8 text-center text-xs text-[#626A75]">
                    No matching transactions in this filter.
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT FEATURED COLUMN (4 cols) — Account Balances Card + Minimal To-Do List + Dark Category Card */}
            <div className="col-span-12 xl:col-span-4 space-y-4">
              {showAccountBalancesHero && (
                <section className="card-dark p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {accountBalancesCard?.label || "Account Balances"}
                      </div>
                      <div className="text-[11px] text-[#9299A3] mt-0.5">
                        {heroAccountBalances.length} active account{heroAccountBalances.length === 1 ? "" : "s"} · Live balances
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate("accounts")}
                      className="text-[11px] font-medium text-[#9299A3] hover:text-white"
                    >
                      Manage
                    </button>
                  </div>

                  {heroAccountBalances.length > 0 ? (
                    <div className="space-y-2">
                      {heroAccountBalances.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => onNavigate("accounts")}
                          className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[10px] text-xs transition-colors border bg-[#191C22]/70 border-[#272B32] text-[#E5EAF0] hover:border-[#3B424D] text-left"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AccountIcon
                              accountType={acc.type}
                              name={acc.name}
                              icon={acc.icon}
                              color={acc.color}
                              iconBg={acc.iconBg}
                              size={15}
                              withBadge
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-white truncate">{acc.name}</div>
                              <div className="text-[11px] text-[#9299A3] capitalize truncate">
                                {acc.type.replaceAll("_", " ")}
                              </div>
                            </div>
                          </div>
                          <span className="tabular-nums font-semibold text-white shrink-0">
                            {acc.hideBalance ? "••••••" : fmtMoney(acc.balance, acc.currency, hideAmounts)}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#9299A3]">No active accounts yet.</p>
                  )}

                  <button
                    type="button"
                    onClick={onQuickTransfer}
                    className="white-pill-btn w-full"
                  >
                    Transfer Between Accounts
                  </button>
                </section>
              )}

              {/* Minimal Schedule List with 3D Dark Squircles (Reference Image 1 To-Do Aesthetic) */}
              <section className="card p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#111318]">Upcoming Schedule</h2>
                  <button
                    type="button"
                    onClick={() => onNavigate("planned")}
                    className="text-xs font-medium text-[#626A75] hover:text-[#111318]"
                  >
                    Manage
                  </button>
                </div>

                {upcomingSchedule.length > 0 ? (
                  <div className="space-y-2.5">
                    {upcomingSchedule.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-[11px] icon-3d-dark inline-flex items-center justify-center shrink-0">
                            <CalendarClock size={15} strokeWidth={1.65} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#111318] truncate">{item.title}</div>
                            <div className="text-[11px] text-[#626A75] truncate">{item.meta}</div>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#111318] tabular-nums shrink-0">
                          {item.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#626A75]">No upcoming bills or active subscriptions.</p>
                )}
              </section>

              {/* Secondary Dark Highlight Card (Reference Image 1 Bottom-Right / Image 2 Order Card) */}
              <section className="card-dark p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">Top Categories</div>
                    <div className="text-[11px] text-[#9299A3]">
                      {sheetTab === "income" ? "Income sources" : "Spending concentration"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate("reports")}
                    className="w-8 h-8 rounded-[9px] bg-[#191C22] border border-[#272B32] text-white inline-flex items-center justify-center hover:border-[#3B424D]"
                    aria-label="Open full analytics"
                    title="Open full analytics"
                  >
                    <ArrowUpRight size={14} />
                  </button>
                </div>

                {categoryRows.length > 0 ? (
                  <div className="space-y-2 text-xs">
                    {categoryRows.map((cat, idx) => (
                      <div
                        key={cat.name}
                        className={`flex items-center justify-between px-3 py-2 rounded-[9px] ${
                          idx === 0 ? "bg-[#191C22] border border-[#272B32]" : "px-1"
                        }`}
                      >
                        <span className="text-[#E5EAF0] truncate">{cat.name}</span>
                        <span className="font-semibold text-white tabular-nums shrink-0">
                          {fmtMoney(cat.value, reportingCurrency, hideAmounts)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#9299A3]">No category data for the selected filter.</p>
                )}
              </section>
            </div>
          </div>

          {/* Customizable Additional Cards Enabled by User */}
          {extraWidgets.length > 0 && (
            <div className="grid grid-cols-12 gap-4 items-stretch">
              {extraWidgets.map((card) => renderExtraWidget(card))}
            </div>
          )}
        </>
      ) : (
        <div className="card p-10">
          <EmptyState
            text="All dashboard cards are currently hidden. Click Customize Dashboard to enable cards anytime — your financial data is untouched."
            action={
              <button type="button" className="primary-btn" onClick={() => setCustomizerOpen(true)}>
                <SlidersHorizontal size={14} /> Customize Dashboard
              </button>
            }
          />
        </div>
      )}

      {/* Dedicated Customize Dashboard Modal */}
      {customizerOpen && (
        <ModalShell
          title="Customize Dashboard"
          subtitle="Reorder cards with drag-and-drop, toggle visibility, configure per-card filters & sizes, or apply a preset."
          onClose={() => setCustomizerOpen(false)}
          wide
        >
          <DashboardCustomizerPanel
            widgets={widgets}
            profiles={profiles}
            accounts={accounts}
            onCancel={() => setCustomizerOpen(false)}
            onSaveWidgets={(next) => {
              onUpdateWidgets(next);
              setCustomizerOpen(false);
            }}
          />
        </ModalShell>
      )}
    </div>
  );
}
