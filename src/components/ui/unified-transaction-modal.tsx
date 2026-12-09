"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ArrowDownLeft, ArrowUpRight, Bookmark, Calculator, Check, Loader2, Star, X } from "lucide-react";
import { AttachmentUploader } from "./attachment-uploader";
import { CategoryPicker } from "./category-picker";
import { AccountIcon, DrawerShell } from "./primitives";
import { useIdempotentSubmit } from "./use-idempotent-submit";
import { evaluateAmountExpression } from "@/lib/finance/rules-engine";
import { localDateInputToIso, toLocalDateKey } from "@/lib/finance/formatters";
import type {
  Account,
  AttachmentRecord,
  Category,
  FinanceProfile,
  Transaction,
  TransactionStatus,
  TransactionTemplate,
  TransferPreferences,
  TransferPurpose,
} from "@/lib/finance/types";

export type UnifiedEntryMode = "income" | "expense" | "transfer";

type SplitDraft = { id: string; categoryName: string; amount: string; description: string };

export interface UnifiedTransactionSubmitPayload {
  idempotencyKey?: string;
  mode: UnifiedEntryMode;
  editingTxId?: string | null;
  profileId: string;
  accountId: string;
  categoryId?: string | null;
  subcategoryId?: string | null;
  categoryName: string;
  subcategoryName?: string;
  amount: number;
  currency: string;
  occurredAt: string;
  payee: string;
  description: string;
  paymentMethod: string;
  referenceNumber?: string;
  note: string;
  status: TransactionStatus;
  tags: string[];
  splits: Array<{ id: string; transactionId: string; categoryName: string; amount: number; description: string }>;
  attachment?: AttachmentRecord | null;
  // Transfer-specific fields
  sourceProfileId?: string;
  sourceAccountId?: string;
  destinationProfileId?: string;
  destinationAccountId?: string;
  destinationAmount?: number;
  exchangeRate?: number;
  fee?: number;
  purpose?: TransferPurpose;
}

export function UnifiedTransactionModal({
  initialMode = "expense",
  editingTx,
  initialTemplate,
  defaultProfileId,
  defaultAccountId,
  defaultDate,
  profiles,
  accounts,
  categories,
  transactions,
  templates = [],
  transferSettings,
  onClose,
  onManageCategories,
  onOpenAiCommand,
  onSubmit,
}: {
  initialMode?: UnifiedEntryMode;
  editingTx?: Transaction | null;
  initialTemplate?: TransactionTemplate | null;
  defaultProfileId?: string;
  defaultAccountId?: string;
  defaultDate?: string;
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  templates?: TransactionTemplate[];
  transferSettings?: TransferPreferences;
  onClose: () => void;
  onManageCategories: () => void;
  onOpenAiCommand?: () => void;
  onSubmit: (payload: UnifiedTransactionSubmitPayload) => Promise<void>;
}) {
  const activeProfiles = useMemo(() => profiles.filter((p) => !p.isArchived), [profiles]);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);

  const initialProf =
    editingTx?.profileId ??
    (defaultProfileId && defaultProfileId !== "all" ? defaultProfileId : activeProfiles[0]?.id ?? "");

  const [mode, setMode] = useState<UnifiedEntryMode>(editingTx ? editingTx.kind : initialMode);
  const [profileId, setProfileId] = useState<string>(initialProf);
  const [accountId, setAccountId] = useState<string>(
    editingTx?.accountId ??
      defaultAccountId ??
      activeAccounts.find((a) => a.profileId === initialProf)?.id ??
      activeAccounts[0]?.id ??
      "",
  );
  const [categoryId, setCategoryId] = useState<string | null>(editingTx?.categoryId ?? null);
  const [categoryName, setCategoryName] = useState<string>(
    editingTx?.category ?? (initialMode === "income" ? "Salary" : "Groceries"),
  );
  const [subcategoryId, setSubcategoryId] = useState<string | null>(editingTx?.subcategoryId ?? null);
  const [subcategoryName, setSubcategoryName] = useState<string | undefined>(editingTx?.subcategory);
  const [amountExpr, setAmountExpr] = useState<string>(editingTx ? String(editingTx.amount) : "");
  const [date, setDate] = useState<string>(
    editingTx ? toLocalDateKey(editingTx.occurredAt) : defaultDate || toLocalDateKey(),
  );
  const [payee, setPayee] = useState<string>(editingTx?.payee ?? "");
  const [description, setDescription] = useState<string>(editingTx?.description ?? "");
  const [paymentMethod, setPaymentMethod] = useState<string>(editingTx?.paymentMethod ?? "Card");
  const [referenceNumber, setReferenceNumber] = useState<string>(editingTx?.referenceNumber ?? "");
  const [note, setNote] = useState<string>(editingTx?.note ?? "");
  const [tagsInput, setTagsInput] = useState<string>((editingTx?.tags ?? []).join(", "));
  const [status, setStatus] = useState<TransactionStatus>(editingTx?.status ?? "cleared");
  const [splits, setSplits] = useState<SplitDraft[]>(
    (editingTx?.splits ?? []).map((s) => ({
      id: s.id,
      categoryName: s.categoryName ?? "Split",
      amount: String(s.amount),
      description: s.description,
    })),
  );
  const [attachment, setAttachment] = useState<AttachmentRecord | null>(null);

  // Transfer fields
  const [srcProfileId, setSrcProfileId] = useState<string>(initialProf);
  const [srcAccountId, setSrcAccountId] = useState<string>(
    transferSettings?.defaultFromAccountId ??
      defaultAccountId ??
      activeAccounts.find((a) => a.profileId === initialProf)?.id ??
      activeAccounts[0]?.id ??
      "",
  );
  const [dstProfileId, setDstProfileId] = useState<string>(
    activeProfiles.find((p) => p.id !== initialProf)?.id ?? initialProf,
  );
  const [dstAccountId, setDstAccountId] = useState<string>(
    transferSettings?.defaultToAccountId ??
      activeAccounts.find((a) => a.id !== (defaultAccountId ?? activeAccounts[0]?.id))?.id ??
      activeAccounts[0]?.id ??
      "",
  );
  const [fxRate, setFxRate] = useState<string>("1");
  const [transferFee, setTransferFee] = useState<string>(String(transferSettings?.defaultFee ?? 0));
  const [purpose, setPurpose] = useState<TransferPurpose>("own_account");
  const txSubmit = useIdempotentSubmit("tx");
  const submitting = txSubmit.isSubmitting;

  const profileAccounts = useMemo(
    () => activeAccounts.filter((a) => a.profileId === profileId),
    [activeAccounts, profileId],
  );
  const srcAccounts = useMemo(
    () => activeAccounts.filter((a) => a.profileId === srcProfileId),
    [activeAccounts, srcProfileId],
  );
  const dstAccounts = useMemo(
    () => activeAccounts.filter((a) => a.profileId === dstProfileId),
    [activeAccounts, dstProfileId],
  );

  // Synchronize account when switching Financial Profile cleanly
  useEffect(() => {
    if (profileAccounts.length && !profileAccounts.some((a) => a.id === accountId)) {
      setAccountId(profileAccounts[0].id);
    }
  }, [profileId, profileAccounts, accountId]);

  useEffect(() => {
    if (srcAccounts.length && !srcAccounts.some((a) => a.id === srcAccountId)) {
      setSrcAccountId(srcAccounts[0].id);
    }
  }, [srcProfileId, srcAccounts, srcAccountId]);

  useEffect(() => {
    if (dstAccounts.length && !dstAccounts.some((a) => a.id === dstAccountId)) {
      setDstAccountId(dstAccounts[0].id);
    }
  }, [dstProfileId, dstAccounts, dstAccountId]);

  const selectedAcc = activeAccounts.find((a) => a.id === accountId) ?? activeAccounts[0];
  const srcAcc = activeAccounts.find((a) => a.id === srcAccountId) ?? activeAccounts[0];
  const dstAcc = activeAccounts.find((a) => a.id === dstAccountId) ?? activeAccounts[0];
  const sameCurrency = !srcAcc || !dstAcc || srcAcc.currency === dstAcc.currency;

  const applyTemplateToForm = (tpl: TransactionTemplate) => {
    const nextMode: UnifiedEntryMode =
      tpl.transactionType === "transfer"
        ? "transfer"
        : tpl.kind === "income" || tpl.transactionType === "debt_collection"
          ? "income"
          : "expense";
    setMode(nextMode);
    setProfileId(tpl.profileId);
    setAccountId(tpl.accountId);
    if (nextMode === "transfer") {
      setSrcProfileId(tpl.profileId);
      setSrcAccountId(tpl.accountId);
      if (tpl.destinationAccountId) {
        const dst = activeAccounts.find((a) => a.id === tpl.destinationAccountId);
        if (dst) {
          setDstProfileId(dst.profileId);
          setDstAccountId(dst.id);
        }
      }
    }
    setCategoryId(null);
    setCategoryName(tpl.categoryName);
    setSubcategoryName(tpl.subcategoryName ?? undefined);
    setAmountExpr(tpl.amount != null ? String(tpl.amount) : "");
    setPayee(tpl.payee ?? "");
    setDescription(tpl.description);
    setTagsInput((tpl.tags ?? []).join(", "));
  };

  useEffect(() => {
    if (initialTemplate && !editingTx) {
      applyTemplateToForm(initialTemplate);
    }
  }, [initialTemplate, editingTx]);

  const usableTemplates = useMemo(
    () =>
      templates
        .filter((t) => !t.isArchived)
        .sort((a, b) => {
          if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) return a.isFavorite ? -1 : 1;
          return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        }),
    [templates],
  );

  const resolvedAmount = useMemo(() => evaluateAmountExpression(amountExpr), [amountExpr]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (txSubmit.isSubmitting) return;
    const numericAmount = resolvedAmount ?? Number(amountExpr);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      txSubmit.setError("Please enter a valid positive amount.");
      return;
    }

    const rateNum = sameCurrency ? 1 : Number(fxRate) || 1;
    await txSubmit.execute(async (idempotencyKey) => {
      await onSubmit({
        idempotencyKey,
        mode,
        editingTxId: editingTx?.id ?? null,
        profileId: mode === "transfer" ? srcProfileId : profileId,
        accountId: mode === "transfer" ? srcAccountId : accountId,
        categoryId,
        subcategoryId,
        categoryName,
        subcategoryName,
        amount: numericAmount,
        currency:
          mode === "transfer"
            ? srcAcc?.currency ?? "LKR"
            : selectedAcc?.currency ?? transferSettings?.defaultCurrency ?? "LKR",
        occurredAt: localDateInputToIso(date, editingTx?.occurredAt),
        payee: payee.trim(),
        description: description.trim() || (mode === "transfer" ? "Account transfer" : categoryName),
        paymentMethod,
        referenceNumber: referenceNumber.trim() || undefined,
        note: note.trim(),
        status,
        tags: tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        splits: splits
          .filter((s) => Number(s.amount) > 0)
          .map((s) => ({
            id: s.id,
            transactionId: editingTx?.id ?? "",
            categoryName: s.categoryName || categoryName,
            amount: Number(s.amount),
            description: s.description || s.categoryName,
          })),
        attachment,
        sourceProfileId: srcAcc?.profileId ?? srcProfileId,
        sourceAccountId: srcAccountId,
        destinationProfileId: dstAcc?.profileId ?? dstProfileId,
        destinationAccountId: dstAccountId,
        destinationAmount: Math.round(numericAmount * rateNum * 100) / 100,
        exchangeRate: rateNum,
        fee: Number(transferFee) || 0,
        purpose,
      });
    });
  };

  return (
    <DrawerShell
      title={editingTx ? "Edit Transaction" : "Add Transaction"}
      subtitle="Income, expense, or internal transfer across your accounts."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Quick Templates Strip */}
        {!editingTx && usableTemplates.length > 0 && (
          <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-elevated)] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                <Bookmark size={12} className="text-[var(--brand)]" /> Quick Templates
              </span>
            </div>
            {usableTemplates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {usableTemplates.slice(0, 8).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplateToForm(tpl)}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--brand)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition-colors"
                  >
                    {tpl.isFavorite && <Star size={11} className="text-[#D8B44A]" fill="currentColor" />}
                    <span>{tpl.name}</span>
                    {tpl.amount ? <span className="text-[var(--ink-muted)] tabular-nums">{tpl.currency} {tpl.amount}</span> : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Three-Option Segmented Control */}
        {!editingTx && (
          <div className="grid grid-cols-3 gap-1 p-1 rounded-[8px] bg-[var(--surface-elevated)] border border-[var(--line)]">
            {[
              { id: "income" as const, label: "Income", icon: ArrowDownLeft },
              { id: "expense" as const, label: "Expense", icon: ArrowUpRight },
              { id: "transfer" as const, label: "Transfer", icon: ArrowLeftRight },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    if (tab.id === "income") {
                      setCategoryId(null);
                      setCategoryName("Salary");
                    } else if (tab.id === "expense") {
                      setCategoryId(null);
                      setCategoryName("Groceries");
                    }
                  }}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-[6px] text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--brand)] text-white"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon size={14} strokeWidth={1.5} /> {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {mode === "transfer" ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--ink-muted)]">From (Source)</div>
                <select aria-label="Source financial profile" className="field bg-[var(--surface)]" value={srcProfileId} onChange={(e) => setSrcProfileId(e.target.value)}>
                  {activeProfiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.type})</option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  {srcAcc && (
                    <AccountIcon accountType={srcAcc.type} name={srcAcc.name} icon={srcAcc.icon} color={srcAcc.color} iconBg={srcAcc.iconBg} size={15} withBadge />
                  )}
                  <select aria-label="Source account" className="field bg-[var(--surface)]" value={srcAccountId} onChange={(e) => setSrcAccountId(e.target.value)}>
                    {srcAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--ink-muted)]">To (Destination)</div>
                <select aria-label="Destination financial profile" className="field bg-[var(--surface)]" value={dstProfileId} onChange={(e) => setDstProfileId(e.target.value)}>
                  {activeProfiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.type})</option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  {dstAcc && (
                    <AccountIcon accountType={dstAcc.type} name={dstAcc.name} icon={dstAcc.icon} color={dstAcc.color} iconBg={dstAcc.iconBg} size={15} withBadge />
                  )}
                  <select aria-label="Destination account" className="field bg-[var(--surface)]" value={dstAccountId} onChange={(e) => setDstAccountId(e.target.value)}>
                    {dstAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="label flex items-center justify-between">
                  <span>Amount ({srcAcc?.currency ?? "LKR"})</span>
                  {resolvedAmount !== null && (
                    <span className="text-[10px] text-[var(--income)] inline-flex items-center gap-0.5">
                      <Calculator size={10} /> {resolvedAmount}
                    </span>
                  )}
                </label>
                <input
                  id="tx-transfer-amount"
                  aria-label="Transfer amount"
                  className="field font-semibold"
                  placeholder="10000"
                  value={amountExpr}
                  onChange={(e) => setAmountExpr(e.target.value)}
                  required
                />
              </div>
              {!sameCurrency && (
                <div>
                  <label className="label">FX Rate ({srcAcc?.currency} → {dstAcc?.currency})</label>
                  <input className="field" type="number" step="0.0001" value={fxRate} onChange={(e) => setFxRate(e.target.value)} />
                </div>
              )}
              <div>
                <label className="label">Transfer Fee</label>
                <input className="field" type="number" step="0.01" value={transferFee} onChange={(e) => setTransferFee(e.target.value)} />
              </div>
              <div>
                <label className="label">Date</label>
                <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Purpose</label>
                <select className="field" value={purpose} onChange={(e) => setPurpose(e.target.value as TransferPurpose)}>
                  <option value="own_account">Own Account Transfer</option>
                  <option value="owner_contribution">Owner Capital Contribution</option>
                  <option value="owner_draw">Owner Draw</option>
                  <option value="savings_movement">Savings / FD Movement</option>
                  <option value="credit_card_payment">Credit Card Payment</option>
                  <option value="cash_withdrawal">ATM / Cash Withdrawal</option>
                </select>
              </div>
              <div>
                <label htmlFor="tx-transfer-notes" className="label">Notes</label>
                <input id="tx-transfer-notes" className="field" placeholder="e.g. Monthly business reserve allocation" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>

            <div className="rounded-lg bg-[#DBEAFE] border border-[#BFDBFE] text-[#1E40AF] px-3 py-2 text-xs">
              Transfers execute atomically across linked ledger entries and never double-count as income or expenses.
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="label">Financial Profile</label>
                <select className="field" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
                  {activeProfiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{mode === "income" ? "Destination Account" : "Source Account"}</label>
                <div className="flex items-center gap-2">
                  {selectedAcc && (
                    <AccountIcon accountType={selectedAcc.type} name={selectedAcc.name} icon={selectedAcc.icon} color={selectedAcc.color} iconBg={selectedAcc.iconBg} size={15} withBadge />
                  )}
                  <select className="field" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    {(profileAccounts.length ? profileAccounts : activeAccounts).map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label flex items-center justify-between">
                  <span>Amount ({selectedAcc?.currency ?? "LKR"})</span>
                  {resolvedAmount !== null && (
                    <span className="text-[10px] text-[var(--income)] inline-flex items-center gap-0.5">
                      <Calculator size={10} /> {resolvedAmount}
                    </span>
                  )}
                </label>
                <input
                  id="tx-entry-amount"
                  aria-label="Transaction amount"
                  className="field font-semibold"
                  placeholder="e.g. 1500 + 250"
                  value={amountExpr}
                  onChange={(e) => setAmountExpr(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label">Date</label>
                <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">{mode === "income" ? "Income Category & Subcategory" : "Expense Category & Subcategory"}</label>
                <CategoryPicker
                  categories={categories}
                  transactions={transactions}
                  profileId={profileId}
                  kind={mode}
                  selectedName={categoryName}
                  onSelect={(cat) => {
                    if (cat.parentId) {
                      setSubcategoryId(cat.id);
                      setSubcategoryName(cat.name);
                      setCategoryId(cat.parentId);
                      setCategoryName(cat.name);
                    } else {
                      setCategoryId(cat.id);
                      setCategoryName(cat.name);
                      setSubcategoryId(null);
                      setSubcategoryName(undefined);
                    }
                  }}
                  onManageCategories={onManageCategories}
                />
              </div>
              <div>
                <label htmlFor="tx-payee" className="label">{mode === "income" ? "Payee / Income Source" : "Merchant / Payee"}</label>
                <input
                  id="tx-payee"
                  className="field"
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                  placeholder={mode === "income" ? "e.g. Employer or Client" : "e.g. Fresh Market, Uber"}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="tx-description" className="label">Description / Notes</label>
                <input id="tx-description" className="field" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description" />
              </div>
              <div>
                <label htmlFor="tx-tags" className="label">Tags (comma separated)</label>
                <input id="tx-tags" className="field" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="tax-deductible, client-a" />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="field" value={status} onChange={(e) => setStatus(e.target.value as TransactionStatus)}>
                  <option value="cleared">Cleared</option>
                  <option value="reconciled">Reconciled</option>
                  <option value="pending">Pending</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

            {/* Optional Splits */}
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink)]">Split Across Categories (Optional)</span>
                <button
                  type="button"
                  className="secondary-btn !py-1 !px-2 !text-xs"
                  onClick={() =>
                    setSplits((prev) => [
                      ...prev,
                      { id: `sp-${crypto.randomUUID()}`, categoryName, amount: "0", description: "" },
                    ])
                  }
                >
                  + Add split
                </button>
              </div>
              {splits.map((sp, i) => (
                <div key={sp.id} className="grid grid-cols-12 gap-2">
                  <input
                    className="field col-span-4 bg-[var(--surface)]"
                    placeholder="Category"
                    value={sp.categoryName}
                    onChange={(e) =>
                      setSplits((prev) => prev.map((x, idx) => (idx === i ? { ...x, categoryName: e.target.value } : x)))
                    }
                  />
                  <input
                    className="field col-span-5 bg-[var(--surface)]"
                    placeholder="Note"
                    value={sp.description}
                    onChange={(e) =>
                      setSplits((prev) => prev.map((x, idx) => (idx === i ? { ...x, description: e.target.value } : x)))
                    }
                  />
                  <input
                    className="field col-span-2 bg-[var(--surface)]"
                    type="number"
                    step="0.01"
                    value={sp.amount}
                    onChange={(e) =>
                      setSplits((prev) => prev.map((x, idx) => (idx === i ? { ...x, amount: e.target.value } : x)))
                    }
                  />
                  <button
                    type="button"
                    className="secondary-btn col-span-1 justify-center !px-0"
                    onClick={() => setSplits((prev) => prev.filter((_, idx) => idx !== i))}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>

            <AttachmentUploader
              profileId={profileId}
              value={attachment}
              onUploaded={setAttachment}
              onClear={() => setAttachment(null)}
            />
          </>
        )}

        {txSubmit.error && (
          <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
            {txSubmit.error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
          <button type="button" className="secondary-btn" disabled={submitting} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary-btn" disabled={submitting}>
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} strokeWidth={1.5} />}
            <span>
              {submitting
                ? mode === "transfer"
                  ? "Posting Transfer..."
                  : editingTx
                    ? "Saving Changes..."
                    : "Saving Entry..."
                : mode === "transfer"
                  ? "Post Transfer"
                  : editingTx
                    ? "Save Changes"
                    : "Save Entry"}
            </span>
          </button>
        </div>
      </form>
    </DrawerShell>
  );
}
