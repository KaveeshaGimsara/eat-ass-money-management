"use client";

import { FormEvent, useMemo, useState } from "react";
import { Archive, ArrowDown, ArrowUp, Loader2, Plus, Search, Star } from "lucide-react";
import { IconPicker } from "@/components/ui/icon-picker";
import { useIdempotentSubmit } from "@/components/ui/use-idempotent-submit";
import {
  ActionMenu,
  CategoryIcon,
  ConfirmDialog,
  EmptyState,
  fmtMoney,
  ModalShell,
  StatusPill,
} from "@/components/ui/primitives";
import type {
  Account,
  Category,
  FinanceProfile,
  TransactionEntryKind,
  TransactionTemplate,
} from "@/lib/finance/types";

interface SettingsTemplatesViewProps {
  templates: TransactionTemplate[];
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  hideAmounts: boolean;
  onCreateTemplate: (tpl: Omit<TransactionTemplate, "id">, idempotencyKey?: string) => void | Promise<void>;
  onUpdateTemplate: (id: string, patch: Partial<TransactionTemplate>) => void | Promise<void>;
  onDuplicateTemplate: (tpl: TransactionTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onMoveTemplateOrder: (id: string, delta: -1 | 1) => void;
}

export function SettingsTemplatesView({
  templates,
  profiles,
  accounts,
  categories,
  hideAmounts,
  onCreateTemplate,
  onUpdateTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onMoveTemplateOrder,
}: SettingsTemplatesViewProps) {
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TransactionTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TransactionTemplate | null>(null);
  const tplSubmit = useIdempotentSubmit("tpl");

  const activeProfiles = profiles.filter((p) => !p.isArchived);
  const activeAccounts = accounts.filter((a) => !a.isArchived);

  const [form, setForm] = useState({
    name: "",
    transactionType: "expense" as TransactionEntryKind,
    amount: "",
    currency: activeProfiles[0]?.baseCurrency ?? "LKR",
    profileId: activeProfiles[0]?.id ?? "",
    accountId: activeAccounts[0]?.id ?? "",
    destinationAccountId: activeAccounts[1]?.id ?? "",
    categoryName: "Groceries",
    subcategoryName: "",
    payee: "",
    description: "",
    tagsInput: "",
    icon: "bookmark",
    isFavorite: false,
  });

  const sorted = useMemo(
    () =>
      templates
        .filter((t) => (showArchived ? Boolean(t.isArchived) : !t.isArchived))
        .filter((t) => {
          if (!search.trim()) return true;
          const q = search.trim().toLowerCase();
          return `${t.name} ${t.categoryName} ${t.payee ?? ""} ${t.description}`.toLowerCase().includes(q);
        })
        .sort((a, b) => {
          if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) return a.isFavorite ? -1 : 1;
          return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        }),
    [templates, showArchived, search],
  );

  const openCreate = () => {
    tplSubmit.reset();
    setEditing(null);
    const profId = activeProfiles[0]?.id ?? "";
    const profAcc = activeAccounts.find((a) => a.profileId === profId) ?? activeAccounts[0];
    setForm({
      name: "",
      transactionType: "expense",
      amount: "",
      currency: profAcc?.currency ?? "LKR",
      profileId: profId,
      accountId: profAcc?.id ?? "",
      destinationAccountId: activeAccounts.find((a) => a.id !== profAcc?.id)?.id ?? "",
      categoryName: "Groceries",
      subcategoryName: "",
      payee: "",
      description: "",
      tagsInput: "",
      icon: "shopping-basket",
      isFavorite: false,
    });
    setModalOpen(true);
  };

  const openEdit = (t: TransactionTemplate) => {
    tplSubmit.reset();
    setEditing(t);
    setForm({
      name: t.name,
      transactionType: t.transactionType ?? t.kind,
      amount: t.amount != null ? String(t.amount) : "",
      currency: t.currency,
      profileId: t.profileId,
      accountId: t.accountId,
      destinationAccountId: t.destinationAccountId ?? "",
      categoryName: t.categoryName,
      subcategoryName: t.subcategoryName ?? "",
      payee: t.payee ?? "",
      description: t.description,
      tagsInput: (t.tags ?? []).join(", "),
      icon: t.icon ?? "bookmark",
      isFavorite: Boolean(t.isFavorite),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.accountId || tplSubmit.isSubmitting) return;
    const kind = form.transactionType === "income" || form.transactionType === "debt_collection" ? "income" : "expense";
    const tags = form.tagsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedAmt = form.amount.trim() ? Number(form.amount) : null;
    const selectedAcc = accounts.find((a) => a.id === form.accountId);

    const payload: Omit<TransactionTemplate, "id"> = {
      profileId: form.profileId || selectedAcc?.profileId || activeProfiles[0]?.id || "prof-personal",
      name: form.name.trim(),
      accountId: form.accountId,
      destinationAccountId: form.transactionType === "transfer" ? form.destinationAccountId || null : null,
      categoryName: form.categoryName.trim() || "Uncategorised",
      subcategoryName: form.subcategoryName.trim() || null,
      kind,
      transactionType: form.transactionType,
      amount: parsedAmt && Number.isFinite(parsedAmt) && parsedAmt > 0 ? parsedAmt : null,
      currency: selectedAcc?.currency ?? form.currency ?? "LKR",
      description: form.description.trim() || form.name.trim(),
      payee: form.payee.trim() || null,
      paymentMethod: "Card",
      tags,
      icon: form.icon || "bookmark",
      sortOrder: editing?.sortOrder ?? templates.length,
      isFavorite: form.isFavorite,
      isArchived: editing?.isArchived ?? false,
    };

    const res = await tplSubmit.execute(async (idempotencyKey) => {
      if (editing) await onUpdateTemplate(editing.id, payload);
      else await onCreateTemplate(payload, idempotencyKey);
    });
    if (res.ok) setModalOpen(false);
  };

  const profileCategories = categories.filter(
    (c) => c.profileId === form.profileId && !c.isArchived,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--ink)]">Quick Templates</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Reusable presets for Income, Expense, Transfer, Debt Payment, and Debt Collection. Selecting a template pre-fills the form without auto-saving.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={`secondary-btn !text-xs ${showArchived ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
            onClick={() => setShowArchived((s) => !s)}
          >
            <Archive size={13} /> {showArchived ? "Active" : "Archived"}
          </button>
          <button type="button" className="primary-btn !text-xs" onClick={openCreate}>
            <Plus size={14} /> New template
          </button>
        </div>
      </div>

      <div className="relative max-w-sm">
        <label htmlFor="templates-search" className="sr-only">Search templates</label>
        <Search size={14} className="absolute left-3 top-2.5 text-[var(--ink-muted)]" />
        <input
          id="templates-search"
          aria-label="Search templates"
          className="field !pl-8 !py-1.5 !text-xs"
          placeholder="Search templates by name, category, payee..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {sorted.length ? (
        <div className="space-y-2.5">
          {sorted.map((tpl, idx) => {
            const prof = profiles.find((p) => p.id === tpl.profileId);
            const acc = accounts.find((a) => a.id === tpl.accountId);
            const destAcc = tpl.destinationAccountId
              ? accounts.find((a) => a.id === tpl.destinationAccountId)
              : null;
            return (
              <div
                key={tpl.id}
                className="card p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryIcon name={tpl.icon || "bookmark"} kind={tpl.kind} withBadge />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm text-[var(--ink)] truncate">{tpl.name}</span>
                      <StatusPill label={(tpl.transactionType ?? tpl.kind).replace("_", " ")} tone="brand" />
                      {tpl.isFavorite && <StatusPill label="Favourite" tone="warn" />}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] truncate mt-0.5">
                      {prof?.name ?? "Profile"} · {acc?.name ?? "Account"}
                      {destAcc ? ` → ${destAcc.name}` : ""} · {tpl.categoryName}
                      {tpl.subcategoryName ? ` › ${tpl.subcategoryName}` : ""}
                      {tpl.payee ? ` · ${tpl.payee}` : ""}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-semibold text-[var(--ink)] tabular-nums mr-1">
                    {tpl.amount ? fmtMoney(tpl.amount, tpl.currency, hideAmounts) : "Open amount"}
                  </span>
                  <button
                    type="button"
                    title={tpl.isFavorite ? "Unfavourite" : "Mark favourite"}
                    onClick={() => onUpdateTemplate(tpl.id, { isFavorite: !tpl.isFavorite })}
                    className={`icon-btn !w-7 !h-7 ${tpl.isFavorite ? "text-amber-500" : ""}`}
                  >
                    <Star size={13} fill={tpl.isFavorite ? "currentColor" : "none"} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn !w-7 !h-7"
                    disabled={idx === 0}
                    onClick={() => onMoveTemplateOrder(tpl.id, -1)}
                    title="Move up"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn !w-7 !h-7"
                    disabled={idx === sorted.length - 1}
                    onClick={() => onMoveTemplateOrder(tpl.id, 1)}
                    title="Move down"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <ActionMenu
                    items={[
                      { label: "Edit template", onClick: () => openEdit(tpl) },
                      { label: "Duplicate", onClick: () => onDuplicateTemplate(tpl) },
                      {
                        label: tpl.isArchived ? "Restore" : "Archive",
                        onClick: () => onUpdateTemplate(tpl.id, { isArchived: !tpl.isArchived }),
                      },
                      { label: "Delete", danger: true, onClick: () => setDeleteTarget(tpl) },
                    ]}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-8">
          <EmptyState
            text={showArchived ? "No archived templates." : "No quick templates match this search."}
            action={!showArchived ? <button className="primary-btn" onClick={openCreate}><Plus size={14} /> New template</button> : undefined}
          />
        </div>
      )}

      {modalOpen && (
        <ModalShell title={editing ? "Edit Quick Template" : "New Quick Template"} onClose={() => setModalOpen(false)} wide>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="label">Template Name</label>
                <input
                  className="field"
                  placeholder="e.g. Monthly Rent, Salary, Fuel Fill-up"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="label">Record Type</label>
                <select
                  className="field"
                  value={form.transactionType}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, transactionType: e.target.value as TransactionEntryKind }))
                  }
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                  <option value="transfer">Transfer</option>
                  <option value="debt_payment">Debt Payment</option>
                  <option value="debt_collection">Debt Collection</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="label">Financial Profile</label>
                <select
                  className="field"
                  value={form.profileId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const acc = activeAccounts.find((a) => a.profileId === pid) ?? activeAccounts[0];
                    setForm((f) => ({
                      ...f,
                      profileId: pid,
                      accountId: acc?.id ?? f.accountId,
                      currency: acc?.currency ?? f.currency,
                    }));
                  }}
                >
                  {activeProfiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{form.transactionType === "transfer" ? "From Account" : "Account"}</label>
                <select
                  className="field"
                  value={form.accountId}
                  onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                  ))}
                </select>
              </div>
              {form.transactionType === "transfer" ? (
                <div>
                  <label className="label">Destination Account</label>
                  <select
                    className="field"
                    value={form.destinationAccountId}
                    onChange={(e) => setForm((f) => ({ ...f, destinationAccountId: e.target.value }))}
                  >
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="label">Category</label>
                  <input
                    className="field"
                    list="tpl-categories-list"
                    value={form.categoryName}
                    onChange={(e) => setForm((f) => ({ ...f, categoryName: e.target.value }))}
                  />
                  <datalist id="tpl-categories-list">
                    {profileCategories.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
              )}
              <div>
                <label className="label">Default Amount (optional)</label>
                <input
                  className="field"
                  type="number"
                  step="0.01"
                  placeholder="Optional"
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="label">Subcategory (optional)</label>
                <input
                  className="field"
                  value={form.subcategoryName}
                  onChange={(e) => setForm((f) => ({ ...f, subcategoryName: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Payee / Person</label>
                <input
                  className="field"
                  value={form.payee}
                  onChange={(e) => setForm((f) => ({ ...f, payee: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Tags (comma separated)</label>
                <input
                  className="field"
                  placeholder="recurring, tax"
                  value={form.tagsInput}
                  onChange={(e) => setForm((f) => ({ ...f, tagsInput: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <input
                className="field"
                placeholder="Default note / description"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={form.isFavorite}
                  onChange={(e) => setForm((f) => ({ ...f, isFavorite: e.target.checked }))}
                />
                Pin as Favourite template
              </label>
            </div>

            <div>
              <label className="label">Template Icon</label>
              <IconPicker
                icon={form.icon}
                allowResize={false}
                onChange={(next) => setForm((f) => ({ ...f, icon: next.icon }))}
              />
            </div>

            {tplSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {tplSubmit.error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="secondary-btn" disabled={tplSubmit.isSubmitting} onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={tplSubmit.isSubmitting}>
                {tplSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {tplSubmit.isSubmitting ? "Saving Template..." : editing ? "Save Template" : "Create Template"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete template "${deleteTarget.name}"?`}
          message="Deleting this template removes only the shortcut — existing transactions remain untouched."
          confirmLabel="Delete template"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            onDeleteTemplate(deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
}
