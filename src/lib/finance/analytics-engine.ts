import {
  computeAccountBalance,
  computeAccountBalanceTrend,
  computeTransferSummary,
  fromCents,
  getTimeRangeBounds,
  toCents,
} from "./ledger";
import { resolveTransactionIconName } from "./theme";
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
} from "./types";

export const DEFAULT_TRANSACTION_FILTERS: TransactionFilterState = {
  kind: "all",
  profileId: "all",
  accountId: "all",
  category: "all",
  subcategory: "all",
  payee: "all",
  tag: "all",
  paymentMethod: "all",
  status: "all",
  range: "all",
  customStart: "",
  customEnd: "",
  currency: "all",
  sortBy: "date-desc",
  viewMode: "active",
};

export interface CategoryHierarchyResolution {
  parentName: string;
  subcategoryName: string | null;
  icon: string;
  color: string;
}

export function buildCategoryLookup(categories: Category[]) {
  const byId = new Map<string, Category>();
  const byProfileAndName = new Map<string, Category>();
  const byName = new Map<string, Category>();
  for (const c of categories) {
    byId.set(c.id, c);
    byProfileAndName.set(`${c.profileId}:${c.name.toLowerCase()}`, c);
    if (!byName.has(c.name.toLowerCase())) {
      byName.set(c.name.toLowerCase(), c);
    }
  }
  return { byId, byProfileAndName, byName };
}

export function resolveTransactionCategoryHierarchy(
  tx: Pick<Transaction, "profileId" | "categoryId" | "subcategoryId" | "category" | "subcategory"> &
    Partial<Pick<Transaction, "kind" | "transactionType">>,
  lookup: ReturnType<typeof buildCategoryLookup>,
): CategoryHierarchyResolution {
  const subNode = tx.subcategoryId ? lookup.byId.get(tx.subcategoryId) : undefined;
  const directNode =
    (tx.categoryId ? lookup.byId.get(tx.categoryId) : undefined) ??
    lookup.byProfileAndName.get(`${tx.profileId}:${(tx.category || "").toLowerCase()}`) ??
    lookup.byName.get((tx.category || "").toLowerCase());

  if (directNode) {
    let root = directNode;
    let guard = 0;
    while (root.parentId && lookup.byId.has(root.parentId) && guard < 5) {
      root = lookup.byId.get(root.parentId)!;
      guard++;
    }
    const resolvedSubNode = subNode ?? (directNode.id !== root.id ? directNode : undefined);
    const subName =
      tx.subcategory?.trim() ||
      subNode?.name ||
      (directNode.id !== root.id ? directNode.name : null);

    return {
      parentName: root.name,
      subcategoryName: subName || null,
      icon: resolveTransactionIconName({
        subcategoryIcon: resolvedSubNode?.icon ?? null,
        categoryIcon: root.icon ?? null,
        subcategory: subName || null,
        parentCategory: root.name,
        category: tx.category,
        transactionType: tx.transactionType ?? null,
        kind: tx.kind ?? null,
      }),
      color: resolvedSubNode?.iconBg || root.iconBg || root.color || "#E5EAF0",
    };
  }

  return {
    parentName: tx.category || "Uncategorised",
    subcategoryName: tx.subcategory?.trim() || null,
    icon: resolveTransactionIconName({
      subcategory: tx.subcategory?.trim() || null,
      parentCategory: tx.category || null,
      category: tx.category || null,
      transactionType: tx.transactionType ?? null,
      kind: tx.kind ?? null,
    }),
    color: "#E5EAF0",
  };
}

export interface RegisterEntryItem {
  id: string;
  entryType: "transaction" | "transfer";
  tx: Transaction | null;
  transfer: Transfer | null;
  profileId: string;
  profileName: string;
  accountId: string;
  accountName: string;
  kind: "income" | "expense" | "transfer";
  txType: string;
  status: string;
  amount: number;
  currency: string;
  category: string;
  parentCategory: string;
  subcategory: string | null;
  payee: string;
  paymentMethod: string;
  tags: string[];
  iconName: string;
  iconBg: string;
  description: string;
  subtitle: string;
  occurredAt: string;
  refundedTotal: number;
}

export interface FilteredRegisterResult {
  items: RegisterEntryItem[];
  totalCount: number;
  summary: {
    income: number;
    expenses: number;
    refundsTotal: number;
    transfersVolume: number;
    netCashFlow: number;
  };
}

export function computeFilteredRegisterItems(input: {
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  filters: TransactionFilterState;
  query: string;
  visibleProfileIds: string[];
  now?: Date;
}): FilteredRegisterResult {
  const {
    profiles,
    accounts,
    categories,
    transactions,
    refunds,
    transfers,
    filters,
    query,
    visibleProfileIds,
    now = new Date(),
  } = input;

  const lookup = buildCategoryLookup(categories);
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const bounds = getTimeRangeBounds(filters.range, filters.customStart, filters.customEnd, now);

  const inDateBounds = (iso: string) => {
    const ts = new Date(iso).getTime();
    if (bounds.start && ts < bounds.start.getTime()) return false;
    if (bounds.end && ts > bounds.end.getTime()) return false;
    return true;
  };

  const refundByTxId = new Map<string, number>();
  for (const r of refunds) {
    refundByTxId.set(
      r.originalTransactionId,
      fromCents(toCents(refundByTxId.get(r.originalTransactionId) ?? 0) + toCents(r.amount)),
    );
  }

  const scopedProfileSet = new Set(
    filters.profileId !== "all" ? [filters.profileId] : visibleProfileIds,
  );

  const txItems: RegisterEntryItem[] = transactions
    .filter((t) => {
      if (!scopedProfileSet.has(t.profileId)) return false;
      if (filters.viewMode === "trash") return Boolean(t.isDeleted);
      if (filters.viewMode === "archived") return !t.isDeleted && Boolean(t.isArchived);
      return !t.isDeleted && !t.isArchived;
    })
    .map((t) => {
      const hierarchy = resolveTransactionCategoryHierarchy(t, lookup);
      const prof = profileMap.get(t.profileId);
      const acc = accountMap.get(t.accountId);
      const refundedTotal = refundByTxId.get(t.id) ?? 0;
      return {
        id: t.id,
        entryType: "transaction" as const,
        tx: t,
        transfer: null,
        profileId: t.profileId,
        profileName: prof?.name ?? "Personal",
        accountId: t.accountId,
        accountName: acc?.name ?? "Account",
        kind: t.kind,
        txType: t.transactionType ?? t.kind,
        status: t.status ?? "cleared",
        amount: t.amount,
        currency: t.currency,
        category: t.category || hierarchy.parentName,
        parentCategory: hierarchy.parentName,
        subcategory: hierarchy.subcategoryName,
        payee: t.payee || "",
        paymentMethod: t.paymentMethod || "",
        tags: t.tags ?? [],
        iconName: hierarchy.icon,
        iconBg: hierarchy.color,
        description: t.description || t.category || "Transaction",
        subtitle: [
          t.payee || t.paymentMethod || "Transaction",
          t.referenceNumber ? `Ref ${t.referenceNumber}` : "",
          t.splits?.length ? `${t.splits.length} splits` : "",
          t.tags?.length ? `#${t.tags.join(" #")}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        occurredAt: t.occurredAt,
        refundedTotal,
      };
    });

  // Also include explicit Refund entries if viewMode is active
  const refundEntries: RegisterEntryItem[] =
    filters.viewMode !== "active"
      ? []
      : refunds
          .filter((r) => scopedProfileSet.has(r.profileId))
          .map((r) => {
            const prof = profileMap.get(r.profileId);
            const acc = accountMap.get(r.accountId);
            return {
              id: `ref-${r.id}`,
              entryType: "transaction" as const,
              tx: null,
              transfer: null,
              profileId: r.profileId,
              profileName: prof?.name ?? "Personal",
              accountId: r.accountId,
              accountName: acc?.name ?? "Account",
              kind: "income" as const,
              txType: "refund",
              status: "cleared",
              amount: r.amount,
              currency: r.currency,
              category: "Refund",
              parentCategory: "Refund",
              subcategory: null,
              payee: r.reason || "Merchant Refund",
              paymentMethod: "refund",
              tags: [],
              iconName: "rotate-ccw",
              iconBg: "#E7F3ED",
              description: r.reason || "Expense Refund",
              subtitle: `Refund to ${acc?.name ?? "Account"}`,
              occurredAt: r.occurredAt,
              refundedTotal: 0,
            };
          });

  const trItems: RegisterEntryItem[] =
    filters.viewMode !== "active"
      ? []
      : transfers
          .filter(
            (tr) =>
              !tr.isDeleted &&
              (scopedProfileSet.has(tr.sourceProfileId) || scopedProfileSet.has(tr.destinationProfileId)),
          )
          .map((tr) => {
            const srcAcc = accountMap.get(tr.sourceAccountId);
            const dstAcc = accountMap.get(tr.destinationAccountId);
            const prof = profileMap.get(tr.sourceProfileId);
            return {
              id: tr.id,
              entryType: "transfer" as const,
              tx: null,
              transfer: tr,
              profileId: tr.sourceProfileId,
              profileName: prof?.name ?? "Personal",
              accountId: tr.sourceAccountId,
              accountName: `${srcAcc?.name ?? "Source"} → ${dstAcc?.name ?? "Destination"}`,
              kind: "transfer" as const,
              txType: "transfer",
              status: "cleared",
              amount: tr.sourceAmount,
              currency: tr.sourceCurrency,
              category: (tr.purpose || "own_account").replaceAll("_", " "),
              parentCategory: "Transfers",
              subcategory: null,
              payee: dstAcc?.name ?? "",
              paymentMethod: "transfer",
              tags: [],
              iconName: "arrow-left-right",
              iconBg: "#EFF5F9",
              description: tr.note || "Own-Account Transfer",
              subtitle: `${srcAcc?.name ?? "Source"} → ${dstAcc?.name ?? "Destination"}`,
              occurredAt: tr.occurredAt,
              refundedTotal: 0,
            };
          });

  const q = query.trim().toLowerCase();
  const catFilterLower = filters.category.toLowerCase();
  const subFilterLower = filters.subcategory.toLowerCase();
  const payeeFilterLower = filters.payee.toLowerCase();
  const tagFilterLower = filters.tag.toLowerCase();
  const methodFilterLower = filters.paymentMethod.toLowerCase();

  // Only include standalone refund entries when explicitly filtering for refunds (avoid duplicating tx + refund in "all")
  const pool =
    filters.kind === "refund"
      ? [...txItems.filter((i) => i.txType === "refund"), ...refundEntries]
      : [...txItems, ...trItems];

  const items = pool.filter((item) => {
    if (filters.kind !== "all" && item.kind !== filters.kind && item.txType !== filters.kind) return false;
    if (filters.accountId !== "all") {
      if (item.transfer) {
        if (
          item.transfer.sourceAccountId !== filters.accountId &&
          item.transfer.destinationAccountId !== filters.accountId
        ) {
          return false;
        }
      } else if (item.accountId !== filters.accountId) {
        return false;
      }
    }
    if (filters.status !== "all" && item.status !== filters.status) return false;
    if (filters.currency && filters.currency !== "all" && item.currency !== filters.currency) return false;
    if (!inDateBounds(item.occurredAt)) return false;

    if (filters.category !== "all") {
      const matchParent = item.parentCategory.toLowerCase() === catFilterLower;
      const matchCat = item.category.toLowerCase() === catFilterLower;
      const matchSub = (item.subcategory ?? "").toLowerCase() === catFilterLower;
      if (!matchParent && !matchCat && !matchSub) return false;
    }

    if (filters.subcategory !== "all") {
      const matchSub = (item.subcategory ?? "").toLowerCase() === subFilterLower;
      const matchLeaf = item.category.toLowerCase() === subFilterLower;
      if (!matchSub && !matchLeaf) return false;
    }

    if (filters.payee !== "all" && item.payee.toLowerCase() !== payeeFilterLower) return false;
    if (filters.tag !== "all" && !item.tags.some((t) => t.toLowerCase() === tagFilterLower)) return false;
    if (filters.paymentMethod !== "all" && item.paymentMethod.toLowerCase() !== methodFilterLower) return false;

    if (!q) return true;
    return `${item.description} ${item.category} ${item.parentCategory} ${item.subcategory ?? ""} ${item.payee} ${item.accountName} ${item.profileName} ${item.subtitle}`
      .toLowerCase()
      .includes(q);
  });

  items.sort((a, b) => {
    if (filters.sortBy === "date-desc") return new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
    if (filters.sortBy === "date-asc") return new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
    if (filters.sortBy === "amount-desc") return b.amount - a.amount;
    return a.amount - b.amount;
  });

  let incomeCents = 0;
  let expenseCents = 0;
  let refundCents = 0;
  let transferCents = 0;

  for (const item of items) {
    if (item.txType === "refund") {
      refundCents += toCents(item.amount);
    } else if (item.kind === "transfer") {
      transferCents += toCents(item.amount);
    } else if (
      item.txType === "adjustment" ||
      item.txType === "investment_buy" ||
      item.txType === "investment_sell" ||
      item.txType === "debt_collection" ||
      item.txType === "debt_payment"
    ) {
      // Balance adjustments and investment trades affect account balances, not operating income/expense
    } else if (item.kind === "income") {
      incomeCents += toCents(item.amount);
    } else {
      expenseCents += toCents(item.amount);
      refundCents += toCents(item.refundedTotal);
    }
  }

  const netExpenseCents = Math.max(0, expenseCents - refundCents);
  return {
    items,
    totalCount: items.length,
    summary: {
      income: fromCents(incomeCents),
      expenses: fromCents(netExpenseCents),
      refundsTotal: fromCents(refundCents),
      transfersVolume: fromCents(transferCents),
      netCashFlow: fromCents(incomeCents - netExpenseCents),
    },
  };
}

export function getPreviousPeriodBounds(
  range: TimeRangePreset,
  start: Date | null,
  end: Date | null,
  now = new Date(),
): { start: Date | null; end: Date | null; label: string } {
  switch (range) {
    case "today": {
      const s = new Date(now);
      s.setDate(s.getDate() - 1);
      s.setHours(0, 0, 0, 0);
      const e = new Date(s);
      e.setHours(23, 59, 59, 999);
      return { start: s, end: e, label: "Yesterday" };
    }
    case "week": {
      const curStart = start ?? getTimeRangeBounds("week", undefined, undefined, now).start!;
      const prevStart = new Date(curStart.getTime() - 7 * 86_400_000);
      const prevEnd = new Date(curStart.getTime() - 1);
      return { start: prevStart, end: prevEnd, label: "Previous Week" };
    }
    case "month": {
      const curStart = start ?? new Date(now.getFullYear(), now.getMonth(), 1);
      const prevStart = new Date(curStart.getFullYear(), curStart.getMonth() - 1, 1, 0, 0, 0, 0);
      const prevEnd = new Date(curStart.getFullYear(), curStart.getMonth(), 0, 23, 59, 59, 999);
      return {
        start: prevStart,
        end: prevEnd,
        label: prevStart.toLocaleString("en-US", { month: "short", year: "numeric" }),
      };
    }
    case "last_month": {
      const curStart = start ?? new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prevStart = new Date(curStart.getFullYear(), curStart.getMonth() - 1, 1, 0, 0, 0, 0);
      const prevEnd = new Date(curStart.getFullYear(), curStart.getMonth(), 0, 23, 59, 59, 999);
      return {
        start: prevStart,
        end: prevEnd,
        label: prevStart.toLocaleString("en-US", { month: "short", year: "numeric" }),
      };
    }
    case "quarter": {
      const curStart = start ?? getTimeRangeBounds("quarter", undefined, undefined, now).start!;
      const prevStart = new Date(curStart.getFullYear(), curStart.getMonth() - 3, 1, 0, 0, 0, 0);
      const prevEnd = new Date(curStart.getFullYear(), curStart.getMonth(), 0, 23, 59, 59, 999);
      return { start: prevStart, end: prevEnd, label: "Previous Quarter" };
    }
    case "year": {
      const y = (start ?? now).getFullYear() - 1;
      return {
        start: new Date(y, 0, 1, 0, 0, 0, 0),
        end: new Date(y, 11, 31, 23, 59, 59, 999),
        label: String(y),
      };
    }
    case "last_year": {
      const y = (start ?? now).getFullYear() - 1;
      return {
        start: new Date(y, 0, 1, 0, 0, 0, 0),
        end: new Date(y, 11, 31, 23, 59, 59, 999),
        label: String(y),
      };
    }
    case "custom": {
      if (start && end) {
        const span = Math.max(86_400_000, end.getTime() - start.getTime());
        return {
          start: new Date(start.getTime() - span - 1),
          end: new Date(start.getTime() - 1),
          label: "Prior Period",
        };
      }
      return { start: null, end: null, label: "Prior Period" };
    }
    case "all":
      return { start: null, end: null, label: "All Time" };
  }
}

export interface SubcategoryBreakdownNode {
  name: string;
  total: number;
  pctOfParent: number;
  pctOfTotal: number;
  txCount: number;
  prevTotal: number;
  delta: number;
  deltaPct: number | null;
}

export interface CategoryBreakdownNode {
  name: string;
  icon: string;
  color: string;
  total: number;
  pctOfTotal: number;
  txCount: number;
  prevTotal: number;
  delta: number;
  deltaPct: number | null;
  subcategories: SubcategoryBreakdownNode[];
}

export interface TimeSeriesBucket {
  label: string;
  income: number;
  expenses: number;
  cashFlow: number;
  balance: number;
}

export interface AdvancedAnalyticsResult {
  reportingCurrency: string;
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  overview: {
    totalIncome: number;
    totalExpenses: number;
    grossExpenses: number;
    refundsTotal: number;
    netCashFlow: number;
    savingsRate: number;
    avgDailySpending: number;
    avgMonthlyIncome: number;
    avgMonthlyExpenses: number;
    highestSpendingCategory: { name: string; amount: number } | null;
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
  };
  comparison: {
    prevIncome: number;
    prevExpenses: number;
    prevCashFlow: number;
    incomeDelta: number;
    incomeDeltaPct: number | null;
    expenseDelta: number;
    expenseDeltaPct: number | null;
    cashFlowDelta: number;
    cashFlowDeltaPct: number | null;
  };
  indicators: {
    savingsRatePct: number;
    incomeGrowthRatePct: number | null;
    expenseGrowthRatePct: number | null;
    averageTransactionAmount: number;
    monthlyBurnRate: number;
    emergencyFundCoverageMonths: number | null;
    budgetUtilizationPct: number | null;
    largestExpense: { amount: number; description: string; category: string; date: string } | null;
    mostFrequentCategory: { name: string; count: number } | null;
    topMerchant: { name: string; amount: number; count: number } | null;
  };
  expenseCategories: CategoryBreakdownNode[];
  incomeCategories: CategoryBreakdownNode[];
  incomeByProfile: Array<{ profileId: string; name: string; type: string; income: number; expenses: number; netCashFlow: number }>;
  incomeByAccount: Array<{ accountId: string; name: string; profileName: string; income: number; txCount: number; pct: number }>;
  topMerchants: Array<{ payee: string; total: number; txCount: number; topCategory: string }>;
  accountStats: Array<{
    accountId: string;
    name: string;
    type: string;
    profileId: string;
    profileName: string;
    currency: string;
    balance: number;
    netWorthSharePct: number;
    periodIncome: number;
    periodExpenses: number;
  }>;
  personalVsBusiness: Array<{ group: "Personal" | "Business"; income: number; expenses: number; netCashFlow: number }>;
  transferSummary: ReturnType<typeof computeTransferSummary>;
  balanceTrend: ReturnType<typeof computeAccountBalanceTrend>;
}

function calcDeltaPct(cur: number, prev: number): number | null {
  if (prev === 0) return cur === 0 ? 0 : null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

export function buildTimeSeries(input: {
  accounts: Account[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  visibleProfileIds: string[];
  accountId: string;
  reportingCurrency: string;
  granularity: "daily" | "weekly" | "monthly" | "quarterly" | "yearly";
  now?: Date;
}): TimeSeriesBucket[] {
  const {
    accounts,
    transactions,
    refunds,
    transfers,
    visibleProfileIds,
    accountId,
    reportingCurrency,
    granularity,
    now = new Date(),
  } = input;

  const profileSet = new Set(visibleProfileIds);
  const scopedAccs = accounts.filter(
    (a) =>
      !a.isArchived &&
      !a.excludeFromAnalytics &&
      !a.excludeFromStats &&
      profileSet.has(a.profileId) &&
      a.currency === reportingCurrency &&
      (accountId === "all" || a.id === accountId),
  );
  const scopedAccIds = new Set(scopedAccs.map((a) => a.id));
  const openingCents = scopedAccs.reduce((s, a) => s + toCents(a.openingBalance), 0);

  const buckets: Array<{ label: string; start: Date; end: Date }> = [];
  if (granularity === "daily") {
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      buckets.push({ label: s.toLocaleDateString("en-US", { month: "short", day: "numeric" }), start: s, end: e });
    }
  } else if (granularity === "weekly") {
    for (let i = 7; i >= 0; i--) {
      const endD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 7, 23, 59, 59, 999);
      const startD = new Date(endD.getFullYear(), endD.getMonth(), endD.getDate() - 6, 0, 0, 0, 0);
      buckets.push({
        label: startD.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        start: startD,
        end: endD,
      });
    }
  } else if (granularity === "quarterly") {
    const curQ = Math.floor(now.getMonth() / 3);
    for (let i = 3; i >= 0; i--) {
      const targetQIndex = curQ - i;
      const qYear = now.getFullYear() + Math.floor(targetQIndex / 4);
      const qMod = ((targetQIndex % 4) + 4) % 4;
      const s = new Date(qYear, qMod * 3, 1, 0, 0, 0, 0);
      const e = new Date(qYear, qMod * 3 + 3, 0, 23, 59, 59, 999);
      buckets.push({ label: `Q${qMod + 1} ${qYear}`, start: s, end: e });
    }
  } else if (granularity === "yearly") {
    for (let i = 2; i >= 0; i--) {
      const y = now.getFullYear() - i;
      buckets.push({
        label: String(y),
        start: new Date(y, 0, 1, 0, 0, 0, 0),
        end: new Date(y, 11, 31, 23, 59, 59, 999),
      });
    }
  } else {
    for (let i = 5; i >= 0; i--) {
      const s = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
      const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      buckets.push({ label: s.toLocaleString("en-US", { month: "short", year: "2-digit" }), start: s, end: e });
    }
  }

  return buckets.map((b) => {
    let incCents = 0;
    let expCents = 0;
    let refCents = 0;
    let balCents = openingCents;

    for (const tx of transactions) {
      if (tx.isDeleted || tx.isArchived) continue;
      if (!scopedAccIds.has(tx.accountId)) continue;
      const dt = new Date(tx.occurredAt);
      if (dt <= b.end) {
        balCents += tx.kind === "income" ? toCents(tx.amount) : -toCents(tx.amount);
      }
      if (
        dt >= b.start &&
        dt <= b.end &&
        tx.transactionType !== "transfer" &&
        tx.transactionType !== "investment_buy" &&
        tx.transactionType !== "investment_sell" &&
        tx.transactionType !== "adjustment" &&
        tx.transactionType !== "debt_collection" &&
        tx.transactionType !== "debt_payment"
      ) {
        if (tx.kind === "income") incCents += toCents(tx.amount);
        else expCents += toCents(tx.amount);
      }
    }

    for (const r of refunds) {
      if (!scopedAccIds.has(r.accountId)) continue;
      const dt = new Date(r.occurredAt);
      if (dt <= b.end) balCents += toCents(r.amount);
      if (dt >= b.start && dt <= b.end) refCents += toCents(r.amount);
    }

    for (const tr of transfers) {
      if (tr.isDeleted) continue;
      const dt = new Date(tr.occurredAt);
      if (dt <= b.end) {
        if (scopedAccIds.has(tr.sourceAccountId)) balCents -= toCents(tr.sourceAmount) + toCents(tr.fee);
        if (scopedAccIds.has(tr.destinationAccountId)) balCents += toCents(tr.destinationAmount);
      }
    }

    const netExp = Math.max(0, expCents - refCents);
    return {
      label: b.label,
      income: fromCents(incCents),
      expenses: fromCents(netExp),
      cashFlow: fromCents(incCents - netExp),
      balance: fromCents(balCents),
    };
  });
}

export function computeAdvancedAnalytics(input: {
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  budgets?: Budget[];
  debts?: Debt[];
  loans?: Loan[];
  investments?: Investment[];
  selectedProfileId: string;
  selectedAccountId?: string;
  reportingCurrency: string;
  range: TimeRangePreset;
  customStart?: string;
  customEnd?: string;
  now?: Date;
}): AdvancedAnalyticsResult {
  const {
    profiles,
    accounts,
    categories,
    transactions,
    refunds,
    transfers,
    budgets = [],
    debts = [],
    loans = [],
    investments = [],
    selectedProfileId,
    selectedAccountId = "all",
    reportingCurrency,
    range,
    customStart,
    customEnd,
    now = new Date(),
  } = input;

  const activeProfiles = profiles.filter((p) => !p.isArchived);
  const visibleProfileIds = selectedProfileId === "all" ? activeProfiles.map((p) => p.id) : [selectedProfileId];
  const visibleProfileSet = new Set(visibleProfileIds);
  const profileMap = new Map(activeProfiles.map((p) => [p.id, p]));
  const lookup = buildCategoryLookup(categories);

  const curBounds = getTimeRangeBounds(range, customStart, customEnd, now);
  const prevBounds = getPreviousPeriodBounds(range, curBounds.start, curBounds.end, now);

  const inBounds = (iso: string, b: { start: Date | null; end: Date | null }) => {
    const ts = new Date(iso).getTime();
    if (b.start && ts < b.start.getTime()) return false;
    if (b.end && ts > b.end.getTime()) return false;
    return true;
  };

  const validAccountIds = new Set(
    accounts
      .filter(
        (a) =>
          !a.isArchived &&
          !a.excludeFromAnalytics &&
          !a.excludeFromStats &&
          visibleProfileSet.has(a.profileId) &&
          (selectedAccountId === "all" || a.id === selectedAccountId),
      )
      .map((a) => a.id),
  );

  // Refund totals mapped per transaction for accurate category/merchant net expense accounting
  const refundByTxId = new Map<string, number>();
  let curRefundsCents = 0;
  for (const r of refunds) {
    if (!visibleProfileSet.has(r.profileId) || r.currency !== reportingCurrency) continue;
    if (selectedAccountId !== "all" && r.accountId !== selectedAccountId) continue;
    refundByTxId.set(
      r.originalTransactionId,
      (refundByTxId.get(r.originalTransactionId) ?? 0) + toCents(r.amount),
    );
    if (inBounds(r.occurredAt, curBounds)) {
      curRefundsCents += toCents(r.amount);
    }
  }

  let curIncomeCents = 0;
  let curGrossExpCents = 0;
  let prevIncomeCents = 0;
  let prevExpCents = 0;
  let allCurTxCount = 0;
  let allCurTxAbsCents = 0;

  let largestExpense: AdvancedAnalyticsResult["indicators"]["largestExpense"] = null;

  type CatAccum = {
    icon: string;
    color: string;
    curCents: number;
    prevCents: number;
    txCount: number;
    subs: Map<string, { curCents: number; prevCents: number; txCount: number }>;
  };

  const expCatMap = new Map<string, CatAccum>();
  const incCatMap = new Map<string, CatAccum>();
  const merchantMap = new Map<string, { cents: number; count: number; cats: Map<string, number> }>();
  const incAccountMap = new Map<string, { cents: number; count: number }>();
  const freqCatMap = new Map<string, number>();

  const profileRollup = new Map<string, { incCents: number; expCents: number }>();
  for (const p of activeProfiles) {
    if (visibleProfileSet.has(p.id)) profileRollup.set(p.id, { incCents: 0, expCents: 0 });
  }

  const accPeriodRollup = new Map<string, { incCents: number; expCents: number }>();

  for (const tx of transactions) {
    if (tx.isDeleted || tx.isArchived) continue;
    if (!visibleProfileSet.has(tx.profileId) || tx.currency !== reportingCurrency) continue;
    if (!validAccountIds.has(tx.accountId)) continue;
    if (
      tx.transactionType === "transfer" ||
      tx.transactionType === "investment_buy" ||
      tx.transactionType === "investment_sell" ||
      tx.transactionType === "adjustment" ||
      tx.transactionType === "debt_collection" ||
      tx.transactionType === "debt_payment"
    ) {
      continue;
    }

    const txCents = toCents(tx.amount);
    const hierarchy = resolveTransactionCategoryHierarchy(tx, lookup);
    const inCur = inBounds(tx.occurredAt, curBounds);
    const inPrev =
      range !== "all" && (prevBounds.start !== null || prevBounds.end !== null) && inBounds(tx.occurredAt, prevBounds);

    if (inCur) {
      allCurTxCount++;
      allCurTxAbsCents += txCents;

      const pRoll = profileRollup.get(tx.profileId) ?? { incCents: 0, expCents: 0 };
      const aRoll = accPeriodRollup.get(tx.accountId) ?? { incCents: 0, expCents: 0 };

      if (tx.kind === "income") {
        curIncomeCents += txCents;
        pRoll.incCents += txCents;
        aRoll.incCents += txCents;

        const ia = incAccountMap.get(tx.accountId) ?? { cents: 0, count: 0 };
        ia.cents += txCents;
        ia.count += 1;
        incAccountMap.set(tx.accountId, ia);
      } else {
        curGrossExpCents += txCents;
        pRoll.expCents += txCents;
        aRoll.expCents += txCents;

        if (!largestExpense || tx.amount > largestExpense.amount) {
          largestExpense = {
            amount: tx.amount,
            description: tx.description || tx.category,
            category: hierarchy.parentName,
            date: tx.occurredAt,
          };
        }

        freqCatMap.set(hierarchy.parentName, (freqCatMap.get(hierarchy.parentName) ?? 0) + 1);

        const payeeKey = (tx.payee || tx.description || "Direct").trim();
        const mCur = merchantMap.get(payeeKey) ?? { cents: 0, count: 0, cats: new Map() };
        mCur.cents += txCents;
        mCur.count += 1;
        mCur.cats.set(hierarchy.parentName, (mCur.cats.get(hierarchy.parentName) ?? 0) + txCents);
        merchantMap.set(payeeKey, mCur);
      }
      profileRollup.set(tx.profileId, pRoll);
      accPeriodRollup.set(tx.accountId, aRoll);

      const targetMap = tx.kind === "income" ? incCatMap : expCatMap;
      const entry = targetMap.get(hierarchy.parentName) ?? {
        icon: hierarchy.icon,
        color: hierarchy.color,
        curCents: 0,
        prevCents: 0,
        txCount: 0,
        subs: new Map(),
      };
      entry.curCents += txCents;
      entry.txCount += 1;
      const subKey = hierarchy.subcategoryName || "General";
      const subEntry = entry.subs.get(subKey) ?? { curCents: 0, prevCents: 0, txCount: 0 };
      subEntry.curCents += txCents;
      subEntry.txCount += 1;
      entry.subs.set(subKey, subEntry);
      targetMap.set(hierarchy.parentName, entry);
    }

    if (inPrev) {
      if (tx.kind === "income") prevIncomeCents += txCents;
      else prevExpCents += txCents;

      const targetMap = tx.kind === "income" ? incCatMap : expCatMap;
      const entry = targetMap.get(hierarchy.parentName) ?? {
        icon: hierarchy.icon,
        color: hierarchy.color,
        curCents: 0,
        prevCents: 0,
        txCount: 0,
        subs: new Map(),
      };
      entry.prevCents += txCents;
      const subKey = hierarchy.subcategoryName || "General";
      const subEntry = entry.subs.get(subKey) ?? { curCents: 0, prevCents: 0, txCount: 0 };
      subEntry.prevCents += txCents;
      entry.subs.set(subKey, subEntry);
      targetMap.set(hierarchy.parentName, entry);
    }
  }

  const curNetExpCents = Math.max(0, curGrossExpCents - curRefundsCents);
  const curCashFlowCents = curIncomeCents - curNetExpCents;
  const totalIncome = fromCents(curIncomeCents);
  const totalExpenses = fromCents(curNetExpCents);
  const netCashFlow = fromCents(curCashFlowCents);

  const prevIncome = fromCents(prevIncomeCents);
  const prevExpenses = fromCents(prevExpCents);
  const prevCashFlow = fromCents(prevIncomeCents - prevExpCents);

  // Days & months span in selected bounds
  const effectiveStart = curBounds.start ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const effectiveEnd = curBounds.end ?? now;
  const daySpan = Math.max(1, Math.ceil((effectiveEnd.getTime() - effectiveStart.getTime()) / 86_400_000));
  const monthSpan = Math.max(1, daySpan / 30);

  const buildCatNodes = (map: Map<string, CatAccum>, denomCents: number): CategoryBreakdownNode[] => {
    const safeDenom = Math.max(1, denomCents);
    return Array.from(map.entries())
      .filter(([, v]) => v.curCents > 0)
      .map(([name, data]) => {
        const total = fromCents(data.curCents);
        const prevTotal = fromCents(data.prevCents);
        const delta = fromCents(data.curCents - data.prevCents);
        const subcategories: SubcategoryBreakdownNode[] = Array.from(data.subs.entries())
          .filter(([, sv]) => sv.curCents > 0)
          .map(([subName, sv]) => {
            const subTotal = fromCents(sv.curCents);
            const subPrev = fromCents(sv.prevCents);
            const subDelta = fromCents(sv.curCents - sv.prevCents);
            return {
              name: subName,
              total: subTotal,
              pctOfParent: data.curCents > 0 ? (sv.curCents / data.curCents) * 100 : 0,
              pctOfTotal: (sv.curCents / safeDenom) * 100,
              txCount: sv.txCount,
              prevTotal: subPrev,
              delta: subDelta,
              deltaPct: calcDeltaPct(subTotal, subPrev),
            };
          })
          .sort((a, b) => b.total - a.total);

        return {
          name,
          icon: data.icon,
          color: data.color,
          total,
          pctOfTotal: (data.curCents / safeDenom) * 100,
          txCount: data.txCount,
          prevTotal,
          delta,
          deltaPct: calcDeltaPct(total, prevTotal),
          subcategories,
        };
      })
      .sort((a, b) => b.total - a.total);
  };

  const expenseCategories = buildCatNodes(expCatMap, curGrossExpCents);
  const incomeCategories = buildCatNodes(incCatMap, curIncomeCents);

  // Account & Net Worth metrics
  let assetsCents = 0;
  let liabilitiesCents = 0;
  let liquidCashCents = 0;
  const rawAccountBalances: Array<{ acc: Account; bal: number }> = [];

  for (const acc of accounts) {
    if (acc.isArchived || !visibleProfileSet.has(acc.profileId)) continue;
    if (selectedAccountId !== "all" && acc.id !== selectedAccountId) continue;
    if (acc.currency !== reportingCurrency) continue;
    const bal = computeAccountBalance(acc, transactions, refunds, transfers);
    rawAccountBalances.push({ acc, bal });
    const balCents = toCents(bal);
    if (acc.includeInNetWorth !== false) {
      if (balCents >= 0 && !["credit_card", "loan_account", "mortgage", "overdraft"].includes(acc.type)) {
        assetsCents += balCents;
      } else if (balCents < 0) {
        liabilitiesCents += Math.abs(balCents);
      } else {
        assetsCents += balCents;
      }
    }
    if (balCents > 0 && ["cash", "bank", "savings", "wallet"].includes(acc.type)) {
      liquidCashCents += balCents;
    }
  }

  for (const inv of investments) {
    if (!visibleProfileSet.has(inv.profileId) || inv.currency !== reportingCurrency) continue;
    assetsCents += toCents(inv.quantity * inv.currentPrice);
  }
  for (const loan of loans) {
    if (!visibleProfileSet.has(loan.profileId) || loan.currency !== reportingCurrency) continue;
    if (loan.status !== "forgiven" && loan.status !== "closed") assetsCents += toCents(loan.outstanding);
  }
  for (const debt of debts) {
    if (!visibleProfileSet.has(debt.profileId) || debt.currency !== reportingCurrency) continue;
    if (debt.status !== "forgiven" && debt.status !== "closed") liabilitiesCents += toCents(debt.outstanding);
  }

  const netWorthCents = assetsCents - liabilitiesCents;
  const safeNwDenom = Math.max(1, Math.abs(netWorthCents));

  const accountStats = rawAccountBalances
    .map(({ acc, bal }) => {
      const roll = accPeriodRollup.get(acc.id) ?? { incCents: 0, expCents: 0 };
      return {
        accountId: acc.id,
        name: acc.name,
        type: acc.type,
        profileId: acc.profileId,
        profileName: profileMap.get(acc.profileId)?.name ?? "Personal",
        currency: acc.currency,
        balance: bal,
        netWorthSharePct: (toCents(bal) / safeNwDenom) * 100,
        periodIncome: fromCents(roll.incCents),
        periodExpenses: fromCents(roll.expCents),
      };
    })
    .sort((a, b) => b.balance - a.balance);

  const incomeByAccount = Array.from(incAccountMap.entries())
    .map(([accId, d]) => {
      const acc = accounts.find((a) => a.id === accId);
      return {
        accountId: accId,
        name: acc?.name ?? "Account",
        profileName: acc ? profileMap.get(acc.profileId)?.name ?? "Personal" : "Personal",
        income: fromCents(d.cents),
        txCount: d.count,
        pct: curIncomeCents > 0 ? (d.cents / curIncomeCents) * 100 : 0,
      };
    })
    .sort((a, b) => b.income - a.income);

  const incomeByProfile = activeProfiles
    .filter((p) => visibleProfileSet.has(p.id))
    .map((p) => {
      const roll = profileRollup.get(p.id) ?? { incCents: 0, expCents: 0 };
      return {
        profileId: p.id,
        name: p.name,
        type: p.type,
        income: fromCents(roll.incCents),
        expenses: fromCents(roll.expCents),
        netCashFlow: fromCents(roll.incCents - roll.expCents),
      };
    });

  const personalTotals = { inc: 0, exp: 0 };
  const bizTotals = { inc: 0, exp: 0 };
  for (const row of incomeByProfile) {
    if (row.type === "business") {
      bizTotals.inc += toCents(row.income);
      bizTotals.exp += toCents(row.expenses);
    } else {
      personalTotals.inc += toCents(row.income);
      personalTotals.exp += toCents(row.expenses);
    }
  }

  const personalVsBusiness: AdvancedAnalyticsResult["personalVsBusiness"] = [
    {
      group: "Personal",
      income: fromCents(personalTotals.inc),
      expenses: fromCents(personalTotals.exp),
      netCashFlow: fromCents(personalTotals.inc - personalTotals.exp),
    },
    {
      group: "Business",
      income: fromCents(bizTotals.inc),
      expenses: fromCents(bizTotals.exp),
      netCashFlow: fromCents(bizTotals.inc - bizTotals.exp),
    },
  ];

  const topMerchants = Array.from(merchantMap.entries())
    .map(([payee, d]) => {
      const topCat = Array.from(d.cats.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Other";
      return { payee, total: fromCents(d.cents), txCount: d.count, topCategory: topCat };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  const mostFrequentCatEntry = Array.from(freqCatMap.entries()).sort((a, b) => b[1] - a[1])[0];
  const monthlyBurnRate = totalExpenses / monthSpan;
  const liquidCash = fromCents(liquidCashCents);
  const emergencyFundCoverageMonths = monthlyBurnRate > 0 ? liquidCash / monthlyBurnRate : null;

  const activeBudgets = budgets.filter(
    (b) => b.isActive && visibleProfileSet.has(b.profileId) && b.currency === reportingCurrency,
  );
  const budgetCapCents = activeBudgets.reduce((s, b) => s + toCents(b.amount), 0);
  const budgetUtilizationPct =
    budgetCapCents > 0 ? (curNetExpCents / budgetCapCents) * 100 : null;

  const savingsRate = totalIncome > 0 ? Math.max(0, (netCashFlow / totalIncome) * 100) : 0;
  const incomeDeltaPct = calcDeltaPct(totalIncome, prevIncome);
  const expenseDeltaPct = calcDeltaPct(totalExpenses, prevExpenses);

  return {
    reportingCurrency,
    currentPeriodLabel: range === "all" ? "All Time" : range.replaceAll("_", " "),
    previousPeriodLabel: prevBounds.label,
    overview: {
      totalIncome,
      totalExpenses,
      grossExpenses: fromCents(curGrossExpCents),
      refundsTotal: fromCents(curRefundsCents),
      netCashFlow,
      savingsRate,
      avgDailySpending: totalExpenses / daySpan,
      avgMonthlyIncome: totalIncome / monthSpan,
      avgMonthlyExpenses: totalExpenses / monthSpan,
      highestSpendingCategory: expenseCategories[0]
        ? { name: expenseCategories[0].name, amount: expenseCategories[0].total }
        : null,
      totalAssets: fromCents(assetsCents),
      totalLiabilities: fromCents(liabilitiesCents),
      netWorth: fromCents(netWorthCents),
    },
    comparison: {
      prevIncome,
      prevExpenses,
      prevCashFlow,
      incomeDelta: fromCents(curIncomeCents - prevIncomeCents),
      incomeDeltaPct,
      expenseDelta: fromCents(curNetExpCents - prevExpCents),
      expenseDeltaPct,
      cashFlowDelta: fromCents(curCashFlowCents - (prevIncomeCents - prevExpCents)),
      cashFlowDeltaPct: calcDeltaPct(netCashFlow, prevCashFlow),
    },
    indicators: {
      savingsRatePct: savingsRate,
      incomeGrowthRatePct: incomeDeltaPct,
      expenseGrowthRatePct: expenseDeltaPct,
      averageTransactionAmount: allCurTxCount > 0 ? fromCents(Math.round(allCurTxAbsCents / allCurTxCount)) : 0,
      monthlyBurnRate,
      emergencyFundCoverageMonths,
      budgetUtilizationPct,
      largestExpense,
      mostFrequentCategory: mostFrequentCatEntry
        ? { name: mostFrequentCatEntry[0], count: mostFrequentCatEntry[1] }
        : null,
      topMerchant: topMerchants[0]
        ? { name: topMerchants[0].payee, amount: topMerchants[0].total, count: topMerchants[0].txCount }
        : null,
    },
    expenseCategories,
    incomeCategories,
    incomeByProfile,
    incomeByAccount,
    topMerchants,
    accountStats,
    personalVsBusiness,
    transferSummary: computeTransferSummary(transfers, visibleProfileIds, curBounds.start),
    balanceTrend: computeAccountBalanceTrend(accounts, transactions, refunds, transfers, visibleProfileIds, reportingCurrency, 6, now),
  };
}
