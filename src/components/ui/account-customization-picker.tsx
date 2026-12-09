"use client";

import { RotateCcw } from "lucide-react";
import { AccountIcon } from "./primitives";
import {
  ACCOUNT_BG_PALETTE,
  ACCOUNT_COLOR_PALETTE,
  ACCOUNT_ICON_OPTIONS,
  getDefaultAccountIconName,
} from "@/lib/finance/theme";

interface AccountCustomizationPickerProps {
  accountName?: string;
  accountType: string;
  icon: string;
  color: string;
  iconBg: string | null;
  onChange: (next: { icon: string; color: string; iconBg: string | null }) => void;
}

export function AccountCustomizationPicker({
  accountName,
  accountType,
  icon,
  color,
  iconBg,
  onChange,
}: AccountCustomizationPickerProps) {
  const defaultIcon = getDefaultAccountIconName(accountType);

  const handleReset = () => {
    onChange({
      icon: defaultIcon,
      color: "#111318",
      iconBg: null,
    });
  };

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3.5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <AccountIcon
            accountType={accountType}
            name={accountName || "Account Preview"}
            icon={icon || defaultIcon}
            color={color}
            iconBg={iconBg}
            size={18}
            withBadge
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--ink)] truncate">
              {accountName?.trim() || "Account Icon Preview"}
            </div>
            <div className="text-[11px] text-[var(--ink-muted)] capitalize">
              {accountType.replaceAll("_", " ")} · {(icon || defaultIcon).replaceAll("-", " ")}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="secondary-btn !h-7 !px-2.5 !text-[11px] shrink-0"
        >
          <RotateCcw size={12} /> Reset to default
        </button>
      </div>

      {/* Curated Account Icon Library */}
      <div>
        <div className="text-[11px] font-medium text-[var(--ink-muted)] mb-1.5">
          Select Account Icon
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-8 gap-1.5">
          {ACCOUNT_ICON_OPTIONS.map((opt) => {
            const active = icon === opt.icon;
            return (
              <button
                key={opt.icon}
                type="button"
                title={opt.label}
                aria-label={`Select icon ${opt.label}`}
                aria-pressed={active}
                onClick={() => onChange({ icon: opt.icon, color, iconBg })}
                className={`h-9 rounded-[9px] inline-flex items-center justify-center border transition-colors ${
                  active
                    ? "bg-[#08090B] border-[#08090B] text-white"
                    : "bg-[var(--surface)] border-[var(--line)] text-[#111318] hover:border-[#08090B] hover:bg-[#E5EAF0]/60"
                }`}
              >
                <AccountIcon
                  accountType={accountType}
                  icon={opt.icon}
                  color={active ? "#FFFFFF" : "#111318"}
                  size={16}
                  withBadge={false}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Foreground & Optional Background Swatches */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="text-[11px] font-medium text-[var(--ink-muted)] mb-1.5">
            Icon Colour
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {ACCOUNT_COLOR_PALETTE.map((sw) => {
              const active = color.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  aria-label={`Select icon colour ${sw.label}`}
                  aria-pressed={active}
                  onClick={() => onChange({ icon, color: sw.hex, iconBg })}
                  className={`w-6 h-6 rounded-full border transition-transform ${
                    active ? "scale-110 ring-2 ring-[#08090B] ring-offset-1" : "border-[#CBD5E1]"
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[var(--ink-muted)] mb-1.5">
            Optional Icon Background
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {ACCOUNT_BG_PALETTE.map((sw) => {
              const active = (iconBg ?? null) === sw.hex;
              return (
                <button
                  key={sw.label}
                  type="button"
                  title={sw.label}
                  aria-label={`Select background ${sw.label}`}
                  aria-pressed={active}
                  onClick={() => onChange({ icon, color, iconBg: sw.hex })}
                  className={`w-6 h-6 rounded-[7px] border transition-transform ${
                    active ? "scale-110 ring-2 ring-[#08090B] ring-offset-1" : "border-[#CBD5E1]"
                  }`}
                  style={{
                    backgroundColor: sw.hex ?? "#E5EAF0",
                    backgroundImage:
                      sw.hex === null
                        ? "linear-gradient(135deg, transparent 45%, #9299A3 46%, #9299A3 54%, transparent 55%)"
                        : undefined,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
