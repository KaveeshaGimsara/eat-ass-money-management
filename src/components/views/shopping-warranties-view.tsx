"use client";

import { FormEvent, useRef, useState } from "react";
import { CheckCircle2, FileText, Plus, Search, ShieldCheck, ShoppingCart, Trash2, Upload } from "lucide-react";
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  ModalShell,
  PageHeading,
  StatusPill,
} from "@/components/ui/primitives";
import type { ShoppingList, ShoppingListItem, Warranty } from "@/lib/finance/types";

export function ShoppingListView({
  lists,
  items,
  visibleProfileIds,
  hideAmounts,
  onAddList,
  onDeleteList,
  onAddItem,
  onDeleteItem,
  onTogglePurchased,
  onConvertToTransaction,
}: {
  lists: ShoppingList[];
  items: ShoppingListItem[];
  visibleProfileIds: string[];
  hideAmounts: boolean;
  onAddList: (name: string) => void;
  onDeleteList?: (listId: string) => void;
  onAddItem: (listId: string, name: string, quantity: number, estimatedPrice: number) => void;
  onDeleteItem?: (itemId: string) => void;
  onTogglePurchased: (item: ShoppingListItem) => void;
  onConvertToTransaction: (item: ShoppingListItem, currency: string) => void;
}) {
  const [newListName, setNewListName] = useState("");
  const [itemDrafts, setItemDrafts] = useState<Record<string, { name: string; qty: string; price: string }>>({});
  const [deleteListTarget, setDeleteListTarget] = useState<ShoppingList | null>(null);

  const visibleLists = lists.filter((l) => visibleProfileIds.includes(l.profileId));

  return (
    <div className="space-y-6">
      <PageHeading
        title="Shopping Lists"
        subtitle="Plan purchases with estimated prices and convert bought items straight into expense transactions."
        action={
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newListName.trim()) return;
              onAddList(newListName.trim());
              setNewListName("");
            }}
          >
            <label htmlFor="new-shopping-list-name" className="sr-only">New shopping list name</label>
            <input
              id="new-shopping-list-name"
              aria-label="New shopping list name"
              className="field !w-48"
              placeholder="New list name..."
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
            />
            <button className="primary-btn"><Plus size={14} /> Create list</button>
          </form>
        }
      />

      {visibleLists.length ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleLists.map((list) => {
            const listItems = items.filter((i) => i.listId === list.id);
            const estTotal = listItems.reduce((s, i) => s + i.quantity * i.estimatedPrice, 0);
            const draft = itemDrafts[list.id] ?? { name: "", qty: "1", price: "" };

            return (
              <section key={list.id} className="card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-base text-[var(--ink)] inline-flex items-center gap-2">
                      <ShoppingCart size={16} className="text-[var(--income)]" /> {list.name}
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Estimated total: {fmtMoney(estTotal, list.currency, hideAmounts)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill label={`${listItems.filter((i) => i.isPurchased).length}/${listItems.length} bought`} tone="brand" />
                    {onDeleteList && (
                      <button
                        type="button"
                        className="icon-btn !w-7 !h-7 text-rose-600"
                        title="Delete list"
                        onClick={() => setDeleteListTarget(list)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[#E1E5EA]">
                  {listItems.map((it) => (
                    <div key={it.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={it.isPurchased}
                          onChange={() => onTogglePurchased(it)}
                        />
                        <span className={`font-medium truncate ${it.isPurchased ? "line-through text-[var(--ink-muted)]" : "text-[var(--ink)]"}`}>
                          {it.name} (×{it.quantity})
                        </span>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-semibold">{fmtMoney(it.actualPrice ?? it.estimatedPrice * it.quantity, list.currency, hideAmounts)}</span>
                        {it.isPurchased && !it.transactionId && (
                          <button
                            className="secondary-btn !py-1 !px-2 !text-[11px]"
                            onClick={() => onConvertToTransaction(it, list.currency)}
                          >
                            Log expense
                          </button>
                        )}
                        {it.transactionId && <StatusPill label="Logged" tone="brand" />}
                        {onDeleteItem && (
                          <button type="button" className="icon-btn !w-6 !h-6 text-[var(--ink-muted)] hover:text-rose-600" onClick={() => onDeleteItem(it.id)}>
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {!listItems.length && <p className="text-xs text-[var(--ink-muted)] py-3">No items in this list yet.</p>}
                </div>

                <form
                  className="grid grid-cols-[1fr_64px_90px_auto] gap-2 pt-2 border-t border-[var(--line)]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!draft.name.trim()) return;
                    onAddItem(list.id, draft.name.trim(), Number(draft.qty) || 1, Number(draft.price) || 0);
                    setItemDrafts((p) => ({ ...p, [list.id]: { name: "", qty: "1", price: "" } }));
                  }}
                >
                  <input
                    className="field !py-1.5 !text-xs"
                    placeholder="Item name..."
                    value={draft.name}
                    onChange={(e) => setItemDrafts((p) => ({ ...p, [list.id]: { ...draft, name: e.target.value } }))}
                  />
                  <input
                    type="number"
                    min="1"
                    className="field !py-1.5 !text-xs"
                    placeholder="Qty"
                    value={draft.qty}
                    onChange={(e) => setItemDrafts((p) => ({ ...p, [list.id]: { ...draft, qty: e.target.value } }))}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="field !py-1.5 !text-xs"
                    placeholder="Est. price"
                    value={draft.price}
                    onChange={(e) => setItemDrafts((p) => ({ ...p, [list.id]: { ...draft, price: e.target.value } }))}
                  />
                  <button className="primary-btn !py-1.5 !px-3 !text-xs">Add</button>
                </form>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card p-10"><EmptyState text="Create your first shopping list above." /></div>
      )}

      {deleteListTarget && (
        <ConfirmDialog
          title={`Delete shopping list "${deleteListTarget.name}"?`}
          message="Removes this shopping list and its planned items without deleting logged expense transactions."
          confirmLabel="Delete List"
          onCancel={() => setDeleteListTarget(null)}
          onConfirm={() => {
            onDeleteList?.(deleteListTarget.id);
            setDeleteListTarget(null);
          }}
        />
      )}
    </div>
  );
}

export function WarrantiesView({
  warranties,
  visibleProfileIds,
  hideAmounts,
  embedded = false,
  onAddWarranty,
  onUpdateWarranty,
  onDeleteWarranty,
}: {
  warranties: Warranty[];
  visibleProfileIds: string[];
  hideAmounts: boolean;
  embedded?: boolean;
  onAddWarranty: () => void;
  onUpdateWarranty?: (id: string, patch: Partial<Warranty>) => void;
  onDeleteWarranty?: (id: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [detailItem, setDetailItem] = useState<Warranty | null>(null);
  const [editing, setEditing] = useState<Warranty | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<Warranty | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Warranty | null>(null);

  const [editProduct, setEditProduct] = useState("");
  const [editMerchant, setEditMerchant] = useState("");
  const [editMonths, setEditMonths] = useState("12");
  const [editExpiry, setEditExpiry] = useState("");
  const [editInvoice, setEditInvoice] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const openEdit = (w: Warranty) => {
    setEditing(w);
    setEditProduct(w.productName);
    setEditMerchant(w.merchant ?? "");
    setEditMonths(String(w.warrantyMonths));
    setEditExpiry(w.expiryDate.slice(0, 10));
    setEditInvoice(w.invoiceReference ?? "");
    setEditNotes(w.notes ?? "");
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editProduct.trim()) return;
    onUpdateWarranty?.(editing.id, {
      productName: editProduct.trim(),
      merchant: editMerchant.trim() || null,
      warrantyMonths: Math.max(0, Number(editMonths) || 0),
      expiryDate: editExpiry || editing.expiryDate,
      invoiceReference: editInvoice.trim() || null,
      notes: editNotes.trim() || null,
    });
    setEditing(null);
  };

  const handleReplaceAttachmentFile = async (w: Warranty, file: File) => {
    try {
      const presignRes = await fetch("/api/attachments/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: w.profileId,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
        }),
      });
      const json = await presignRes.json().catch(() => ({}));
      onUpdateWarranty?.(w.id, {
        receiptName: file.name,
        attachmentKey: typeof json.storageKey === "string" ? json.storageKey : `local:${file.name}`,
      });
    } catch {
      onUpdateWarranty?.(w.id, { receiptName: file.name, attachmentKey: `local:${file.name}` });
    }
  };

  const visible = warranties.filter((w) => {
    if (!visibleProfileIds.includes(w.profileId)) return false;
    if (showArchived ? !w.isArchived : w.isArchived) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${w.productName} ${w.merchant ?? ""} ${w.invoiceReference ?? ""} ${w.receiptName ?? ""}`
      .toLowerCase()
      .includes(q);
  });
  const todayMs = Date.now();

  return (
    <div className="space-y-5">
      {!embedded ? (
        <PageHeading
          title="Warranties & Documents"
          subtitle="Track product warranties, purchase dates, invoice references, and expiry reminders."
          action={
            <button className="primary-btn" onClick={onAddWarranty}>
              <Plus size={15} /> Add warranty record
            </button>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-[var(--ink)]">Warranties & Documents</h2>
            <p className="text-xs text-[var(--ink-muted)]">Upload receipts, edit metadata, replace attachments, archive, or delete.</p>
          </div>
          <button className="primary-btn !text-xs" onClick={onAddWarranty}>
            <Plus size={14} /> Add document / warranty
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 max-w-xs">
          <label htmlFor="warranties-search" className="sr-only">Search warranties and documents</label>
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            id="warranties-search"
            aria-label="Search warranties and documents"
            className="field !pl-8 !py-1.5 !text-xs"
            placeholder="Search products, invoices, receipts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={`secondary-btn !py-1.5 !text-xs ${showArchived ? "!border-[#08090B] !bg-[#08090B] !text-white" : ""}`}
          onClick={() => setShowArchived((v) => !v)}
        >
          {showArchived ? "Showing Archived" : "Show Archived"}
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && replaceTarget) void handleReplaceAttachmentFile(replaceTarget, f);
          e.currentTarget.value = "";
        }}
      />

      {visible.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((w) => {
            const daysLeft = Math.ceil((new Date(w.expiryDate).getTime() - todayMs) / 86400000);
            const expired = daysLeft < 0;
            const expiringSoon = daysLeft >= 0 && daysLeft <= 30;

            return (
              <div key={w.id} className="card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
                      <ShieldCheck size={15} className="text-[var(--income)]" /> {w.productName}
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">{w.merchant || "Merchant"} · {w.warrantyMonths} months</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <StatusPill
                      label={expired ? "Expired" : expiringSoon ? `${daysLeft}d left` : "Active"}
                      tone={expired ? "danger" : expiringSoon ? "warn" : "brand"}
                    />
                    <ActionMenu
                      items={[
                        { label: "View details", onClick: () => setDetailItem(w) },
                        { label: "Edit metadata", onClick: () => openEdit(w) },
                        {
                          label: "Replace attachment",
                          onClick: () => {
                            setReplaceTarget(w);
                            fileRef.current?.click();
                          },
                        },
                        {
                          label: w.isArchived ? "Restore document" : "Archive document",
                          onClick: () => onUpdateWarranty?.(w.id, { isArchived: !w.isArchived }),
                        },
                        { label: "Delete permanently", danger: true, onClick: () => setConfirmDelete(w) },
                      ]}
                    />
                  </div>
                </div>

                <div className="text-lg font-bold text-[var(--ink)] tabular-nums">{fmtMoney(w.purchasePrice, w.currency, hideAmounts)}</div>
                <div className="text-xs text-[var(--ink-muted)] space-y-1">
                  <div>Purchased: {fmtDate(w.purchaseDate)} · Expires: <strong className="text-[var(--ink)]">{fmtDate(w.expiryDate)}</strong></div>
                  {(w.receiptName || w.invoiceReference) && (
                    <div className="inline-flex items-center gap-1 text-[var(--income)]">
                      <FileText size={12} /> {w.receiptName || w.invoiceReference}
                    </div>
                  )}
                </div>
                {w.notes && <p className="text-xs text-[var(--ink-muted)] bg-[var(--surface-elevated)] rounded p-2">{w.notes}</p>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-10">
          <EmptyState
            text={showArchived ? "No archived warranties or documents." : "No warranties or receipt documents tracked yet."}
            action={!showArchived ? <button className="primary-btn" onClick={onAddWarranty}><CheckCircle2 size={14} /> Add warranty</button> : undefined}
          />
        </div>
      )}

      {detailItem && (
        <ModalShell title={detailItem.productName} subtitle={detailItem.merchant || "Warranty & Receipt Document"} onClose={() => setDetailItem(null)}>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-3">
              <div><span className="text-[var(--ink-muted)] block">Purchase Price</span><strong>{fmtMoney(detailItem.purchasePrice, detailItem.currency, hideAmounts)}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Duration</span><strong>{detailItem.warrantyMonths} months</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Purchased On</span><strong>{fmtDate(detailItem.purchaseDate)}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Expires On</span><strong>{fmtDate(detailItem.expiryDate)}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Invoice Ref</span><strong>{detailItem.invoiceReference || "—"}</strong></div>
              <div><span className="text-[var(--ink-muted)] block">Attachment File</span><strong>{detailItem.receiptName || "None uploaded"}</strong></div>
            </div>
            {detailItem.notes && <p className="text-[var(--ink-muted)]">{detailItem.notes}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setReplaceTarget(detailItem);
                  fileRef.current?.click();
                }}
              >
                <Upload size={13} /> Replace Attachment
              </button>
              <button type="button" className="primary-btn" onClick={() => setDetailItem(null)}>Close</button>
            </div>
          </div>
        </ModalShell>
      )}

      {editing && (
        <ModalShell title={`Edit Warranty — ${editing.productName}`} onClose={() => setEditing(null)}>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div><label className="label">Product / Document Title</label><input className="field" value={editProduct} onChange={(e) => setEditProduct(e.target.value)} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Merchant</label><input className="field" value={editMerchant} onChange={(e) => setEditMerchant(e.target.value)} /></div>
              <div><label className="label">Invoice Reference</label><input className="field" value={editInvoice} onChange={(e) => setEditInvoice(e.target.value)} /></div>
              <div><label className="label">Warranty Months</label><input className="field" type="number" min="0" value={editMonths} onChange={(e) => setEditMonths(e.target.value)} /></div>
              <div><label className="label">Expiry Date</label><input className="field" type="date" value={editExpiry} onChange={(e) => setEditExpiry(e.target.value)} /></div>
            </div>
            <div><label className="label">Notes</label><input className="field" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Metadata</button>
            </div>
          </form>
        </ModalShell>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete warranty "${confirmDelete.productName}"?`}
          message="Deletes this warranty and document reference. Linked expense transactions are not deleted."
          confirmLabel="Delete Warranty"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            onDeleteWarranty?.(confirmDelete.id);
            setConfirmDelete(null);
          }}
        />
      )}
    </div>
  );
}
