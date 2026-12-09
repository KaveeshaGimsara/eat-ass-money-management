"use client";

import { FormEvent, useMemo, useState } from "react";
import { Archive, GripVertical, Loader2, Plus } from "lucide-react";
import { IconPicker } from "@/components/ui/icon-picker";
import { useIdempotentSubmit } from "@/components/ui/use-idempotent-submit";
import {
  ActionMenu,
  CategoryIcon,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  ModalShell,
  StatusPill,
} from "@/components/ui/primitives";
import { getCategoryDependencies } from "@/lib/finance/default-categories";
import type { Category, CategoryNature, Transaction, TransactionKind } from "@/lib/finance/types";

interface SettingsCategoriesViewProps {
  categories: Category[];
  transactions: Transaction[];
  profileId: string;
  onCreateCategory: (cat: Omit<Category, "id">, idempotencyKey?: string) => void | Promise<void>;
  onUpdateCategory: (catId: string, patch: Partial<Category>) => void | Promise<void>;
  onReorderCategories: (orderedIds: string[]) => void;
  onDeleteCategory: (catId: string, reassignToId?: string) => void;
  onOpenRelatedTransactions?: (categoryName: string) => void;
}

const ICON_OPTIONS = [
  "briefcase",
  "banknote",
  "utensils",
  "shopping-bag",
  "home",
  "car",
  "graduation-cap",
  "heart-pulse",
  "film",
  "plane",
  "landmark",
  "piggy-bank",
  "briefcase-business",
  "heart-handshake",
  "laptop",
  "receipt",
  "fuel",
  "gift",
];

export function SettingsCategoriesView({
  categories,
  transactions,
  profileId,
  onCreateCategory,
  onUpdateCategory,
  onReorderCategories,
  onDeleteCategory,
  onOpenRelatedTransactions,
}: SettingsCategoriesViewProps) {
  const [kindTab, setKindTab] = useState<TransactionKind>("expense");
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [detailCategory, setDetailCategory] = useState<Category | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [reassignId, setReassignId] = useState("");
  const catSubmit = useIdempotentSubmit("cat");

  const [form, setForm] = useState({
    name: "",
    description: "",
    kind: "expense" as TransactionKind,
    nature: "need" as CategoryNature,
    icon: "wallet",
    iconBg: "#111318",
    iconFg: "#FFFFFF",
    iconSize: 16,
    parentId: "",
  });

  const scoped = useMemo(
    () =>
      categories
        .filter((c) => c.profileId === profileId && c.kind === kindTab && (showArchived ? Boolean(c.isArchived) : !c.isArchived))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [categories, profileId, kindTab, showArchived],
  );

  const topLevel = scoped.filter((c) => !c.parentId);
  const childrenOf = (pid: string) => scoped.filter((c) => c.parentId === pid);

  const allSameKindActive = categories.filter(
    (c) => c.profileId === profileId && c.kind === (deleteTarget?.kind ?? kindTab) && !c.isArchived && c.id !== deleteTarget?.id,
  );

  const deleteDeps = deleteTarget ? getCategoryDependencies(deleteTarget, categories, transactions) : null;

  function openCreate(parentId = "") {
    catSubmit.reset();
    setEditing(null);
    setForm({
      name: "",
      description: "",
      kind: kindTab,
      nature: "need",
      icon: kindTab === "income" ? "wallet" : "shopping-bag",
      iconBg: "#111318",
      iconFg: "#FFFFFF",
      iconSize: 16,
      parentId,
    });
    setModalOpen(true);
  }

  function openEdit(cat: Category) {
    catSubmit.reset();
    setEditing(cat);
    setForm({
      name: cat.name,
      description: cat.description ?? "",
      kind: cat.kind,
      nature: cat.nature ?? "need",
      icon: cat.icon || "wallet",
      iconBg: cat.iconBg || "#111318",
      iconFg: cat.iconFg || "#FFFFFF",
      iconSize: cat.iconSize ?? 16,
      parentId: cat.parentId ?? "",
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || catSubmit.isSubmitting) return;
    const res = await catSubmit.execute(async (idempotencyKey) => {
      if (editing) {
        await onUpdateCategory(editing.id, {
          name: form.name.trim(),
          description: form.description.trim() || null,
          nature: form.nature,
          icon: form.icon,
          iconBg: form.iconBg,
          iconFg: form.iconFg,
          iconSize: form.iconSize,
          parentId: form.parentId || null,
        });
      } else {
        await onCreateCategory(
          {
            profileId,
            name: form.name.trim(),
            description: form.description.trim() || null,
            kind: form.kind,
            nature: form.nature,
            icon: form.icon,
            iconBg: form.iconBg,
            iconFg: form.iconFg,
            iconSize: form.iconSize,
            color: "#111318",
            parentId: form.parentId || null,
            sortOrder: scoped.length + 1,
            isSystem: false,
            isHidden: false,
            isArchived: false,
          },
          idempotencyKey,
        );
      }
    });
    if (res.ok) setModalOpen(false);
  }

  function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    const ids = topLevel.map((c) => c.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, draggedId);
    onReorderCategories(ids);
    setDraggedId(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            className={`secondary-btn ${kindTab === "expense" ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
            onClick={() => setKindTab("expense")}
          >
            Expense Categories
          </button>
          <button
            className={`secondary-btn ${kindTab === "income" ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
            onClick={() => setKindTab("income")}
          >
            Income Categories
          </button>
          <button
            className={`secondary-btn ${showArchived ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
            onClick={() => setShowArchived(!showArchived)}
          >
            <Archive size={14} /> {showArchived ? "Active" : "Archived"}
          </button>
        </div>

        <button className="primary-btn" onClick={() => openCreate("")}>
          <Plus size={14} /> New main category
        </button>
      </div>

      {topLevel.length ? (
        <div className="space-y-3">
          {topLevel.map((parent) => {
            const subs = childrenOf(parent.id);
            const pDeps = getCategoryDependencies(parent, categories, transactions);

            return (
              <div
                key={parent.id}
                draggable
                onDragStart={() => setDraggedId(parent.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(parent.id)}
                className="card p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <GripVertical size={15} className="text-[var(--ink-muted)] cursor-grab shrink-0" />
                    <CategoryIcon
                      name={parent.icon}
                      bg={parent.iconBg}
                      fg={parent.iconFg}
                      size={parent.iconSize ?? 16}
                      withBadge
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[var(--ink)]">{parent.name}</span>
                        {parent.nature && <StatusPill label={parent.nature} tone="brand" />}
                        {parent.isHidden && <StatusPill label="Hidden" tone="neutral" />}
                        <span className="text-[11px] text-[var(--ink-muted)]">{pDeps.transactionCount} tx</span>
                      </div>
                      {parent.description && <p className="text-xs text-[var(--ink-muted)] truncate">{parent.description}</p>}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button className="secondary-btn !py-1 !px-2 !text-xs" onClick={() => openCreate(parent.id)}>
                      + Sub
                    </button>
                    <ActionMenu
                      items={[
                        { label: "View details", onClick: () => setDetailCategory(parent) },
                        { label: "Edit category", onClick: () => openEdit(parent) },
                        {
                          label: parent.isHidden ? "Show in pickers" : "Hide from pickers",
                          onClick: () => onUpdateCategory(parent.id, { isHidden: !parent.isHidden }),
                        },
                        {
                          label: parent.isArchived ? "Restore category" : "Archive category",
                          onClick: () => onUpdateCategory(parent.id, { isArchived: !parent.isArchived }),
                        },
                        {
                          label: "Delete safely",
                          danger: true,
                          onClick: () => {
                            setDeleteTarget(parent);
                            setReassignId(allSameKindActive[0]?.id ?? "");
                          },
                        },
                      ]}
                    />
                  </div>
                </div>

                {subs.length > 0 && (
                  <div className="ml-8 pl-4 border-l border-[var(--line)] space-y-2">
                    {subs.map((sub) => {
                      const grandChildren = childrenOf(sub.id);
                      const sDeps = getCategoryDependencies(sub, categories, transactions);
                      return (
                        <div key={sub.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-elevated)] px-3 py-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <CategoryIcon name={sub.icon} kind={kindTab} size={12} withBadge />
                              <span className="font-semibold text-[var(--ink)]">{sub.name}</span>
                              {sub.isHidden && <StatusPill label="Hidden" tone="neutral" />}
                              <span className="text-[var(--ink-muted)]">({sDeps.transactionCount} tx)</span>
                            </div>
                            <ActionMenu
                              items={[
                                { label: "View details", onClick: () => setDetailCategory(sub) },
                                { label: "+ Add 3rd level", onClick: () => openCreate(sub.id) },
                                { label: "Edit subcategory", onClick: () => openEdit(sub) },
                                {
                                  label: sub.isHidden ? "Show in pickers" : "Hide",
                                  onClick: () => onUpdateCategory(sub.id, { isHidden: !sub.isHidden }),
                                },
                                {
                                  label: "Delete",
                                  danger: true,
                                  onClick: () => {
                                    setDeleteTarget(sub);
                                    setReassignId(allSameKindActive[0]?.id ?? "");
                                  },
                                },
                              ]}
                            />
                          </div>

                          {grandChildren.length > 0 && (
                            <div className="ml-6 pl-3 border-l border-[var(--line)] space-y-1">
                              {grandChildren.map((leaf) => {
                                const lDeps = getCategoryDependencies(leaf, categories, transactions);
                                return (
                                  <div key={leaf.id} className="flex items-center justify-between rounded px-2.5 py-1.5 text-[11.5px] bg-[var(--surface)] border border-[var(--line)]">
                                    <span className="inline-flex items-center gap-1.5">
                                      <CategoryIcon name={leaf.icon} kind={kindTab} size={12} />
                                      <span>{leaf.name}</span>
                                      <span className="text-[var(--ink-muted)]">({lDeps.transactionCount} tx)</span>
                                    </span>
                                    <ActionMenu
                                      items={[
                                        { label: "Edit", onClick: () => openEdit(leaf) },
                                        {
                                          label: "Delete",
                                          danger: true,
                                          onClick: () => {
                                            setDeleteTarget(leaf);
                                            setReassignId(allSameKindActive[0]?.id ?? "");
                                          },
                                        },
                                      ]}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-10"><EmptyState text="No categories in this section." /></div>
      )}

      {modalOpen && (
        <ModalShell title={editing ? "Edit category" : "Create category"} onClose={() => setModalOpen(false)}>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="label">Category name</label>
              <input className="field" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Description (optional)</label>
              <input className="field" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Nature</label>
                <select className="field" value={form.nature} onChange={(e) => setForm((f) => ({ ...f, nature: e.target.value as CategoryNature }))}>
                  <option value="essential">Essential</option>
                  <option value="need">Need</option>
                  <option value="want">Want</option>
                </select>
              </div>
              <div>
                <label className="label">Parent category</label>
                <select className="field" value={form.parentId} onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}>
                  <option value="">Top-level category</option>
                  {categories.filter((c) => c.profileId === profileId && c.kind === form.kind && !c.isArchived && c.id !== editing?.id).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="label">Lucide Icon & Palette</label>
              <IconPicker
                icon={form.icon}
                iconBg={form.iconBg}
                iconFg={form.iconFg}
                iconSize={form.iconSize}
                onChange={(next) =>
                  setForm((f) => ({
                    ...f,
                    icon: next.icon,
                    iconBg: next.iconBg,
                    iconFg: next.iconFg,
                    iconSize: next.iconSize,
                  }))
                }
              />
            </div>
            {catSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {catSubmit.error}
              </div>
            )}
            <button type="submit" disabled={catSubmit.isSubmitting} className="primary-btn w-full py-2.5">
              {catSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
              {catSubmit.isSubmitting ? "Saving category..." : editing ? "Save category" : "Create category"}
            </button>
          </form>
        </ModalShell>
      )}

      {deleteTarget && deleteDeps && (
        <ConfirmDialog
          title={`Delete category "${deleteTarget.name}"?`}
          message={
            deleteDeps.childCount > 0
              ? `This category has ${deleteDeps.childCount} active subcategories. Delete or archive subcategories first.`
              : deleteDeps.transactionCount > 0
                ? `"${deleteTarget.name}" has ${deleteDeps.transactionCount} linked transaction(s). Reassign them to another category before deleting so historical data is preserved.`
                : `Delete "${deleteTarget.name}" permanently?`
          }
          confirmLabel={deleteDeps.transactionCount > 0 ? "Reassign & delete" : "Delete category"}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteDeps.childCount > 0) return;
            if (deleteDeps.transactionCount > 0 && !reassignId) return;
            onDeleteCategory(deleteTarget.id, deleteDeps.transactionCount > 0 ? reassignId : undefined);
            setDeleteTarget(null);
          }}
        >
          {deleteDeps.transactionCount > 0 && deleteDeps.childCount === 0 && (
            <div>
              <label className="label">Reassign transactions to:</label>
              <select className="field" value={reassignId} onChange={(e) => setReassignId(e.target.value)}>
                {allSameKindActive.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}
        </ConfirmDialog>
      )}

      {/* Category Detail View */}
      {detailCategory && (() => {
        const subNodes = categories.filter((c) => c.parentId === detailCategory.id && !c.isArchived);
        const subIds = new Set([detailCategory.id, ...subNodes.map((s) => s.id)]);
        const subNames = new Set([detailCategory.name.toLowerCase(), ...subNodes.map((s) => s.name.toLowerCase())]);
        const relTx = transactions.filter(
          (t) =>
            !t.isDeleted &&
            t.profileId === detailCategory.profileId &&
            ((t.categoryId && subIds.has(t.categoryId)) || subNames.has((t.category || "").toLowerCase())),
        );
        const total = relTx.reduce((s, t) => s + t.amount, 0);
        const cur = relTx[0]?.currency ?? "LKR";
        return (
          <ModalShell
            title={detailCategory.name}
            subtitle={`${detailCategory.kind.toUpperCase()} · ${subNodes.length} subcategories · ${relTx.length} transaction(s)`}
            onClose={() => setDetailCategory(null)}
            wide
          >
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] p-3">
                <div><span className="text-[var(--ink-muted)] block">Total Volume</span><strong className="text-sm">{fmtMoney(total, cur, false)}</strong></div>
                <div><span className="text-[var(--ink-muted)] block">Transactions</span><strong className="text-sm">{relTx.length}</strong></div>
                <div><span className="text-[var(--ink-muted)] block">Subcategories</span><strong className="text-sm">{subNodes.length}</strong></div>
              </div>
              {subNodes.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-1.5">Subcategories</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {subNodes.map((s) => (
                      <span key={s.id} className="px-2.5 py-1 rounded-md bg-[var(--surface-elevated)] border border-[var(--line)] font-medium">
                        {s.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <h4 className="font-semibold mb-1.5">Recent Transactions</h4>
                {relTx.length > 0 ? (
                  <div className="border border-[var(--line)] rounded-lg divide-y divide-[#E1E5EA] max-h-48 overflow-y-auto">
                    {relTx.slice(0, 8).map((tx) => (
                      <div key={tx.id} className="px-3 py-2 flex justify-between">
                        <span>{tx.description || tx.category} · <span className="text-[var(--ink-muted)]">{fmtDate(tx.occurredAt)}</span></span>
                        <strong className="tabular-nums">{fmtMoney(tx.amount, tx.currency, false)}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[var(--ink-muted)]">No transactions recorded under this category yet.</p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                {onOpenRelatedTransactions && (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => {
                      const nm = detailCategory.name;
                      setDetailCategory(null);
                      onOpenRelatedTransactions(nm);
                    }}
                  >
                    Filter in Transactions
                  </button>
                )}
                <button type="button" className="secondary-btn" onClick={() => setDetailCategory(null)}>Close</button>
              </div>
            </div>
          </ModalShell>
        );
      })()}
    </div>
  );
}
