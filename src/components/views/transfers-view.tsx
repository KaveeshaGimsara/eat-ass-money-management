"use client";

import { ArrowLeftRight } from "lucide-react";
import { EmptyState, fmtDate, fmtMoney, PageHeading, StatusPill } from "@/components/ui/primitives";
import type { Account, FinanceProfile, Transfer } from "@/lib/finance/types";

interface TransfersViewProps {
  transfers: Transfer[];
  accounts: Account[];
  profiles: FinanceProfile[];
  visibleProfileIds: string[];
  hideAmounts: boolean;
  onNewTransfer: () => void;
}

export function TransfersView({
  transfers,
  accounts,
  profiles,
  visibleProfileIds,
  hideAmounts,
  onNewTransfer,
}: TransfersViewProps) {
  const visible = transfers
    .filter(
      (t) =>
        !t.isDeleted &&
        (visibleProfileIds.includes(t.sourceProfileId) ||
          visibleProfileIds.includes(t.destinationProfileId)),
    )
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  return (
    <div className="space-y-5">
      <PageHeading
        title="Own-Account Transfers"
        subtitle="Track money moving between your personal and business accounts without counting as income or expense."
        action={
          <button className="primary-btn" onClick={onNewTransfer}>
            <ArrowLeftRight size={15} /> New transfer
          </button>
        }
      />

      <div className="card overflow-hidden">
        <div className="table-row !bg-[var(--surface-elevated)] text-xs text-[var(--ink-muted)] font-semibold">
          <span>From → To</span>
          <span>Purpose</span>
          <span className="hide-mobile">Profiles</span>
          <span>Date</span>
          <span className="text-right">Amount</span>
        </div>

        {visible.length ? (
          visible.map((tr) => {
            const srcAcc = accounts.find((a) => a.id === tr.sourceAccountId);
            const dstAcc = accounts.find((a) => a.id === tr.destinationAccountId);
            const srcProf = profiles.find((p) => p.id === tr.sourceProfileId);
            const dstProf = profiles.find((p) => p.id === tr.destinationProfileId);
            const isCross = tr.sourceProfileId !== tr.destinationProfileId;

            return (
              <div key={tr.id} className="table-row">
                <div>
                  <div className="font-semibold text-sm text-[var(--ink)]">
                    {srcAcc?.name ?? "Source"} → {dstAcc?.name ?? "Destination"}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    {tr.note || "Own-account transfer"}
                    {tr.referenceNumber ? ` · Ref ${tr.referenceNumber}` : ""}
                    {tr.fee > 0 ? ` · Fee ${fmtMoney(tr.fee, tr.sourceCurrency, hideAmounts)}` : ""}
                  </div>
                </div>
                <div>
                  <StatusPill label={(tr.purpose || "own_account").replaceAll("_", " ")} tone="brand" />
                </div>
                <div className="text-xs text-[var(--ink-muted)] hide-mobile">
                  {srcProf?.name} {isCross ? `→ ${dstProf?.name}` : "(same profile)"}
                </div>
                <div className="text-xs text-[var(--ink-muted)]">{fmtDate(tr.occurredAt)}</div>
                <div className="text-right font-semibold text-sm text-[var(--income)]">
                  {fmtMoney(tr.sourceAmount, tr.sourceCurrency, hideAmounts)}
                  {tr.sourceCurrency !== tr.destinationCurrency && (
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      → {fmtMoney(tr.destinationAmount, tr.destinationCurrency, hideAmounts)} (FX {tr.exchangeRate})
                    </div>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <EmptyState text="No transfers recorded yet." />
        )}
      </div>
    </div>
  );
}
