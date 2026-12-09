"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { AVAILABLE_LUCIDE_ICONS, CategoryIcon } from "./primitives";

const PALETTE_SWATCHES = [
  { label: "Emerald", bg: "#DCF5E8", fg: "#4CB587" },
  { label: "Mint", bg: "#DFF7D8", fg: "#15803D" },
  { label: "Sky Blue", bg: "#E0EEFF", fg: "#2563EB" },
  { label: "Purple", bg: "#EDE7FE", fg: "#7C3AED" },
  { label: "Orange", bg: "#FFECD9", fg: "#EA580C" },
  { label: "Coral", bg: "#FFE4E8", fg: "#E11D48" },
  { label: "Teal", bg: "#D7F5F2", fg: "#0D9488" },
  { label: "Slate", bg: "#EFF2F0", fg: "#B8C4CC" },
];

export function IconPicker({
  icon,
  iconBg = "#DCF5E8",
  iconFg = "#4CB587",
  iconSize = 16,
  allowResize = true,
  onChange,
}: {
  icon: string;
  iconBg?: string;
  iconFg?: string;
  iconSize?: number;
  allowResize?: boolean;
  onChange: (next: { icon: string; iconBg: string; iconFg: string; iconSize: number }) => void;
}) {
  const [query, setQuery] = useState("");

  const filteredIcons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return AVAILABLE_LUCIDE_ICONS;
    return AVAILABLE_LUCIDE_ICONS.filter((k) => k.includes(q));
  }, [query]);

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CategoryIcon name={icon} bg={iconBg} fg={iconFg} size={iconSize} withBadge />
          <div className="text-xs">
            <div className="font-semibold text-[var(--ink)]">{icon || "wallet"}</div>
            <div className="text-[11px] text-[var(--ink-muted)]">Lucide icon preview</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {PALETTE_SWATCHES.map((sw) => {
            const active = iconBg === sw.bg;
            return (
              <button
                key={sw.bg}
                type="button"
                title={sw.label}
                onClick={() => onChange({ icon, iconBg: sw.bg, iconFg: sw.fg, iconSize })}
                className={`w-6 h-6 rounded-full border transition-transform ${
                  active ? "scale-110 ring-2 ring-[#08090B]" : "border-[#CBD5E1]"
                }`}
                style={{ backgroundColor: sw.bg }}
              />
            );
          })}
          {allowResize && (
            <select
              aria-label="Icon size"
              className="field !w-auto !py-1 !px-2 !text-[11px] ml-1"
              value={iconSize}
              onChange={(e) =>
                onChange({ icon, iconBg, iconFg, iconSize: Number(e.target.value) || 16 })
              }
            >
              <option value={14}>14px</option>
              <option value={16}>16px</option>
              <option value={18}>18px</option>
              <option value={20}>20px</option>
            </select>
          )}
        </div>
      </div>

      <div className="relative">
        <label htmlFor="icon-picker-search" className="sr-only">Search Lucide icons</label>
        <Search size={13} className="absolute left-2.5 top-2 text-[var(--ink-muted)]" />
        <input
          id="icon-picker-search"
          aria-label="Search icons"
          type="text"
          className="field !pl-7 !py-1 !text-xs bg-[var(--surface)]"
          placeholder="Search Lucide icons (wallet, laptop, car, heart-pulse...)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-8 sm:grid-cols-10 gap-1.5 max-h-36 overflow-y-auto pr-1">
        {filteredIcons.map((key) => {
          const active = icon === key;
          return (
            <button
              key={key}
              type="button"
              title={key}
              onClick={() => onChange({ icon: key, iconBg, iconFg, iconSize })}
              className={`h-8 rounded-lg flex items-center justify-center border transition-colors ${
                active
                  ? "bg-[#08090B] border-[#08090B] text-white"
                  : "bg-[var(--surface)] border-[var(--line)] text-[#111318] hover:bg-[#E5EAF0]"
              }`}
            >
              <CategoryIcon name={key} size={15} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
