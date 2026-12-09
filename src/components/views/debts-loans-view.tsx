"use client";

import { FormEvent, useMemo, useState } from "react";
import { HandCoins, Plus, Search, User } from "lucide-react";
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  MetricCard,
  ModalShell,
  PageHeading,
  StatusPill,
} from "@/components/ui/primitives";
import { computeDebtLoanAnalytics, effectiveDebtLoanStatus } from "@/lib/finance/people-ledger";
import type { Account, Debt, DebtPayment, FinanceProfile, Loan, LoanPayment, Person } from "@/lib/finance/types";

interface DebtsLoansViewProps {
  profiles: FinanceProfile[];
  accounts: Account[];
  people: Person[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  visibleProfileIds: string[];
  reportingCurrency: string;
  hideAmounts: boolean;
  onAddDebt: () => void;
  onAddLoan: () => void;
  onPayDebt: (debt: Debt) => void;
  onSettleDebt: (debt: Debt) => void;
  onForgiveDebt: (debt: Debt) => void;
  onUpdateDebt?: (id: string, patch: Partial<Debt>) => void;
  onDeleteDebt?: (id: string) => void;
  onPayLoan: (loan: Loan) => void;
  onSettleLoan: (loan: Loan) => void;
  onForgiveLoan: (loan: Loan) => void;
  onUpdateLoan?: (id: string, patch: Partial<Loan>) => void;
  onDeleteLoan?: (id: string) => void;
  onOpenPerson: (personId: string) => void;
}

export function DebtsLoansView(props: DebtsLoansViewProps) {
  const {
    profiles,
    accounts,
    people,
    debts,
    debtPayments,
    loans,
    loanPayments,
    visibleProfileIds,
    reportingCurrency,
    hideAmounts,
    onAddDebt,
    onAddLoan,
    onPayDebt,
    onSettleDebt,
    onForgiveDebt,
    onUpdateDebt,
    onDeleteDebt,
    onPayLoan,
    onSettleLoan,
    onForgiveLoan,
    onUpdateLoan,
    onDeleteLoan,
    onOpenPerson,
  } = props;

  const [filter, setFilter] = useState<"all" | "lent" | "borrowed" | "overdue" | "settled">("all");
  const [search, setSearch] = useState("");
  const [detailTarget, setDetailTarget] = useState<{ kind: "debt" | "loan"; id: string } | null>(null);
  const [editTarget, setEditTarget] = useState<{ kind: "debt" | "loan"; record: Debt | Loan } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: "debt" | "loan"; record: Debt | Loan } | null>(null);

  const [editDesc, setEditDesc] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editSchedule, setEditSchedule] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const today = new Date().toISOString().slice(0, 10);

  const stats = useMemo(
    () => computeDebtLoanAnalytics(debts, loans, visibleProfileIds, today),
    [debts, loans, visibleProfileIds, today],
  );

  const combined = useMemo(() => {
    const q = search.trim().toLowerCase();
    const dRows = debts
      .filter((d) => visibleProfileIds.includes(d.profileId))
      .map((d) => ({
        kind: "debt" as const,
        record: d,
        status: d.status === "forgiven" || d.status === "closed" ? d.status : effectiveDebtLoanStatus(d, today),
        payments: debtPayments.filter((p) => p.debtId === d.id),
      }));

    const lRows = loans
      .filter((l) => visibleProfileIds.includes(l.profileId))
      .map((l) => ({
        kind: "loan" as const,
        record: l,
        status: l.status === "forgiven" || l.status === "closed" ? l.status : effectiveDebtLoanStatus(l, today),
        payments: loanPayments.filter((p) => p.loanId === l.id),
      }));

    return [...lRows, ...dRows]
      .filter((row) => {
        if (filter === "lent" && row.kind !== "loan") return false;
        if (filter === "borrowed" && row.kind !== "debt") return false;
        if (filter === "overdue" && row.status !== "overdue") return false;
        if (filter === "settled" && row.status !== "settled" && row.status !== "forgiven" && row.status !== "closed") return false;
        if (!q) return true;
        const pName = people.find((p) => p.id === row.record.personId)?.name ?? "";
        return `${row.record.description} ${pName} ${row.record.notes ?? ""}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.record.issueDate.localeCompare(a.record.issueDate));
  }, [debts, loans, debtPayments, loanPayments, visibleProfileIds, people, filter, search, today]);

  const openEdit = (kind: "debt" | "loan", record: Debt | Loan) => {
    setEditTarget({ kind, record });
    setEditDesc(record.description);
    setEditDueDate(record.dueDate ? record.dueDate.slice(0, 10) : "");
    setEditSchedule(record.repaymentSchedule);
    setEditNotes(record.notes ?? "");
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const patch = {
      description: editDesc.trim(),
      dueDate: editDueDate || null,
      repaymentSchedule: editSchedule.trim() || "Flexible",
      notes: editNotes.trim() || null,
    };
    if (editTarget.kind === "debt") onUpdateDebt?.(editTarget.record.id, patch);
    else onUpdateLoan?.(editTarget.record.id, patch);
    setEditTarget(null);
  };

  const activeDetail = detailTarget
    ? combined.find((x) => x.kind === detailTarget.kind && x.record.id === detailTarget.id) ?? null
    : null;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Debts & Loans Ledger"
        subtitle="Track money borrowed and lent against people contacts, linked profiles, and repayment history."
        action={
          <div className="flex flex-wrap gap-2">
            <button className="secondary-btn" onClick={onAddDebt}><Plus size={15} /> Record borrowed</button>
            <button className="primary-btn" onClick={onAddLoan}><Plus size={15} /> Record lent</button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard label="Owed to me (Lent)" value={fmtMoney(stats.totalLentOutstanding, reportingCurrency, hideAmounts)} icon={HandCoins} note={`Principal: ${fmtMoney(stats.totalLentPrincipal, reportingCurrency, hideAmounts)}`} tone="teal" />
        <MetricCard label="I owe (Borrowed)" value={fmtMoney(stats.totalBorrowedOutstanding, reportingCurrency, hideAmounts)} icon={HandCoins} note={`Principal: ${fmtMoney(stats.totalBorrowedPrincipal, reportingCurrency, hideAmounts)}`} tone="coral" />
        <MetricCard label="Net debt/loan position" value={fmtMoney(stats.netPosition, reportingCurrency, hideAmounts)} icon={HandCoins} note={stats.netPosition >= 0 ? "Net receivable" : "Net payable"} tone="blue" />
        <MetricCard label="Overdue & settled" value={`${stats.overdueDebtsCount + stats.overdueLoansCount} overdue`} icon={HandCoins} note={`${stats.settledCount} settled`} tone="orange" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All records"],
              ["lent", "Money I lent"],
              ["borrowed", "Money I borrowed"],
              ["overdue", "Overdue"],
              ["settled", "Settled / Closed"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={`secondary-btn ${filter === id ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <label htmlFor="debts-loans-search" className="sr-only">Search debts and loans</label>
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            id="debts-loans-search"
            aria-label="Search debts and loans"
            className="field !pl-8 !py-1.5 !text-xs"
            placeholder="Search person or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {combined.length ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {combined.map(({ kind, record, status, payments }) => {
            const person = people.find((p) => p.id === record.personId);
            const prof = profiles.find((p) => p.id === record.profileId);
            const acc = accounts.find((a) => a.id === record.accountId);
            const paidPct = record.principal > 0 ? Math.min(100, ((record.principal - record.outstanding) / record.principal) * 100) : 0;

            return (
              <div key={record.id} className="card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#626A75]">
                        {kind === "loan" ? "Lent to" : "Borrowed from"}
                      </span>
                      <button className="text-sm font-bold text-[#111318] hover:underline inline-flex items-center gap-1" onClick={() => person && onOpenPerson(person.id)}>
                        <User size={13} /> {person?.name ?? "Contact"}
                      </button>
                      <span
                        className={`text-[11px] font-medium capitalize ${
                          status === "overdue" ? "text-[#991B1B]" : "text-[#626A75]"
                        }`}
                      >
                        · {status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--ink)] mt-1.5 font-medium">
                      {record.description || (kind === "loan" ? "Personal loan" : "Borrowed funds")}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="text-right">
                      <div className="text-lg font-bold text-[var(--ink)] tabular-nums">{fmtMoney(record.outstanding, record.currency, hideAmounts)}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">of {fmtMoney(record.principal, record.currency, hideAmounts)}</div>
                    </div>
                    <ActionMenu
                      items={[
                        { label: "View details & history", onClick: () => setDetailTarget({ kind, id: record.id }) },
                        { label: "Edit details", onClick: () => openEdit(kind, record) },
                        ...(record.outstanding > 0 && status !== "forgiven"
                          ? [
                              {
                                label: kind === "debt" ? "Record payment" : "Record collection",
                                onClick: () => (kind === "debt" ? onPayDebt(record as Debt) : onPayLoan(record as Loan)),
                              },
                              {
                                label: "Mark settled in full",
                                onClick: () => (kind === "debt" ? onSettleDebt(record as Debt) : onSettleLoan(record as Loan)),
                              },
                              {
                                label: "Forgive balance",
                                onClick: () => (kind === "debt" ? onForgiveDebt(record as Debt) : onForgiveLoan(record as Loan)),
                              },
                            ]
                          : []),
                        { label: "Delete record", danger: true, onClick: () => setDeleteTarget({ kind, record }) },
                      ]}
                    />
                  </div>
                </div>

                <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
                  <div className="h-full bg-[#08090B] rounded-full" style={{ width: `${paidPct}%` }} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-[var(--ink-muted)] bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-2.5">
                  <div><div>Profile</div><div className="font-medium text-[var(--ink)]">{prof?.name ?? "—"}</div></div>
                  <div><div>Account</div><div className="font-medium text-[var(--ink)]">{acc?.name ?? "Unlinked"}</div></div>
                  <div>
                    <div>Issued</div>
                    <div className="font-medium text-[var(--ink)]">
                      {record.repaymentSchedule?.toLowerCase().includes("unknown") ||
                      record.notes?.toLowerCase().includes("original transaction date unknown")
                        ? "Unknown (Opening Adj.)"
                        : fmtDate(record.issueDate)}
                    </div>
                  </div>
                  <div>
                    <div>Due</div>
                    <div className={`font-medium ${status === "overdue" ? "text-[#991B1B]" : "text-[var(--ink)]"}`}>
                      {record.dueDate ? fmtDate(record.dueDate) : "No due date"}
                    </div>
                  </div>
                </div>

                {payments.length > 0 && (
                  <div className="border-t border-[var(--line)] pt-3 space-y-1.5">
                    <div className="text-xs font-medium text-[var(--ink-muted)]">
                      Payment history ({payments.length})
                    </div>
                    {payments.slice(0, 3).map((pmt) => (
                      <div key={pmt.id} className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                        <span>{fmtDate(pmt.occurredAt)} {pmt.note ? `· ${pmt.note}` : ""}</span>
                        <span className="font-semibold text-[var(--ink)] tabular-nums">{fmtMoney(pmt.amount, record.currency, hideAmounts)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-10"><EmptyState text="No debt or loan records match this filter." /></div>
      )}

      {/* Detail Modal */}
      {activeDetail && (
        <ModalShell
          title={activeDetail.record.description || (activeDetail.kind === "loan" ? "Loan Details" : "Debt Details")}
          subtitle={`${activeDetail.kind === "loan" ? "Receivable from" : "Payable to"} ${people.find((p) => p.id === activeDetail.record.personId)?.name ?? "Contact"}`}
          onClose={() => setDetailTarget(null)}
          wide
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] p-3">
              <div><span className="text-[var(--ink-muted)] block">Principal</span><strong className="text-sm">{fmtMoney(activeDetail.record.principal, activeDetail.record.currency, hideAmounts)}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Outstanding</span><strong className="text-sm text-[var(--income)]">{fmtMoney(activeDetail.record.outstanding, activeDetail.record.currency, hideAmounts)}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Schedule</span><strong>{activeDetail.record.repaymentSchedule}</strong></div>
            </div>
            <div>
              <h4 className="font-semibold text-[var(--ink)] mb-2">Full Repayment History ({activeDetail.payments.length})</h4>
              {activeDetail.payments.length > 0 ? (
                <div className="divide-y divide-[#E1E5EA] border border-[var(--line)] rounded-lg">
                  {activeDetail.payments.map((p) => (
                    <div key={p.id} className="px-3 py-2 flex justify-between">
                      <span>{fmtDate(p.occurredAt)} {p.note ? `· ${p.note}` : ""}</span>
                      <strong className="tabular-nums">{fmtMoney(p.amount, activeDetail.record.currency, hideAmounts)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[var(--ink-muted)]">No repayments recorded yet.</p>
              )}
            </div>
            <div className="flex justify-end">
              <button type="button" className="secondary-btn" onClick={() => setDetailTarget(null)}>Close</button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Edit Modal */}
      {editTarget && (
        <ModalShell title={`Edit ${editTarget.kind === "loan" ? "Loan" : "Debt"}`} onClose={() => setEditTarget(null)}>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div>
              <label className="label">Description</label>
              <input className="field" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Due Date</label>
                <input className="field" type="date" value={editDueDate} onChange={(e) => setEditDueDate(e.target.value)} />
              </div>
              <div>
                <label className="label">Repayment Schedule</label>
                <input className="field" value={editSchedule} onChange={(e) => setEditSchedule(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="label">Notes</label>
              <input className="field" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setEditTarget(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Changes</button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Safe Delete Confirmation */}
      {deleteTarget && (
        <ConfirmDialog
          title={`Delete "${deleteTarget.record.description || deleteTarget.kind}"?`}
          message="Removes this obligation record permanently without deleting historical bank transactions."
          confirmLabel="Delete Record"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteTarget.kind === "debt") onDeleteDebt?.(deleteTarget.record.id);
            else onDeleteLoan?.(deleteTarget.record.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
}
