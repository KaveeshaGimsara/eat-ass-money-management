"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, RotateCcw } from "lucide-react";
import {
  applyDashboardPreset,
  DASHBOARD_LAYOUT_PRESETS,
  mergeDashboardWidgets,
} from "@/lib/finance/dashboard-widgets";
import type {
  Account,
  DashboardWidgetConfig,
  FinanceProfile,
  TimeRangePreset,
} from "@/lib/finance/types";

export function DashboardCustomizerPanel({
  widgets,
  profiles,
  accounts,
  onSaveWidgets,
  onCancel,
}: {
  widgets: DashboardWidgetConfig[];
  profiles: FinanceProfile[];
  accounts: Account[];
  onSaveWidgets: (next: DashboardWidgetConfig[], presetId?: string) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<DashboardWidgetConfig[]>(() => mergeDashboardWidgets(widgets));
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

  const activeProfiles = profiles.filter((p) => !p.isArchived);

  const moveItem = (id: string, delta: -1 | 1) => {
    const arr = [...draft];
    const idx = arr.findIndex((w) => w.id === id);
    const swap = idx + delta;
    if (idx < 0 || swap < 0 || swap >= arr.length) return;
    [arr[idx], arr[swap]] = [arr[swap], arr[idx]];
    setDraft(arr.map((w, i) => ({ ...w, order: i })));
  };

  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const arr = [...draft];
    const from = arr.findIndex((w) => w.id === draggedId);
    const to = arr.findIndex((w) => w.id === targetId);
    if (from < 0 || to < 0) return;
    const [item] = arr.splice(from, 1);
    arr.splice(to, 0, item);
    setDraft(arr.map((w, i) => ({ ...w, order: i })));
    setDraggedId(null);
  };

  const patchCard = (id: string, patch: Partial<DashboardWidgetConfig>) => {
    setDraft((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  };

  const visibleCount = draft.filter((w) => w.visible && w.enabled !== false).length;

  return (
    <div className="space-y-4 text-xs min-w-0 max-w-full box-border">
      {/* Layout Presets */}
      <div className="space-y-2 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--ink)]">Layout Presets</span>
          <button
            type="button"
            className="text-xs font-semibold text-[#111318] inline-flex items-center gap-1 hover:underline shrink-0"
            onClick={() => setDraft(applyDashboardPreset("balanced"))}
          >
            <RotateCcw size={12} /> Reset to default
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 min-w-0">
          {DASHBOARD_LAYOUT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setDraft(applyDashboardPreset(p.id))}
              className="text-left rounded-lg border border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[#08090B] hover:bg-[#E5EAF0]/60 p-2.5 transition-colors min-w-0 max-w-full"
            >
              <div className="font-semibold text-[var(--ink)] truncate">{p.label}</div>
              <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 line-clamp-2">{p.description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Preview Summary — Accessible High-Contrast Pale Green Banner */}
      <div className="rounded-lg bg-[#DCFCE7] border border-[#BBF7D0] px-3 py-2 text-[#166534] flex flex-wrap items-center justify-between gap-2 max-w-full box-border">
        <span className="min-w-0 break-words leading-relaxed">
          Preview: <strong>{visibleCount}</strong> active card(s) visible out of {draft.length}. Removing or hiding cards never deletes underlying financial data.
        </span>
      </div>

      {/* Drag & Drop Reorderable Cards */}
      <div className="space-y-1.5 max-h-[380px] overflow-y-auto overflow-x-hidden pr-1 min-w-0 max-w-full">
        {draft.map((w, idx) => {
          const isConfiguring = expandedCardId === w.id;
          return (
            <div
              key={w.id}
              draggable
              onDragStart={() => setDraggedId(w.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(w.id)}
              className={`rounded-lg border bg-[var(--surface)] p-2.5 transition-colors min-w-0 max-w-full box-border overflow-hidden ${
                draggedId === w.id ? "border-[#08090B] opacity-70" : "border-[var(--line)]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <GripVertical size={14} className="text-[var(--ink-muted)] cursor-grab shrink-0" />
                  <input
                    type="checkbox"
                    aria-label={`Show ${w.label}`}
                    checked={w.visible}
                    onChange={(e) => patchCard(w.id, { visible: e.target.checked })}
                    className="shrink-0"
                  />
                  <span className={`font-semibold truncate min-w-0 ${w.visible && w.enabled !== false ? "text-[var(--ink)]" : "text-[var(--ink-muted)] line-through"}`}>
                    {w.label}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--line)] text-[var(--ink-muted)] shrink-0">
                    {w.size ?? "md"} · {w.layout ?? "compact"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] mr-1">
                    <input
                      type="checkbox"
                      checked={w.enabled !== false}
                      onChange={(e) => patchCard(w.id, { enabled: e.target.checked })}
                    />
                    Enabled
                  </label>
                  <button
                    type="button"
                    className="secondary-btn !h-7 !py-0 !px-2.5 !text-[11px]"
                    onClick={() => setExpandedCardId(isConfiguring ? null : w.id)}
                  >
                    {isConfiguring ? "Done" : "Configure"}
                  </button>
                  <button type="button" aria-label={`Move ${w.label} up`} className="icon-btn !w-6 !h-6" disabled={idx === 0} onClick={() => moveItem(w.id, -1)}>
                    <ArrowUp size={12} />
                  </button>
                  <button type="button" aria-label={`Move ${w.label} down`} className="icon-btn !w-6 !h-6" disabled={idx === draft.length - 1} onClick={() => moveItem(w.id, 1)}>
                    <ArrowDown size={12} />
                  </button>
                </div>
              </div>

              {isConfiguring && (
                <div className="mt-2.5 pt-2.5 border-t border-[var(--line)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 min-w-0 max-w-full">
                  <div className="min-w-0">
                    <label className="label !mb-0.5 !text-[10px]">Width</label>
                    <select
                      className="field !py-1 !text-xs w-full min-w-0"
                      value={w.size ?? "md"}
                      onChange={(e) => patchCard(w.id, { size: e.target.value as DashboardWidgetConfig["size"] })}
                    >
                      <option value="sm">Small (1/6)</option>
                      <option value="md">Medium (1/3)</option>
                      <option value="lg">Large (2/3)</option>
                      <option value="full">Full Width</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="label !mb-0.5 !text-[10px]">Layout</label>
                    <select
                      className="field !py-1 !text-xs w-full min-w-0"
                      value={w.layout ?? "compact"}
                      onChange={(e) => patchCard(w.id, { layout: e.target.value as DashboardWidgetConfig["layout"] })}
                    >
                      <option value="compact">Compact</option>
                      <option value="detailed">Detailed</option>
                      <option value="chart">Chart / Bar</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="label !mb-0.5 !text-[10px]">Card Date Range</label>
                    <select
                      className="field !py-1 !text-xs w-full min-w-0"
                      value={w.range ?? "all"}
                      onChange={(e) => patchCard(w.id, { range: e.target.value as TimeRangePreset })}
                    >
                      <option value="all">Inherit Dashboard</option>
                      <option value="today">Today</option>
                      <option value="week">This Week</option>
                      <option value="month">This Month</option>
                      <option value="last_month">Last Month</option>
                      <option value="quarter">This Quarter</option>
                      <option value="year">This Year</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="label !mb-0.5 !text-[10px]">Card Profile</label>
                    <select
                      className="field !py-1 !text-xs w-full min-w-0"
                      value={w.profileId ?? "all"}
                      onChange={(e) => patchCard(w.id, { profileId: e.target.value, accountId: "all" })}
                    >
                      <option value="all">Inherit Active</option>
                      {activeProfiles.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="label !mb-0.5 !text-[10px]">Card Account</label>
                    <select
                      className="field !py-1 !text-xs w-full min-w-0"
                      value={w.accountId ?? "all"}
                      onChange={(e) => patchCard(w.id, { accountId: e.target.value })}
                    >
                      <option value="all">All Accounts</option>
                      {accounts
                        .filter((a) => !a.isArchived && (!w.profileId || w.profileId === "all" || a.profileId === w.profileId))
                        .map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
        {onCancel && (
          <button type="button" className="secondary-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button
          type="button"
          className="primary-btn"
          onClick={() => onSaveWidgets(draft.map((w, i) => ({ ...w, order: i })))}
        >
          Save Dashboard Preferences
        </button>
      </div>
    </div>
  );
}
