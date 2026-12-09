"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Archive,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  ListFilter,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  ActionMenu,
  CategoryIcon,
  EmptyState,
  fmtDate,
  fmtMoney,
  MetricCard,
  ModalShell,
  PageHeading,
  StatusPill,
  Tabs,
  TransactionTypeBadge,
  TransactionTypeIcon,
} from "@/components/ui/primitives";
import {
  computeFilteredRegisterItems,
  DEFAULT_TRANSACTION_FILTERS,
  type RegisterEntryItem,
} from "@/lib/finance/analytics-engine";
import {
  formatCompactCurrency,
  formatExactCurrency,
  toLocalDateKey,
} from "@/lib/finance/formatters";
import { isNonOperatingTransaction } from "@/lib/finance/ledger";
import { resolveTransactionIconName } from "@/lib/finance/theme";
import type {
  Account,
  Category,
  FinanceProfile,
  Refund,
  TimeRangePreset,
  Transaction,
  TransactionFilterState,
  TransactionTemplate,
  Transfer,
} from "@/lib/finance/types";

interface TransactionsViewProps {
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  templates: TransactionTemplate[];
  visibleProfileIds: string[];
  reportingCurrency: string;
  hideAmounts: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  filters: TransactionFilterState;
  onFiltersChange: (next: TransactionFilterState) => void;
  analyticsBreadcrumb?: string | null;
  onReturnToAnalytics?: () => void;
  onAddTransaction: () => void;
  onApplyTemplate: (tpl: TransactionTemplate) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDuplicateTransaction: (tx: Transaction) => void;
  onArchiveTransaction: (txId: string) => void;
  onDeleteTransaction: (txId: string) => void;
  onRestoreTransaction: (txId: string) => void;
  onRefundTransaction: (tx: Transaction) => void;
  onBulkReconcile: (txIds: string[]) => void;
  onBulkUpdateCategory: (txIds: string[], categoryId: string) => void;
  onBulkDelete: (txIds: string[]) => void;
  onOpenImport: () => void;
  onOpenAiCommand?: () => void;
}

export function TransactionsView(props: TransactionsViewProps) {
  const {
    profiles,
    accounts,
    categories,
    transactions,
    refunds,
    transfers,
    templates,
    visibleProfileIds,
    reportingCurrency,
    hideAmounts,
    query,
    onQueryChange,
    filters,
    onFiltersChange,
    analyticsBreadcrumb,
    onReturnToAnalytics,
    onAddTransaction,
    onApplyTemplate,
    onEditTransaction,
    onDuplicateTransaction,
    onArchiveTransaction,
    onDeleteTransaction,
    onRestoreTransaction,
    onRefundTransaction,
    onBulkReconcile: _onBulkReconcile,
    onBulkUpdateCategory,
    onBulkDelete: _onBulkDelete,
    onOpenImport,
    onOpenAiCommand,
  } = props;

  const [localSearch, setLocalSearch] = useState(query);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  const [inlineEditCatTxId, setInlineEditCatTxId] = useState<string | null>(null);
  const [detailItem, setDetailItem] = useState<RegisterEntryItem | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    setLocalSearch(query);
  }, [query]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (localSearch !== query) onQueryChange(localSearch);
    }, 200);
    return () => clearTimeout(t);
  }, [localSearch, query, onQueryChange]);

  useEffect(() => {
    setPage(1);
  }, [filters, query, pageSize]);

  const activeProfiles = useMemo(() => profiles.filter((p) => !p.isArchived), [profiles]);
  const visibleTemplates = useMemo(
    () =>
      templates.filter(
        (t) =>
          !t.isArchived &&
          (filters.profileId !== "all" ? t.profileId === filters.profileId : visibleProfileIds.includes(t.profileId)),
      ),
    [templates, filters.profileId, visibleProfileIds],
  );

  // Distinct dropdown option lists calculated from actual ledger data
  const filterOptions = useMemo(() => {
    const parentCats = new Set<string>();
    const subCats = new Set<string>();
    const payees = new Set<string>();
    const tags = new Set<string>();
    const methods = new Set<string>();

    for (const c of categories) {
      if (!c.isArchived && !c.parentId) parentCats.add(c.name);
      if (
        !c.isArchived &&
        c.parentId &&
        (filters.category === "all" ||
          categories.find((p) => p.id === c.parentId)?.name.toLowerCase() === filters.category.toLowerCase())
      ) {
        subCats.add(c.name);
      }
    }

    for (const t of transactions) {
      if (t.isDeleted) continue;
      if (t.payee?.trim()) payees.add(t.payee.trim());
      if (t.paymentMethod?.trim()) methods.add(t.paymentMethod.trim());
      for (const tg of t.tags ?? []) {
        if (tg.trim()) tags.add(tg.trim());
      }
      if (t.subcategory?.trim()) subCats.add(t.subcategory.trim());
    }

    return {
      categories: Array.from(parentCats).sort(),
      subcategories: Array.from(subCats).sort(),
      payees: Array.from(payees).sort(),
      tags: Array.from(tags).sort(),
      methods: Array.from(methods).sort(),
    };
  }, [categories, transactions, filters.category]);

  const filtered = useMemo(
    () =>
      computeFilteredRegisterItems({
        profiles,
        accounts,
        categories,
        transactions,
        refunds,
        transfers,
        filters,
        query,
        visibleProfileIds,
      }),
    [profiles, accounts, categories, transactions, refunds, transfers, filters, query, visibleProfileIds],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.items.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.items.slice(start, start + pageSize);
  }, [filtered.items, safePage, pageSize]);

  const setPatch = (patch: Partial<TransactionFilterState>) => {
    onFiltersChange({ ...filters, ...patch });
  };

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];
    if (filters.kind !== "all") chips.push({ key: "kind", label: `Type: ${filters.kind}`, clear: () => setPatch({ kind: "all" }) });
    if (filters.profileId !== "all") {
      const pName = profiles.find((p) => p.id === filters.profileId)?.name ?? filters.profileId;
      chips.push({ key: "profile", label: `Profile: ${pName}`, clear: () => setPatch({ profileId: "all" }) });
    }
    if (filters.accountId !== "all") {
      const aName = accounts.find((a) => a.id === filters.accountId)?.name ?? filters.accountId;
      chips.push({ key: "account", label: `Account: ${aName}`, clear: () => setPatch({ accountId: "all" }) });
    }
    if (filters.category !== "all") {
      chips.push({
        key: "category",
        label: `Category: ${filters.category}`,
        clear: () => setPatch({ category: "all", subcategory: "all" }),
      });
    }
    if (filters.subcategory !== "all") {
      chips.push({ key: "subcategory", label: `Subcategory: ${filters.subcategory}`, clear: () => setPatch({ subcategory: "all" }) });
    }
    if (filters.payee !== "all") chips.push({ key: "payee", label: `Payee: ${filters.payee}`, clear: () => setPatch({ payee: "all" }) });
    if (filters.tag !== "all") chips.push({ key: "tag", label: `Tag: #${filters.tag}`, clear: () => setPatch({ tag: "all" }) });
    if (filters.paymentMethod !== "all") {
      chips.push({ key: "method", label: `Method: ${filters.paymentMethod}`, clear: () => setPatch({ paymentMethod: "all" }) });
    }
    if (filters.status !== "all") chips.push({ key: "status", label: `Status: ${filters.status}`, clear: () => setPatch({ status: "all" }) });
    if (filters.range !== "all") {
      chips.push({
        key: "range",
        label:
          filters.range === "custom"
            ? `Dates: ${filters.customStart || "..."} to ${filters.customEnd || "..."}`
            : `Period: ${filters.range.replaceAll("_", " ")}`,
        clear: () => setPatch({ range: "all", customStart: "", customEnd: "" }),
      });
    }
    if (query.trim()) {
      chips.push({
        key: "query",
        label: `Search: "${query.trim()}"`,
        clear: () => {
          setLocalSearch("");
          onQueryChange("");
        },
      });
    }
    return chips;
  }, [filters, query, profiles, accounts]);

  const clearAllFilters = () => {
    setLocalSearch("");
    onQueryChange("");
    onFiltersChange({ ...DEFAULT_TRANSACTION_FILTERS });
  };

  const handleExportFilteredCsv = () => {
    const headers = [
      "Date",
      "Description",
      "Category",
      "Subcategory",
      "Financial Profile",
      "Account",
      "Type",
      "Payee",
      "Payment Method",
      "Tags",
      "Status",
      "Amount",
      "Currency",
    ];
    const rows = filtered.items.map((item) => [
      toLocalDateKey(item.occurredAt),
      item.description,
      item.parentCategory,
      item.subcategory ?? "",
      item.profileName,
      item.accountName,
      item.txType,
      item.payee,
      item.paymentMethod,
      item.tags.join(", "),
      item.status,
      item.kind === "expense" ? -item.amount : item.amount,
      item.currency,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `transactions-filtered-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const handleExportFilteredExcel = () => {
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(
      filtered.items.map((item) => ({
        Date: toLocalDateKey(item.occurredAt),
        Description: item.description,
        Category: item.parentCategory,
        Subcategory: item.subcategory ?? "",
        Profile: item.profileName,
        Account: item.accountName,
        Type: item.txType,
        Payee: item.payee,
        PaymentMethod: item.paymentMethod,
        Tags: item.tags.join(", "),
        Status: item.status,
        Amount: item.kind === "expense" ? -item.amount : item.amount,
        Currency: item.currency,
      })),
    );
    XLSX.utils.book_append_sheet(wb, sheet, "Transactions");
    XLSX.writeFile(wb, `transactions-filtered-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <PageHeading
        title="Transactions"
        subtitle={`${filtered.totalCount} matching record(s) across ${
          filters.profileId === "all"
            ? "active profiles"
            : profiles.find((p) => p.id === filters.profileId)?.name ?? "profile"
        }.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenAiCommand && (
              <button type="button" className="secondary-btn !text-xs" onClick={onOpenAiCommand}>
                <Terminal size={13} /> AI Task
              </button>
            )}
            <button type="button" className="secondary-btn !text-xs" onClick={onOpenImport}>
              <Upload size={13} /> Import
            </button>
            <button type="button" className="secondary-btn !text-xs" onClick={handleExportFilteredCsv}>
              <Download size={13} /> CSV
            </button>
            <button type="button" className="secondary-btn !text-xs" onClick={handleExportFilteredExcel}>
              <FileSpreadsheet size={13} /> Excel
            </button>
            <button type="button" className="primary-btn !text-xs" onClick={onAddTransaction}>
              <Plus size={14} /> Add Transaction
            </button>
          </div>
        }
      />

      {/* Analytics Drill-Through Breadcrumb */}
      {analyticsBreadcrumb && (
        <div className="rounded-[8px] bg-[var(--surface)] border border-[var(--line)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--brand)]">
          <span>{analyticsBreadcrumb}</span>
          {onReturnToAnalytics && (
            <button type="button" className="font-medium hover:underline inline-flex items-center gap-1" onClick={onReturnToAnalytics}>
              <ChevronLeft size={13} /> Back to Analytics
            </button>
          )}
        </div>
      )}

      {/* Stat Blocks with Sparklines */}
      {(() => {
        const opInc = filtered.items.filter((i) => i.kind === "income" && !isNonOperatingTransaction(i.txType));
        const opExp = filtered.items.filter((i) => i.kind === "expense" && !isNonOperatingTransaction(i.txType));
        const recentInc = opInc.slice(0, 8).map((i) => i.amount).reverse();
        const recentExp = opExp.slice(0, 8).map((i) => i.amount).reverse();
        const recentNet = filtered.items
          .slice(0, 8)
          .map((i) =>
            isNonOperatingTransaction(i.txType)
              ? 0
              : i.kind === "income"
                ? i.amount
                : i.kind === "expense"
                  ? -i.amount
                  : 0,
          )
          .reverse();
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard
              label="Income (Filtered)"
              value={`+${formatCompactCurrency(filtered.summary.income, reportingCurrency, "en-US", hideAmounts)}`}
              exactValue={formatExactCurrency(filtered.summary.income, reportingCurrency, "en-US", hideAmounts)}
              icon={ArrowDownLeft}
              tone="emerald"
              note={`${opInc.length} credit entries`}
              sparkline={recentInc}
            />
            <MetricCard
              label="Net Expenses"
              value={`−${formatCompactCurrency(filtered.summary.expenses, reportingCurrency, "en-US", hideAmounts)}`}
              exactValue={formatExactCurrency(filtered.summary.expenses, reportingCurrency, "en-US", hideAmounts)}
              icon={ArrowUpRight}
              tone="coral"
              note={`${opExp.length} debit entries`}
              sparkline={recentExp}
            />
            <MetricCard
              label="Transfers (Neutral)"
              value={formatCompactCurrency(filtered.summary.transfersVolume, reportingCurrency, "en-US", hideAmounts)}
              exactValue={formatExactCurrency(filtered.summary.transfersVolume, reportingCurrency, "en-US", hideAmounts)}
              icon={ArrowLeftRight}
              tone="blue"
              note="Excluded from income & expenses"
            />
            <MetricCard
              label="Net Cash Flow"
              value={formatCompactCurrency(filtered.summary.netCashFlow, reportingCurrency, "en-US", hideAmounts)}
              exactValue={formatExactCurrency(filtered.summary.netCashFlow, reportingCurrency, "en-US", hideAmounts)}
              icon={Wallet}
              tone={filtered.summary.netCashFlow >= 0 ? "emerald" : "coral"}
              note={`${filtered.totalCount} total matching records`}
              sparkline={recentNet}
            />
          </div>
        );
      })()}

      {/* Quick Templates Row (Populates form without auto-saving) */}
      {visibleTemplates.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          <span className="text-[11px] font-medium text-[var(--ink-muted)] mr-1">Templates:</span>
          {visibleTemplates.slice(0, 6).map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="secondary-btn !h-7 !px-2.5 !text-xs"
              onClick={() => onApplyTemplate(tpl)}
            >
              <Plus size={11} className="text-[var(--brand)]" /> {tpl.name}
            </button>
          ))}
        </div>
      )}

      {/* Main Register Container */}
      <div className="card !p-0 overflow-hidden">
        {/* Primary Search, Tabs & Density Header */}
        <div className="p-4 border-b border-[var(--line)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Tabs
              layoutGroup="tx-kind-tabs"
              value={filters.kind}
              onChange={(id) => setPatch({ kind: id as TransactionFilterState["kind"] })}
              items={[
                { id: "all", label: "All" },
                { id: "income", label: "Income" },
                { id: "expense", label: "Expenses" },
                { id: "transfer", label: "Transfers" },
                { id: "refund", label: "Refunds" },
              ]}
            />

            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-0 w-full sm:w-auto">
              <div className="relative flex-1 w-full sm:w-auto sm:max-w-xs sm:min-w-[180px]">
                <label htmlFor="tx-register-search" className="sr-only">Search transactions</label>
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-subtle)]" />
                <input
                  id="tx-register-search"
                  aria-label="Search transactions"
                  className="field !h-8 !pl-8 !py-1 !text-xs"
                  placeholder="Search merchant, category, payee..."
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                />
              </div>

              <select
                aria-label="Filter by date range"
                className="field !w-auto !h-8 !py-1 !px-2.5 !text-xs"
                value={filters.range}
                onChange={(e) => setPatch({ range: e.target.value as TimeRangePreset })}
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="last_month">Last Month</option>
                <option value="quarter">This Quarter</option>
                <option value="year">This Year</option>
                <option value="last_year">Last Year</option>
                <option value="custom">Custom Range</option>
              </select>

              <select
                aria-label="Filter by financial profile"
                className="field !w-auto !h-8 !py-1 !px-2.5 !text-xs"
                value={filters.profileId}
                onChange={(e) => setPatch({ profileId: e.target.value, accountId: "all" })}
              >
                <option value="all">All Profiles</option>
                {activeProfiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>

              <button
                type="button"
                className="secondary-btn !h-8 !px-2.5 !text-xs"
                onClick={() => setDensity((d) => (d === "comfortable" ? "compact" : "comfortable"))}
                title="Toggle row density"
              >
                <ListFilter size={13} strokeWidth={1.5} />
                <span>{density === "compact" ? "Compact" : "Standard"}</span>
              </button>

              <button
                type="button"
                className={`secondary-btn !h-8 !px-2.5 !text-xs ${
                  advancedOpen ? "!border-[var(--brand)] !text-[var(--brand)]" : ""
                }`}
                onClick={() => setAdvancedOpen((v) => !v)}
              >
                <SlidersHorizontal size={13} strokeWidth={1.5} />
                <span>Filters</span>
                {activeChips.length > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[var(--brand)] text-white text-[10px]">
                    {activeChips.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {filters.range === "custom" && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[var(--ink-muted)] font-medium">Custom range:</span>
              <input
                type="date"
                aria-label="Filter start date"
                className="field !w-auto !py-1 !text-xs"
                value={filters.customStart}
                onChange={(e) => setPatch({ customStart: e.target.value })}
              />
              <span className="text-[var(--ink-muted)]">to</span>
              <input
                type="date"
                aria-label="Filter end date"
                className="field !w-auto !py-1 !text-xs"
                value={filters.customEnd}
                onChange={(e) => setPatch({ customEnd: e.target.value })}
              />
            </div>
          )}

          {/* Collapsible Advanced Filters Panel */}
          {advancedOpen && (
            <div className="pt-3 border-t border-[var(--line)] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Account</label>
                <select
                  aria-label="Filter by account"
                  className="field !py-1.5 !text-xs"
                  value={filters.accountId}
                  onChange={(e) => setPatch({ accountId: e.target.value })}
                >
                  <option value="all">All Accounts</option>
                  {accounts
                    .filter((a) => !a.isArchived && (filters.profileId === "all" || a.profileId === filters.profileId))
                    .map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Category</label>
                <select
                  aria-label="Filter by category"
                  className="field !py-1.5 !text-xs"
                  value={filters.category}
                  onChange={(e) => setPatch({ category: e.target.value, subcategory: "all" })}
                >
                  <option value="all">All Categories</option>
                  {filterOptions.categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Subcategory</label>
                <select
                  aria-label="Filter by subcategory"
                  className="field !py-1.5 !text-xs"
                  value={filters.subcategory}
                  onChange={(e) => setPatch({ subcategory: e.target.value })}
                >
                  <option value="all">All Subcategories</option>
                  {filterOptions.subcategories.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Payee / Merchant</label>
                <select
                  aria-label="Filter by payee"
                  className="field !py-1.5 !text-xs"
                  value={filters.payee}
                  onChange={(e) => setPatch({ payee: e.target.value })}
                >
                  <option value="all">All Payees</option>
                  {filterOptions.payees.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Tag</label>
                <select
                  aria-label="Filter by tag"
                  className="field !py-1.5 !text-xs"
                  value={filters.tag}
                  onChange={(e) => setPatch({ tag: e.target.value })}
                >
                  <option value="all">All Tags</option>
                  {filterOptions.tags.map((t) => (
                    <option key={t} value={t}>#{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Payment Method</label>
                <select
                  aria-label="Filter by payment method"
                  className="field !py-1.5 !text-xs"
                  value={filters.paymentMethod}
                  onChange={(e) => setPatch({ paymentMethod: e.target.value })}
                >
                  <option value="all">All Methods</option>
                  {filterOptions.methods.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Status & Sort</label>
                <select
                  aria-label="Sort transactions"
                  className="field !py-1.5 !text-xs"
                  value={filters.sortBy}
                  onChange={(e) => setPatch({ sortBy: e.target.value as TransactionFilterState["sortBy"] })}
                >
                  <option value="date-desc">Newest First</option>
                  <option value="date-asc">Oldest First</option>
                  <option value="amount-desc">Highest Amount</option>
                  <option value="amount-asc">Lowest Amount</option>
                </select>
              </div>

              <div className="col-span-2 sm:col-span-4 lg:col-span-7 flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by status"
                    className="field !w-auto !py-1 !text-xs"
                    value={filters.status}
                    onChange={(e) => setPatch({ status: e.target.value })}
                  >
                    <option value="all">All Statuses</option>
                    <option value="cleared">Cleared</option>
                    <option value="reconciled">Reconciled</option>
                    <option value="pending">Pending</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className={`rounded-full border px-3 py-1 text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                      filters.viewMode === "archived"
                        ? "bg-[#22302B] border-[#345648] text-[var(--ink)] font-semibold"
                        : "bg-[var(--surface-elevated)] border-[var(--line-strong)] text-[var(--ink)] hover:bg-[#243039]"
                    }`}
                    onClick={() => setPatch({ viewMode: filters.viewMode === "archived" ? "active" : "archived" })}
                  >
                    <Archive size={12} /> Archived
                  </button>
                  <button
                    type="button"
                    className={`rounded-full border px-3 py-1 text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                      filters.viewMode === "trash"
                        ? "bg-[#22302B] border-[#345648] text-[var(--ink)] font-semibold"
                        : "bg-[var(--surface-elevated)] border-[var(--line-strong)] text-[var(--ink)] hover:bg-[#243039]"
                    }`}
                    onClick={() => setPatch({ viewMode: filters.viewMode === "trash" ? "active" : "trash" })}
                  >
                    <Trash2 size={12} /> Trash
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Filter Chips */}
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {activeChips.map((ch) => (
                <span
                  key={ch.key}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E5EAF0] border border-[#D3D9E2] text-[11px] font-medium text-[#111318]"
                >
                  {ch.label}
                  <button type="button" onClick={ch.clear} className="text-[var(--ink-muted)] hover:text-[var(--ink)]" aria-label={`Remove ${ch.label} filter`}>
                    <X size={11} />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[11px] font-semibold text-[var(--income)] hover:underline ml-1"
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>

        {/* Sticky Table Header */}
        <div className="hidden md:grid grid-cols-[95px_minmax(190px,2fr)_minmax(130px,1.2fr)_110px_130px_88px_135px_42px] gap-3 items-center px-4 py-2.5 bg-[var(--surface-subtle)] border-b border-[var(--line)] text-xs font-medium text-[var(--ink-muted)] sticky top-14 z-10">
          <span>Date</span>
          <span>Merchant / Entry</span>
          <span>Category</span>
          <span>Profile</span>
          <span>Account</span>
          <span>Type</span>
          <span className="text-right">Amount</span>
          <span className="text-right">Actions</span>
        </div>

        {/* Day-Grouped Rows with Daily Totals */}
        {pagedItems.length > 0 ? (
          <div>
            {(() => {
              const groups: Array<{ dateKey: string; net: number; items: RegisterEntryItem[] }> = [];
              for (const item of pagedItems) {
                const dk = toLocalDateKey(item.occurredAt);
                let grp = groups[groups.length - 1];
                if (!grp || grp.dateKey !== dk) {
                  grp = { dateKey: dk, net: 0, items: [] };
                  groups.push(grp);
                }
                if (!isNonOperatingTransaction(item.txType)) {
                  if (item.kind === "income") grp.net += item.amount;
                  else if (item.kind === "expense") grp.net -= item.amount;
                }
                grp.items.push(item);
              }
              let globalIdx = 0;

              return groups.map((grp) => (
                <div key={grp.dateKey}>
                  {/* Day Group Header */}
                  <div className="px-4 py-1.5 bg-[var(--surface-subtle)]/70 border-y border-[var(--line)] flex items-center justify-between text-[11px] font-medium text-[var(--ink-muted)]">
                    <span>{fmtDate(grp.dateKey)}</span>
                    <span className={`tabular-nums ${grp.net >= 0 ? "text-[var(--income)]" : "text-[var(--expense)]"}`}>
                      Day net: {grp.net >= 0 ? "+" : "−"}
                      {fmtMoney(Math.abs(grp.net), reportingCurrency, hideAmounts)}
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--line)]">
                    {grp.items.map((item) => {
                      const rowIdx = globalIdx++;
                      const isIncome = item.kind === "income";
                      const isTransfer = item.kind === "transfer";
                      const isNonOperating = isNonOperatingTransaction(item.txType);
                      const rawTitle =
                        item.description === "Imported transaction"
                          ? item.payee || item.parentCategory || "Bank Entry"
                          : item.description;

                      return (
                        <motion.div
                          key={item.id}
                          initial={rowIdx < 10 ? { opacity: 0, y: 4 } : false}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.16,
                            delay: rowIdx < 10 ? rowIdx * 0.02 : 0,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className={`group px-4 ${density === "compact" ? "py-1.5" : "py-2.5"} transition-colors flex flex-col md:grid md:grid-cols-[95px_minmax(190px,2fr)_minmax(130px,1.2fr)_110px_130px_88px_135px_42px] gap-2 md:gap-3 md:items-center hover:bg-[var(--surface-hover)] text-[var(--ink)]`}
                        >
                          {/* Date */}
                          <div className="text-xs tabular-nums hidden md:block text-[var(--ink-muted)]">
                            {fmtDate(item.occurredAt)}
                          </div>

                          {/* Merchant / Description + Category Icon (Strict 4-tier priority, zero generic placeholders) */}
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isTransfer ? (
                              <TransactionTypeIcon type="transfer" size={16} />
                            ) : item.txType === "refund" ? (
                              <TransactionTypeIcon type="refund" size={16} />
                            ) : (
                              <CategoryIcon
                                name={resolveTransactionIconName({
                                  categoryIcon: item.iconName,
                                  subcategory: item.subcategory,
                                  parentCategory: item.parentCategory,
                                  category: item.category,
                                  transactionType: item.txType,
                                  kind: item.kind,
                                })}
                                categoryName={item.parentCategory}
                                subcategoryName={item.subcategory}
                                transactionType={item.txType}
                                kind={item.kind}
                                size={17}
                                withBadge
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailItem(item)}
                              className="min-w-0 text-left hover:underline"
                            >
                              <div className="text-[13px] font-medium truncate text-[var(--ink)]">{rawTitle}</div>
                              <div className="text-[11px] truncate text-[var(--ink-muted)]">
                                <span className="md:hidden">{fmtDate(item.occurredAt)} · </span>
                                {item.subtitle}
                                {item.refundedTotal > 0 && ` · Refunded ${fmtMoney(item.refundedTotal, item.currency, hideAmounts)}`}
                              </div>
                            </button>
                          </div>

                          {/* Category with Inline Quick Edit */}
                          <div className="min-w-0">
                            {inlineEditCatTxId === item.id && item.tx ? (
                              <select
                                aria-label="Inline change category"
                                autoFocus
                                className="field !py-1 !px-2 !text-xs"
                                defaultValue=""
                                onBlur={() => setInlineEditCatTxId(null)}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    onBulkUpdateCategory([item.id], e.target.value);
                                  }
                                  setInlineEditCatTxId(null);
                                }}
                              >
                                <option value="">Select category...</option>
                                {categories
                                  .filter((c) => !c.isArchived && c.kind === item.kind)
                                  .map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                  ))}
                              </select>
                            ) : (
                              <div className="flex items-center gap-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPatch({
                                      category: item.parentCategory,
                                      subcategory: item.subcategory ?? "all",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-medium truncate max-w-full text-[var(--ink)] hover:text-[var(--brand)]"
                                  title="Filter by this category"
                                >
                                  <span className="truncate">{item.parentCategory}</span>
                                  {item.subcategory && (
                                    <span className="text-[var(--ink-muted)] font-normal truncate">/ {item.subcategory}</span>
                                  )}
                                </button>
                                {item.tx && (
                                  <button
                                    type="button"
                                    onClick={() => setInlineEditCatTxId(item.id)}
                                    className="opacity-70 md:opacity-0 md:group-hover:opacity-100 text-[var(--ink-subtle)] hover:text-[var(--ink)] p-0.5 transition-opacity"
                                    title="Inline edit category"
                                    aria-label={`Inline edit category for ${rawTitle}`}
                                  >
                                    <Pencil size={11} strokeWidth={1.5} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Financial Profile */}
                          <div className="hidden md:block text-xs truncate text-[var(--ink-muted)]">{item.profileName}</div>

                          {/* Account */}
                          <div className="hidden md:block text-xs truncate text-[var(--ink-muted)]">{item.accountName}</div>

                          {/* Type Status Pill */}
                          <div className="hidden md:flex items-center gap-1">
                            <TransactionTypeBadge type={isTransfer ? "transfer" : item.txType} />
                          </div>

                          {/* Right-Aligned Tabular Amount + Mobile Badge */}
                          <div className="flex items-center justify-between md:justify-end gap-2">
                            <div className="md:hidden flex items-center gap-1.5 min-w-0">
                              <TransactionTypeBadge type={isTransfer ? "transfer" : item.txType} />
                              <span className="text-[11px] text-[var(--ink-muted)] truncate">
                                {item.profileName} · {item.accountName}
                              </span>
                            </div>
                            <span
                              className={`text-[13px] font-medium tabular-nums shrink-0 ${
                                isTransfer || isNonOperating
                                  ? "text-[#111318]"
                                  : isIncome
                                    ? "text-[var(--income)]"
                                    : "text-[var(--expense)]"
                              }`}
                            >
                              {isTransfer ? "" : isIncome ? "+" : "−"}
                              {fmtMoney(item.amount, item.currency, hideAmounts)}
                            </span>
                          </div>

                          {/* Actions */}
                          <div className="flex justify-end items-center">
                            {item.tx ? (
                              filters.viewMode === "active" ? (
                                <ActionMenu
                                  items={[
                                    { label: "View details", onClick: () => setDetailItem(item) },
                                    { label: "Edit transaction", onClick: () => onEditTransaction(item.tx!) },
                                    { label: "Duplicate", onClick: () => onDuplicateTransaction(item.tx!) },
                                    ...(item.kind === "expense"
                                      ? [{ label: "Record refund", onClick: () => onRefundTransaction(item.tx!) }]
                                      : []),
                                    { label: "Archive", onClick: () => onArchiveTransaction(item.id) },
                                    { label: "Move to trash", danger: true, onClick: () => onDeleteTransaction(item.id) },
                                  ]}
                                />
                              ) : (
                                <button
                                  type="button"
                                  className="icon-btn !w-7 !h-7 text-[var(--brand)]"
                                  title="Restore"
                                  onClick={() => onRestoreTransaction(item.id)}
                                >
                                  <RotateCcw size={13} strokeWidth={1.5} />
                                </button>
                              )
                            ) : (
                              <button
                                type="button"
                                className="icon-btn !w-7 !h-7"
                                title="View details"
                                onClick={() => setDetailItem(item)}
                              >
                                <ArrowUpRight size={13} strokeWidth={1.5} />
                              </button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              ));
            })()}
          </div>
        ) : (
          <EmptyState
            text={
              filters.viewMode === "trash"
                ? "Recycle bin is empty."
                : filters.viewMode === "archived"
                  ? "No archived transactions."
                  : "No transactions match the active filters."
            }
          />
        )}

        {/* Pagination Bar */}
        {filtered.totalCount > 0 && (
          <div className="px-4 py-3 border-t border-[var(--line)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
            <div className="flex items-center gap-2">
              <span>
                Showing{" "}
                <strong className="text-[var(--ink)]">
                  {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.totalCount)}
                </strong>{" "}
                of <strong className="text-[var(--ink)]">{filtered.totalCount}</strong>
              </span>
              <select
                aria-label="Rows per page"
                className="field !w-auto !py-1 !text-xs"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="secondary-btn !h-7 !px-2.5 !text-xs"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={13} /> Prev
              </button>
              <span className="px-2 font-medium text-[var(--ink)] tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                className="secondary-btn !h-7 !px-2.5 !text-xs"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Transaction Detail Modal (Dark Obsidian Inset Modal) */}
      {detailItem && (
        <ModalShell
          title={detailItem.description}
          subtitle={`${detailItem.parentCategory}${detailItem.subcategory ? ` / ${detailItem.subcategory}` : ""} · ${fmtDate(detailItem.occurredAt)}`}
          onClose={() => setDetailItem(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--line)] p-4 flex items-center justify-between">
              <div>
                <div className="text-[var(--ink-muted)]">Amount</div>
                <div
                  className={`text-2xl font-light tabular-nums mt-0.5 ${
                    detailItem.kind === "transfer"
                      ? "text-[#111318]"
                      : detailItem.kind === "income"
                        ? "text-[var(--income)]"
                        : "text-[var(--ink)]"
                  }`}
                >
                  {detailItem.kind === "transfer" ? "↔ " : detailItem.kind === "income" ? "+" : "−"}
                  {fmtMoney(detailItem.amount, detailItem.currency, hideAmounts)}
                </div>
              </div>
              <StatusPill label={detailItem.status} tone={detailItem.status === "reconciled" ? "brand" : "neutral"} />
            </div>

            <div className="grid grid-cols-2 gap-3 text-[#111318]">
              <div><span className="text-[var(--ink-muted)] block">Financial Profile</span><strong>{detailItem.profileName}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Account</span><strong>{detailItem.accountName}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Type</span><strong className="capitalize">{detailItem.txType.replaceAll("_", " ")}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Payee / Counterparty</span><strong>{detailItem.payee || "—"}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Payment Method</span><strong>{detailItem.paymentMethod || "—"}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Tags</span><strong>{detailItem.tags.length ? detailItem.tags.map((t) => `#${t}`).join(" ") : "—"}</strong></div>
            </div>

            {detailItem.tx?.note && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-2.5 text-[var(--ink)]">
                <span className="font-semibold text-[var(--ink)] block mb-0.5">Note</span>
                {detailItem.tx.note}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              {detailItem.tx && (
                <>
                  {detailItem.kind === "expense" && (
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => {
                        const tx = detailItem.tx!;
                        setDetailItem(null);
                        onRefundTransaction(tx);
                      }}
                    >
                      Record Refund
                    </button>
                  )}
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => {
                      const tx = detailItem.tx!;
                      setDetailItem(null);
                      onEditTransaction(tx);
                    }}
                  >
                    Edit Transaction
                  </button>
                </>
              )}
              <button type="button" className="secondary-btn" onClick={() => setDetailItem(null)}>
                Close
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
