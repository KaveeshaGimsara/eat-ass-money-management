"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  Bookmark,
  Bot,
  CheckCircle2,
  Delete,
  Grid2x2,
  HandCoins,
  Keyboard,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  Star,
} from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";
import { AccountIcon, fmtMoney } from "@/components/ui/primitives";
import { useIdempotentSubmit } from "@/components/ui/use-idempotent-submit";
import { QuickChrome, type QuickMode } from "@/components/quick/quick-chrome";
import {
  localDateInputToIso,
  toLocalDateKey,
} from "@/lib/finance/formatters";
import { useQuickLedger } from "@/lib/finance/quick-sync";
import type { TransactionTemplate } from "@/lib/finance/types";

interface SessionEntryLog {
  idempotencyKey: string;
  title: string;
  amountLabel: string;
  status: "synced" | "queued_offline" | "error";
  message: string;
  action: string;
  payload: Record<string, unknown>;
}

const TITLE_MAP: Record<Exclude<QuickMode, "ai">, string> = {
  hub: "Quick Hub",
  expense: "Quick Expense",
  income: "Quick Income",
  transfer: "Quick Transfer",
  lend: "Lend Money",
  borrow: "Borrow Money",
  repayment: "Repayment",
  balance: "Adjust Balance",
};

export function QuickEntryClient({ mode }: { mode: Exclude<QuickMode, "ai"> }) {
  const searchParams = useSearchParams();
  const templateParam = searchParams.get("template");
  const {
    data,
    loading,
    online,
    outbox,
    syncingOutbox,
    flushOutbox,
    rememberUsage,
    submitQuickAction,
    dismissOutboxItem,
  } = useQuickLedger();

  const submitCtrl = useIdempotentSubmit(`q-${mode}`);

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
  const activeTemplates = useMemo(
    () => (data?.transactionTemplates ?? []).filter((t) => !t.isArchived),
    [data?.transactionTemplates],
  );
  const quickPrefs = data?.ownerSettings.uiPreferences?.quickEntry;

  const [profileId, setProfileId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [destAccountId, setDestAccountId] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => toLocalDateKey());
  const [personId, setPersonId] = useState("");
  const [newPersonName, setNewPersonName] = useState("");
  const [selectedObligationId, setSelectedObligationId] = useState("");
  const [repayKind, setRepayKind] = useState<"loan" | "debt">("loan");
  const [showKeypad, setShowKeypad] = useState(false);
  const [loadedTemplateName, setLoadedTemplateName] = useState<string | null>(null);
  const [appliedTemplateParam, setAppliedTemplateParam] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "pending" | "error"; text: string } | null>(null);
  const [sessionLogs, setSessionLogs] = useState<SessionEntryLog[]>([]);

  // Initialize defaults once reference data loads
  useEffect(() => {
    if (!data) return;
    if (!profileId && activeProfiles.length > 0) {
      const defProf =
        (quickPrefs?.defaultProfileId &&
          activeProfiles.find((p) => p.id === quickPrefs.defaultProfileId)?.id) ||
        activeProfiles[0].id;
      setProfileId(defProf);
    }
    if (!accountId && activeAccounts.length > 0) {
      const defAcc =
        (quickPrefs?.defaultAccountId &&
          activeAccounts.find((a) => a.id === quickPrefs.defaultAccountId)?.id) ||
        (quickPrefs?.recentAccountIds?.[0] &&
          activeAccounts.find((a) => a.id === quickPrefs.recentAccountIds?.[0])?.id) ||
        activeAccounts[0].id;
      setAccountId(defAcc);
      if (!destAccountId) {
        const second = activeAccounts.find((a) => a.id !== defAcc)?.id ?? activeAccounts[0].id;
        setDestAccountId(second);
      }
    }
  }, [data, activeProfiles, activeAccounts, quickPrefs, profileId, accountId, destAccountId]);

  const kindFilter = mode === "income" ? "income" : "expense";
  const scopedCategories = useMemo(() => {
    const byKind = activeCategories.filter((c) => c.kind === kindFilter);
    const byProf = profileId ? byKind.filter((c) => c.profileId === profileId) : byKind;
    return byProf.length ? byProf : byKind;
  }, [activeCategories, kindFilter, profileId]);

  useEffect(() => {
    if (!categoryName && scopedCategories.length > 0 && (mode === "expense" || mode === "income")) {
      const recentMatch = (quickPrefs?.recentCategories ?? []).find((rc) =>
        scopedCategories.some((c) => c.name === rc),
      );
      const favMatch = (quickPrefs?.favoriteCategories ?? []).find((fc) =>
        scopedCategories.some((c) => c.name === fc),
      );
      setCategoryName(recentMatch ?? favMatch ?? scopedCategories[0].name);
    }
  }, [scopedCategories, categoryName, quickPrefs, mode]);

  const openLoans = useMemo(
    () => (data?.loans ?? []).filter((l) => l.status !== "settled" && l.status !== "closed" && l.outstanding > 0),
    [data?.loans],
  );
  const openDebts = useMemo(
    () => (data?.debts ?? []).filter((d) => d.status !== "settled" && d.status !== "closed" && d.outstanding > 0),
    [data?.debts],
  );

  useEffect(() => {
    if (mode !== "repayment") return;
    if (repayKind === "loan" && !selectedObligationId && openLoans.length > 0) {
      setSelectedObligationId(openLoans[0].id);
      if (openLoans[0].accountId) setAccountId(openLoans[0].accountId);
    } else if (repayKind === "debt" && !selectedObligationId && openDebts.length > 0) {
      setSelectedObligationId(openDebts[0].id);
      if (openDebts[0].accountId) setAccountId(openDebts[0].accountId);
    }
  }, [mode, repayKind, openLoans, openDebts, selectedObligationId]);

  const applyTemplate = (tpl: TransactionTemplate) => {
    setProfileId(tpl.profileId);
    if (tpl.accountId) setAccountId(tpl.accountId);
    if (tpl.destinationAccountId) setDestAccountId(tpl.destinationAccountId);
    if (tpl.categoryName) setCategoryName(tpl.categoryName);
    setAmount(tpl.amount != null && tpl.amount > 0 ? String(tpl.amount) : "");
    setDescription(tpl.description || tpl.name);
    setLoadedTemplateName(tpl.name);
    setFeedback(null);
  };

  useEffect(() => {
    if (!templateParam || appliedTemplateParam || !activeTemplates.length) return;
    const found = activeTemplates.find((t) => t.id === templateParam);
    if (found) {
      applyTemplate(found);
      setAppliedTemplateParam(true);
    }
  }, [templateParam, appliedTemplateParam, activeTemplates]);

  const selectedAcc = activeAccounts.find((a) => a.id === accountId) ?? activeAccounts[0];
  const destAcc = activeAccounts.find((a) => a.id === destAccountId) ?? activeAccounts[1] ?? activeAccounts[0];

  const favoriteAccounts = useMemo(() => {
    const favIds = new Set(quickPrefs?.favoriteAccountIds ?? []);
    const recentIds = new Set(quickPrefs?.recentAccountIds ?? []);
    const matched = activeAccounts.filter((a) => favIds.has(a.id) || recentIds.has(a.id));
    return (matched.length ? matched : activeAccounts).slice(0, 5);
  }, [activeAccounts, quickPrefs]);

  const quickCategoryChips = useMemo(() => {
    const preferred = [
      ...(quickPrefs?.favoriteCategories ?? []),
      ...(quickPrefs?.recentCategories ?? []),
    ];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const name of [...preferred, ...scopedCategories.map((c) => c.name)]) {
      if (!name || seen.has(name)) continue;
      if (scopedCategories.some((c) => c.name === name)) {
        seen.add(name);
        list.push(name);
      }
      if (list.length >= 8) break;
    }
    return list;
  }, [quickPrefs, scopedCategories]);

  const matchingTemplates = useMemo(() => {
    if (mode === "transfer") {
      return activeTemplates.filter((t) => t.transactionType === "transfer");
    }
    if (mode === "expense" || mode === "income") {
      return activeTemplates.filter((t) => t.transactionType !== "transfer" && t.kind === mode);
    }
    return activeTemplates;
  }, [activeTemplates, mode]);

  const handleKeypadPress = (key: string) => {
    if (key === "clear") {
      setAmount("");
      return;
    }
    if (key === "back") {
      setAmount((prev) => prev.slice(0, -1));
      return;
    }
    if (key.startsWith("+")) {
      const addVal = Number(key.slice(1));
      setAmount((prev) => String((Number(prev) || 0) + addVal));
      return;
    }
    if (key === ".") {
      setAmount((prev) => (prev.includes(".") ? prev : prev ? `${prev}.` : "0."));
      return;
    }
    setAmount((prev) => (prev === "0" ? key : `${prev}${key}`));
  };

  const executeSave = async (addAnother: boolean) => {
    if (!data || submitCtrl.isSubmitting) return;
    const numericAmt = Number(amount);

    if (mode !== "balance" && (!Number.isFinite(numericAmt) || numericAmt <= 0)) {
      setFeedback({ tone: "error", text: "Enter a valid positive amount." });
      return;
    }
    if (mode === "balance" && !Number.isFinite(numericAmt)) {
      setFeedback({ tone: "error", text: "Enter a valid target balance." });
      return;
    }
    if (!selectedAcc) {
      setFeedback({ tone: "error", text: "Please select an account." });
      return;
    }

    await submitCtrl.execute(async (idempotencyKey) => {
      let action = "transaction.create";
      let payload: Record<string, unknown> = {};
      let title = "";
      let amountLabel = "";
      const occurredAt = localDateInputToIso(date);

      if (mode === "expense" || mode === "income") {
        const matchedCat = scopedCategories.find((c) => c.name === categoryName);
        action = "transaction.create";
        payload = {
          profileId: profileId || selectedAcc.profileId,
          accountId: selectedAcc.id,
          categoryId: matchedCat?.id ?? null,
          kind: mode,
          transactionType: mode,
          amount: numericAmt,
          currency: selectedAcc.currency,
          category: categoryName || (mode === "income" ? "Income" : "Other"),
          description: description.trim() || categoryName || (mode === "income" ? "Income" : "Expense"),
          payee: description.trim() || undefined,
          status: "cleared",
          occurredAt,
        };
        title = String(payload.description);
        amountLabel = `${mode === "income" ? "+" : "−"}${fmtMoney(numericAmt, selectedAcc.currency)}`;
      } else if (mode === "transfer") {
        if (!destAcc || destAcc.id === selectedAcc.id) {
          setFeedback({ tone: "error", text: "Source and destination accounts must be different." });
          return;
        }
        action = "transfer.create";
        payload = {
          sourceProfileId: selectedAcc.profileId,
          sourceAccountId: selectedAcc.id,
          destinationProfileId: destAcc.profileId,
          destinationAccountId: destAcc.id,
          sourceAmount: numericAmt,
          destinationAmount: numericAmt,
          exchangeRate: 1,
          fee: 0,
          purpose: "own_account",
          notes: description.trim() || `${selectedAcc.name} → ${destAcc.name}`,
          occurredAt,
        };
        title = `${selectedAcc.name} → ${destAcc.name}`;
        amountLabel = fmtMoney(numericAmt, selectedAcc.currency);
      } else if (mode === "lend" || mode === "borrow") {
        const chosenPerson = (data.people ?? []).find((p) => p.id === personId);
        const contactName = chosenPerson?.name || newPersonName.trim();
        if (!contactName) {
          setFeedback({ tone: "error", text: "Select or enter a contact name." });
          return;
        }
        action = mode === "lend" ? "loan.create" : "debt.create";
        payload = {
          profileId: profileId || selectedAcc.profileId,
          accountId: selectedAcc.id,
          ...(chosenPerson ? { personId: chosenPerson.id } : { personName: contactName }),
          principal: numericAmt,
          currency: selectedAcc.currency,
          description: description.trim() || (mode === "lend" ? `Lent to ${contactName}` : `Borrowed from ${contactName}`),
          occurredAt,
        };
        title = String(payload.description);
        amountLabel = fmtMoney(numericAmt, selectedAcc.currency);
      } else if (mode === "repayment") {
        const list = repayKind === "loan" ? openLoans : openDebts;
        const target = list.find((o) => o.id === selectedObligationId);
        if (!target) {
          setFeedback({ tone: "error", text: `Select an open ${repayKind} record.` });
          return;
        }
        if (numericAmt > target.outstanding + 0.01) {
          setFeedback({
            tone: "error",
            text: `Amount exceeds remaining ${fmtMoney(target.outstanding, target.currency)}.`,
          });
          return;
        }
        action = repayKind === "loan" ? "loan.payment" : "debt.payment";
        payload = {
          ...(repayKind === "loan" ? { loanId: target.id } : { debtId: target.id }),
          accountId: selectedAcc.id,
          amount: numericAmt,
          note: description.trim() || "Quick repayment",
          occurredAt,
        };
        const pName = data.people.find((p) => p.id === target.personId)?.name ?? "Contact";
        title = repayKind === "loan" ? `${pName} → Me (Repayment)` : `Me → ${pName} (Repayment)`;
        amountLabel = fmtMoney(numericAmt, target.currency);
      } else if (mode === "balance") {
        const curBal = selectedAcc.balance ?? selectedAcc.openingBalance ?? 0;
        const diff = Number((numericAmt - curBal).toFixed(2));
        if (diff === 0) {
          setFeedback({ tone: "ok", text: "Balance already matches target amount." });
          return;
        }
        action = "transaction.create";
        payload = {
          profileId: selectedAcc.profileId,
          accountId: selectedAcc.id,
          kind: diff > 0 ? "income" : "expense",
          transactionType: "adjustment",
          amount: Math.abs(diff),
          currency: selectedAcc.currency,
          category: "Balance Adjustment",
          description: description.trim() || `Balance adjustment to ${numericAmt}`,
          payee: "Owner Adjustment",
          status: "reconciled",
          occurredAt,
        };
        title = `Adjust ${selectedAcc.name} to ${fmtMoney(numericAmt, selectedAcc.currency)}`;
        amountLabel = `${diff > 0 ? "+" : "−"}${fmtMoney(Math.abs(diff), selectedAcc.currency)}`;
      }

      const res = await submitQuickAction(action, payload, idempotencyKey);
      setSessionLogs((prev) => [
        {
          idempotencyKey: res.idempotencyKey,
          title,
          amountLabel,
          status: res.status,
          message: res.message,
          action,
          payload,
        },
        ...prev.slice(0, 9),
      ]);

      if (res.status === "error") {
        setFeedback({ tone: "error", text: res.message });
        return;
      }

      void rememberUsage({
        accountId: selectedAcc.id,
        categoryName: mode === "expense" || mode === "income" ? categoryName : undefined,
      });

      setFeedback({
        tone: res.status === "synced" ? "ok" : "pending",
        text:
          res.status === "synced"
            ? `${title} saved.`
            : `${title} saved offline — queued for sync.`,
      });

      if (addAnother) {
        setAmount("");
        setDescription("");
        setLoadedTemplateName(null);
      }
    });
  };

  if (loading && !data) {
    return <AppLoader label="Quick Entry" sublabel="Loading accounts & templates..." />;
  }

  return (
    <div className="min-h-screen bg-[#EDF2F6] text-[#111318] pb-10">
      <QuickChrome
        activeMode={mode}
        title={TITLE_MAP[mode]}
        online={online}
        pendingCount={outbox.length}
        syncing={syncingOutbox}
        onSyncNow={() => void flushOutbox()}
      />

      <main className="max-w-lg mx-auto px-3.5 pt-4 space-y-4">
        {mode === "hub" ? (
          <>
            <section className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { href: "/quick/expense", title: "Quick Expense", sub: "Debit an account", icon: Minus, dark: true },
                  { href: "/quick/income", title: "Quick Income", sub: "Credit an account", icon: Plus, dark: false },
                  { href: "/quick/transfer", title: "Transfer", sub: "Move funds safely", icon: ArrowLeftRight, dark: false },
                  { href: "/quick/ai", title: "Ass AI Entry", sub: "English or Sinhala", icon: Bot, dark: false },
                  { href: "/quick/lend", title: "Lend Money", sub: "Track receivable", icon: HandCoins, dark: false },
                  { href: "/quick/borrow", title: "Borrow Money", sub: "Track payable", icon: HandCoins, dark: false },
                  { href: "/quick/repayment", title: "Repayment", sub: "Settle loan or debt", icon: CheckCircle2, dark: false },
                  { href: "/quick/balance", title: "Adjust Balance", sub: "Reconcile balance", icon: Scale, dark: false },
                ] as const
              ).map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href}
                    href={card.href}
                    className={`rounded-2xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
                      card.dark
                        ? "bg-[#08090B] border-[#08090B] text-white"
                        : "bg-white border-[#E1E5EA] text-[#111318] hover:border-[#CDD4DE]"
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-[9px] inline-flex items-center justify-center ${
                        card.dark ? "bg-[#191C22] text-white" : "bg-[#F5F6F8] text-[#111318] border border-[#E1E5EA]"
                      }`}
                    >
                      <Icon size={15} />
                    </span>
                    <div>
                      <div className="text-sm font-semibold leading-tight">{card.title}</div>
                      <div className={`text-[11px] mt-0.5 ${card.dark ? "text-[#9299A3]" : "text-[#626A75]"}`}>
                        {card.sub}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </section>

            {/* Quick Templates Launcher */}
            {activeTemplates.length > 0 && (
              <section className="card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-[#111318] flex items-center gap-1.5">
                    <Bookmark size={13} /> Quick Templates
                  </div>
                  <Link href="/" className="text-[11px] text-[#626A75] hover:text-[#111318]">
                    Manage
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {activeTemplates.slice(0, 8).map((tpl) => {
                    const targetPath =
                      tpl.transactionType === "transfer"
                        ? `/quick/transfer?template=${encodeURIComponent(tpl.id)}`
                        : tpl.kind === "income"
                          ? `/quick/income?template=${encodeURIComponent(tpl.id)}`
                          : `/quick/expense?template=${encodeURIComponent(tpl.id)}`;
                    return (
                      <Link
                        key={tpl.id}
                        href={targetPath}
                        className="rounded-xl border border-[#E1E5EA] bg-[#F5F6F8] hover:border-[#111318] p-2.5 text-left transition-colors"
                      >
                        <div className="text-xs font-semibold text-[#111318] truncate">{tpl.name}</div>
                        <div className="text-[11px] text-[#626A75] truncate mt-0.5">
                          {tpl.amount ? fmtMoney(tpl.amount, tpl.currency) : tpl.categoryName}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Account Balances Strip */}
            <section className="card p-4 space-y-2.5">
              <div className="text-xs font-semibold text-[#111318]">Accounts</div>
              <div className="space-y-1.5">
                {activeAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-2.5 py-1.5 border-b last:border-b-0 border-[#E1E5EA]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AccountIcon
                        accountType={acc.type}
                        name={acc.name}
                        icon={acc.icon}
                        color={acc.color}
                        iconBg={acc.iconBg}
                        size={14}
                        withBadge
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#111318] truncate">{acc.name}</div>
                        <div className="text-[10px] text-[#626A75] capitalize">{acc.type.replaceAll("_", " ")}</div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-[#111318] shrink-0">
                      {fmtMoney(acc.balance ?? acc.openingBalance, acc.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void executeSave(false);
            }}
            className="space-y-3.5"
          >
            {loadedTemplateName && (
              <div className="rounded-xl bg-white border border-[#CDD4DE] px-3.5 py-2 text-xs flex items-center justify-between gap-2">
                <span>
                  Template loaded: <strong className="text-[#111318]">{loadedTemplateName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setLoadedTemplateName(null)}
                  className="text-[11px] text-[#626A75] hover:text-[#111318]"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Large Amount Card + Mobile Numeric Keypad */}
            <section className="card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="quick-amount-input" className="text-xs font-medium text-[#626A75]">
                  {mode === "balance" ? "Target Account Balance" : "Amount"} ({selectedAcc?.currency ?? "LKR"})
                </label>
                <button
                  type="button"
                  onClick={() => setShowKeypad((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#626A75] hover:text-[#111318]"
                >
                  <Keyboard size={13} />
                  <span>{showKeypad ? "Hide Keypad" : "Keypad"}</span>
                </button>
              </div>

              <div className="flex items-baseline gap-2 border-b border-[#E1E5EA] pb-2">
                <span className="text-lg font-semibold text-[#626A75]">
                  {selectedAcc?.currency ?? "LKR"}
                </span>
                <input
                  id="quick-amount-input"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={mode === "balance" ? undefined : "0.01"}
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-transparent text-3xl sm:text-4xl font-bold tracking-tight text-[#111318] tabular-nums focus:outline-none"
                  autoFocus
                />
              </div>

              {mode === "balance" && selectedAcc && (
                <div className="flex items-center justify-between text-xs text-[#626A75]">
                  <span>Current: {fmtMoney(selectedAcc.balance ?? selectedAcc.openingBalance, selectedAcc.currency)}</span>
                  {Number.isFinite(Number(amount)) && amount.trim() !== "" && (
                    <span className="font-semibold text-[#111318] tabular-nums">
                      Diff: {Number(amount) - (selectedAcc.balance ?? selectedAcc.openingBalance) >= 0 ? "+" : "−"}
                      {fmtMoney(Math.abs(Number(amount) - (selectedAcc.balance ?? selectedAcc.openingBalance)), selectedAcc.currency)}
                    </span>
                  )}
                </div>
              )}

              {showKeypad && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-4 gap-1.5">
                    {["+100", "+500", "+1000", "clear"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleKeypadPress(preset)}
                        className="h-8 rounded-lg bg-[#F5F6F8] border border-[#E1E5EA] text-xs font-medium text-[#111318] hover:border-[#08090B]"
                      >
                        {preset === "clear" ? "Clear" : preset}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"].map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleKeypadPress(key)}
                        className="h-11 rounded-xl bg-[#F5F6F8] border border-[#E1E5EA] text-base font-semibold text-[#111318] active:bg-[#E5EAF0] flex items-center justify-center tabular-nums"
                      >
                        {key === "back" ? <Delete size={17} /> : key}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Quick Templates Strip */}
            {matchingTemplates.length > 0 && (mode === "expense" || mode === "income" || mode === "transfer") && (
              <section className="card p-3.5 space-y-2">
                <div className="text-[11px] font-semibold text-[#626A75] flex items-center gap-1">
                  <Bookmark size={12} /> Quick Templates
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {matchingTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="shrink-0 px-3 py-1.5 rounded-full bg-[#F5F6F8] border border-[#E1E5EA] hover:border-[#08090B] text-xs font-medium text-[#111318]"
                    >
                      {tpl.name}
                      {tpl.amount ? ` · ${tpl.amount}` : ""}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Account / Repayment / Contact Selectors */}
            <section className="card p-4 space-y-3.5">
              {mode === "repayment" && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    {(["loan", "debt"] as const).map((rk) => (
                      <button
                        key={rk}
                        type="button"
                        onClick={() => {
                          setRepayKind(rk);
                          setSelectedObligationId("");
                        }}
                        className={`h-9 rounded-xl text-xs font-semibold border ${
                          repayKind === rk
                            ? "bg-[#08090B] text-white border-[#08090B]"
                            : "bg-[#F5F6F8] text-[#626A75] border-[#E1E5EA]"
                        }`}
                      >
                        {rk === "loan" ? `Loan Received (${openLoans.length})` : `Debt Paid (${openDebts.length})`}
                      </button>
                    ))}
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="quick-obligation" className="label !mb-0">
                        Select {repayKind === "loan" ? "Loan Receivable" : "Debt Payable"}
                      </label>
                      {(() => {
                        const t = (repayKind === "loan" ? openLoans : openDebts).find(
                          (o) => o.id === selectedObligationId,
                        );
                        return t ? (
                          <button
                            type="button"
                            onClick={() => setAmount(String(t.outstanding))}
                            className="text-[11px] font-semibold text-[#111318] hover:underline"
                          >
                            Fill Full ({fmtMoney(t.outstanding, t.currency)})
                          </button>
                        ) : null;
                      })()}
                    </div>
                    <select
                      id="quick-obligation"
                      className="field"
                      value={selectedObligationId}
                      onChange={(e) => setSelectedObligationId(e.target.value)}
                    >
                      <option value="">Choose record...</option>
                      {(repayKind === "loan" ? openLoans : openDebts).map((o) => {
                        const pName = data?.people.find((p) => p.id === o.personId)?.name ?? "Contact";
                        return (
                          <option key={o.id} value={o.id}>
                            {pName} · {fmtMoney(o.outstanding, o.currency)} left ({o.description || repayKind})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              )}

              {(mode === "lend" || mode === "borrow") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="quick-person" className="label">
                      Contact
                    </label>
                    <select
                      id="quick-person"
                      className="field"
                      value={personId}
                      onChange={(e) => setPersonId(e.target.value)}
                    >
                      <option value="">New contact...</option>
                      {(data?.people ?? []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.relationship})
                        </option>
                      ))}
                    </select>
                  </div>
                  {!personId && (
                    <div>
                      <label htmlFor="quick-new-person" className="label">
                        New contact name
                      </label>
                      <input
                        id="quick-new-person"
                        className="field"
                        placeholder="e.g. Alex Morgan"
                        value={newPersonName}
                        onChange={(e) => setNewPersonName(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Favourite Accounts Strip */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#626A75] flex items-center gap-1">
                  <Star size={11} /> {mode === "transfer" ? "From Account" : "Account"}
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {favoriteAccounts.map((acc) => {
                    const active = acc.id === accountId;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setAccountId(acc.id);
                          setProfileId(acc.profileId);
                        }}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          active
                            ? "bg-[#08090B] text-white border-[#08090B]"
                            : "bg-[#F5F6F8] text-[#111318] border-[#E1E5EA]"
                        }`}
                      >
                        {acc.name} · {fmtMoney(acc.balance ?? acc.openingBalance, acc.currency)}
                      </button>
                    );
                  })}
                </div>
                <select
                  aria-label="Account"
                  className="field"
                  value={accountId}
                  onChange={(e) => {
                    setAccountId(e.target.value);
                    const found = activeAccounts.find((a) => a.id === e.target.value);
                    if (found) setProfileId(found.profileId);
                  }}
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({fmtMoney(acc.balance ?? acc.openingBalance, acc.currency)})
                    </option>
                  ))}
                </select>
              </div>

              {mode === "transfer" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="quick-dest-acc" className="label !mb-0">
                      To Account
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const tmp = accountId;
                        setAccountId(destAccountId);
                        setDestAccountId(tmp);
                      }}
                      className="text-[11px] font-medium text-[#111318] hover:underline"
                    >
                      Swap accounts
                    </button>
                  </div>
                  <select
                    id="quick-dest-acc"
                    className="field"
                    value={destAccountId}
                    onChange={(e) => setDestAccountId(e.target.value)}
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({fmtMoney(acc.balance ?? acc.openingBalance, acc.currency)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(mode === "expense" || mode === "income") && (
                <div className="space-y-1.5">
                  <label htmlFor="quick-category" className="label !mb-0">
                    Category
                  </label>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {quickCategoryChips.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryName(cat)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium border ${
                          categoryName === cat
                            ? "bg-[#08090B] text-white border-[#08090B]"
                            : "bg-[#F5F6F8] text-[#111318] border-[#E1E5EA]"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <select
                    id="quick-category"
                    className="field"
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                  >
                    {scopedCategories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="quick-profile" className="label">
                    Financial Profile
                  </label>
                  <select
                    id="quick-profile"
                    className="field"
                    value={profileId}
                    onChange={(e) => setProfileId(e.target.value)}
                  >
                    {activeProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="quick-date" className="label">
                    Date
                  </label>
                  <input
                    id="quick-date"
                    type="date"
                    className="field"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="quick-desc" className="label">
                  Description (optional)
                </label>
                <input
                  id="quick-desc"
                  className="field"
                  placeholder="Merchant, note, or details..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </section>

            {feedback && (
              <div
                role={feedback.tone === "error" ? "alert" : "status"}
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                  feedback.tone === "error"
                    ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                    : feedback.tone === "pending"
                      ? "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
                      : "bg-white border-[#CDD4DE] text-[#111318]"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="submit"
                disabled={submitCtrl.isSubmitting}
                className="primary-btn h-11 justify-center"
              >
                {submitCtrl.isSubmitting ? <Loader2 size={15} className="animate-spin" /> : null}
                <span>Save</span>
              </button>
              <button
                type="button"
                disabled={submitCtrl.isSubmitting}
                onClick={() => void executeSave(true)}
                className="secondary-btn h-11 justify-center !bg-white"
              >
                <span>Save &amp; Add Another</span>
              </button>
            </div>
          </form>
        )}

        {/* Session & Pending Outbox List */}
        {(outbox.length > 0 || sessionLogs.length > 0) && (
          <section className="card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[#111318] flex items-center gap-1.5">
                <Grid2x2 size={13} /> Activity &amp; Sync Queue
              </div>
              {outbox.length > 0 && (
                <button
                  type="button"
                  onClick={() => void flushOutbox()}
                  disabled={!online || syncingOutbox}
                  className="text-[11px] font-medium text-[#111318] hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw size={11} className={syncingOutbox ? "animate-spin" : ""} /> Sync now
                </button>
              )}
            </div>

            {outbox.map((item) => (
              <div
                key={item.idempotencyKey}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#111318] truncate">
                    {String(item.payload.description || item.payload.notes || item.action)}
                  </div>
                  <div className="text-[10px] text-[#92400E] truncate">
                    {item.status === "conflict" ? item.conflictReason : "Pending offline sync"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void dismissOutboxItem(item.idempotencyKey)}
                  className="text-[10px] font-medium text-[#92400E] hover:underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            ))}

            {sessionLogs
              .filter((s) => !outbox.some((o) => o.idempotencyKey === s.idempotencyKey))
              .map((log) => (
                <div
                  key={log.idempotencyKey}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E1E5EA] bg-[#F5F6F8] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#111318] truncate">{log.title}</div>
                    <div className="text-[10px] text-[#626A75]">
                      {log.status === "synced" ? "Confirmed in PostgreSQL" : log.message}
                    </div>
                  </div>
                  <span className="font-semibold tabular-nums text-[#111318] shrink-0">{log.amountLabel}</span>
                </div>
              ))}
          </section>
        )}
      </main>
    </div>
  );
}
