"use client";

import { useMemo, useState } from "react";
import { Archive, ArrowLeft, Mail, MapPin, Phone, Plus, Search, User } from "lucide-react";
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  MetricCard,
  PageHeading,
  StatusPill,
} from "@/components/ui/primitives";
import { computePersonLedgerSummary } from "@/lib/finance/people-ledger";
import type { Debt, DebtPayment, Loan, LoanPayment, Person } from "@/lib/finance/types";

interface PeopleViewProps {
  people: Person[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  reportingCurrency: string;
  hideAmounts: boolean;
  focusedPersonId: string | null;
  onFocusPerson: (id: string | null) => void;
  onAddPerson: () => void;
  onEditPerson: (p: Person) => void;
  onArchivePerson: (p: Person) => void;
  onDeletePerson: (id: string) => void;
  onRecordDebtForPerson: (personId: string) => void;
  onRecordLoanForPerson: (personId: string) => void;
}

export function PeopleView(props: PeopleViewProps) {
  const {
    people,
    debts,
    debtPayments,
    loans,
    loanPayments,
    reportingCurrency,
    hideAmounts,
    focusedPersonId,
    onFocusPerson,
    onAddPerson,
    onEditPerson,
    onArchivePerson,
    onDeletePerson,
    onRecordDebtForPerson,
    onRecordLoanForPerson,
  } = props;

  const [relFilter, setRelFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Person | null>(null);

  const initialsOf = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "P";

  const summaries = useMemo(
    () => people.map((p) => computePersonLedgerSummary(p, debts, debtPayments, loans, loanPayments)),
    [people, debts, debtPayments, loans, loanPayments],
  );

  const focusedSummary = focusedPersonId ? summaries.find((s) => s.person.id === focusedPersonId) ?? null : null;

  if (focusedSummary) {
    const s = focusedSummary;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button className="secondary-btn" onClick={() => onFocusPerson(null)}><ArrowLeft size={15} /> All people</button>
            <div>
              <div className="flex items-baseline gap-2.5">
                <h1 className="text-2xl font-bold text-[var(--ink)]">{s.person.name}</h1>
                <span className="text-xs font-medium text-[#626A75] capitalize">
                  {s.person.relationship.replaceAll("_", " ")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-muted)] mt-1">
                {s.person.phone && <span className="inline-flex items-center gap-1"><Phone size={12} /> {s.person.phone}</span>}
                {s.person.email && <span className="inline-flex items-center gap-1"><Mail size={12} /> {s.person.email}</span>}
                {s.person.address && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {s.person.address}</span>}
                {s.person.notes && <span>{s.person.notes}</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="primary-btn" onClick={() => onRecordLoanForPerson(s.person.id)}><Plus size={14} /> Add Debt / Loan</button>
            <ActionMenu
              items={[
                { label: "Record money borrowed", onClick: () => onRecordDebtForPerson(s.person.id) },
                { label: "Record money lent", onClick: () => onRecordLoanForPerson(s.person.id) },
                { label: "Edit contact", onClick: () => onEditPerson(s.person) },
                { label: s.person.isArchived ? "Restore contact" : "Archive contact", onClick: () => onArchivePerson(s.person) },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          <MetricCard label="Total borrowed" value={fmtMoney(s.totalBorrowed, reportingCurrency, hideAmounts)} icon={User} note={`Repaid: ${fmtMoney(s.totalPaid, reportingCurrency, hideAmounts)}`} />
          <MetricCard label="Total lent" value={fmtMoney(s.totalLent, reportingCurrency, hideAmounts)} icon={User} note={`Received: ${fmtMoney(s.totalReceived, reportingCurrency, hideAmounts)}`} />
          <MetricCard label="Outstanding payable" value={fmtMoney(s.outstandingBorrowed, reportingCurrency, hideAmounts)} icon={User} note="You owe them" />
          <MetricCard label="Outstanding receivable" value={fmtMoney(s.outstandingLent, reportingCurrency, hideAmounts)} icon={User} note="They owe you" />
          <MetricCard label="Net outstanding" value={fmtMoney(s.netOutstanding, reportingCurrency, hideAmounts)} icon={User} note={s.netOutstanding >= 0 ? "Net receivable" : "Net payable"} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="card p-5 space-y-3">
            <h2 className="font-bold text-sm text-[var(--ink)]">Records ({s.debts.length + s.loans.length})</h2>
            {s.debts.length + s.loans.length > 0 ? (
              <div className="divide-y divide-[#E1E5EA]">
                {s.loans.map((l) => (
                  <div key={l.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <StatusPill label="Lent" tone="brand" />
                        <span className="font-semibold text-sm text-[var(--ink)]">{l.description || "Loan"}</span>
                        <StatusPill label={l.status.replace("_", " ")} tone={l.status === "overdue" ? "danger" : "neutral"} />
                      </div>
                      <div className="text-[var(--ink-muted)] mt-1">Issued {fmtDate(l.issueDate)} {l.dueDate ? `· Due ${fmtDate(l.dueDate)}` : ""}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-sm">{fmtMoney(l.outstanding, l.currency, hideAmounts)}</div>
                      <div className="text-[var(--ink-muted)]">of {fmtMoney(l.principal, l.currency, hideAmounts)}</div>
                    </div>
                  </div>
                ))}
                {s.debts.map((d) => (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <StatusPill label="Borrowed" tone="neutral" />
                        <span className="font-semibold text-sm text-[var(--ink)]">{d.description || "Debt"}</span>
                        <StatusPill label={d.status.replace("_", " ")} tone={d.status === "overdue" ? "danger" : "neutral"} />
                      </div>
                      <div className="text-[var(--ink-muted)] mt-1">Issued {fmtDate(d.issueDate)} {d.dueDate ? `· Due ${fmtDate(d.dueDate)}` : ""}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-sm">{fmtMoney(d.outstanding, d.currency, hideAmounts)}</div>
                      <div className="text-[var(--ink-muted)]">of {fmtMoney(d.principal, d.currency, hideAmounts)}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="No debts or loans with this contact yet." />
            )}
          </section>

          <section className="card p-5 space-y-3">
            <h2 className="font-bold text-sm text-[var(--ink)]">Complete Payment Ledger ({s.paymentHistory.length})</h2>
            {s.paymentHistory.length ? (
              <div className="divide-y divide-[#E1E5EA]">
                {s.paymentHistory.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{p.kind === "loan_payment" ? "Received from" : "Paid to"} {s.person.name}</div>
                      <div className="text-[var(--ink-muted)]">{p.description} · {fmtDate(p.occurredAt)} {p.note ? `· ${p.note}` : ""}</div>
                    </div>
                    <div className={`font-bold text-sm ${p.kind === "loan_payment" ? "text-[var(--income)]" : "text-[var(--ink)]"}`}>
                      {p.kind === "loan_payment" ? "+" : "−"}{fmtMoney(p.amount, p.currency, hideAmounts)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="No payments recorded yet." />
            )}
          </section>
        </div>
      </div>
    );
  }

  const filtered = summaries.filter((s) => {
    if (showArchived ? !s.person.isArchived : Boolean(s.person.isArchived)) return false;
    if (relFilter !== "all" && s.person.relationship !== relFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${s.person.name} ${s.person.phone ?? ""} ${s.person.email ?? ""} ${s.person.address ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <PageHeading
        title="People & Contacts"
        subtitle="Contacts strictly for debt & loan tracking (no application logins or external access)."
        action={
          <div className="flex gap-2">
            <button className="secondary-btn" onClick={() => setShowArchived(!showArchived)}>
              <Archive size={14} /> {showArchived ? "Active" : "Archived"}
            </button>
            <button className="primary-btn" onClick={onAddPerson}><Plus size={15} /> Add person</button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["borrower", "Borrower"],
              ["lender", "Lender"],
              ["customer", "Customer"],
              ["supplier", "Supplier"],
              ["friend", "Friend"],
              ["family", "Family"],
              ["business_contact", "Business"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              className={`secondary-btn !py-1.5 !text-xs ${relFilter === val ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
              onClick={() => setRelFilter(val)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <label htmlFor="people-contacts-search" className="sr-only">Search contacts</label>
          <Search size={13} className="absolute left-3 top-2.5 text-[var(--ink-muted)]" />
          <input
            id="people-contacts-search"
            aria-label="Search contacts"
            className="field !pl-8 !py-1.5 !text-xs"
            placeholder="Search contacts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <div key={s.person.id} className="card p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => onFocusPerson(s.person.id)} className="flex items-center gap-3 text-left min-w-0 group">
                    {s.person.avatarUrl ? (
                      <img src={s.person.avatarUrl} alt={s.person.name} className="w-10 h-10 rounded-full object-cover border border-[var(--line)] shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#111318] text-white font-bold text-xs grid place-items-center shrink-0">
                        {initialsOf(s.person.name)}
                      </div>
                    )}
                      <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-[#111318] group-hover:underline truncate">
                        {s.person.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-[#626A75] capitalize">
                        <span>{s.person.relationship.replaceAll("_", " ")}</span>
                        {s.overdueCount > 0 && (
                          <span className="text-[11px] font-medium text-[#991B1B] normal-case">
                            · {s.overdueCount} overdue
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  <ActionMenu
                    items={[
                      { label: "Open full ledger", onClick: () => onFocusPerson(s.person.id) },
                      { label: "Edit contact", onClick: () => onEditPerson(s.person) },
                      { label: s.person.isArchived ? "Restore" : "Archive", onClick: () => onArchivePerson(s.person) },
                      { label: "Delete", danger: true, onClick: () => setDeleteTarget(s.person) },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-3 mt-4">
                  <div>
                    <div className="text-[var(--ink-muted)]">Borrowed / Paid</div>
                    <div className="font-semibold text-[var(--ink)]">{fmtMoney(s.totalBorrowed, reportingCurrency, hideAmounts)} / {fmtMoney(s.totalPaid, reportingCurrency, hideAmounts)}</div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">Lent / Received</div>
                    <div className="font-semibold text-[#111318]">{fmtMoney(s.totalLent, reportingCurrency, hideAmounts)} / {fmtMoney(s.totalReceived, reportingCurrency, hideAmounts)}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs mt-3">
                  <span className="text-[var(--ink-muted)]">Net outstanding</span>
                  <span className="font-bold text-sm text-[var(--ink)]">{fmtMoney(s.netOutstanding, reportingCurrency, hideAmounts)}</span>
                </div>
              </div>

              <button className="secondary-btn w-full !py-1.5 !text-xs" onClick={() => onFocusPerson(s.person.id)}>
                Open full ledger
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="card p-10"><EmptyState text="No contacts match this view." /></div>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete "${deleteTarget.name}"?`}
          message={
            debts.some((d) => d.personId === deleteTarget.id) || loans.some((l) => l.personId === deleteTarget.id)
              ? `"${deleteTarget.name}" has linked debt or loan records. Archive them instead or remove linked records first.`
              : `Delete "${deleteTarget.name}" from your contacts directory?`
          }
          confirmLabel="Delete contact"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            onDeletePerson(deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
}
