"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Search, Settings2 } from "lucide-react";
import { CategoryIcon } from "./primitives";
import type { Category, Transaction, TransactionKind } from "@/lib/finance/types";

interface CategoryPickerProps {
  categories: Category[];
  transactions: Transaction[];
  profileId: string;
  kind: TransactionKind;
  selectedName: string;
  onSelect: (category: Category) => void;
  onManageCategories: () => void;
}

export function CategoryPicker({
  categories,
  transactions,
  profileId,
  kind,
  selectedName,
  onSelect,
  onManageCategories,
}: CategoryPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const scopedCategories = useMemo(
    () =>
      categories
        .filter(
          (c) =>
            c.profileId === profileId &&
            c.kind === kind &&
            !c.isArchived &&
            !c.isHidden,
        )
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [categories, profileId, kind],
  );

  const selectedCategory = scopedCategories.find((c) => c.name === selectedName);

  // Frequently & recently used categories derived from the owner's transactions
  const frequentCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.isDeleted || tx.profileId !== profileId || tx.kind !== kind) continue;
      counts.set(tx.category, (counts.get(tx.category) ?? 0) + 1);
    }
    return scopedCategories
      .filter((c) => (counts.get(c.name) ?? 0) > 0)
      .sort((a, b) => (counts.get(b.name) ?? 0) - (counts.get(a.name) ?? 0))
      .slice(0, 4);
  }, [transactions, scopedCategories, profileId, kind]);

  const q = search.trim().toLowerCase();
  const topLevel = scopedCategories.filter((c) => !c.parentId);
  const childrenOf = (pid: string) => scopedCategories.filter((c) => c.parentId === pid);

  const matchesQuery = (cat: Category): boolean => {
    if (!q) return true;
    if (cat.name.toLowerCase().includes(q)) return true;
    return childrenOf(cat.id).some((child) => matchesQuery(child));
  };

  const visibleTop = topLevel.filter(matchesQuery);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="field flex items-center justify-between gap-2 text-left"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="w-6 h-6 rounded-full bg-[#E5EAF0] text-[#111318] grid place-items-center shrink-0">
            <CategoryIcon name={selectedCategory?.icon} size={13} />
          </span>
          <span className="truncate font-medium text-[var(--ink)]">
            {selectedName || "Select category..."}
          </span>
        </span>
        <ChevronDown size={15} className="text-[var(--ink-muted)] shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-xl overflow-hidden">
          {/* Search bar */}
          <div className="p-2.5 border-b border-[var(--line)] bg-[var(--surface-elevated)]">
            <div className="relative">
              <label htmlFor="category-picker-search" className="sr-only">Search categories</label>
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                id="category-picker-search"
                aria-label={`Search ${kind} categories`}
                autoFocus
                className="field !py-1.5 !pl-8 !text-xs !bg-[var(--surface)]"
                placeholder={`Search ${kind} categories...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[#E1E5EA]">
            {/* Frequently Used */}
            {!q && frequentCategories.length > 0 && (
              <div className="p-2.5">
                <div className="text-xs font-medium text-[var(--ink-muted)] px-1 mb-2">
                  Frequently used
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {frequentCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        onSelect(cat);
                        setOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs border transition-colors ${
                        cat.name === selectedName
                          ? "border-[#08090B] bg-[#08090B] text-white font-semibold"
                          : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full grid place-items-center ${cat.name === selectedName ? "bg-white text-[#08090B]" : "bg-[#E5EAF0] text-[#111318]"}`}>
                        <CategoryIcon name={cat.icon} size={10} />
                      </span>
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Hierarchical Categories */}
            <div className="p-2">
              <div className="text-xs font-medium text-[var(--ink-muted)] px-2 py-1">
                {kind === "income" ? "Income Categories" : "Expense Categories"}
              </div>
              {visibleTop.length ? (
                <div className="space-y-0.5 mt-1">
                  {visibleTop.map((parent) => {
                    const subs = childrenOf(parent.id).filter(matchesQuery);
                    const isExpanded = Boolean(q) || Boolean(expandedParents[parent.id]);
                    const isParentSelected = parent.name === selectedName;

                    return (
                      <div key={parent.id}>
                        <div className="flex items-center gap-1">
                          {subs.length > 0 ? (
                            <button
                              type="button"
                              className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)]"
                              onClick={() =>
                                setExpandedParents((p) => ({ ...p, [parent.id]: !p[parent.id] }))
                              }
                              aria-label={`Toggle ${parent.name} subcategories`}
                            >
                              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            </button>
                          ) : (
                            <span className="w-5" />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onSelect(parent);
                              setOpen(false);
                            }}
                            className={`flex-1 flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors ${
                              isParentSelected
                                ? "bg-[#08090B] text-white font-semibold"
                                : "text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <CategoryIcon name={parent.icon} kind={parent.kind} size={12} withBadge />
                              <span>{parent.name}</span>
                            </span>
                            {isParentSelected && <Check size={13} className="text-white" />}
                          </button>
                        </div>

                        {subs.length > 0 && isExpanded && (
                          <div className="ml-6 pl-2.5 border-l border-[var(--line)] my-1 space-y-0.5">
                            {subs.map((sub) => {
                              const grandChildren = childrenOf(sub.id).filter(matchesQuery);
                              const isSubSelected = sub.name === selectedName;
                              return (
                                <div key={sub.id}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelect(sub);
                                      setOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors ${
                                      isSubSelected
                                        ? "bg-[#08090B] text-white font-semibold"
                                        : "text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                                    }`}
                                  >
                                    <span className="flex items-center gap-2">
                                      <CategoryIcon name={sub.icon} kind={sub.kind} size={11} withBadge />
                                      <span>{sub.name}</span>
                                    </span>
                                    {isSubSelected && <Check size={12} className="text-white" />}
                                  </button>

                                  {grandChildren.length > 0 && (
                                    <div className="ml-5 pl-2 border-l border-[var(--line)] space-y-0.5 my-0.5">
                                      {grandChildren.map((leaf) => {
                                        const isLeafSelected = leaf.name === selectedName;
                                        return (
                                          <button
                                            key={leaf.id}
                                            type="button"
                                            onClick={() => {
                                              onSelect(leaf);
                                              setOpen(false);
                                            }}
                                            className={`w-full flex items-center justify-between rounded-md px-2 py-1 text-[11.5px] ${
                                              isLeafSelected
                                                ? "bg-[#08090B] text-white font-semibold"
                                                : "text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)]"
                                            }`}
                                          >
                                            <span>{leaf.name}</span>
                                            {isLeafSelected && <Check size={11} className="text-white" />}
                                          </button>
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
                <div className="text-xs text-[var(--ink-muted)] py-4 text-center">No categories match &ldquo;{search}&rdquo;</div>
              )}
            </div>
          </div>

          {/* Manage Categories Footer */}
          <div className="p-2 border-t border-[var(--line)] bg-[var(--surface-elevated)]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onManageCategories();
              }}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold text-[#111318] hover:bg-[#E5EAF0] transition-colors"
            >
              <Settings2 size={13} /> Manage Categories
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
