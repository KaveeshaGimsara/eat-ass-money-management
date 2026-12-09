"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Smartphone,
  Star,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { BeforeInstallPromptEvent } from "@/components/pwa/sw-registrar";
import { StatusPill } from "@/components/ui/primitives";
import { clearLocalFinanceCaches, listOutboxItems } from "@/lib/offline/idb";
import type {
  Account,
  Category,
  FinanceProfile,
  OwnerSettings,
  QuickEntryPreferences,
  SyncOutboxItem,
  TransactionTemplate,
} from "@/lib/finance/types";

const QUICK_LINK_ITEMS = [
  { href: "/quick", label: "Quick Hub", desc: "All shortcuts, accounts & templates" },
  { href: "/quick/expense", label: "Quick Expense", desc: "Instant expense entry with keypad" },
  { href: "/quick/income", label: "Quick Income", desc: "Instant income entry" },
  { href: "/quick/transfer", label: "Quick Transfer", desc: "Atomic account-to-account transfer" },
  { href: "/quick/lend", label: "Lend Money", desc: "Record money lent to a contact" },
  { href: "/quick/borrow", label: "Borrow Money", desc: "Record money borrowed from a contact" },
  { href: "/quick/repayment", label: "Repayment", desc: "Settle loan or debt balance" },
  { href: "/quick/balance", label: "Adjust Balance", desc: "Reconcile account balance" },
  { href: "/quick/ai", label: "Ass AI Quick Entry", desc: "English, Sinhala & mixed natural input" },
] as const;

const STARTER_TEMPLATES = [
  { name: "Bus fare", transactionType: "expense" as const, categoryName: "Transportation & Vehicle", subcategoryName: "Public Transit", amount: 100, icon: "bus", description: "Bus fare" },
  { name: "Groceries", transactionType: "expense" as const, categoryName: "Food & Drinks", subcategoryName: "Groceries", amount: null, icon: "shopping-basket", description: "Groceries" },
  { name: "Internet bill", transactionType: "expense" as const, categoryName: "Housing & Utilities", subcategoryName: "Internet", amount: null, icon: "wifi", description: "Internet bill" },
  { name: "Food", transactionType: "expense" as const, categoryName: "Food & Drinks", subcategoryName: "Restaurants", amount: null, icon: "utensils", description: "Food & Drinks" },
  { name: "Electricity bill", transactionType: "expense" as const, categoryName: "Housing & Utilities", subcategoryName: "Electricity", amount: null, icon: "zap", description: "Electricity bill" },
  { name: "Bank transfer", transactionType: "transfer" as const, categoryName: "Transfer", subcategoryName: null, amount: null, icon: "arrow-left-right", description: "Bank transfer" },
];

export function SettingsMobileQuickView({
  ownerSettings,
  profiles,
  accounts,
  categories,
  templates,
  pendingOutboxCount,
  conflictOutboxCount,
  onUpdateSettings,
  onCreateTemplate,
  onFlushOutbox,
  onOpenTemplatesTab,
}: {
  ownerSettings: OwnerSettings;
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  templates: TransactionTemplate[];
  pendingOutboxCount: number;
  conflictOutboxCount: number;
  onUpdateSettings: (patch: Partial<OwnerSettings>) => void;
  onCreateTemplate: (tpl: Omit<TransactionTemplate, "id">, idempotencyKey?: string) => void | Promise<void>;
  onFlushOutbox: () => void | Promise<void>;
  onOpenTemplatesTab: () => void;
}) {
  const [canInstall, setCanInstall] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [online, setOnline] = useState(true);
  const [swActive, setSwActive] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [outboxItems, setOutboxItems] = useState<SyncOutboxItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [cacheNotice, setCacheNotice] = useState("");

  const activeProfiles = useMemo(() => profiles.filter((p) => !p.isArchived), [profiles]);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);
  const activeCategories = useMemo(() => categories.filter((c) => !c.isArchived), [categories]);
  const activeTemplates = useMemo(() => templates.filter((t) => !t.isArchived), [templates]);

  const quickPrefs: QuickEntryPreferences = ownerSettings.uiPreferences?.quickEntry ?? {};
  const uniqueCategoryNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeCategories) {
      if (!c.parentId) set.add(c.name);
    }
    if (set.size === 0) {
      for (const c of activeCategories) set.add(c.name);
    }
    return Array.from(set).slice(0, 24);
  }, [activeCategories]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsStandalone(window.matchMedia("(display-mode: standalone)").matches);
    setCanInstall(Boolean(window.__eaInstallPrompt));
    setOnline(navigator.onLine);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        setSwActive(Boolean(reg?.active));
      }).catch(() => {});
    }

    const onInstallAvail = () => setCanInstall(Boolean(window.__eaInstallPrompt));
    const onInstalled = () => {
      setCanInstall(false);
      setIsStandalone(true);
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);

    window.addEventListener("ea-pwa-install-available", onInstallAvail);
    window.addEventListener("ea-pwa-installed", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    void listOutboxItems().then(setOutboxItems).catch(() => {});

    return () => {
      window.removeEventListener("ea-pwa-install-available", onInstallAvail);
      window.removeEventListener("ea-pwa-installed", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [pendingOutboxCount]);

  const saveQuickPrefs = (patch: Partial<QuickEntryPreferences>) => {
    onUpdateSettings({
      uiPreferences: {
        ...(ownerSettings.uiPreferences ?? {}),
        quickEntry: {
          ...quickPrefs,
          ...patch,
        },
      },
    });
  };

  const toggleFavAccount = (accId: string) => {
    const cur = quickPrefs.favoriteAccountIds ?? [];
    const next = cur.includes(accId) ? cur.filter((id) => id !== accId) : [...cur, accId];
    saveQuickPrefs({ favoriteAccountIds: next });
  };

  const toggleFavCategory = (catName: string) => {
    const cur = quickPrefs.favoriteCategories ?? [];
    const next = cur.includes(catName) ? cur.filter((c) => c !== catName) : [...cur, catName];
    saveQuickPrefs({ favoriteCategories: next });
  };

  const handleInstallApp = async () => {
    const promptEvt: BeforeInstallPromptEvent | null | undefined = window.__eaInstallPrompt;
    if (!promptEvt) return;
    await promptEvt.prompt();
    const res = await promptEvt.userChoice.catch(() => null);
    if (res?.outcome === "accepted") {
      setCanInstall(false);
      window.__eaInstallPrompt = null;
    }
  };

  const copyQuickUrl = async (path: string) => {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    await navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedUrl(path);
    setTimeout(() => setCopiedUrl((c) => (c === path ? null : c)), 2000);
  };

  const handleAddStarterTemplates = async () => {
    const profId = quickPrefs.defaultProfileId || activeProfiles[0]?.id;
    const accId = quickPrefs.defaultAccountId || activeAccounts[0]?.id;
    const dstId = activeAccounts.find((a) => a.id !== accId)?.id ?? null;
    if (!profId || !accId) return;
    const existingNames = new Set(activeTemplates.map((t) => t.name.toLowerCase()));
    for (let i = 0; i < STARTER_TEMPLATES.length; i++) {
      const preset = STARTER_TEMPLATES[i];
      if (existingNames.has(preset.name.toLowerCase())) continue;
      const isTransfer = preset.transactionType === "transfer";
      await onCreateTemplate({
        profileId: profId,
        name: preset.name,
        accountId: accId,
        destinationAccountId: isTransfer ? dstId : null,
        categoryName: preset.categoryName,
        subcategoryName: preset.subcategoryName,
        kind: isTransfer ? "expense" : "expense",
        transactionType: preset.transactionType,
        amount: preset.amount,
        currency: activeAccounts.find((a) => a.id === accId)?.currency ?? ownerSettings.defaultCurrency ?? "LKR",
        description: preset.description,
        icon: preset.icon,
        sortOrder: activeTemplates.length + i,
        isFavorite: true,
        isArchived: false,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Install Web App & Auto-Update Status */}
      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[#08090B] flex items-center justify-center shrink-0">
              <img src="/logo-mark.png" alt="EA Money" className="w-7 h-7 object-contain" />
            </div>
            <div>
              <h2 className="font-semibold text-[var(--ink)] flex items-center gap-2">
                <Smartphone size={15} /> Install Web App (PWA)
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Install EA Money directly in Android Chrome with automatic background updates and zero APK needed.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill label={isStandalone ? "Standalone Mode" : "Browser Mode"} tone={isStandalone ? "brand" : "neutral"} />
            <StatusPill label={swActive ? "SW Active" : "SW Registering"} tone="neutral" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canInstall ? (
            <button type="button" onClick={() => void handleInstallApp()} className="primary-btn">
              <Download size={14} /> Install Web App
            </button>
          ) : (
            <div className="rounded-xl bg-[var(--surface-elevated)] border border-[var(--line)] px-3.5 py-2.5 text-xs text-[var(--ink-muted)]">
              {isStandalone
                ? "EA Money is running in standalone app mode and updates automatically whenever a new build ships."
                : "On Android Chrome: tap the ⋮ menu in the top-right and select \"Install app\" or \"Add to Home screen\"."}
            </div>
          )}
        </div>
      </section>

      {/* 2. Dedicated Quick Entry Links & Android Home Screen Shortcut Guide */}
      <section className="card p-5 space-y-4">
        <div>
          <h2 className="font-semibold text-[var(--ink)]">Quick Entry Links &amp; Home Screen Shortcuts</h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Each route loads only the lightweight quick-entry interface without the heavy dashboard.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {QUICK_LINK_ITEMS.map((item) => (
            <div
              key={item.href}
              className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink)] truncate">{item.label}</div>
                <div className="text-[11px] text-[var(--ink-muted)] truncate">{item.desc}</div>
                <div className="text-[10px] font-mono text-[var(--ink-subtle)] mt-0.5">{item.href}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void copyQuickUrl(item.href)}
                  className="secondary-btn !h-7 !px-2 !text-[11px]"
                  title={`Copy ${item.href}`}
                >
                  {copiedUrl === item.href ? <Check size={12} /> : <Copy size={12} />}
                </button>
                <Link href={item.href} className="secondary-btn !h-7 !px-2.5 !text-[11px]">
                  <ExternalLink size={12} /> Open
                </Link>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[#F5F6F8] p-3.5 space-y-1.5 text-xs">
          <div className="font-semibold text-[#111318]">Android Chrome: Add Individual Shortcut to Home Screen</div>
          <ol className="list-decimal list-inside space-y-1 text-[#626A75]">
            <li>Tap <strong>Open</strong> on the quick action (or template link) you want on your phone.</li>
            <li>Sign in once (leave <strong>Remember this device for 15 days</strong> checked).</li>
            <li>In Android Chrome, tap the <strong>⋮</strong> menu in the top-right corner.</li>
            <li>Tap <strong>Add to Home screen</strong> &rarr; <strong>Create shortcut</strong> and name it (e.g. &quot;Quick Expense&quot;).</li>
            <li>You can also long-press the installed EA Money app icon on Android to launch Expense, Income, Transfer, or Ass AI directly.</li>
          </ol>
        </div>
      </section>

      {/* 3. Default Account, Default Profile & Favourite Categories */}
      <section className="card p-5 space-y-4">
        <h2 className="font-semibold text-[var(--ink)]">Quick Entry Defaults &amp; Favourites</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Default Financial Profile</label>
            <select
              className="field"
              value={quickPrefs.defaultProfileId ?? ""}
              onChange={(e) => saveQuickPrefs({ defaultProfileId: e.target.value || null })}
            >
              <option value="">First active profile</option>
              {activeProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.baseCurrency})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Default Account</label>
            <select
              className="field"
              value={quickPrefs.defaultAccountId ?? ""}
              onChange={(e) => saveQuickPrefs({ defaultAccountId: e.target.value || null })}
            >
              <option value="">First active / recent account</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[var(--ink-muted)] flex items-center gap-1">
            <Star size={12} /> Favourite Accounts (pinned at top of Quick Entry)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeAccounts.map((acc) => {
              const active = (quickPrefs.favoriteAccountIds ?? []).includes(acc.id);
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => toggleFavAccount(acc.id)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? "bg-[#08090B] text-white border-[#08090B]"
                      : "bg-[#F5F6F8] text-[#626A75] border-[#E1E5EA] hover:text-[#111318]"
                  }`}
                >
                  {acc.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[var(--ink-muted)] flex items-center gap-1">
            <Star size={12} /> Favourite Categories
          </div>
          <div className="flex flex-wrap gap-1.5">
            {uniqueCategoryNames.map((cat) => {
              const active = (quickPrefs.favoriteCategories ?? []).includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleFavCategory(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? "bg-[#08090B] text-white border-[#08090B]"
                      : "bg-[#F5F6F8] text-[#626A75] border-[#E1E5EA] hover:text-[#111318]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Quick Templates Shortcuts */}
      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
              <Bookmark size={14} /> Quick Templates &amp; Template Shortcuts
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Open a template URL directly from Android Home Screen to prefill values before saving.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void handleAddStarterTemplates()} className="secondary-btn !text-xs">
              <Plus size={13} /> Add Starter Presets
            </button>
            <button type="button" onClick={onOpenTemplatesTab} className="secondary-btn !text-xs">
              Manage Templates
            </button>
          </div>
        </div>

        {activeTemplates.length > 0 ? (
          <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl">
            {activeTemplates.map((tpl) => {
              const routeBase =
                tpl.transactionType === "transfer"
                  ? "/quick/transfer"
                  : tpl.kind === "income"
                    ? "/quick/income"
                    : "/quick/expense";
              const tplUrl = `${routeBase}?template=${encodeURIComponent(tpl.id)}`;
              return (
                <div key={tpl.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--ink)] truncate">{tpl.name}</div>
                    <div className="text-[11px] text-[var(--ink-muted)] truncate">
                      {tpl.categoryName}
                      {tpl.amount ? ` · ${tpl.currency} ${tpl.amount}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyQuickUrl(tplUrl)}
                      className="secondary-btn !h-7 !px-2 !text-[11px]"
                      title="Copy template shortcut URL"
                    >
                      {copiedUrl === tplUrl ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                    <Link href={tplUrl} className="secondary-btn !h-7 !px-2.5 !text-[11px]">
                      <ExternalLink size={12} /> Open
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[var(--ink-muted)]">
            No quick templates saved yet. Click <strong>Add Starter Presets</strong> to create Bus fare, Groceries, Internet bill, Food, Electricity bill, and Bank transfer.
          </p>
        )}
      </section>

      {/* 5. Offline Synchronization Status & Pending Records */}
      <section className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-[var(--ink)]">Offline Synchronization &amp; Pending Records</h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Offline entries wait safely in IndexedDB and sync sequentially with idempotency keys when online.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border border-[var(--line)] bg-[var(--surface-elevated)]">
              {online ? <Wifi size={12} /> : <WifiOff size={12} />}
              {online ? "Online" : "Offline"}
            </span>
            <StatusPill label={`${Math.max(pendingOutboxCount, outboxItems.length)} pending`} tone="neutral" />
            {conflictOutboxCount > 0 && (
              <StatusPill label={`${conflictOutboxCount} conflicts`} tone="danger" />
            )}
          </div>
        </div>

        {outboxItems.length > 0 && (
          <div className="space-y-1.5">
            {outboxItems.map((item) => (
              <div
                key={item.idempotencyKey}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[var(--ink)] truncate">
                    {String(item.payload.description || item.payload.notes || item.action)}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] truncate">
                    {item.status} · {item.createdAt}
                  </div>
                </div>
                <StatusPill label={item.status} tone={item.status === "conflict" ? "danger" : "warn"} />
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!online || syncing}
            onClick={async () => {
              setSyncing(true);
              try {
                await onFlushOutbox();
                const items = await listOutboxItems().catch(() => []);
                setOutboxItems(items);
              } finally {
                setSyncing(false);
              }
            }}
            className="primary-btn !text-xs"
          >
            <RefreshCw size={13} className={syncing ? "animate-spin" : ""} /> Sync Pending Now
          </button>
          <button
            type="button"
            onClick={async () => {
              await clearLocalFinanceCaches(false);
              setCacheNotice("Cached reference snapshot cleared.");
            }}
            className="secondary-btn !text-xs"
          >
            <Trash2 size={13} /> Clear Local Snapshot Cache
          </button>
          {cacheNotice && <span className="text-xs text-[var(--ink-muted)]">{cacheNotice}</span>}
        </div>
      </section>
    </div>
  );
}
