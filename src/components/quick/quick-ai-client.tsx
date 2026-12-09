"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Bot, CheckCircle2, Loader2, Send } from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";
import { useIdempotentSubmit } from "@/components/ui/use-idempotent-submit";
import { QuickChrome } from "@/components/quick/quick-chrome";
import {
  parseFinancialCommandLocally,
  type AiContextSummary,
  type ProposedAiAction,
} from "@/lib/ai/finance-assistant";
import { localDateInputToIso, toLocalDateKey } from "@/lib/finance/formatters";
import { useQuickLedger } from "@/lib/finance/quick-sync";

const EXAMPLES = [
  "Spent 25 at Fresh Market from Main Checking.",
  "Received 150 from Alex.",
  "Supermarket 850 from Cash",
  "Bus fare 120 cash",
];

type EditableDestination =
  | "transaction_expense"
  | "transaction_income"
  | "transfer"
  | "debt_loan_payment"
  | "debt_loan_create";

export function QuickAiClient() {
  const {
    data,
    loading,
    online,
    outbox,
    syncingOutbox,
    flushOutbox,
    rememberUsage,
    submitQuickAction,
  } = useQuickLedger();

  const submitCtrl = useIdempotentSubmit("q-ai");
  const [instruction, setInstruction] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [providerLabel, setProviderLabel] = useState("");
  const [proposal, setProposal] = useState<ProposedAiAction | null>(null);

  // Editable confirmation state
  const [dest, setDest] = useState<EditableDestination>("transaction_expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [destAccountId, setDestAccountId] = useState("");
  const [categoryName, setCategoryName] = useState("Groceries");
  const [personName, setPersonName] = useState("");
  const [loanDir, setLoanDir] = useState<"lent" | "borrowed">("lent");
  const [date, setDate] = useState(() => toLocalDateKey());
  const [description, setDescription] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ tone: "ok" | "pending" | "error"; text: string } | null>(null);

  const activeProfiles = useMemo(
    () => (data?.profiles ?? []).filter((p) => !p.isArchived),
    [data?.profiles],
  );
  const activeAccounts = useMemo(
    () => (data?.accounts ?? []).filter((a) => !a.isArchived),
    [data?.accounts],
  );
  const activeCategories = useMemo(
    () => (data?.categories ?? []).filter((c) => !c.isArchived),
    [data?.categories],
  );

  const aiContext = useMemo<AiContextSummary | null>(() => {
    if (!data) return null;
    return {
      activeProfileId:
        data.ownerSettings.uiPreferences?.quickEntry?.defaultProfileId ??
        activeProfiles[0]?.id,
      profiles: activeProfiles.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        baseCurrency: p.baseCurrency,
      })),
      accounts: activeAccounts.map((a) => ({
        id: a.id,
        profileId: a.profileId,
        name: a.name,
        bankName: a.bankName ?? null,
        type: a.type,
        currency: a.currency,
        balance: a.balance ?? a.openingBalance,
      })),
      categories: activeCategories.map((c) => ({
        id: c.id,
        profileId: c.profileId,
        name: c.name,
        kind: c.kind,
        parentId: c.parentId ?? null,
      })),
      people: data.people.map((p) => ({
        id: p.id,
        name: p.name,
        relationship: p.relationship,
      })),
      obligations: [
        ...data.loans
          .filter((l) => l.status !== "settled" && l.outstanding > 0)
          .map((l) => ({
            id: l.id,
            personId: l.personId,
            personName: data.people.find((p) => p.id === l.personId)?.name ?? "Contact",
            description: l.description,
            direction: "loan" as const,
            outstanding: l.outstanding,
            currency: l.currency,
            status: l.status,
          })),
        ...data.debts
          .filter((d) => d.status !== "settled" && d.outstanding > 0)
          .map((d) => ({
            id: d.id,
            personId: d.personId,
            personName: data.people.find((p) => p.id === d.personId)?.name ?? "Contact",
            description: d.description,
            direction: "debt" as const,
            outstanding: d.outstanding,
            currency: d.currency,
            status: d.status,
          })),
      ],
    };
  }, [data, activeProfiles, activeAccounts, activeCategories]);

  const hydratePreview = (p: ProposedAiAction) => {
    setProposal(p);
    const mappedDest: EditableDestination =
      p.destination === "transaction_income" ||
      p.destination === "transfer" ||
      p.destination === "debt_loan_payment" ||
      p.destination === "debt_loan_create"
        ? p.destination
        : "transaction_expense";
    setDest(mappedDest);
    setAmount(p.fields.amount != null ? String(p.fields.amount) : "");
    const defAcc =
      p.fields.accountId ||
      data?.ownerSettings.uiPreferences?.quickEntry?.defaultAccountId ||
      activeAccounts[0]?.id ||
      "";
    setAccountId(defAcc);
    setDestAccountId(
      p.fields.destinationAccountId ||
        activeAccounts.find((a) => a.id !== defAcc)?.id ||
        "",
    );
    setCategoryName(
      p.fields.categoryName ||
        (mappedDest === "transaction_income" ? "Income" : "Groceries"),
    );
    setPersonName(p.fields.personName || "");
    setLoanDir(p.fields.loanOrDebtDirection === "borrowed" ? "borrowed" : "lent");
    setDate(p.fields.date ? toLocalDateKey(p.fields.date) : toLocalDateKey());
    setDescription(p.fields.description || instruction);
  };

  useEffect(() => {
    if (!accountId && activeAccounts.length > 0) {
      setAccountId(
        data?.ownerSettings.uiPreferences?.quickEntry?.defaultAccountId ||
          activeAccounts[0].id,
      );
    }
  }, [accountId, activeAccounts, data]);

  const analyzeInstruction = async (e?: FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const raw = (overrideText ?? instruction).trim();
    if (!raw || !aiContext) return;
    setAnalyzing(true);
    setStatusMsg(null);
    try {
      if (online) {
        const res = await fetch("/api/ai/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            instruction: raw,
            consentAccepted: true,
            context: aiContext,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            provider?: string;
            proposal?: ProposedAiAction;
            answer?: string;
          };
          if (json.proposal) {
            setProviderLabel(json.provider === "gemini" ? "Gemini" : "Ass AI");
            hydratePreview(json.proposal);
            return;
          }
          if (json.answer) {
            setStatusMsg({ tone: "ok", text: json.answer });
            return;
          }
        }
      }
      const local = parseFinancialCommandLocally(raw, aiContext);
      setProviderLabel("Offline Parser");
      hydratePreview(local);
    } catch {
      const local = parseFinancialCommandLocally(raw, aiContext);
      setProviderLabel("Offline Parser");
      hydratePreview(local);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!data || submitCtrl.isSubmitting) return;
    const numericAmt = Number(amount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setStatusMsg({ tone: "error", text: "Please enter a valid positive amount." });
      return;
    }
    const srcAcc = activeAccounts.find((a) => a.id === accountId) ?? activeAccounts[0];
    if (!srcAcc) {
      setStatusMsg({ tone: "error", text: "Please select an account." });
      return;
    }

    await submitCtrl.execute(async (idempotencyKey) => {
      const occurredAt = localDateInputToIso(date);
      let action = "transaction.create";
      let payload: Record<string, unknown> = {};

      if (dest === "transaction_expense" || dest === "transaction_income") {
        const kind = dest === "transaction_income" ? "income" : "expense";
        const cat = activeCategories.find(
          (c) => c.kind === kind && c.name.toLowerCase() === categoryName.toLowerCase(),
        );
        action = "transaction.create";
        payload = {
          profileId: srcAcc.profileId,
          accountId: srcAcc.id,
          categoryId: cat?.id ?? null,
          kind,
          transactionType: kind,
          amount: numericAmt,
          currency: srcAcc.currency,
          category: cat?.name || categoryName || (kind === "income" ? "Income" : "Other"),
          description: description.trim() || categoryName,
          status: "cleared",
          occurredAt,
        };
      } else if (dest === "transfer") {
        const dstAcc = activeAccounts.find((a) => a.id === destAccountId);
        if (!dstAcc || dstAcc.id === srcAcc.id) {
          setStatusMsg({ tone: "error", text: "Select a different destination account." });
          return;
        }
        action = "transfer.create";
        payload = {
          sourceProfileId: srcAcc.profileId,
          sourceAccountId: srcAcc.id,
          destinationProfileId: dstAcc.profileId,
          destinationAccountId: dstAcc.id,
          sourceAmount: numericAmt,
          destinationAmount: numericAmt,
          exchangeRate: 1,
          fee: 0,
          purpose: "own_account",
          notes: description.trim() || `${srcAcc.name} → ${dstAcc.name}`,
          occurredAt,
        };
      } else if (dest === "debt_loan_create") {
        const matchedPerson = data.people.find(
          (p) => p.name.toLowerCase() === personName.trim().toLowerCase(),
        );
        if (!matchedPerson && !personName.trim()) {
          setStatusMsg({ tone: "error", text: "Enter or select a contact name." });
          return;
        }
        action = loanDir === "lent" ? "loan.create" : "debt.create";
        payload = {
          profileId: srcAcc.profileId,
          accountId: srcAcc.id,
          ...(matchedPerson ? { personId: matchedPerson.id } : { personName: personName.trim() }),
          principal: numericAmt,
          currency: srcAcc.currency,
          description: description.trim() || `${loanDir === "lent" ? "Lent to" : "Borrowed from"} ${personName}`,
          occurredAt,
        };
      } else if (dest === "debt_loan_payment") {
        const matchedPerson = data.people.find(
          (p) => p.name.toLowerCase() === personName.trim().toLowerCase(),
        );
        const openLoan = data.loans.find(
          (l) =>
            l.status !== "settled" &&
            l.outstanding > 0 &&
            (matchedPerson ? l.personId === matchedPerson.id : true),
        );
        const openDebt = data.debts.find(
          (d) =>
            d.status !== "settled" &&
            d.outstanding > 0 &&
            (matchedPerson ? d.personId === matchedPerson.id : true),
        );
        if (loanDir === "lent" && openLoan) {
          action = "loan.payment";
          payload = { loanId: openLoan.id, accountId: srcAcc.id, amount: numericAmt, note: description.trim(), occurredAt };
        } else if (openDebt) {
          action = "debt.payment";
          payload = { debtId: openDebt.id, accountId: srcAcc.id, amount: numericAmt, note: description.trim(), occurredAt };
        } else {
          setStatusMsg({ tone: "error", text: "No matching open loan or debt found for repayment." });
          return;
        }
      }

      const res = await submitQuickAction(action, payload, idempotencyKey);
      if (res.status === "error") {
        setStatusMsg({ tone: "error", text: res.message });
        return;
      }

      void rememberUsage({
        accountId: srcAcc.id,
        categoryName: dest === "transaction_expense" || dest === "transaction_income" ? categoryName : undefined,
      });

      setStatusMsg({
        tone: res.status === "synced" ? "ok" : "pending",
        text: res.status === "synced" ? "Saved and synced to database." : res.message,
      });
      setProposal(null);
      setInstruction("");
    });
  };

  if (loading && !data) {
    return <AppLoader label="Ass AI Quick Entry" sublabel="Preparing accounts & categories..." />;
  }

  return (
    <div className="min-h-screen bg-[#EDF2F6] text-[#111318] pb-10">
      <QuickChrome
        activeMode="ai"
        title="Ass AI Quick Entry"
        online={online}
        pendingCount={outbox.length}
        syncing={syncingOutbox}
        onSyncNow={() => void flushOutbox()}
      />

      <main className="max-w-lg mx-auto px-3.5 pt-4 space-y-4">
        <form onSubmit={(e) => void analyzeInstruction(e)} className="card p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
            <Bot size={15} />
            <span>English, Sinhala (සිංහල) or mixed Singlish</span>
          </div>

          <textarea
            rows={3}
            className="field min-h-[84px]"
            placeholder='e.g. "Spent 25 at Fresh Market from Main Checking." or "Groceries 850 from Cash"'
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
          />

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  setInstruction(ex);
                  void analyzeInstruction(undefined, ex);
                }}
                className="shrink-0 px-2.5 py-1 rounded-full bg-[#F5F6F8] border border-[#E1E5EA] text-[11px] text-[#626A75] hover:text-[#111318] hover:border-[#08090B]"
              >
                {ex}
              </button>
            ))}
          </div>

          <button type="submit" disabled={analyzing || !instruction.trim()} className="primary-btn w-full h-10 justify-center">
            {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            <span>{analyzing ? "Analyzing..." : "Analyze & Preview"}</span>
          </button>
        </form>

        {proposal && (
          <section className="card p-4 space-y-3 border-[#08090B]">
            <div className="flex items-center justify-between gap-2 border-b border-[#E1E5EA] pb-2.5">
              <div>
                <div className="text-xs font-semibold text-[#111318]">Confirm &amp; Edit Entry</div>
                <div className="text-[11px] text-[#626A75]">{proposal.summary}</div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#F5F6F8] border border-[#E1E5EA] text-[10px] font-medium text-[#626A75]">
                {providerLabel}
              </span>
            </div>

            {proposal.needsClarification && proposal.clarificationQuestion && (
              <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2">
                {proposal.clarificationQuestion}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="label">Action Type</label>
                <select
                  className="field"
                  value={dest}
                  onChange={(e) => setDest(e.target.value as EditableDestination)}
                >
                  <option value="transaction_expense">Expense</option>
                  <option value="transaction_income">Income</option>
                  <option value="transfer">Transfer</option>
                  <option value="debt_loan_payment">Loan / Debt Repayment</option>
                  <option value="debt_loan_create">Lend / Borrow</option>
                </select>
              </div>
              <div>
                <label className="label">Amount</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  className="field tabular-nums font-semibold"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="label">{dest === "transfer" ? "From Account" : "Account"}</label>
                <select className="field" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>

              {dest === "transfer" ? (
                <div>
                  <label className="label">To Account</label>
                  <select className="field" value={destAccountId} onChange={(e) => setDestAccountId(e.target.value)}>
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
              ) : dest === "debt_loan_payment" || dest === "debt_loan_create" ? (
                <div>
                  <label className="label">Contact</label>
                  <input
                    className="field"
                    value={personName}
                    onChange={(e) => setPersonName(e.target.value)}
                    placeholder="Person name"
                  />
                </div>
              ) : (
                <div>
                  <label className="label">Category</label>
                  <select
                    className="field"
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                  >
                    {activeCategories
                      .filter((c) => c.kind === (dest === "transaction_income" ? "income" : "expense"))
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="label">Date</label>
                <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div>
                <label className="label">Description</label>
                <input className="field" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={submitCtrl.isSubmitting}
                onClick={() => void handleConfirmSave()}
                className="primary-btn flex-1 h-10 justify-center"
              >
                {submitCtrl.isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>Confirm &amp; Save</span>
              </button>
              <button
                type="button"
                onClick={() => setProposal(null)}
                className="secondary-btn h-10"
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        {statusMsg && (
          <div
            role={statusMsg.tone === "error" ? "alert" : "status"}
            className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
              statusMsg.tone === "error"
                ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                : statusMsg.tone === "pending"
                  ? "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
                  : "bg-white border-[#CDD4DE] text-[#111318]"
            }`}
          >
            {statusMsg.text}
          </div>
        )}
      </main>
    </div>
  );
}
