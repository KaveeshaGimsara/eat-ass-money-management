"use client";

import { FormEvent, useMemo, useState } from "react";
import { CalendarClock, Landmark, Plus, TrendingUp } from "lucide-react";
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
import { computeFixedDepositSummary } from "@/lib/finance/interest-engine";
import type {
  Account,
  FixedDeposit,
  FixedDepositContribution,
  FixedDepositRateChange,
  Investment,
  InvestmentTransaction,
} from "@/lib/finance/types";

interface InvestmentsViewProps {
  investments: Investment[];
  investmentTransactions: InvestmentTransaction[];
  fixedDeposits: FixedDeposit[];
  fixedDepositContributions: FixedDepositContribution[];
  fixedDepositRateHistory: FixedDepositRateChange[];
  accounts: Account[];
  visibleProfileIds: string[];
  reportingCurrency: string;
  hideAmounts: boolean;
  onAddInvestment: () => void;
  onRecordTrade: (inv: Investment) => void;
  onUpdateInvestment?: (id: string, patch: Partial<Investment>) => void;
  onDeleteInvestment?: (id: string) => void;
  onAddFixedDeposit: (isRecurring: boolean) => void;
  onChangeFdRate: (fd: FixedDeposit) => void;
  onContributeFd: (fd: FixedDeposit) => void;
  onEarlyWithdrawFd: (fd: FixedDeposit) => void;
  onUpdateFixedDeposit?: (id: string, patch: Partial<FixedDeposit>) => void;
  onDeleteFixedDeposit?: (id: string) => void;
}

export function InvestmentsView({
  investments,
  investmentTransactions,
  fixedDeposits,
  fixedDepositContributions,
  fixedDepositRateHistory,
  accounts,
  visibleProfileIds,
  reportingCurrency,
  hideAmounts,
  onAddInvestment,
  onRecordTrade,
  onUpdateInvestment,
  onDeleteInvestment,
  onAddFixedDeposit,
  onChangeFdRate,
  onContributeFd,
  onEarlyWithdrawFd,
  onUpdateFixedDeposit,
  onDeleteFixedDeposit,
}: InvestmentsViewProps) {
  const [subTab, setSubTab] = useState<"deposits" | "investments">("deposits");
  const [fdFilter, setFdFilter] = useState<"all" | "lump" | "recurring">("all");
  const [detailFd, setDetailFd] = useState<FixedDeposit | null>(null);
  const [editFd, setEditFd] = useState<FixedDeposit | null>(null);
  const [deleteFd, setDeleteFd] = useState<FixedDeposit | null>(null);

  const [editInv, setEditInv] = useState<Investment | null>(null);
  const [deleteInv, setDeleteInv] = useState<Investment | null>(null);

  const [fdNameDraft, setFdNameDraft] = useState("");
  const [fdBankDraft, setFdBankDraft] = useState("");
  const [fdDocDraft, setFdDocDraft] = useState("");
  const [fdNotesDraft, setFdNotesDraft] = useState("");

  const [invPriceDraft, setInvPriceDraft] = useState("");
  const [invNotesDraft, setInvNotesDraft] = useState("");

  const visibleFds = useMemo(
    () =>
      fixedDeposits.filter((fd) => {
        if (!visibleProfileIds.includes(fd.profileId)) return false;
        if (fdFilter === "lump") return !fd.isRecurring;
        if (fdFilter === "recurring") return fd.isRecurring;
        return true;
      }),
    [fixedDeposits, visibleProfileIds, fdFilter],
  );

  const fdSummaries = useMemo(
    () =>
      visibleFds.map((fd) => ({
        fd,
        summary: computeFixedDepositSummary(fd, fixedDepositRateHistory, fixedDepositContributions),
      })),
    [visibleFds, fixedDepositRateHistory, fixedDepositContributions],
  );

  const totalFdPrincipal = fdSummaries.reduce((s, x) => s + x.summary.totalPrincipalContributed, 0);
  const totalFdInterestToDate = fdSummaries.reduce((s, x) => s + x.summary.interestEarnedToDate, 0);
  const totalFdMaturityEst = fdSummaries.reduce((s, x) => s + x.summary.totalMaturityValueEstimate, 0);
  const totalFdMonthlyEst = fdSummaries.reduce((s, x) => s + x.summary.monthlyInterestEstimate, 0);

  const visibleInvs = investments.filter((i) => visibleProfileIds.includes(i.profileId));
  const totalCost = visibleInvs.reduce((s, i) => s + i.quantity * i.averageCost, 0);
  const totalValue = visibleInvs.reduce((s, i) => s + i.quantity * i.currentPrice, 0);
  const unrealizedPnl = totalValue - totalCost;
  const visibleIds = new Set(visibleInvs.map((i) => i.id));
  const realizedPnl = investmentTransactions
    .filter((t) => visibleIds.has(t.investmentId))
    .reduce((s, t) => s + t.realizedPnl, 0);

  const openEditFd = (fd: FixedDeposit) => {
    setEditFd(fd);
    setFdNameDraft(fd.depositName);
    setFdBankDraft(fd.bankName);
    setFdDocDraft(fd.documentName ?? "");
    setFdNotesDraft(fd.notes ?? "");
  };

  const saveEditFd = (e: FormEvent) => {
    e.preventDefault();
    if (!editFd || !fdNameDraft.trim()) return;
    onUpdateFixedDeposit?.(editFd.id, {
      depositName: fdNameDraft.trim(),
      bankName: fdBankDraft.trim() || editFd.bankName,
      documentName: fdDocDraft.trim() || null,
      notes: fdNotesDraft.trim() || null,
    });
    setEditFd(null);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Investments & Deposits"
        subtitle="Fixed deposits, recurring monthly savings plans with historical rate changes, and manual portfolio holdings."
        action={
          <button
            className="primary-btn"
            onClick={() => (subTab === "deposits" ? onAddFixedDeposit(fdFilter === "recurring") : onAddInvestment())}
          >
            <Plus size={15} /> {subTab === "deposits" ? "New deposit" : "Add investment"}
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab("deposits")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              subTab === "deposits"
                ? "bg-[var(--brand)] text-white font-semibold"
                : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] hover:bg-[#F5F6F8]"
            }`}
          >
            Fixed & Recurring Deposits ({visibleFds.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("investments")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              subTab === "investments"
                ? "bg-[var(--brand)] text-white font-semibold"
                : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] hover:bg-[#F5F6F8]"
            }`}
          >
            Investments Portfolio ({visibleInvs.length})
          </button>
        </div>

        {subTab === "deposits" && (
          <div className="flex gap-1.5">
            {(
              [
                ["all", "All Deposits"],
                ["lump", "Fixed Deposits"],
                ["recurring", "Monthly Recurring"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFdFilter(k)}
                className={`secondary-btn !py-1 !px-2.5 !text-xs ${
                  fdFilter === k ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === "deposits" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard label="Total Contributed Principal" value={fmtMoney(totalFdPrincipal, reportingCurrency, hideAmounts)} icon={Landmark} note={`${visibleFds.length} deposit(s)`} tone="blue" />
            <MetricCard label="Interest Earned To Date" value={fmtMoney(totalFdInterestToDate, reportingCurrency, hideAmounts)} icon={TrendingUp} note="Period-aware segments" tone="emerald" />
            <MetricCard label="Est. Monthly Interest" value={fmtMoney(totalFdMonthlyEst, reportingCurrency, hideAmounts)} icon={CalendarClock} note="Current effective rates" tone="orange" />
            <MetricCard label="Expected Maturity Value" value={fmtMoney(totalFdMaturityEst, reportingCurrency, hideAmounts)} icon={Landmark} note="Principal + interest" tone="teal" />
          </div>

          {fdSummaries.length ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {fdSummaries.map(({ fd, summary }) => {
                const linkedAcc = accounts.find((a) => a.id === fd.linkedAccountId);
                const fdRates = fixedDepositRateHistory.filter((r) => r.fixedDepositId === fd.id);
                const fdContribs = fixedDepositContributions.filter((c) => c.fixedDepositId === fd.id);
                const maturingSoon = fd.status === "active" && summary.daysRemaining <= 30;

                return (
                  <div key={fd.id} className="card p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-semibold text-[var(--ink)] text-base">{fd.depositName}</h3>
                          <StatusPill label={fd.isRecurring ? "Monthly RD" : "Fixed Deposit"} tone="brand" />
                          <StatusPill
                            label={fd.status.replace("_", " ")}
                            tone={fd.status === "active" ? (maturingSoon ? "warn" : "brand") : "neutral"}
                          />
                        </div>
                        <p className="text-xs text-[var(--ink-muted)] mt-1">
                          {fd.bankName} · {fd.tenureMonths} mo · Matures {fmtDate(fd.maturityDate)}
                          {fd.status === "active" ? ` (${summary.daysRemaining}d remaining)` : ""}
                        </p>
                      </div>

                      <ActionMenu
                        items={[
                          { label: "View deposit details", onClick: () => setDetailFd(fd) },
                          { label: "Edit deposit metadata", onClick: () => openEditFd(fd) },
                          { label: "Update interest rate", onClick: () => onChangeFdRate(fd), disabled: fd.status !== "active" },
                          ...(fd.isRecurring
                            ? [{ label: "Add monthly contribution", onClick: () => onContributeFd(fd), disabled: fd.status !== "active" }]
                            : []),
                          { label: "Record early withdrawal", onClick: () => onEarlyWithdrawFd(fd), disabled: fd.status !== "active" },
                          { label: "Delete deposit", danger: true, onClick: () => setDeleteFd(fd) },
                        ]}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-3 text-xs">
                      <div><div className="text-[var(--ink-muted)]">Principal</div><div className="font-semibold text-[var(--ink)] tabular-nums">{fmtMoney(summary.totalPrincipalContributed, fd.currency, hideAmounts)}</div></div>
                      <div><div className="text-[var(--ink-muted)]">Rate p.a.</div><div className="font-semibold text-[var(--income)]">{summary.currentApplicableRate}%</div></div>
                      <div><div className="text-[var(--ink-muted)]">Earned To Date</div><div className="font-semibold text-[var(--income)] tabular-nums">+{fmtMoney(summary.interestEarnedToDate, fd.currency, hideAmounts)}</div></div>
                      <div><div className="text-[var(--ink-muted)]">Est. Maturity</div><div className="font-semibold text-[var(--ink)] tabular-nums">{fmtMoney(summary.totalMaturityValueEstimate, fd.currency, hideAmounts)}</div></div>
                    </div>

                    <div className="text-xs text-[var(--ink-muted)] space-y-1">
                      <div>
                        Method: {fd.calculationMethod.replaceAll("_", " ")} · Est. {fmtMoney(summary.monthlyInterestEstimate, fd.currency, hideAmounts)}/mo
                        {linkedAcc ? ` · Linked: ${linkedAcc.name}` : ""}
                      </div>
                      {fdRates.length > 0 && (
                        <div className="pt-1 border-t border-[var(--line)]">
                          Rate history ({fdRates.length}): {fdRates.map((r) => `${r.previousRate}% → ${r.newRate}% (${fmtDate(r.effectiveDate)})`).join(" · ")}
                        </div>
                      )}
                      {fdContribs.length > 0 && (
                        <div>Contributions: {fdContribs.length} additional deposit(s)</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="card p-10">
              <EmptyState text="No fixed deposits or recurring deposit plans recorded yet." />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard label="Current valuation" value={fmtMoney(totalValue, reportingCurrency, hideAmounts)} icon={TrendingUp} note={`${visibleInvs.length} holding(s)`} tone="purple" />
            <MetricCard label="Cost basis" value={fmtMoney(totalCost, reportingCurrency, hideAmounts)} icon={TrendingUp} note="Weighted average cost" tone="blue" />
            <MetricCard label="Unrealized P&L" value={fmtMoney(unrealizedPnl, reportingCurrency, hideAmounts)} icon={TrendingUp} note={totalCost > 0 ? `${((unrealizedPnl / totalCost) * 100).toFixed(1)}%` : "0.0%"} tone={unrealizedPnl >= 0 ? "emerald" : "coral"} />
            <MetricCard label="Realized P&L" value={fmtMoney(realizedPnl, reportingCurrency, hideAmounts)} icon={TrendingUp} note="Closed sales" tone="teal" />
          </div>

          {visibleInvs.length ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleInvs.map((inv) => {
                const mktVal = inv.quantity * inv.currentPrice;
                const costVal = inv.quantity * inv.averageCost;
                const pnl = mktVal - costVal;
                const share = totalValue > 0 ? (mktVal / totalValue) * 100 : 0;

                return (
                  <div key={inv.id} className="card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-base text-[var(--ink)]">{inv.name}</span>
                          <StatusPill label={inv.symbol} tone="brand" />
                          <StatusPill label={inv.assetType.replace("_", " ")} tone="neutral" />
                        </div>
                        <p className="text-xs text-[var(--ink-muted)] mt-1">
                          Qty {inv.quantity} · Avg cost {fmtMoney(inv.averageCost, inv.currency, hideAmounts)} · Current {fmtMoney(inv.currentPrice, inv.currency, hideAmounts)}
                        </p>
                      </div>
                      <ActionMenu
                        items={[
                          { label: "Log buy / sell trade", onClick: () => onRecordTrade(inv) },
                          {
                            label: "Update valuation price",
                            onClick: () => {
                              setEditInv(inv);
                              setInvPriceDraft(String(inv.currentPrice));
                              setInvNotesDraft(inv.notes ?? "");
                            },
                          },
                          { label: "Delete holding", danger: true, onClick: () => setDeleteInv(inv) },
                        ]}
                      />
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div className="text-xl font-bold text-[var(--ink)] tabular-nums">{fmtMoney(mktVal, inv.currency, hideAmounts)}</div>
                      <div className={`text-xs font-semibold tabular-nums ${pnl >= 0 ? "text-[var(--income)]" : "text-[var(--expense)]"}`}>
                        {pnl >= 0 ? "+" : ""}{fmtMoney(pnl, inv.currency, hideAmounts)} unrealized
                      </div>
                    </div>

                    <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
                      <div className="h-full bg-[#08090B]" style={{ width: `${Math.max(4, share)}%` }} />
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">{share.toFixed(1)}% of portfolio</div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="card p-10"><EmptyState text="No investment holdings recorded yet." /></div>
          )}
        </div>
      )}

      {/* Fixed Deposit Detail Modal */}
      {detailFd && (() => {
        const s = computeFixedDepositSummary(detailFd, fixedDepositRateHistory, fixedDepositContributions);
        const rates = fixedDepositRateHistory.filter((r) => r.fixedDepositId === detailFd.id);
        const contribs = fixedDepositContributions.filter((c) => c.fixedDepositId === detailFd.id);
        return (
          <ModalShell title={detailFd.depositName} subtitle={`${detailFd.bankName} · ${detailFd.calculationMethod.replaceAll("_", " ")}`} onClose={() => setDetailFd(null)} wide>
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] p-3">
                <div><span className="text-[var(--ink-muted)] block">Principal</span><strong>{fmtMoney(s.totalPrincipalContributed, detailFd.currency, hideAmounts)}</strong></div>
                <div><span className="text-[var(--ink-muted)] block">Earned To Date</span><strong className="text-[var(--income)]">+{fmtMoney(s.interestEarnedToDate, detailFd.currency, hideAmounts)}</strong></div>
                <div><span className="text-[var(--ink-muted)] block">Maturity Est.</span><strong>{fmtMoney(s.totalMaturityValueEstimate, detailFd.currency, hideAmounts)}</strong></div>
                <div><span className="text-[var(--ink-muted)] block">Period</span><strong>{fmtDate(detailFd.startDate)} → {fmtDate(detailFd.maturityDate)}</strong></div>
              </div>
              {detailFd.documentName && <div><strong>Document:</strong> {detailFd.documentName}</div>}
              {rates.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-1.5">Interest Rate History</h4>
                  <div className="border border-[var(--line)] rounded-lg divide-y divide-[#E1E5EA]">
                    {rates.map((r) => (
                      <div key={r.id} className="px-3 py-2 flex justify-between">
                        <span>{fmtDate(r.effectiveDate)} {r.notes ? `· ${r.notes}` : ""}</span>
                        <strong>{r.previousRate}% → {r.newRate}%</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {contribs.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-1.5">Contributions</h4>
                  <div className="border border-[var(--line)] rounded-lg divide-y divide-[#E1E5EA]">
                    {contribs.map((c) => (
                      <div key={c.id} className="px-3 py-2 flex justify-between">
                        <span>{fmtDate(c.contributionDate)}</span>
                        <strong>{fmtMoney(c.amount, detailFd.currency, hideAmounts)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end">
                <button type="button" className="secondary-btn" onClick={() => setDetailFd(null)}>Close</button>
              </div>
            </div>
          </ModalShell>
        );
      })()}

      {editFd && (
        <ModalShell title="Edit Deposit Metadata" onClose={() => setEditFd(null)}>
          <form onSubmit={saveEditFd} className="space-y-3">
            <div><label className="label">Deposit Name</label><input className="field" value={fdNameDraft} onChange={(e) => setFdNameDraft(e.target.value)} required /></div>
            <div><label className="label">Bank / Institution</label><input className="field" value={fdBankDraft} onChange={(e) => setFdBankDraft(e.target.value)} required /></div>
            <div><label className="label">Document Reference</label><input className="field" value={fdDocDraft} onChange={(e) => setFdDocDraft(e.target.value)} /></div>
            <div><label className="label">Notes</label><input className="field" value={fdNotesDraft} onChange={(e) => setFdNotesDraft(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setEditFd(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save</button>
            </div>
          </form>
        </ModalShell>
      )}

      {deleteFd && (
        <ConfirmDialog
          title={`Delete deposit "${deleteFd.depositName}"?`}
          message="Removes this deposit record cleanly without removing past bank transactions."
          confirmLabel="Delete Deposit"
          onCancel={() => setDeleteFd(null)}
          onConfirm={() => {
            onDeleteFixedDeposit?.(deleteFd.id);
            setDeleteFd(null);
          }}
        />
      )}

      {editInv && (
        <ModalShell title={`Update Valuation — ${editInv.symbol}`} onClose={() => setEditInv(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateInvestment?.(editInv.id, {
                currentPrice: Math.max(0, Number(invPriceDraft) || editInv.currentPrice),
                notes: invNotesDraft.trim() || null,
              });
              setEditInv(null);
            }}
            className="space-y-3"
          >
            <div><label className="label">Current Market Price ({editInv.currency})</label><input className="field" type="number" step="0.01" min="0" value={invPriceDraft} onChange={(e) => setInvPriceDraft(e.target.value)} required /></div>
            <div><label className="label">Notes</label><input className="field" value={invNotesDraft} onChange={(e) => setInvNotesDraft(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setEditInv(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Valuation</button>
            </div>
          </form>
        </ModalShell>
      )}

      {deleteInv && (
        <ConfirmDialog
          title={`Delete holding "${editInv?.name ?? deleteInv.name}"?`}
          message="Removes this asset holding record without affecting cash account transactions."
          confirmLabel="Delete Holding"
          onCancel={() => setDeleteInv(null)}
          onConfirm={() => {
            onDeleteInvestment?.(deleteInv.id);
            setDeleteInv(null);
          }}
        />
      )}
    </div>
  );
}
