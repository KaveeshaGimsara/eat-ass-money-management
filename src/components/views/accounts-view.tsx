"use client";

import { useState } from "react";
import { AlertCircle, Archive, ArrowLeft, CreditCard, Landmark, Plus, Wallet } from "lucide-react";
import {
  AccountIcon,
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  MetricCard,
  PageHeading,
  StatusPill,
} from "@/components/ui/primitives";
import { computeBankAccountInterestProjection } from "@/lib/finance/interest-engine";
import {
  computeAccountBalance,
  getAccountDependencies,
  isNonOperatingTransaction,
} from "@/lib/finance/ledger";
import { toLocalMonthKey } from "@/lib/finance/formatters";
import { getAccountTone } from "@/lib/finance/theme";
import type {
  Account,
  AccountGroup,
  AccountInterestRateChange,
  Debt,
  FinanceProfile,
  Loan,
  Refund,
  Transaction,
  Transfer,
  TransferPurpose,
} from "@/lib/finance/types";

interface AccountsViewProps {
  accounts: Account[];
  allAccounts: Account[];
  accountGroups: AccountGroup[];
  profiles: FinanceProfile[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  debts: Debt[];
  loans: Loan[];
  accountInterestRateHistory: AccountInterestRateChange[];
  hideAmounts: boolean;
  onAddAccount: () => void;
  onEditAccount: (acc: Account) => void;
  onAdjustBalance: (acc: Account, currentBalance: number) => void;
  onArchiveAccount: (acc: Account) => void;
  onToggleHideAccount: (acc: Account) => void;
  onDeleteAccount: (accId: string, reassignToAccountId?: string) => void;
  onPayCard: (cardId: string, purpose: TransferPurpose) => void;
  onReconcile: (acc: Account, balance: number) => void;
  onAddTransactionForAccount?: (acc: Account) => void;
  onRecordAccountInterest?: (acc: Account) => void;
  onUpdateInterestRate?: (acc: Account) => void;
}

export function AccountsView(props: AccountsViewProps) {
  const {
    accounts,
    allAccounts,
    accountGroups,
    profiles,
    transactions,
    refunds,
    transfers,
    debts,
    loans,
    accountInterestRateHistory,
    hideAmounts,
    onAddAccount,
    onEditAccount,
    onAdjustBalance,
    onArchiveAccount,
    onToggleHideAccount,
    onDeleteAccount,
    onPayCard,
    onReconcile,
    onAddTransactionForAccount,
    onRecordAccountInterest,
    onUpdateInterestRate,
  } = props;

  const [focusedAccountId, setFocusedAccountId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [groupFilter, setGroupFilter] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState("");

  const focusedAccount = focusedAccountId ? allAccounts.find((a) => a.id === focusedAccountId) ?? null : null;

  if (focusedAccount) {
    const bal = computeAccountBalance(focusedAccount, transactions, refunds, transfers);
    const interestProj = computeBankAccountInterestProjection(focusedAccount, accountInterestRateHistory);
    const accRates = accountInterestRateHistory.filter((r) => r.accountId === focusedAccount.id);
    const accTxs = transactions
      .filter((t) => !t.isDeleted && t.accountId === focusedAccount.id)
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
    const accTransfers = transfers
      .filter(
        (tr) =>
          !tr.isDeleted &&
          (tr.sourceAccountId === focusedAccount.id || tr.destinationAccountId === focusedAccount.id),
      )
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

    const thisMonthPrefix = toLocalMonthKey();
    const monthlyIn = accTxs
      .filter((t) => t.kind === "income" && !isNonOperatingTransaction(t) && toLocalMonthKey(t.occurredAt) === thisMonthPrefix)
      .reduce((s, t) => s + t.amount, 0);
    const monthlyOut = accTxs
      .filter((t) => t.kind === "expense" && !isNonOperatingTransaction(t) && toLocalMonthKey(t.occurredAt) === thisMonthPrefix)
      .reduce((s, t) => s + t.amount, 0);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button className="secondary-btn" onClick={() => setFocusedAccountId(null)}>
              <ArrowLeft size={15} /> All Accounts
            </button>
            <AccountIcon
              accountType={focusedAccount.type}
              name={focusedAccount.name}
              icon={focusedAccount.icon}
              color={focusedAccount.color}
              iconBg={focusedAccount.iconBg}
              size={18}
              withBadge
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-[var(--ink)]">{focusedAccount.name}</h1>
                <StatusPill label={focusedAccount.type.replaceAll("_", " ")} tone="brand" />
                {focusedAccount.bankName && <span className="text-xs text-[var(--ink-muted)]">{focusedAccount.bankName}</span>}
              </div>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {focusedAccount.accountReference ? `Ref ${focusedAccount.accountReference} · ` : ""}
                {focusedAccount.notes || "Account ledger & interest overview"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onAddTransactionForAccount && (
              <button className="primary-btn" onClick={() => onAddTransactionForAccount(focusedAccount)}>
                <Plus size={15} /> Add Transaction
              </button>
            )}
            <ActionMenu
              items={[
                { label: "Edit account", onClick: () => onEditAccount(focusedAccount) },
                { label: "Adjust balance", onClick: () => onAdjustBalance(focusedAccount, bal) },
                { label: "Reconcile statement", onClick: () => onReconcile(focusedAccount, bal) },
                ...(focusedAccount.interestEnabled && onRecordAccountInterest
                  ? [{ label: "Record actual interest credited", onClick: () => onRecordAccountInterest(focusedAccount) }]
                  : []),
                ...(focusedAccount.interestEnabled && onUpdateInterestRate
                  ? [{ label: "Update annual interest rate", onClick: () => onUpdateInterestRate(focusedAccount) }]
                  : []),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard label="Current Balance" value={fmtMoney(bal, focusedAccount.currency, hideAmounts)} icon={Landmark} note={`Opening: ${fmtMoney(focusedAccount.openingBalance, focusedAccount.currency, hideAmounts)}`} />
          <MetricCard label="This Month Inflow" value={fmtMoney(monthlyIn, focusedAccount.currency, hideAmounts)} icon={Wallet} note="Income transactions" tone="emerald" />
          <MetricCard label="This Month Outflow" value={fmtMoney(monthlyOut, focusedAccount.currency, hideAmounts)} icon={Wallet} note="Expense transactions" tone="coral" />
          {focusedAccount.interestEnabled ? (
            <MetricCard
              label="Est. Monthly Interest"
              value={fmtMoney(interestProj.estimatedMonthlyInterest, focusedAccount.currency, hideAmounts)}
              icon={Landmark}
              note={`${interestProj.effectiveAnnualRate}% p.a. (${fmtMoney(interestProj.estimatedYearlyInterest, focusedAccount.currency, hideAmounts)}/yr)`}
              tone="teal"
            />
          ) : (
            <MetricCard label="Transfers Linked" value={String(accTransfers.length)} icon={Landmark} note="Internal movements" tone="blue" />
          )}
        </div>

        {focusedAccount.interestEnabled && (
          <section className="card p-4 space-y-2 bg-[#F5F6F8] border-[#E1E5EA]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-[#111318]">Optional Bank Interest Estimate (Not Auto-Credited): </span>
                <span className="text-[var(--ink)]">
                  {interestProj.effectiveAnnualRate}% p.a. ({focusedAccount.interestCalcMethod?.replaceAll("_", " ") || "daily balance"}) ·{" "}
                  Est. Yearly: <strong>{fmtMoney(interestProj.estimatedYearlyInterest, focusedAccount.currency, hideAmounts)}</strong>
                </span>
                {!interestProj.meetsMinimumBalance && (
                  <span className="ml-2 text-[#991B1B] font-semibold">
                    Below minimum balance requirement ({fmtMoney(focusedAccount.minimumBalance ?? 0, focusedAccount.currency, hideAmounts)})
                  </span>
                )}
              </div>
              {onRecordAccountInterest && (
                <button className="secondary-btn !py-1 !px-2.5 !text-xs" onClick={() => onRecordAccountInterest(focusedAccount)}>
                  Record credited interest
                </button>
              )}
            </div>
            {accRates.length > 0 && (
              <div className="text-[11px] text-[#166534] pt-1 border-t border-[#BBF7D0]">
                Rate history: {accRates.map((r) => `${r.previousRate}% → ${r.newRate}% (${fmtDate(r.effectiveDate)})`).join(" · ")}
              </div>
            )}
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="card p-5 space-y-3">
            <h2 className="font-semibold text-sm text-[var(--ink)]">Account Transactions ({accTxs.length})</h2>
            {accTxs.length ? (
              <div className="divide-y divide-[#E1E5EA] max-h-80 overflow-y-auto">
                {accTxs.slice(0, 20).map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{t.description}</div>
                      <div className="text-[var(--ink-muted)]">{t.category} · {fmtDate(t.occurredAt)}</div>
                    </div>
                    <div className={`font-bold tabular-nums ${t.kind === "income" ? "text-[var(--income)]" : "text-[var(--ink)]"}`}>
                      {t.kind === "income" ? "+" : "−"}{fmtMoney(t.amount, t.currency, hideAmounts)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="No transactions on this account yet." />
            )}
          </section>

          <section className="card p-5 space-y-3">
            <h2 className="font-semibold text-sm text-[var(--ink)]">Transfers ({accTransfers.length})</h2>
            {accTransfers.length ? (
              <div className="divide-y divide-[#E1E5EA] max-h-80 overflow-y-auto">
                {accTransfers.slice(0, 20).map((tr) => {
                  const isOut = tr.sourceAccountId === focusedAccount.id;
                  const peerId = isOut ? tr.destinationAccountId : tr.sourceAccountId;
                  const peer = allAccounts.find((a) => a.id === peerId)?.name ?? "Account";
                  return (
                    <div key={tr.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-[var(--ink)]">{isOut ? `To ${peer}` : `From ${peer}`}</div>
                        <div className="text-[var(--ink-muted)]">{tr.note || "Transfer"} · {fmtDate(tr.occurredAt)}</div>
                      </div>
                      <div className={`font-bold tabular-nums ${isOut ? "text-[var(--ink)]" : "text-[var(--income)]"}`}>
                        {isOut ? "−" : "+"}{fmtMoney(isOut ? tr.sourceAmount : tr.destinationAmount, focusedAccount.currency, hideAmounts)}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState text="No transfers involving this account yet." />
            )}
          </section>
        </div>
      </div>
    );
  }

  const displayed = accounts.filter((a) => {
    if (showArchived ? !a.isArchived : Boolean(a.isArchived)) return false;
    if (groupFilter !== "all" && a.accountGroupId !== groupFilter) return false;
    return true;
  });

  const deleteDeps = deleteTarget
    ? getAccountDependencies(deleteTarget.id, transactions, transfers, refunds, debts, loans)
    : null;
  const availableTargets = deleteTarget
    ? allAccounts.filter((a) => a.id !== deleteTarget.id && !a.isArchived)
    : [];

  return (
    <div className="space-y-5">
      <PageHeading
        title="Accounts & Wallets"
        subtitle="Cash, bank, savings, credit card, wallet, investment, crypto, and business accounts with optional interest projections and low-balance alerts."
        action={
          <div className="flex flex-wrap gap-2">
            {accountGroups.length > 0 && (
              <select className="field !w-auto" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
                <option value="all">All groups</option>
                {accountGroups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
            <button className="secondary-btn" onClick={() => setShowArchived(!showArchived)}>
              <Archive size={14} /> {showArchived ? "Active accounts" : "Archived"}
            </button>
            <button className="primary-btn" onClick={onAddAccount}>
              <Plus size={15} /> Add account
            </button>
          </div>
        }
      />

      {displayed.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {displayed.map((acc) => {
            const bal = computeAccountBalance(acc, transactions, refunds, transfers);
            const isCard = acc.type === "credit_card";
            const outstanding = isCard && bal < 0 ? Math.abs(bal) : 0;
            const availableCredit = isCard && acc.creditLimit ? Math.max(0, acc.creditLimit - outstanding) : null;
            const util = isCard && acc.creditLimit ? Math.min(100, (outstanding / acc.creditLimit) * 100) : 0;
            const profileName = profiles.find((p) => p.id === acc.profileId)?.name ?? "Profile";
            const deps = getAccountDependencies(acc.id, transactions, transfers, refunds, debts, loans);
            const interestProj = acc.interestEnabled
              ? computeBankAccountInterestProjection({ ...acc, balance: bal }, accountInterestRateHistory)
              : null;
            const lowAlert =
              (acc.balanceAlertsEnabled && acc.lowBalanceThreshold != null && bal < acc.lowBalanceThreshold) ||
              (acc.minimumBalance != null && bal < acc.minimumBalance);
            const accTone = getAccountTone(acc.type);

            return (
              <div key={acc.id} className="card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setFocusedAccountId(acc.id)}
                      className="flex items-center gap-2.5 text-left group min-w-0"
                    >
                      <AccountIcon
                        accountType={acc.type}
                        name={acc.name}
                        icon={acc.icon}
                        color={acc.color}
                        iconBg={acc.iconBg}
                        size={17}
                        withBadge
                      />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-[var(--ink)] group-hover:underline truncate">{acc.name}</h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] text-[var(--ink-muted)] capitalize">
                            {acc.type.replaceAll("_", " ")} · {profileName}
                          </span>
                          {acc.label && <span className="text-[11px] font-medium text-[#111318]">· {acc.label}</span>}
                          {(acc.excludeFromStats || acc.excludeFromAnalytics) && (
                            <span className="text-[11px] text-[#626A75]">· Excluded</span>
                          )}
                        </div>
                      </div>
                    </button>

                    <ActionMenu
                      items={[
                        { label: "Open account detail", onClick: () => setFocusedAccountId(acc.id) },
                        { label: "Edit account", onClick: () => onEditAccount(acc) },
                        { label: "Adjust balance", onClick: () => onAdjustBalance(acc, bal) },
                        { label: "Reconcile statement", onClick: () => onReconcile(acc, bal) },
                        ...(isCard ? [{ label: "Pay credit card", onClick: () => onPayCard(acc.id, "credit_card_payment") }] : []),
                        ...(acc.interestEnabled && onRecordAccountInterest
                          ? [{ label: "Record interest credited", onClick: () => onRecordAccountInterest(acc) }]
                          : []),
                        { label: acc.hideBalance ? "Show balance" : "Hide balance", onClick: () => onToggleHideAccount(acc) },
                        { label: acc.isArchived ? "Restore account" : "Archive account", onClick: () => onArchiveAccount(acc) },
                        {
                          label: "Delete account",
                          danger: true,
                          onClick: () => {
                            setDeleteTarget(acc);
                            const fallback = allAccounts.find((x) => x.id !== acc.id && !x.isArchived);
                            setReassignTargetId(fallback?.id ?? "");
                          },
                        },
                      ]}
                    />
                  </div>

                  <div className="text-2xl font-bold tracking-tight text-[var(--ink)] mt-4 tabular-nums">
                    {acc.hideBalance ? `${acc.currency} ••••••` : fmtMoney(bal, acc.currency, hideAmounts)}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Opening: {fmtMoney(acc.openingBalance, acc.currency, hideAmounts)} · {deps.total} linked record(s)
                  </div>

                  {lowAlert && (
                    <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-800">
                      <AlertCircle size={13} className="shrink-0" />
                      <span>Balance below configured alert / minimum threshold</span>
                    </div>
                  )}

                  {interestProj && interestProj.interestEnabled && (
                    <div className="mt-2.5 rounded-lg bg-[#F5F6F8] border border-[#E1E5EA] px-2.5 py-2 text-[11px] text-[#111318] flex justify-between">
                      <span>{interestProj.effectiveAnnualRate}% p.a. est. interest</span>
                      <span className="font-semibold">+{fmtMoney(interestProj.estimatedMonthlyInterest, acc.currency, hideAmounts)}/mo</span>
                    </div>
                  )}

                  {isCard && (
                    <div className="mt-3 space-y-1.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] p-2.5 text-[11px]">
                      <div className="flex justify-between text-[var(--ink)]">
                        <span>Outstanding: <strong>{fmtMoney(outstanding, acc.currency, hideAmounts)}</strong></span>
                        {availableCredit !== null && <span>Available: <strong>{fmtMoney(availableCredit, acc.currency, hideAmounts)}</strong></span>}
                      </div>
                      <div className="flex justify-between text-[var(--ink-muted)]">
                        <span>Limit: {acc.creditLimit ? fmtMoney(acc.creditLimit, acc.currency, hideAmounts) : "Not set"}</span>
                        <span>{acc.statementDay ? `Close ${acc.statementDay}` : ""} {acc.dueDay ? `· Due ${acc.dueDay}` : ""}</span>
                      </div>
                      {acc.creditLimit ? (
                        <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
                          <div className="h-full bg-[#08090B] rounded-full" style={{ width: `${util}%` }} />
                        </div>
                      ) : null}
                    </div>
                  )}

                  {acc.notes && (
                    <p className="text-xs text-[var(--ink-muted)] mt-3 bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg px-2.5 py-2">
                      {acc.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-[var(--line)] text-xs text-[var(--ink-muted)]">
                  <span>{acc.currency}</span>
                  <button
                    type="button"
                    className="text-[var(--income)] font-semibold hover:underline"
                    onClick={() => setFocusedAccountId(acc.id)}
                  >
                    View activity →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-10">
          <EmptyState
            text={showArchived ? "No archived accounts." : "No active accounts in this view."}
            action={!showArchived ? <button className="primary-btn" onClick={onAddAccount}><Plus size={14} /> Add account</button> : undefined}
          />
        </div>
      )}

      {deleteTarget && deleteDeps && (
        <ConfirmDialog
          title={`Delete "${deleteTarget.name}"?`}
          message={
            deleteDeps.total > 0
              ? `This account has ${deleteDeps.total} dependent record(s) (${deleteDeps.transactionCount} transactions, ${deleteDeps.transferCount} transfers, ${deleteDeps.refundCount} refunds, ${deleteDeps.debtCount + deleteDeps.loanCount} debts/loans). Reassign them to another account before deleting, or archive this account instead.`
              : `Permanently delete "${deleteTarget.name}"? This cannot be undone.`
          }
          confirmLabel={deleteDeps.total > 0 ? "Reassign & delete" : "Delete account"}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteDeps.total > 0 && !reassignTargetId) return;
            onDeleteAccount(deleteTarget.id, deleteDeps.total > 0 ? reassignTargetId : undefined);
            setDeleteTarget(null);
          }}
        >
          {deleteDeps.total > 0 && (
            <div>
              <label className="label">Reassign all dependent records to:</label>
              {availableTargets.length ? (
                <select className="field" value={reassignTargetId} onChange={(e) => setReassignTargetId(e.target.value)}>
                  {availableTargets.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.currency}) · {profiles.find((p) => p.id === a.profileId)?.name}</option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-rose-300">Create another active account first or archive this account instead.</p>
              )}
            </div>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
