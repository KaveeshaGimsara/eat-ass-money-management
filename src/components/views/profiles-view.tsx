"use client";

import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Wallet } from "lucide-react";
import {
  ActionMenu,
  CategoryIcon,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  MetricCard,
  PageHeading,
  StatusPill,
} from "@/components/ui/primitives";
import { computeAccountBalance, computeConsolidatedSummary } from "@/lib/finance/ledger";
import { getProfileTone } from "@/lib/finance/theme";
import type { Account, FinanceProfile, Refund, Transaction, Transfer } from "@/lib/finance/types";

export function ProfilesView({
  profiles,
  accounts,
  transactions,
  refunds,
  transfers,
  hideAmounts,
  onAddProfile,
  onEditProfile,
  onDeleteProfile,
  onSwitchProfile,
  onMoveOrder,
  onToggleArchive,
  onAddTransactionForProfile,
}: {
  profiles: FinanceProfile[];
  accounts: Account[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  hideAmounts: boolean;
  onAddProfile: () => void;
  onEditProfile: (p: FinanceProfile) => void;
  onDeleteProfile?: (profileId: string) => void;
  onSwitchProfile: (profileId: string) => void;
  onMoveOrder: (profileId: string, delta: -1 | 1) => void;
  onToggleArchive: (p: FinanceProfile) => void;
  onAddTransactionForProfile?: (profileId: string) => void;
}) {
  const [focusedProfileId, setFocusedProfileId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FinanceProfile | null>(null);
  const sorted = [...profiles].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const focusedProfile = focusedProfileId ? profiles.find((p) => p.id === focusedProfileId) ?? null : null;

  if (focusedProfile) {
    const profSummary = computeConsolidatedSummary({
      profiles,
      accounts,
      transactions,
      refunds,
      transfers,
      selectedProfileId: focusedProfile.id,
      reportingCurrency: focusedProfile.baseCurrency,
    });
    const profAccounts = accounts.filter((a) => a.profileId === focusedProfile.id && !a.isArchived);
    const profTxs = transactions
      .filter((t) => !t.isDeleted && t.profileId === focusedProfile.id)
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
    const profTransfers = transfers.filter(
      (t) =>
        !t.isDeleted &&
        (t.sourceProfileId === focusedProfile.id || t.destinationProfileId === focusedProfile.id),
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button className="secondary-btn" onClick={() => setFocusedProfileId(null)}>
              <ArrowLeft size={15} /> All Profiles
            </button>
            <CategoryIcon
              name={focusedProfile.icon || (focusedProfile.type === "business" ? "briefcase-business" : "user-round")}
              withBadge
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-[var(--ink)]">{focusedProfile.name}</h1>
                <StatusPill label={focusedProfile.type} tone="brand" />
              </div>
              {focusedProfile.description && (
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">{focusedProfile.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onAddTransactionForProfile && (
              <button className="primary-btn" onClick={() => onAddTransactionForProfile(focusedProfile.id)}>
                <Plus size={15} /> Add Transaction
              </button>
            )}
            <ActionMenu
              items={[
                { label: "Set as active dashboard filter", onClick: () => onSwitchProfile(focusedProfile.id) },
                { label: "Edit profile", onClick: () => onEditProfile(focusedProfile) },
                {
                  label: focusedProfile.isArchived ? "Restore profile" : "Archive profile",
                  onClick: () => onToggleArchive(focusedProfile),
                },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <MetricCard label="Profile Net Balance" value={fmtMoney(profSummary.reportingBalance, focusedProfile.baseCurrency, hideAmounts)} icon={Wallet} note={`${profAccounts.length} active account(s)`} tone="blue" />
          <MetricCard label="Total Income" value={fmtMoney(profSummary.income, focusedProfile.baseCurrency, hideAmounts)} icon={Wallet} note="Excludes transfers" tone="emerald" />
          <MetricCard label="Net Expenses" value={fmtMoney(profSummary.netExpenses, focusedProfile.baseCurrency, hideAmounts)} icon={Wallet} note="Refunds deducted" tone="coral" />
          <MetricCard label="Cross/Own Transfers" value={String(profTransfers.length)} icon={Wallet} note="Ledger movements" tone="purple" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="card p-5 space-y-3">
            <h2 className="font-semibold text-sm text-[var(--ink)]">Accounts in {focusedProfile.name}</h2>
            {profAccounts.length ? (
              <div className="divide-y divide-[#E1E5EA]">
                {profAccounts.map((acc) => {
                  const bal = computeAccountBalance(acc, transactions, refunds, transfers);
                  return (
                    <div key={acc.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-[var(--ink)]">{acc.name}</div>
                        <div className="text-[var(--ink-muted)]">{acc.type.replace("_", " ")}</div>
                      </div>
                      <div className="font-bold text-sm text-[var(--ink)] tabular-nums">
                        {fmtMoney(bal, acc.currency, hideAmounts || Boolean(acc.hideBalance))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState text="No active accounts in this profile." />
            )}
          </section>

          <section className="card p-5 space-y-3">
            <h2 className="font-semibold text-sm text-[var(--ink)]">Recent Activity ({profTxs.length})</h2>
            {profTxs.length ? (
              <div className="divide-y divide-[#E1E5EA] max-h-80 overflow-y-auto">
                {profTxs.slice(0, 15).map((tx) => (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{tx.description}</div>
                      <div className="text-[var(--ink-muted)]">
                        {tx.category} · {fmtDate(tx.occurredAt)}
                      </div>
                    </div>
                    <div className={`font-bold tabular-nums ${tx.kind === "income" ? "text-[var(--income)]" : "text-[var(--ink)]"}`}>
                      {tx.kind === "income" ? "+" : "−"}{fmtMoney(tx.amount, tx.currency, hideAmounts)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="No transactions recorded in this profile yet." />
            )}
          </section>
        </div>
      </div>
    );
  }

  const deleteBlockingCount = deleteTarget
    ? accounts.filter((a) => a.profileId === deleteTarget.id).length +
      transactions.filter((t) => t.profileId === deleteTarget.id).length
    : 0;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Financial Profiles"
        subtitle="Personal, Business A, Business B, and additional ledgers all belong strictly to you — the single owner."
        action={
          <button className="primary-btn" onClick={onAddProfile}>
            <Plus size={15} /> New financial profile
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sorted.map((p, idx) => {
          const profAccounts = accounts.filter((a) => a.profileId === p.id && !a.isArchived);
          const profSummary = computeConsolidatedSummary({
            profiles,
            accounts,
            transactions,
            refunds,
            transfers,
            selectedProfileId: p.id,
            reportingCurrency: p.baseCurrency,
          });

          const profTone = getProfileTone(p.type, idx);

          return (
            <div key={p.id} className={`card p-5 flex flex-col justify-between ${p.isArchived ? "opacity-60" : ""}`}>
              <div>
                <div className="flex items-start justify-between mb-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusedProfileId(p.id)}
                    className="flex items-center gap-3 text-left group min-w-0"
                  >
                    <CategoryIcon
                      name={p.icon || (p.type === "business" ? "briefcase-business" : "user-round")}
                      withBadge
                    />
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[var(--ink)] group-hover:text-[var(--income)] truncate">{p.name}</h3>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="pill capitalize" style={{ backgroundColor: profTone.pillBg, color: profTone.pillFg }}>{p.type}</span>
                        <span className="text-xs text-[var(--ink-muted)]">{p.baseCurrency}</span>
                        {p.isArchived && <StatusPill label="Archived" tone="neutral" />}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      className="icon-btn !w-7 !h-7"
                      disabled={idx === 0}
                      onClick={() => onMoveOrder(p.id, -1)}
                      title="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      className="icon-btn !w-7 !h-7"
                      disabled={idx === sorted.length - 1}
                      onClick={() => onMoveOrder(p.id, 1)}
                      title="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <ActionMenu
                      items={[
                        { label: "View profile ledger", onClick: () => setFocusedProfileId(p.id) },
                        { label: "Filter dashboard to profile", onClick: () => onSwitchProfile(p.id) },
                        { label: "Edit profile", onClick: () => onEditProfile(p) },
                        { label: p.isArchived ? "Restore profile" : "Archive profile", onClick: () => onToggleArchive(p) },
                        ...(onDeleteProfile && profiles.length > 1
                          ? [{ label: "Delete profile", danger: true, onClick: () => setDeleteTarget(p) }]
                          : []),
                      ]}
                    />
                  </div>
                </div>

                {p.description && <p className="text-xs text-[var(--ink-muted)] mb-3 line-clamp-2">{p.description}</p>}

                <div className="text-xl font-bold text-[var(--ink)] mb-3 tabular-nums">
                  {fmtMoney(profSummary.reportingBalance, p.baseCurrency, hideAmounts)}
                </div>

                <div className="grid grid-cols-2 gap-2 bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-3 mb-3 text-xs">
                  <div>
                    <div className="text-[var(--ink-muted)]">Income</div>
                    <div className="font-semibold text-[var(--income)] tabular-nums">
                      {fmtMoney(profSummary.income, p.baseCurrency, hideAmounts)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">Net Expenses</div>
                    <div className="font-semibold text-[var(--ink)] tabular-nums">
                      {fmtMoney(profSummary.netExpenses, p.baseCurrency, hideAmounts)}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-[var(--ink-muted)]">{profAccounts.length} active account(s)</div>
              </div>
            </div>
          );
        })}
      </div>

      {deleteTarget && onDeleteProfile && (
        <ConfirmDialog
          title={`Delete "${deleteTarget.name}"?`}
          message={
            deleteBlockingCount > 0
              ? `"${deleteTarget.name}" currently holds ${deleteBlockingCount} linked account(s) or transaction(s). Archive it instead to keep your ledger history intact, or move records first.`
              : `Delete empty profile "${deleteTarget.name}" permanently?`
          }
          confirmLabel={deleteBlockingCount > 0 ? "Archive instead" : "Delete profile"}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteBlockingCount > 0) onToggleArchive(deleteTarget);
            else onDeleteProfile(deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
}
