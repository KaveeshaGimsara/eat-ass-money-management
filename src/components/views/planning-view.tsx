"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Calculator,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Pause,
  PiggyBank,
  Play,
  Plus,
  Receipt,
  Repeat,
  Search,
  SkipForward,
} from "lucide-react";
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  ModalShell,
  PageHeading,
  StatusPill,
} from "@/components/ui/primitives";
import { formatCompactCurrency, formatExactCurrency } from "@/lib/finance/formatters";
import { isNonOperatingTransaction } from "@/lib/finance/ledger";
import { getCategoryVisualTone } from "@/lib/finance/theme";
import type {
  Account,
  Bill,
  Budget,
  BudgetPeriod,
  Category,
  Debt,
  FinanceProfile,
  FixedDeposit,
  Loan,
  RecurringTransaction,
  SavingsGoal,
  Subscription,
  Transaction,
} from "@/lib/finance/types";

export function BudgetsView({
  budgets,
  categories,
  profiles,
  transactions,
  visibleProfileIds,
  hideAmounts,
  embedded = false,
  onAddBudget,
  onUpdateBudget,
  onDeleteBudget,
  onCopyBudget,
}: {
  budgets: Budget[];
  categories: Category[];
  profiles: FinanceProfile[];
  transactions: Transaction[];
  visibleProfileIds: string[];
  hideAmounts: boolean;
  embedded?: boolean;
  onAddBudget: () => void;
  onUpdateBudget: (id: string, patch: Partial<Budget>) => void;
  onDeleteBudget: (id: string) => void;
  onCopyBudget: (b: Budget) => void;
}) {
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Budget | null>(null);

  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editPeriod, setEditPeriod] = useState<BudgetPeriod>("monthly");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editThreshold, setEditThreshold] = useState("80");
  const [editRollover, setEditRollover] = useState(false);

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const daysRemaining = Math.max(
    1,
    new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate() - new Date().getDate() + 1,
  );

  const openEdit = (b: Budget) => {
    setEditing(b);
    setEditName(b.name);
    setEditAmount(String(b.amount));
    setEditPeriod(b.period);
    setEditCategoryId(b.categoryId ?? "");
    setEditThreshold(String(b.alertThresholdPct ?? 80));
    setEditRollover(Boolean(b.rolloverEnabled));
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editName.trim()) return;
    onUpdateBudget(editing.id, {
      name: editName.trim(),
      amount: Math.max(1, Number(editAmount) || editing.amount),
      period: editPeriod,
      categoryId: editCategoryId || null,
      alertThresholdPct: Math.min(100, Math.max(10, Number(editThreshold) || 80)),
      rolloverEnabled: editRollover,
    });
    setEditing(null);
  };

  const visible = budgets.filter((b) => {
    if (!visibleProfileIds.includes(b.profileId)) return false;
    if (showArchived ? !b.isArchived : b.isArchived) return false;
    if (search.trim() && !b.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      {!embedded ? (
        <PageHeading
          title="Budgets & Envelopes"
          subtitle="Category, multi-category, account, and tag budgets with rollover, daily spending allowance, and safe-to-spend."
          action={
            <button className="primary-btn" onClick={onAddBudget}>
              <Plus size={15} /> New budget
            </button>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-[var(--ink)]">Budgets & Envelopes</h2>
            <p className="text-xs text-[var(--ink-muted)]">Create, edit allocations, switch periods, archive, or delete budgets.</p>
          </div>
          <button className="primary-btn !text-xs" onClick={onAddBudget}>
            <Plus size={14} /> New budget
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 max-w-xs">
          <label htmlFor="budgets-search" className="sr-only">Search budgets</label>
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            id="budgets-search"
            aria-label="Search budgets"
            className="field !pl-8 !py-1.5 !text-xs"
            placeholder="Search budgets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={`secondary-btn !py-1.5 !text-xs ${showArchived ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
          onClick={() => setShowArchived((v) => !v)}
        >
          {showArchived ? "Showing Archived" : "Show Archived"}
        </button>
      </div>

      {visible.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((b) => {
            const catName = categories.find((c) => c.id === b.categoryId)?.name;
            const effectiveLimit = b.amount + (b.rolloverEnabled ? b.rolledOverAmount ?? 0 : 0);
            const spent = transactions
              .filter(
                (t) =>
                  !t.isDeleted &&
                  !t.isArchived &&
                  t.kind === "expense" &&
                  !isNonOperatingTransaction(t) &&
                  t.profileId === b.profileId &&
                  t.currency === b.currency &&
                  new Date(t.occurredAt) >= monthStart &&
                  (!catName || t.category === catName || t.categoryId === b.categoryId),
              )
              .reduce((s, t) => s + t.amount, 0);
            const remaining = Math.max(0, effectiveLimit - spent);
            const pct = effectiveLimit > 0 ? Math.min(100, (spent / effectiveLimit) * 100) : 0;
            const dailyAllowance = remaining / daysRemaining;
            const isAlert = pct >= b.alertThresholdPct;
            const catTone = getCategoryVisualTone(catName || b.name, "expense");

            return (
              <div key={b.id} className="card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[var(--ink)]">{b.name}</h3>
                    <p className="text-xs text-[var(--ink-muted)] capitalize">
                      {b.period.replace("_", " ")} · {profiles.find((p) => p.id === b.profileId)?.name}
                      {catName ? ` · ${catName}` : ""}
                      {b.rolloverEnabled ? " · Rollover on" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <StatusPill label={`${pct.toFixed(0)}% used`} tone={isAlert ? "warn" : "brand"} />
                    <ActionMenu
                      items={[
                        { label: "Edit budget", onClick: () => openEdit(b) },
                        { label: "Duplicate / Copy", onClick: () => onCopyBudget(b) },
                        {
                          label: b.isArchived ? "Restore budget" : "Archive budget",
                          onClick: () => onUpdateBudget(b.id, { isArchived: !b.isArchived, isActive: Boolean(b.isArchived) }),
                        },
                        { label: "Delete budget", danger: true, onClick: () => setConfirmDelete(b) },
                      ]}
                    />
                  </div>
                </div>

                <div className="text-xl font-bold text-[var(--ink)] tabular-nums">
                  {fmtMoney(spent, b.currency, hideAmounts)}{" "}
                  <span className="text-sm font-normal text-[var(--ink-muted)]">
                    / {fmtMoney(effectiveLimit, b.currency, hideAmounts)}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-[#E5EAF0] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: isAlert ? "#991B1B" : "#08090B" }}
                  />
                </div>

                <div className="flex flex-wrap justify-between text-xs text-[var(--ink-muted)]">
                  <span>Safe to spend: <strong className="text-[var(--ink)]">{fmtMoney(remaining, b.currency, hideAmounts)}</strong></span>
                  <span>Daily allowance: <strong className="text-[var(--income)]">{fmtMoney(dailyAllowance, b.currency, hideAmounts)}/day</strong></span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-10"><EmptyState text={showArchived ? "No archived budgets." : "No budgets configured for this profile."} /></div>
      )}

      {editing && (
        <ModalShell title={`Edit Budget — ${editing.name}`} onClose={() => setEditing(null)}>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div>
              <label className="label">Budget Name</label>
              <input className="field" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Allocation Limit</label>
                <input className="field" type="number" min="1" step="0.01" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} required />
              </div>
              <div>
                <label className="label">Period</label>
                <select className="field" value={editPeriod} onChange={(e) => setEditPeriod(e.target.value as BudgetPeriod)}>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Linked Category</label>
                <select className="field" value={editCategoryId} onChange={(e) => setEditCategoryId(e.target.value)}>
                  <option value="">All Categories</option>
                  {categories.filter((c) => c.kind === "expense" && !c.isArchived).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Alert Threshold (%)</label>
                <input className="field" type="number" min="10" max="100" value={editThreshold} onChange={(e) => setEditThreshold(e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
              <input type="checkbox" checked={editRollover} onChange={(e) => setEditRollover(e.target.checked)} />
              Roll over unused allocation to next cycle
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="secondary-btn" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Budget</button>
            </div>
          </form>
        </ModalShell>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete "${confirmDelete.name}"?`}
          message="This removes the budget rule without affecting any recorded transactions."
          confirmLabel="Delete Budget"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            onDeleteBudget(confirmDelete.id);
            setConfirmDelete(null);
          }}
        />
      )}
    </div>
  );
}

export function PlannedPaymentsView({
  bills,
  subscriptions,
  recurringTransactions,
  profiles,
  visibleProfileIds,
  hideAmounts,
  onAddBill,
  onAddSubscription,
  onAddRecurring,
  onMarkBillPaid,
  onSkipBill,
  onUpdateBill,
  onDeleteBill,
  onUpdateSubscription,
  onDeleteSubscription,
  onPostRecurringNow,
  onToggleRecurringActive,
  onUpdateRecurring,
  onDeleteRecurring,
}: {
  bills: Bill[];
  subscriptions: Subscription[];
  recurringTransactions: RecurringTransaction[];
  profiles: FinanceProfile[];
  visibleProfileIds: string[];
  hideAmounts: boolean;
  onAddBill: () => void;
  onAddSubscription: () => void;
  onAddRecurring: () => void;
  onMarkBillPaid: (b: Bill) => void;
  onSkipBill: (b: Bill) => void;
  onUpdateBill?: (id: string, patch: Partial<Bill>) => void;
  onDeleteBill?: (id: string) => void;
  onUpdateSubscription?: (id: string, patch: Partial<Subscription>) => void;
  onDeleteSubscription?: (id: string) => void;
  onPostRecurringNow: (r: RecurringTransaction) => void;
  onToggleRecurringActive: (r: RecurringTransaction) => void;
  onUpdateRecurring?: (id: string, patch: Partial<RecurringTransaction>) => void;
  onDeleteRecurring?: (id: string) => void;
}) {
  const [editTarget, setEditTarget] = useState<{ kind: "bill" | "sub" | "rec"; id: string; name: string; amount: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: "bill" | "sub" | "rec"; id: string; name: string } | null>(null);

  const visibleBills = bills.filter((b) => visibleProfileIds.includes(b.profileId));
  const visibleSubs = subscriptions.filter((s) => visibleProfileIds.includes(s.profileId));
  const visibleRec = recurringTransactions.filter((r) => visibleProfileIds.includes(r.profileId));

  const saveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editTarget.name.trim()) return;
    const amt = Math.max(0.01, Number(editTarget.amount) || 0);
    if (editTarget.kind === "bill") onUpdateBill?.(editTarget.id, { name: editTarget.name.trim(), amount: amt });
    else if (editTarget.kind === "sub") onUpdateSubscription?.(editTarget.id, { name: editTarget.name.trim(), amount: amt });
    else onUpdateRecurring?.(editTarget.id, { description: editTarget.name.trim(), amount: amt });
    setEditTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Planned Payments, Bills & Subscriptions"
        subtitle="Manage scheduled income, expenses, transfers, bills, and subscriptions. Scheduled items never alter balances until approved."
        action={
          <div className="flex flex-wrap gap-2">
            <button className="secondary-btn" onClick={onAddRecurring}><Repeat size={14} /> Recurring payment</button>
            <button className="secondary-btn" onClick={onAddSubscription}><Plus size={14} /> Subscription</button>
            <button className="primary-btn" onClick={onAddBill}><Plus size={14} /> Schedule bill</button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-sm text-[var(--ink)]">Upcoming & Scheduled Bills</h2>
          {visibleBills.length ? (
            <div className="space-y-2.5">
              {visibleBills.map((b) => (
                <div key={b.id} className="flex items-center justify-between p-3 rounded-lg border border-[var(--line)] bg-[var(--surface-elevated)] gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[var(--ink)] inline-flex items-center gap-1.5">
                      <CalendarClock size={14} className="text-[var(--income)]" /> <span className="truncate">{b.name}</span>
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Due {fmtDate(b.dueDate)} · {b.frequency} · {profiles.find((p) => p.id === b.profileId)?.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-bold text-sm tabular-nums">{fmtMoney(b.amount, b.currency, hideAmounts)}</span>
                    {b.status === "paid" ? (
                      <StatusPill label="Paid" tone="brand" />
                    ) : b.status === "skipped" ? (
                      <StatusPill label="Skipped" tone="neutral" />
                    ) : (
                      <button className="secondary-btn !py-1 !px-2.5 !text-xs" onClick={() => onMarkBillPaid(b)}>Pay</button>
                    )}
                    <ActionMenu
                      items={[
                        ...(b.status !== "paid" ? [{ label: "Skip cycle", onClick: () => onSkipBill(b) }] : []),
                        { label: "Edit bill", onClick: () => setEditTarget({ kind: "bill", id: b.id, name: b.name, amount: String(b.amount) }) },
                        { label: "Delete bill", danger: true, onClick: () => setDeleteTarget({ kind: "bill", id: b.id, name: b.name }) },
                      ]}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState text="No bills scheduled." />
          )}
        </section>

        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-sm text-[var(--ink)]">Recurring Schedules</h2>
          {visibleRec.length ? (
            <div className="space-y-2.5">
              {visibleRec.map((r) => (
                <div key={r.id} className={`flex items-center justify-between p-3 rounded-lg border border-[var(--line)] bg-[var(--surface-elevated)] gap-2 ${!r.isActive ? "opacity-60" : ""}`}>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[var(--ink)] truncate">{r.description}</div>
                    <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                      {r.isTransfer ? "transfer" : r.kind} · {r.frequency} · Next {fmtDate(r.nextRunAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-bold text-sm tabular-nums">{fmtMoney(r.amount, r.currency, hideAmounts)}</span>
                    <button className="secondary-btn !py-1 !px-2.5 !text-xs" onClick={() => onPostRecurringNow(r)}>Post</button>
                    <ActionMenu
                      items={[
                        { label: r.isActive ? "Pause schedule" : "Resume schedule", onClick: () => onToggleRecurringActive(r) },
                        { label: "Edit schedule", onClick: () => setEditTarget({ kind: "rec", id: r.id, name: r.description, amount: String(r.amount) }) },
                        { label: "Delete schedule", danger: true, onClick: () => setDeleteTarget({ kind: "rec", id: r.id, name: r.description }) },
                      ]}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState text="No recurring schedules defined." />
          )}
        </section>
      </div>

      <section className="card p-5 space-y-3">
        <h2 className="font-bold text-sm text-[var(--ink)]">Subscriptions</h2>
        {visibleSubs.length ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {visibleSubs.map((s) => (
              <div key={s.id} className={`rounded-lg border border-[var(--line)] p-3.5 bg-[var(--surface-elevated)] ${!s.isActive ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-[var(--ink)]">{s.name}</div>
                    <div className="text-xs text-[var(--ink-muted)] mt-0.5">Renews {fmtDate(s.nextRenewalDate)} · {s.billingCycle}</div>
                  </div>
                  <ActionMenu
                    items={[
                      { label: "Edit subscription", onClick: () => setEditTarget({ kind: "sub", id: s.id, name: s.name, amount: String(s.amount) }) },
                      { label: s.isActive ? "Pause" : "Resume", onClick: () => onUpdateSubscription?.(s.id, { isActive: !s.isActive }) },
                      { label: "Delete", danger: true, onClick: () => setDeleteTarget({ kind: "sub", id: s.id, name: s.name }) },
                    ]}
                  />
                </div>
                <div className="text-base font-bold text-[var(--income)] mt-2 tabular-nums">{fmtMoney(s.amount, s.currency, hideAmounts)}</div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState text="No active subscriptions." />
        )}
      </section>

      {editTarget && (
        <ModalShell title="Edit Scheduled Item" onClose={() => setEditTarget(null)}>
          <form onSubmit={saveEdit} className="space-y-3">
            <div>
              <label className="label">Title</label>
              <input className="field" value={editTarget.name} onChange={(e) => setEditTarget({ ...editTarget, name: e.target.value })} required />
            </div>
            <div>
              <label className="label">Amount</label>
              <input className="field" type="number" step="0.01" min="0.01" value={editTarget.amount} onChange={(e) => setEditTarget({ ...editTarget, amount: e.target.value })} required />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setEditTarget(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save</button>
            </div>
          </form>
        </ModalShell>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete "${deleteTarget.name}"?`}
          message="This removes the scheduled item permanently without removing past posted transactions."
          confirmLabel="Delete"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteTarget.kind === "bill") onDeleteBill?.(deleteTarget.id);
            else if (deleteTarget.kind === "sub") onDeleteSubscription?.(deleteTarget.id);
            else onDeleteRecurring?.(deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
}

type CalendarEventItem = {
  id: string;
  dateKey: string;
  day: number;
  title: string;
  subtitle: string;
  amount: number;
  currency: string;
  group: "scheduled" | "transactions" | "obligations" | "milestones";
  kindLabel: string;
  direction: "in" | "out" | "neutral";
  statusLabel?: string;
  bill?: Bill;
  recurring?: RecurringTransaction;
  tx?: Transaction;
  goal?: SavingsGoal;
};

function toLocalDateKey(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function CalendarView({
  bills,
  subscriptions,
  recurringTransactions,
  debts,
  loans,
  transactions = [],
  fixedDeposits = [],
  savingsGoals = [],
  profiles = [],
  accounts = [],
  visibleProfileIds,
  reportingCurrency = "LKR",
  hideAmounts,
  onLogTransactionForDate,
  onScheduleForDate,
  onMarkBillPaid,
  onPostRecurringNow,
  onEditTransaction,
  onNavigate,
}: {
  bills: Bill[];
  subscriptions: Subscription[];
  recurringTransactions: RecurringTransaction[];
  debts: Debt[];
  loans: Loan[];
  transactions?: Transaction[];
  fixedDeposits?: FixedDeposit[];
  savingsGoals?: SavingsGoal[];
  profiles?: FinanceProfile[];
  accounts?: Account[];
  visibleProfileIds: string[];
  reportingCurrency?: string;
  hideAmounts: boolean;
  onLogTransactionForDate?: (dateIso: string, mode?: "income" | "expense" | "transfer") => void;
  onScheduleForDate?: (dateIso: string, kind: "bill" | "subscription" | "recurring") => void;
  onMarkBillPaid?: (bill: Bill) => void;
  onPostRecurringNow?: (rec: RecurringTransaction) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onNavigate?: (target: "savings" | "investments" | "planned" | "loans") => void;
}) {
  const todayKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);

  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [filterGroup, setFilterGroup] = useState<"all" | "scheduled" | "transactions" | "obligations" | "milestones">("all");
  const [panelTab, setPanelTab] = useState<"day" | "agenda">("day");
  const [search, setSearch] = useState("");

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const shiftMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setCursor(next);
    const nextPrefix = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    if (todayKey.startsWith(nextPrefix)) {
      setSelectedDateKey(todayKey);
    } else {
      setSelectedDateKey(`${nextPrefix}-01`);
    }
  };

  const monthEvents = useMemo(() => {
    const list: CalendarEventItem[] = [];
    const q = search.trim().toLowerCase();

    const pushIfInMonth = (isoDate: string | null | undefined, ev: Omit<CalendarEventItem, "dateKey" | "day">) => {
      const key = toLocalDateKey(isoDate);
      if (!key || !key.startsWith(monthPrefix)) return;
      if (q && !`${ev.title} ${ev.subtitle} ${ev.kindLabel}`.toLowerCase().includes(q)) return;
      list.push({ ...ev, dateKey: key, day: Number(key.slice(8, 10)) });
    };

    bills
      .filter((b) => visibleProfileIds.includes(b.profileId))
      .forEach((b) => {
        const prof = profiles.find((p) => p.id === b.profileId)?.name ?? "Profile";
        pushIfInMonth(b.dueDate, {
          id: `bill-${b.id}`,
          title: b.name,
          subtitle: `${prof}${b.payee ? ` · ${b.payee}` : ""} · ${b.frequency}`,
          amount: b.amount,
          currency: b.currency,
          group: "scheduled",
          kindLabel: "Bill",
          direction: "out",
          statusLabel: b.status,
          bill: b,
        });
      });

    subscriptions
      .filter((s) => visibleProfileIds.includes(s.profileId) && s.isActive)
      .forEach((s) => {
        const prof = profiles.find((p) => p.id === s.profileId)?.name ?? "Profile";
        pushIfInMonth(s.nextRenewalDate, {
          id: `sub-${s.id}`,
          title: s.name,
          subtitle: `${prof}${s.vendor ? ` · ${s.vendor}` : ""} · ${s.billingCycle}`,
          amount: s.amount,
          currency: s.currency,
          group: "scheduled",
          kindLabel: "Subscription",
          direction: "out",
          statusLabel: "active",
        });
      });

    recurringTransactions
      .filter((r) => visibleProfileIds.includes(r.profileId) && r.isActive)
      .forEach((r) => {
        const prof = profiles.find((p) => p.id === r.profileId)?.name ?? "Profile";
        pushIfInMonth(r.nextRunAt, {
          id: `rec-${r.id}`,
          title: r.description,
          subtitle: `${prof} · Recurring ${r.frequency}`,
          amount: r.amount,
          currency: r.currency,
          group: "scheduled",
          kindLabel: r.kind === "income" ? "Recurring In" : "Recurring Out",
          direction: r.kind === "income" ? "in" : "out",
          statusLabel: r.autoPost ? "auto-post" : "manual",
          recurring: r,
        });
      });

    debts
      .filter((d) => visibleProfileIds.includes(d.profileId) && d.outstanding > 0)
      .forEach((d) => {
        pushIfInMonth(d.dueDate, {
          id: `debt-${d.id}`,
          title: d.description || "Debt payment due",
          subtitle: `${d.repaymentSchedule || "Debt"} · Outstanding`,
          amount: d.outstanding,
          currency: d.currency,
          group: "obligations",
          kindLabel: "Debt Due",
          direction: "out",
          statusLabel: d.status,
        });
      });

    loans
      .filter((l) => visibleProfileIds.includes(l.profileId) && l.outstanding > 0)
      .forEach((l) => {
        pushIfInMonth(l.dueDate, {
          id: `loan-${l.id}`,
          title: l.description || "Loan collection due",
          subtitle: `${l.repaymentSchedule || "Loan"} · Receivable`,
          amount: l.outstanding,
          currency: l.currency,
          group: "obligations",
          kindLabel: "Loan Due",
          direction: "in",
          statusLabel: l.status,
        });
      });

    transactions
      .filter((t) => !t.isDeleted && !t.isArchived && visibleProfileIds.includes(t.profileId))
      .forEach((t) => {
        const acc = accounts.find((a) => a.id === t.accountId)?.name ?? "Account";
        pushIfInMonth(t.occurredAt, {
          id: `tx-${t.id}`,
          title: t.description || t.category,
          subtitle: `${t.category}${t.payee ? ` · ${t.payee}` : ""} · ${acc}`,
          amount: t.amount,
          currency: t.currency,
          group: "transactions",
          kindLabel: t.transactionType === "transfer" ? "Transfer" : t.kind === "income" ? "Income" : "Expense",
          direction: t.transactionType === "transfer" ? "neutral" : t.kind === "income" ? "in" : "out",
          statusLabel: t.status ?? "cleared",
          tx: t,
        });
      });

    fixedDeposits
      .filter((f) => !f.isArchived && visibleProfileIds.includes(f.profileId) && f.status === "active")
      .forEach((f) => {
        pushIfInMonth(f.maturityDate, {
          id: `fd-${f.id}`,
          title: `${f.depositName} (${f.bankName})`,
          subtitle: `Fixed deposit maturity · ${f.annualInterestRate}% p.a.`,
          amount: f.principalAmount,
          currency: f.currency,
          group: "milestones",
          kindLabel: "FD Maturity",
          direction: "in",
          statusLabel: f.status,
        });
      });

    savingsGoals
      .filter((g) => visibleProfileIds.includes(g.profileId) && Boolean(g.targetDate))
      .forEach((g) => {
        const rem = Math.max(0, g.targetAmount - g.currentAmount);
        pushIfInMonth(g.targetDate, {
          id: `goal-${g.id}`,
          title: g.name,
          subtitle: `Goal target date · ${rem > 0 ? `Remaining ${fmtMoney(rem, g.currency, hideAmounts)}` : "Funded"}`,
          amount: g.targetAmount,
          currency: g.currency,
          group: "milestones",
          kindLabel: "Goal Target",
          direction: "neutral",
          goal: g,
        });
      });

    return list.sort((a, b) => a.day - b.day || a.kindLabel.localeCompare(b.kindLabel));
  }, [
    bills,
    subscriptions,
    recurringTransactions,
    debts,
    loans,
    transactions,
    fixedDeposits,
    savingsGoals,
    profiles,
    accounts,
    visibleProfileIds,
    monthPrefix,
    search,
    hideAmounts,
  ]);

  const visibleEvents = useMemo(
    () => (filterGroup === "all" ? monthEvents : monthEvents.filter((ev) => ev.group === filterGroup)),
    [monthEvents, filterGroup],
  );

  const eventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEventItem[]>();
    for (const ev of visibleEvents) {
      map.set(ev.day, [...(map.get(ev.day) ?? []), ev]);
    }
    return map;
  }, [visibleEvents]);

  const monthSummary = useMemo(() => {
    let scheduledDue = 0;
    let recordedIn = 0;
    let recordedOut = 0;
    let unpaidCount = 0;
    for (const ev of monthEvents) {
      if (ev.group === "scheduled" && ev.direction === "out" && ev.statusLabel !== "paid" && ev.statusLabel !== "skipped") {
        scheduledDue += ev.amount;
        unpaidCount += 1;
      }
      if (ev.group === "transactions") {
        if (ev.direction === "in") recordedIn += ev.amount;
        if (ev.direction === "out") recordedOut += ev.amount;
      }
    }
    return { scheduledDue, recordedIn, recordedOut, unpaidCount, totalEvents: visibleEvents.length };
  }, [monthEvents, visibleEvents.length]);

  const activeDayNumber = selectedDateKey.startsWith(monthPrefix) ? Number(selectedDateKey.slice(8, 10)) : 1;
  const selectedDayEvents = useMemo(
    () => visibleEvents.filter((ev) => ev.dateKey === selectedDateKey),
    [visibleEvents, selectedDateKey],
  );

  const selectedDayStats = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const ev of selectedDayEvents) {
      if (ev.direction === "in") inflow += ev.amount;
      if (ev.direction === "out") outflow += ev.amount;
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [selectedDayEvents]);

  const selectedDateDisplay = useMemo(() => {
    const [y, m, d] = selectedDateKey.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const [ty, tm, td] = todayKey.split("-").map(Number);
    const todayDt = new Date(ty, (tm || 1) - 1, td || 1);
    const diffDays = Math.round((dt.getTime() - todayDt.getTime()) / 86400000);
    const rel =
      diffDays === 0
        ? "Today"
        : diffDays > 0
          ? `In ${diffDays} day${diffDays === 1 ? "" : "s"}`
          : `${Math.abs(diffDays)} day${diffDays === -1 ? "" : "s"} ago`;
    return {
      full: dt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
      rel,
      isToday: diffDays === 0,
    };
  }, [selectedDateKey, todayKey]);

  const cells = Array.from({ length: firstDayOffset + daysInMonth }, (_, i) =>
    i < firstDayOffset ? null : i - firstDayOffset + 1,
  );

  const pillBadgeStyle = (ev: CalendarEventItem) => {
    if (ev.kindLabel === "Bill" || ev.kindLabel === "Debt Due") {
      return ev.statusLabel === "paid" ? "bg-[#F5F6F8] text-[#111318] border border-[#E1E5EA]" : "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]";
    }
    if (ev.kindLabel === "Subscription" || ev.kindLabel === "Recurring Out" || ev.kindLabel === "Expense") {
      return "bg-[#F5F6F8] text-[#111318] border border-[#E1E5EA]";
    }
    if (ev.kindLabel === "Income" || ev.kindLabel === "Recurring In" || ev.kindLabel === "Loan Due") {
      return "bg-[#F5F6F8] text-[#111318] border border-[#D4D9E0]";
    }
    if (ev.kindLabel === "FD Maturity" || ev.kindLabel === "Goal Target") {
      return "bg-[#08090B] text-white";
    }
    return "bg-[#E5EAF0] text-[#111318]";
  };

  return (
    <div className="space-y-4">
      <PageHeading
        title="Financial Calendar"
        subtitle="Click any date to inspect cash flows, pay due bills, post schedules, or log entries on that day."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="secondary-btn !text-xs"
              onClick={() => {
                const now = new Date();
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDateKey(todayKey);
                setPanelTab("day");
              }}
            >
              <CalendarDays size={13} /> Today
            </button>
            <div className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--line)] p-1">
              <button
                type="button"
                aria-label="Previous month"
                className="icon-btn !w-7 !h-7 !border-0"
                onClick={() => shiftMonth(-1)}
              >
                <ChevronLeft size={14} />
              </button>
              <span className="font-semibold text-xs px-2.5 min-w-[130px] text-center text-[var(--ink)]">
                {cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </span>
              <button
                type="button"
                aria-label="Next month"
                className="icon-btn !w-7 !h-7 !border-0"
                onClick={() => shiftMonth(1)}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        }
      />

      {/* Monthly KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-3.5">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Upcoming Due ({monthSummary.unpaidCount})</div>
          <div
            className="text-lg font-light text-[#C98854] tabular-nums mt-0.5 truncate"
            title={formatExactCurrency(monthSummary.scheduledDue, reportingCurrency, "en-US", hideAmounts)}
          >
            {formatCompactCurrency(monthSummary.scheduledDue, reportingCurrency, "en-US", hideAmounts)}
          </div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Month Inflows</div>
          <div
            className="text-lg font-light text-[var(--income)] tabular-nums mt-0.5 truncate"
            title={formatExactCurrency(monthSummary.recordedIn, reportingCurrency, "en-US", hideAmounts)}
          >
            +{formatCompactCurrency(monthSummary.recordedIn, reportingCurrency, "en-US", hideAmounts)}
          </div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Month Expenses</div>
          <div
            className="text-lg font-light text-[var(--expense)] tabular-nums mt-0.5 truncate"
            title={formatExactCurrency(monthSummary.recordedOut, reportingCurrency, "en-US", hideAmounts)}
          >
            −{formatCompactCurrency(monthSummary.recordedOut, reportingCurrency, "en-US", hideAmounts)}
          </div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Filtered Month Events</div>
          <div className="text-lg font-light text-[var(--ink)] tabular-nums mt-0.5">{monthSummary.totalEvents}</div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="card p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-full p-1">
          {(
            [
              { id: "all", label: "All Events" },
              { id: "scheduled", label: "Bills & Subs" },
              { id: "transactions", label: "Transactions" },
              { id: "obligations", label: "Debts & Loans" },
              { id: "milestones", label: "Goals & FDs" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterGroup(tab.id)}
              className={`px-3 py-1 rounded-full text-xs transition-colors ${
                filterGroup === tab.id
                  ? "bg-[var(--brand)] text-white font-semibold"
                  : "text-[#9AA6B0] hover:text-[var(--ink)] font-medium"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 w-full sm:w-auto sm:max-w-xs sm:min-w-[180px]">
          <label htmlFor="calendar-search-input" className="sr-only">Search calendar events</label>
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            id="calendar-search-input"
            aria-label="Search calendar events"
            className="field !rounded-full !pl-9 !py-1.5 !text-xs"
            placeholder="Filter bills, transactions, goals..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Interactive Split Workspace: Calendar Grid + Selected Date Inspector */}
      <div className="grid grid-cols-12 gap-4 items-start">
        <div className="col-span-12 xl:col-span-8 card overflow-hidden">
          <div className="grid grid-cols-7 bg-[var(--surface-subtle)] border-b border-[var(--line)] text-xs font-semibold text-[var(--ink-muted)]">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="px-2 py-2.5 text-center">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px bg-[#E1E5EA]">
            {cells.map((day, idx) => {
              if (!day) {
                return <div key={idx} className="min-h-[98px] bg-[#F5F6F8]" />;
              }
              const dayKey = `${monthPrefix}-${String(day).padStart(2, "0")}`;
              const items = eventsByDay.get(day) ?? [];
              const isSelected = selectedDateKey === dayKey;
              const isToday = dayKey === todayKey;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSelectedDateKey(dayKey);
                    setPanelTab("day");
                  }}
                  aria-label={`Inspect ${dayKey}, ${items.length} events`}
                  aria-pressed={isSelected}
                  className={`min-h-[98px] p-2 text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? "bg-[#EDF2F6] ring-2 ring-inset ring-[#08090B]"
                      : "bg-white hover:bg-[#F5F6F8]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                        isSelected
                          ? "bg-[#08090B] text-white"
                          : isToday
                            ? "bg-[#E5EAF0] text-[#111318]"
                            : "text-[#626A75]"
                      }`}
                    >
                      {day}
                    </span>
                    {items.length > 0 && (
                      <span className="text-[10px] font-medium text-[var(--ink-muted)] tabular-nums">
                        {items.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 mt-1.5 w-full">
                    {items.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium truncate ${pillBadgeStyle(ev)}`}
                        title={`${ev.kindLabel}: ${ev.title}`}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {items.length > 2 && (
                      <div className="text-[10px] font-medium text-[var(--ink-muted)] px-1">+{items.length - 2} more</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date / Month Agenda Inspector */}
        <div className="col-span-12 xl:col-span-4 card p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-full p-1">
              <button
                type="button"
                onClick={() => setPanelTab("day")}
                className={`px-3 py-1 rounded-full text-xs transition-colors ${
                  panelTab === "day" ? "bg-[var(--brand)] text-white font-semibold" : "text-[#9AA6B0] hover:text-[var(--ink)]"
                }`}
              >
                Selected Day ({selectedDayEvents.length})
              </button>
              <button
                type="button"
                onClick={() => setPanelTab("agenda")}
                className={`px-3 py-1 rounded-full text-xs transition-colors ${
                  panelTab === "agenda" ? "bg-[var(--brand)] text-white font-semibold" : "text-[#9AA6B0] hover:text-[var(--ink)]"
                }`}
              >
                Month Agenda ({visibleEvents.length})
              </button>
            </div>
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">Day {activeDayNumber}</span>
          </div>

          {panelTab === "day" ? (
            <>
              <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--line)] p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--ink)]">{selectedDateDisplay.full}</div>
                    <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      {selectedDayEvents.length} item{selectedDayEvents.length === 1 ? "" : "s"} on this date
                    </div>
                  </div>
                  <StatusPill
                    label={selectedDateDisplay.rel}
                    tone={selectedDateDisplay.isToday ? "brand" : "neutral"}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--line)] text-xs">
                  <div>
                    <div className="text-[10px] text-[var(--ink-muted)]">Inflow</div>
                    <div className="font-semibold text-[var(--income)] tabular-nums">
                      +{formatCompactCurrency(selectedDayStats.inflow, reportingCurrency, "en-US", hideAmounts)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--ink-muted)]">Outflow / Due</div>
                    <div className="font-semibold text-[var(--expense)] tabular-nums">
                      −{formatCompactCurrency(selectedDayStats.outflow, reportingCurrency, "en-US", hideAmounts)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--ink-muted)]">Net</div>
                    <div className={`font-semibold tabular-nums ${selectedDayStats.net >= 0 ? "text-[var(--ink)]" : "text-[var(--expense)]"}`}>
                      {formatCompactCurrency(selectedDayStats.net, reportingCurrency, "en-US", hideAmounts)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Direct Quick Actions for Clicked Date */}
              <div className="flex flex-wrap gap-1.5">
                {onLogTransactionForDate && (
                  <button
                    type="button"
                    className="primary-btn !py-1.5 !px-3 !text-xs"
                    onClick={() => onLogTransactionForDate(selectedDateKey, "expense")}
                  >
                    <Plus size={13} /> Log Transaction
                  </button>
                )}
                {onScheduleForDate && (
                  <>
                    <button
                      type="button"
                      className="secondary-btn !py-1.5 !px-3 !text-xs"
                      onClick={() => onScheduleForDate(selectedDateKey, "bill")}
                    >
                      <Receipt size={12} /> + Bill
                    </button>
                    <button
                      type="button"
                      className="secondary-btn !py-1.5 !px-3 !text-xs"
                      onClick={() => onScheduleForDate(selectedDateKey, "subscription")}
                    >
                      <Repeat size={12} /> + Sub
                    </button>
                  </>
                )}
              </div>

              {/* Selected Day Events List */}
              {selectedDayEvents.length > 0 ? (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {selectedDayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl bg-[var(--surface-elevated)] border border-[var(--line)] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${pillBadgeStyle(ev)}`}>
                              {ev.kindLabel}
                            </span>
                            {ev.statusLabel && (
                              <span className="text-[10px] capitalize text-[var(--ink-muted)] font-medium">
                                {ev.statusLabel}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-[var(--ink)] mt-1 truncate">{ev.title}</div>
                          <div className="text-[11px] text-[var(--ink-muted)] truncate">{ev.subtitle}</div>
                        </div>
                        <div
                          className={`text-xs font-semibold tabular-nums shrink-0 ${
                            ev.direction === "in"
                              ? "text-[var(--income)]"
                              : ev.direction === "out"
                                ? "text-[var(--expense)]"
                                : "text-[#111318]"
                          }`}
                        >
                          {ev.direction === "in" ? "+" : ev.direction === "out" ? "−" : ""}
                          {fmtMoney(ev.amount, ev.currency, hideAmounts)}
                        </div>
                      </div>

                      <div className="flex flex-wrap justify-end gap-1.5 pt-1 border-t border-[#E1E5EA]">
                        {ev.bill && ev.bill.status !== "paid" && onMarkBillPaid && (
                          <button
                            type="button"
                            className="primary-btn !py-1 !px-2.5 !text-[11px]"
                            onClick={() => onMarkBillPaid(ev.bill!)}
                          >
                            <Check size={11} /> Mark Paid
                          </button>
                        )}
                        {ev.recurring && onPostRecurringNow && (
                          <button
                            type="button"
                            className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                            onClick={() => onPostRecurringNow(ev.recurring!)}
                          >
                            <Play size={11} /> Post Now
                          </button>
                        )}
                        {ev.tx && onEditTransaction && (
                          <button
                            type="button"
                            className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                            onClick={() => onEditTransaction(ev.tx!)}
                          >
                            Edit Entry
                          </button>
                        )}
                        {ev.goal && onNavigate && (
                          <button
                            type="button"
                            className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                            onClick={() => onNavigate("savings")}
                          >
                            Open Goal <ArrowUpRight size={11} />
                          </button>
                        )}
                        {ev.kindLabel === "FD Maturity" && onNavigate && (
                          <button
                            type="button"
                            className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                            onClick={() => onNavigate("investments")}
                          >
                            Open FD <ArrowUpRight size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--line)] p-6 text-center space-y-2">
                  <p className="text-xs text-[var(--ink-muted)]">No transactions, bills, or reminders on {selectedDateKey}.</p>
                  {onLogTransactionForDate && (
                    <button
                      type="button"
                      className="secondary-btn !py-1 !px-3 !text-xs"
                      onClick={() => onLogTransactionForDate(selectedDateKey, "expense")}
                    >
                      <Plus size={12} /> Add entry for this date
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Full Month Chronological Agenda (click any item to jump to date) */
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {visibleEvents.length > 0 ? (
                visibleEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setSelectedDateKey(ev.dateKey);
                      setPanelTab("day");
                    }}
                    className={`w-full text-left rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                      ev.dateKey === selectedDateKey
                        ? "bg-[#EDF2F6] border-[#08090B]"
                        : "bg-[var(--surface-elevated)] border-[var(--line)] hover:bg-[#E5EAF0]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[var(--income)] tabular-nums">
                          {fmtDate(ev.dateKey)}
                        </span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-medium ${pillBadgeStyle(ev)}`}>
                          {ev.kindLabel}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-[var(--ink)] truncate mt-0.5">{ev.title}</div>
                    </div>
                    <div
                      className={`text-xs font-semibold tabular-nums shrink-0 ${
                        ev.direction === "in" ? "text-[var(--income)]" : ev.direction === "out" ? "text-[var(--expense)]" : "text-[#111318]"
                      }`}
                    >
                      {fmtMoney(ev.amount, ev.currency, hideAmounts)}
                    </div>
                  </button>
                ))
              ) : (
                <EmptyState text="No events match your active filter for this month." />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const GOAL_CATEGORIES = [
  "Emergency",
  "Travel",
  "House & Property",
  "Education",
  "Vehicle",
  "Tech & Gear",
  "Wedding",
  "Retirement",
  "Tax & Insurance",
  "General Savings",
];

export const GOAL_COLORS = ["#4CB587", "#14B8A6", "#5596C9", "#927CC4", "#C98854", "#C96B7D"];

export function SavingsView({
  savingsGoals,
  profiles,
  accounts = [],
  visibleProfileIds,
  reportingCurrency = "LKR",
  hideAmounts,
  onAddGoal,
  onCreateGoal,
  onContributeGoal,
  onUpdateGoal,
  onDeleteGoal,
}: {
  savingsGoals: SavingsGoal[];
  profiles: FinanceProfile[];
  accounts?: Account[];
  visibleProfileIds: string[];
  reportingCurrency?: string;
  hideAmounts: boolean;
  onAddGoal: () => void;
  onCreateGoal?: (goal: Omit<SavingsGoal, "id">) => void;
  onContributeGoal: (g: SavingsGoal, amount: number, note?: string) => void;
  onUpdateGoal?: (id: string, patch: Partial<SavingsGoal>) => void;
  onDeleteGoal?: (id: string) => void;
}) {
  const [filterTab, setFilterTab] = useState<"all" | "goals" | "sinking" | "completed">("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"pct-desc" | "date-asc" | "remaining-desc" | "target-desc" | "name-asc">("pct-desc");

  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SavingsGoal | null>(null);
  const [adjustModal, setAdjustModal] = useState<{ goal: SavingsGoal; mode: "deposit" | "withdraw" } | null>(null);
  const [plannerGoal, setPlannerGoal] = useState<SavingsGoal | null>(null);

  // Adjust modal fields
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustNote, setAdjustNote] = useState("");

  // Planner interactive rate
  const [whatIfMonthly, setWhatIfMonthly] = useState("");

  // Edit Goal fields
  const [goalName, setGoalName] = useState("");
  const [goalCategory, setGoalCategory] = useState("General Savings");
  const [goalSinking, setGoalSinking] = useState(false);
  const [goalLinkedAccountId, setGoalLinkedAccountId] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalCurrent, setGoalCurrent] = useState("");
  const [goalMonthly, setGoalMonthly] = useState("");
  const [goalTargetDate, setGoalTargetDate] = useState("");
  const [goalColor, setGoalColor] = useState("#4CB587");

  const visibleBase = useMemo(
    () => savingsGoals.filter((g) => visibleProfileIds.includes(g.profileId)),
    [savingsGoals, visibleProfileIds],
  );

  const summary = useMemo(() => {
    let totalSaved = 0;
    let totalTarget = 0;
    let monthlyPlan = 0;
    let completedCount = 0;
    for (const g of visibleBase) {
      totalSaved += g.currentAmount;
      totalTarget += g.targetAmount;
      if (g.currentAmount >= g.targetAmount && g.targetAmount > 0) completedCount += 1;
      else monthlyPlan += g.monthlyTarget ?? 0;
    }
    const overallPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;
    return {
      totalSaved,
      totalTarget,
      remaining: Math.max(0, totalTarget - totalSaved),
      monthlyPlan,
      completedCount,
      activeCount: visibleBase.length - completedCount,
      overallPct,
    };
  }, [visibleBase]);

  const filteredGoals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleBase
      .filter((g) => {
        const isDone = g.targetAmount > 0 && g.currentAmount >= g.targetAmount;
        if (filterTab === "goals" && g.isSinkingFund) return false;
        if (filterTab === "sinking" && !g.isSinkingFund) return false;
        if (filterTab === "completed" && !isDone) return false;
        if (q) {
          const accName = accounts.find((a) => a.id === g.linkedAccountId)?.name ?? "";
          const hay = `${g.name} ${g.goalCategory ?? ""} ${accName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pctA = a.targetAmount > 0 ? a.currentAmount / a.targetAmount : 0;
        const pctB = b.targetAmount > 0 ? b.currentAmount / b.targetAmount : 0;
        if (sortBy === "pct-desc") return pctB - pctA;
        if (sortBy === "date-asc") return (a.targetDate || "9999-12-31").localeCompare(b.targetDate || "9999-12-31");
        if (sortBy === "remaining-desc") return Math.max(0, b.targetAmount - b.currentAmount) - Math.max(0, a.targetAmount - a.currentAmount);
        if (sortBy === "target-desc") return b.targetAmount - a.targetAmount;
        return a.name.localeCompare(b.name);
      });
  }, [visibleBase, filterTab, search, sortBy, accounts]);

  const computePaceInfo = (g: SavingsGoal) => {
    const remaining = Math.max(0, g.targetAmount - g.currentAmount);
    const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
    const isCompleted = g.targetAmount > 0 && g.currentAmount >= g.targetAmount;
    const monthsAtPlan = g.monthlyTarget && g.monthlyTarget > 0 ? Math.ceil(remaining / g.monthlyTarget) : null;
    let monthsUntilTarget: number | null = null;
    let requiredMonthlyForDate: number | null = null;
    if (g.targetDate && remaining > 0) {
      const targetDt = new Date(g.targetDate);
      const now = new Date();
      const diffMonths = Math.max(
        1,
        (targetDt.getFullYear() - now.getFullYear()) * 12 + (targetDt.getMonth() - now.getMonth()),
      );
      monthsUntilTarget = diffMonths;
      requiredMonthlyForDate = remaining / diffMonths;
    }
    const behindSchedule =
      Boolean(requiredMonthlyForDate && g.monthlyTarget && g.monthlyTarget < requiredMonthlyForDate * 0.98);
    return { remaining, pct, isCompleted, monthsAtPlan, monthsUntilTarget, requiredMonthlyForDate, behindSchedule };
  };

  const openAdjustModal = (goal: SavingsGoal, mode: "deposit" | "withdraw") => {
    const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
    const defaultAmt =
      mode === "deposit"
        ? goal.monthlyTarget && goal.monthlyTarget > 0
          ? Math.min(goal.monthlyTarget, remaining || goal.monthlyTarget)
          : Math.min(10000, Math.max(1000, remaining || 5000))
        : Math.min(goal.currentAmount, 5000);
    setAdjustAmount(String(defaultAmt || ""));
    setAdjustNote(mode === "deposit" ? "Manual goal contribution" : "Goal withdrawal");
    setAdjustModal({ goal, mode });
  };

  const openEditModal = (g: SavingsGoal) => {
    setEditing(g);
    setGoalName(g.name);
    setGoalCategory(g.goalCategory || "General Savings");
    setGoalSinking(g.isSinkingFund);
    setGoalLinkedAccountId(g.linkedAccountId ?? "");
    setGoalTarget(String(g.targetAmount));
    setGoalCurrent(String(g.currentAmount));
    setGoalMonthly(g.monthlyTarget != null ? String(g.monthlyTarget) : "");
    setGoalTargetDate(g.targetDate ? g.targetDate.slice(0, 10) : "");
    setGoalColor(g.color || "#4CB587");
  };

  const openPlanner = (g: SavingsGoal) => {
    setPlannerGoal(g);
    setWhatIfMonthly(String(g.monthlyTarget || Math.max(1000, Math.round(Math.max(0, g.targetAmount - g.currentAmount) / 6))));
  };

  return (
    <div className="space-y-4">
      <PageHeading
        title="Savings & Financial Goals"
        subtitle="Track sinking funds, link destination accounts, monitor monthly pace, and project target completion."
        action={
          <button type="button" className="primary-btn" onClick={onAddGoal}>
            <Plus size={15} /> New savings goal
          </button>
        }
      />

      {/* Portfolio KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4 space-y-1.5">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Total Saved</div>
          <div
            className="text-xl font-light text-[var(--income)] tabular-nums truncate"
            title={formatExactCurrency(summary.totalSaved, reportingCurrency, "en-US", hideAmounts)}
          >
            {formatCompactCurrency(summary.totalSaved, reportingCurrency, "en-US", hideAmounts)}
          </div>
          <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
            <div className="h-full rounded-full bg-[#08090B]" style={{ width: `${summary.overallPct}%` }} />
          </div>
        </div>
        <div className="card p-4">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Combined Target</div>
          <div
            className="text-xl font-light text-[var(--ink)] tabular-nums mt-1 truncate"
            title={formatExactCurrency(summary.totalTarget, reportingCurrency, "en-US", hideAmounts)}
          >
            {formatCompactCurrency(summary.totalTarget, reportingCurrency, "en-US", hideAmounts)}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1">
            {summary.completedCount} funded · {summary.activeCount} active ({summary.overallPct.toFixed(0)}%)
          </div>
        </div>
        <div className="card p-4">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Remaining Needed</div>
          <div
            className="text-xl font-light text-[var(--ink)] tabular-nums mt-1 truncate"
            title={formatExactCurrency(summary.remaining, reportingCurrency, "en-US", hideAmounts)}
          >
            {formatCompactCurrency(summary.remaining, reportingCurrency, "en-US", hideAmounts)}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1">Across {visibleBase.length} total goals</div>
        </div>
        <div className="card p-4">
          <div className="text-[11px] font-medium text-[var(--ink-muted)]">Monthly Plan Pace</div>
          <div
            className="text-xl font-bold text-[#111318] tabular-nums mt-1 truncate"
            title={formatExactCurrency(summary.monthlyPlan, reportingCurrency, "en-US", hideAmounts)}
          >
            {formatCompactCurrency(summary.monthlyPlan, reportingCurrency, "en-US", hideAmounts)}
            <span className="text-xs text-[var(--ink-muted)]"> /mo</span>
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1">Scheduled active goal contributions</div>
        </div>
      </div>

      {/* Filter Tabs, Search & Sort */}
      <div className="card p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-full p-1">
          {(
            [
              { id: "all", label: `All (${visibleBase.length})` },
              { id: "goals", label: "Savings Goals" },
              { id: "sinking", label: "Sinking Funds" },
              { id: "completed", label: `Completed (${summary.completedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`px-3 py-1 rounded-full text-xs transition-colors ${
                filterTab === tab.id
                  ? "bg-[var(--brand)] text-white font-semibold"
                  : "text-[#9AA6B0] hover:text-[var(--ink)] font-medium"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[220px]">
          <div className="relative flex-1 w-full sm:w-auto sm:max-w-xs sm:min-w-[170px]">
            <label htmlFor="savings-search-input" className="sr-only">Search goals</label>
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              id="savings-search-input"
              aria-label="Search goals"
              className="field !rounded-full !pl-9 !py-1.5 !text-xs"
              placeholder="Search goal, category, account..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            aria-label="Sort savings goals"
            className="field !w-auto !rounded-full !py-1.5 !px-3.5 !text-xs"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          >
            <option value="pct-desc">Highest Progress %</option>
            <option value="date-asc">Closest Target Date</option>
            <option value="remaining-desc">Largest Remaining</option>
            <option value="target-desc">Largest Target</option>
            <option value="name-asc">Name A–Z</option>
          </select>
        </div>
      </div>

      {filteredGoals.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGoals.map((g) => {
            const pace = computePaceInfo(g);
            const accent = g.color && g.color !== "#13845B" ? g.color : "#4CB587";
            const linkedAccount = accounts.find((a) => a.id === g.linkedAccountId);
            const profileName = profiles.find((p) => p.id === g.profileId)?.name ?? "Profile";

            return (
              <div key={g.id} className="card p-5 space-y-3.5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl grid place-items-center shrink-0"
                        style={{ backgroundColor: "rgba(168, 245, 38, 0.12)", color: accent }}
                      >
                        <PiggyBank size={17} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openPlanner(g)}
                            className="font-semibold text-[var(--ink)] hover:text-[var(--income)] text-left truncate"
                          >
                            {g.name}
                          </button>
                          <StatusPill
                            label={pace.isCompleted ? "Funded" : g.isSinkingFund ? "Sinking" : pace.behindSchedule ? "Behind" : "Active"}
                            tone={pace.isCompleted ? "brand" : pace.behindSchedule ? "warn" : "neutral"}
                          />
                        </div>
                        <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 truncate">
                          {g.goalCategory || "General Savings"} · {profileName}
                          {linkedAccount ? ` · ${linkedAccount.name}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        className="primary-btn !py-1 !px-2.5 !text-xs"
                        onClick={() => openAdjustModal(g, "deposit")}
                      >
                        <Plus size={12} /> Deposit
                      </button>
                      {g.currentAmount > 0 && (
                        <button
                          type="button"
                          className="secondary-btn !py-1 !px-2 !text-xs"
                          title="Withdraw from goal"
                          aria-label={`Withdraw from ${g.name}`}
                          onClick={() => openAdjustModal(g, "withdraw")}
                        >
                          <Minus size={12} />
                        </button>
                      )}
                      <ActionMenu
                        items={[
                          { label: "Goal planner & forecast", onClick: () => openPlanner(g) },
                          { label: "Edit goal & options", onClick: () => openEditModal(g) },
                          ...(onCreateGoal
                            ? [
                                {
                                  label: "Duplicate goal",
                                  onClick: () =>
                                    onCreateGoal({
                                      profileId: g.profileId,
                                      linkedAccountId: g.linkedAccountId ?? null,
                                      name: `${g.name} (Copy)`,
                                      goalCategory: g.goalCategory ?? "General Savings",
                                      isSinkingFund: g.isSinkingFund,
                                      targetAmount: g.targetAmount,
                                      currentAmount: 0,
                                      monthlyTarget: g.monthlyTarget ?? null,
                                      currency: g.currency,
                                      targetDate: g.targetDate ?? null,
                                      color: g.color || "#4CB587",
                                    }),
                                },
                              ]
                            : []),
                          ...(g.currentAmount > 0 && onUpdateGoal
                            ? [
                                {
                                  label: "Reset progress to 0",
                                  onClick: () => onUpdateGoal(g.id, { currentAmount: 0 }),
                                },
                              ]
                            : []),
                          { label: "Delete goal", danger: true, onClick: () => setConfirmDelete(g) },
                        ]}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-xl font-light text-[var(--ink)] tabular-nums">
                        {fmtMoney(g.currentAmount, g.currency, hideAmounts)}{" "}
                        <span className="text-xs font-normal text-[var(--ink-muted)]">
                          / {fmtMoney(g.targetAmount, g.currency, hideAmounts)}
                        </span>
                      </div>
                      <span className="text-xs font-semibold tabular-nums" style={{ color: accent }}>
                        {pace.pct.toFixed(1)}%
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[#E5EAF0] overflow-hidden mt-2">
                      <div className="h-full rounded-full bg-[#08090B]" style={{ width: `${pace.pct}%` }} />
                    </div>
                  </div>
                </div>

                {/* Pace, Remaining & Target Footer */}
                <div className="pt-2.5 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Remaining: <strong className="text-[var(--ink)]">{fmtMoney(pace.remaining, g.currency, hideAmounts)}</strong></span>
                    {g.monthlyTarget ? (
                      <span>· Plan: <strong className="text-[var(--ink)]">{fmtMoney(g.monthlyTarget, g.currency, hideAmounts)}/mo</strong></span>
                    ) : null}
                    {pace.monthsAtPlan && pace.remaining > 0 ? (
                      <span>· ~{pace.monthsAtPlan} mo</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {pace.requiredMonthlyForDate && pace.remaining > 0 && (
                      <span className={pace.behindSchedule ? "text-[#C98854]" : "text-[var(--ink-muted)]"}>
                        Need {formatCompactCurrency(pace.requiredMonthlyForDate, g.currency, "en-US", hideAmounts)}/mo
                      </span>
                    )}
                    {g.targetDate && <span className="text-[var(--ink)]">Target: {fmtDate(g.targetDate)}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-10">
          <EmptyState
            text={
              visibleBase.length
                ? "No savings goals match your current filter or search."
                : "No savings goals created yet. Click New savings goal to start."
            }
          />
        </div>
      )}

      {/* Deposit / Withdraw Modal */}
      {adjustModal && (
        <ModalShell
          title={`${adjustModal.mode === "deposit" ? "Contribute to" : "Withdraw from"} ${adjustModal.goal.name}`}
          subtitle={`Current: ${fmtMoney(adjustModal.goal.currentAmount, adjustModal.goal.currency, hideAmounts)} / ${fmtMoney(adjustModal.goal.targetAmount, adjustModal.goal.currency, hideAmounts)}`}
          onClose={() => setAdjustModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(adjustAmount);
              if (!Number.isFinite(amt) || amt <= 0) return;
              if (adjustModal.mode === "deposit") {
                onContributeGoal(adjustModal.goal, amt, adjustNote.trim() || undefined);
              } else {
                const next = Math.max(0, adjustModal.goal.currentAmount - amt);
                onUpdateGoal?.(adjustModal.goal.id, { currentAmount: next });
              }
              setAdjustModal(null);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-1.5 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-full p-1">
              <button
                type="button"
                onClick={() => setAdjustModal({ ...adjustModal, mode: "deposit" })}
                className={`py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  adjustModal.mode === "deposit" ? "bg-[var(--brand)] text-white" : "text-[#9AA6B0] hover:text-[var(--ink)]"
                }`}
              >
                + Deposit
              </button>
              <button
                type="button"
                disabled={adjustModal.goal.currentAmount <= 0}
                onClick={() => setAdjustModal({ ...adjustModal, mode: "withdraw" })}
                className={`py-1.5 rounded-full text-xs font-semibold transition-colors disabled:opacity-40 ${
                  adjustModal.mode === "withdraw" ? "bg-[#991B1B] text-white" : "text-[#626A75] hover:text-[var(--ink)]"
                }`}
              >
                − Withdraw
              </button>
            </div>

            <div>
              <label htmlFor="goal-adjust-amount" className="label">Amount ({adjustModal.goal.currency})</label>
              <input
                id="goal-adjust-amount"
                className="field tabular-nums text-base font-semibold"
                type="number"
                step="0.01"
                min="0.01"
                max={adjustModal.mode === "withdraw" ? adjustModal.goal.currentAmount : undefined}
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                required
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[1000, 5000, 10000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                    onClick={() => setAdjustAmount(String(preset))}
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
                {adjustModal.mode === "deposit" && adjustModal.goal.monthlyTarget ? (
                  <button
                    type="button"
                    className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                    onClick={() => setAdjustAmount(String(adjustModal.goal.monthlyTarget))}
                  >
                    Monthly ({adjustModal.goal.monthlyTarget.toLocaleString()})
                  </button>
                ) : null}
                {adjustModal.mode === "deposit" && adjustModal.goal.targetAmount > adjustModal.goal.currentAmount && (
                  <button
                    type="button"
                    className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                    onClick={() => setAdjustAmount(String(Math.max(0, adjustModal.goal.targetAmount - adjustModal.goal.currentAmount)))}
                  >
                    Complete Remaining
                  </button>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="goal-adjust-note" className="label">Note (Optional)</label>
              <input
                id="goal-adjust-note"
                className="field"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="e.g. Monthly salary transfer"
              />
            </div>

            {(() => {
              const delta = Number(adjustAmount) || 0;
              const previewVal =
                adjustModal.mode === "deposit"
                  ? adjustModal.goal.currentAmount + delta
                  : Math.max(0, adjustModal.goal.currentAmount - delta);
              const previewPct =
                adjustModal.goal.targetAmount > 0 ? Math.min(100, (previewVal / adjustModal.goal.targetAmount) * 100) : 0;
              return (
                <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--line)] p-3 text-xs flex items-center justify-between">
                  <span className="text-[var(--ink-muted)]">Projected Balance</span>
                  <span className="font-semibold text-[var(--income)] tabular-nums">
                    {fmtMoney(previewVal, adjustModal.goal.currency, hideAmounts)} ({previewPct.toFixed(1)}%)
                  </span>
                </div>
              );
            })()}

            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setAdjustModal(null)}>Cancel</button>
              <button type="submit" className="primary-btn">
                {adjustModal.mode === "deposit" ? "Confirm Contribution" : "Confirm Withdrawal"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Goal Forecast & What-If Planner Modal */}
      {plannerGoal && (
        <ModalShell
          title={`Goal Planner — ${plannerGoal.name}`}
          subtitle="Milestones, pace requirements, and interactive timeline simulator."
          onClose={() => setPlannerGoal(null)}
        >
          {(() => {
            const pace = computePaceInfo(plannerGoal);
            const simMonthly = Math.max(1, Number(whatIfMonthly) || 1);
            const simMonths = pace.remaining > 0 ? Math.ceil(pace.remaining / simMonthly) : 0;
            const projDate = new Date();
            projDate.setMonth(projDate.getMonth() + simMonths);
            const linkedAccount = accounts.find((a) => a.id === plannerGoal.linkedAccountId);

            return (
              <div className="space-y-4 text-xs">
                <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--line)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[var(--ink-muted)]">Saved / Target</div>
                      <div className="text-xl font-light text-[var(--ink)] tabular-nums mt-0.5">
                        {fmtMoney(plannerGoal.currentAmount, plannerGoal.currency, hideAmounts)}{" "}
                        <span className="text-xs text-[var(--ink-muted)]">
                          / {fmtMoney(plannerGoal.targetAmount, plannerGoal.currency, hideAmounts)}
                        </span>
                      </div>
                    </div>
                    <StatusPill label={`${pace.pct.toFixed(1)}%`} tone={pace.isCompleted ? "brand" : "neutral"} />
                  </div>

                  {/* Milestones */}
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#26323B]">
                    {[25, 50, 75, 100].map((mark) => {
                      const hit = pace.pct >= mark;
                      return (
                        <div
                          key={mark}
                          className={`rounded-xl p-2 text-center border ${
                            hit
                              ? "bg-[#111318] border-[#111318] text-white"
                              : "bg-[var(--surface-subtle)] border-[var(--line)] text-[var(--ink-muted)]"
                          }`}
                        >
                          <div className="font-semibold">{mark}%</div>
                          <div className="text-[10px] mt-0.5">{hit ? "Reached" : "Pending"}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Details */}
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--line)] p-3">
                  <div>
                    <span className="text-[var(--ink-muted)] block">Category</span>
                    <strong className="text-[var(--ink)]">{plannerGoal.goalCategory || "General Savings"}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--ink-muted)] block">Linked Account</span>
                    <strong className="text-[var(--ink)]">{linkedAccount ? linkedAccount.name : "Not linked"}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--ink-muted)] block">Target Date</span>
                    <strong className="text-[var(--ink)]">{plannerGoal.targetDate ? fmtDate(plannerGoal.targetDate) : "Flexible"}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--ink-muted)] block">Required Pace</span>
                    <strong className="text-[var(--income)]">
                      {pace.requiredMonthlyForDate && pace.remaining > 0
                        ? `${fmtMoney(pace.requiredMonthlyForDate, plannerGoal.currency, hideAmounts)}/mo`
                        : "On pace"}
                    </strong>
                  </div>
                </div>

                {/* What-If Simulator */}
                <div className="rounded-xl bg-[var(--surface-elevated)] border border-[var(--line)] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                    <Calculator size={14} className="text-[var(--income)]" />
                    <span>What-If Monthly Savings Simulator</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label htmlFor="goal-whatif-monthly" className="block text-[11px] text-[var(--ink-muted)] mb-1">
                        Monthly Contribution ({plannerGoal.currency})
                      </label>
                      <input
                        id="goal-whatif-monthly"
                        className="field !py-1.5 !text-xs tabular-nums"
                        type="number"
                        min="1"
                        step="100"
                        value={whatIfMonthly}
                        onChange={(e) => setWhatIfMonthly(e.target.value)}
                      />
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-[var(--ink-muted)]">Estimated Completion</div>
                      <div className="text-sm font-semibold text-[var(--income)] mt-0.5">
                        {pace.remaining <= 0
                          ? "Completed!"
                          : `${simMonths} mo (${projDate.toLocaleDateString("en-US", { month: "short", year: "numeric" })})`}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      const g = plannerGoal;
                      setPlannerGoal(null);
                      openEditModal(g);
                    }}
                  >
                    Edit Goal
                  </button>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => {
                      const g = plannerGoal;
                      setPlannerGoal(null);
                      openAdjustModal(g, "deposit");
                    }}
                  >
                    <Plus size={13} /> Contribute Now
                  </button>
                </div>
              </div>
            );
          })()}
        </ModalShell>
      )}

      {/* Full Edit Goal Modal */}
      {editing && (
        <ModalShell title={`Edit Goal — ${editing.name}`} onClose={() => setEditing(null)}>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!goalName.trim()) return;
              onUpdateGoal?.(editing.id, {
                name: goalName.trim(),
                goalCategory,
                isSinkingFund: goalSinking,
                linkedAccountId: goalLinkedAccountId || null,
                targetAmount: Math.max(1, Number(goalTarget) || editing.targetAmount),
                currentAmount: Math.max(0, Number(goalCurrent) || 0),
                monthlyTarget: goalMonthly ? Math.max(0, Number(goalMonthly)) : null,
                targetDate: goalTargetDate || null,
                color: goalColor,
              });
              setEditing(null);
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="edit-goal-name" className="label">Goal Name</label>
              <input id="edit-goal-name" className="field" value={goalName} onChange={(e) => setGoalName(e.target.value)} required />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-goal-cat" className="label">Category</label>
                <select id="edit-goal-cat" className="field" value={goalCategory} onChange={(e) => setGoalCategory(e.target.value)}>
                  {GOAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-goal-account" className="label">Linked Account (Optional)</label>
                <select
                  id="edit-goal-account"
                  className="field"
                  value={goalLinkedAccountId}
                  onChange={(e) => setGoalLinkedAccountId(e.target.value)}
                >
                  <option value="">No linked account</option>
                  {accounts.filter((a) => !a.isArchived).map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-goal-target" className="label">Target Amount</label>
                <input
                  id="edit-goal-target"
                  className="field tabular-nums"
                  type="number"
                  step="0.01"
                  min="1"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-goal-current" className="label">Saved Balance</label>
                <input
                  id="edit-goal-current"
                  className="field tabular-nums"
                  type="number"
                  step="0.01"
                  min="0"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-goal-monthly" className="label">Monthly Target (Optional)</label>
                <input
                  id="edit-goal-monthly"
                  className="field tabular-nums"
                  type="number"
                  step="0.01"
                  min="0"
                  value={goalMonthly}
                  onChange={(e) => setGoalMonthly(e.target.value)}
                  placeholder="25000"
                />
              </div>
              <div>
                <label htmlFor="edit-goal-date" className="label">Target Date (Optional)</label>
                <input
                  id="edit-goal-date"
                  className="field"
                  type="date"
                  value={goalTargetDate}
                  onChange={(e) => setGoalTargetDate(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={goalSinking}
                  onChange={(e) => setGoalSinking(e.target.checked)}
                />
                <span>Treat as Sinking Fund</span>
              </label>

              <div className="flex items-center gap-1.5">
                {GOAL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select accent color ${c}`}
                    onClick={() => setGoalColor(c)}
                    className={`w-6 h-6 rounded-full border-2 ${goalColor === c ? "border-white scale-110" : "border-transparent"}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="secondary-btn" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Goal</button>
            </div>
          </form>
        </ModalShell>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete goal "${confirmDelete.name}"?`}
          message="Deletes the savings target record. Account balances and transactions remain untouched."
          confirmLabel="Delete Goal"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            onDeleteGoal?.(confirmDelete.id);
            setConfirmDelete(null);
          }}
        />
      )}
    </div>
  );
}
