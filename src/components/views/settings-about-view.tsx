"use client";

import { useState } from "react";
import { Check, Coffee, Copy, ExternalLink, Heart, ShieldAlert } from "lucide-react";
import {
  APP_FULL_NAME,
  APP_NAME,
  APP_VERSION,
  CRYPTO_WARNING_TEXT,
  DEVELOPER_NAME,
  DONATION_ADDRESSES,
  KOFI_URL,
  PUBLIC_ISSUES_URL,
  PUBLIC_REPO_URL,
} from "@/lib/app-meta";
import { StatusPill } from "@/components/ui/primitives";

export function SettingsAboutView() {
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  const copyText = async (value: string, key: string) => {
    await navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedAddr(key);
    setTimeout(() => setCopiedAddr((cur) => (cur === key ? null : cur)), 2000);
  };

  return (
    <div className="space-y-5">
      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-[12px] bg-[#08090B] flex items-center justify-center shrink-0">
              <img src="/logo-mark.png" alt="EA Money logo" className="w-8 h-8 object-contain" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">{APP_NAME}</h2>
              <div className="text-xs text-[var(--ink-muted)]">
                {APP_FULL_NAME} · Built by {DEVELOPER_NAME}
              </div>
            </div>
          </div>
          <StatusPill label={`v${APP_VERSION}`} tone="brand" />
        </div>

        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          A self-hosted, single-owner personal finance application built for full data ownership, independent PostgreSQL
          deployment, optional AI assistance, and privacy-first tracking. Telemetry is disabled and no personal financial
          records are ever transmitted to the developer.
        </p>

        <div className="flex flex-wrap gap-2">
          <a
            href={PUBLIC_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="secondary-btn !text-xs"
          >
            <ExternalLink size={13} /> GitHub Repository
          </a>
          <a
            href={PUBLIC_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="secondary-btn !text-xs"
          >
            <ExternalLink size={13} /> Report an Issue
          </a>
        </div>
      </section>

      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
              <Heart size={14} /> Support Development (Optional)
            </h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              All core financial features are completely free and open source. Support is purely optional.
            </p>
          </div>
          <a
            href={KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="primary-btn !text-xs"
          >
            <Coffee size={13} /> Support on Ko-fi
          </a>
        </div>

        <div className="space-y-2.5">
          {DONATION_ADDRESSES.map((item) => (
            <div
              key={item.network}
              className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink)]">{item.network}</div>
                <div className="text-[11px] font-mono text-[var(--ink-muted)] break-all mt-0.5">
                  {item.address}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(item.address, item.network)}
                className="secondary-btn !h-8 !px-2.5 !text-xs shrink-0"
              >
                {copiedAddr === item.network ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedAddr === item.network ? "Copied" : "Copy"}</span>
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] flex items-start gap-2">
          <ShieldAlert size={14} className="shrink-0 mt-0.5" />
          <span>{CRYPTO_WARNING_TEXT}</span>
        </div>
      </section>
    </div>
  );
}
