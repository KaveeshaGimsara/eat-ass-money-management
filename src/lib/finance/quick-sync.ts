"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { broadcastTabSync } from "@/lib/finance/realtime-bus";
import type {
  Account,
  Category,
  Debt,
  FinanceProfile,
  Loan,
  OwnerSettings,
  Person,
  QuickEntryPreferences,
  SyncOutboxItem,
  TransactionTemplate,
} from "@/lib/finance/types";
import {
  clearLocalFinanceCaches,
  enqueueOutboxItem,
  listOutboxItems,
  loadLocalSnapshot,
  removeOutboxItem,
  saveLocalSnapshot,
  updateOutboxItem,
} from "@/lib/offline/idb";

export interface QuickRefSnapshot {
  ownerEmail?: string;
  ownerName?: string;
  ownerSettings: OwnerSettings;
  profiles: FinanceProfile[];
  accounts: Account[];
  categories: Category[];
  people: Person[];
  debts: Debt[];
  loans: Loan[];
  transactionTemplates: TransactionTemplate[];
  updatedAt: string;
}

export interface QuickSubmitResult {
  status: "synced" | "queued_offline" | "error";
  idempotencyKey: string;
  message: string;
}

const QUICK_SNAPSHOT_KEY = "quick-ref-v1";

function newIdemKey(prefix = "quick"): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export function isOfflineNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("network request failed");
}

function applyOptimisticBalanceDelta(
  accounts: Account[],
  action: string,
  payload: Record<string, unknown>,
  direction: 1 | -1,
): Account[] {
  const amt = Number(payload.amount ?? payload.sourceAmount ?? 0);
  if (!Number.isFinite(amt) || amt <= 0) return accounts;

  return accounts.map((acc) => {
    const bal = acc.balance ?? acc.openingBalance ?? 0;
    if (action === "transaction.create") {
      if (acc.id !== payload.accountId) return acc;
      const sign = payload.kind === "income" ? 1 : -1;
      return { ...acc, balance: Number((bal + direction * sign * amt).toFixed(2)) };
    }
    if (action === "transfer.create") {
      const fee = Number(payload.fee ?? 0);
      const dstAmt = Number(payload.destinationAmount ?? amt);
      if (acc.id === payload.sourceAccountId) {
        return { ...acc, balance: Number((bal - direction * (amt + fee)).toFixed(2)) };
      }
      if (acc.id === payload.destinationAccountId) {
        return { ...acc, balance: Number((bal + direction * dstAmt).toFixed(2)) };
      }
    }
    if (action === "loan.create" && acc.id === payload.accountId) {
      return { ...acc, balance: Number((bal - direction * amt).toFixed(2)) };
    }
    if (action === "debt.create" && acc.id === payload.accountId) {
      return { ...acc, balance: Number((bal + direction * amt).toFixed(2)) };
    }
    if (action === "loan.payment" && acc.id === payload.accountId) {
      return { ...acc, balance: Number((bal + direction * amt).toFixed(2)) };
    }
    if (action === "debt.payment" && acc.id === payload.accountId) {
      return { ...acc, balance: Number((bal - direction * amt).toFixed(2)) };
    }
    return acc;
  });
}

export function useQuickLedger() {
  const [data, setData] = useState<QuickRefSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [outbox, setOutbox] = useState<SyncOutboxItem[]>([]);
  const [syncingOutbox, setSyncingOutbox] = useState(false);
  const [error, setError] = useState("");
  const dataRef = useRef<QuickRefSnapshot | null>(null);
  const tabIdRef = useRef<string>(newIdemKey("qtab"));
  dataRef.current = data;

  const refreshOutbox = useCallback(async () => {
    const items = await listOutboxItems().catch(() => []);
    setOutbox(items);
    return items;
  }, []);

  const refreshRemote = useCallback(async () => {
    try {
      const res = await fetch("/api/finance?scope=quick", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        if (typeof window !== "undefined") {
          const cur = window.location.pathname + window.location.search;
          const next = cur.startsWith("/login") ? "" : `&next=${encodeURIComponent(cur)}`;
          window.location.replace(`/login?reason=expired${next}`);
        }
        return null;
      }
      if (!res.ok) {
        throw new Error(`Sync error (${res.status})`);
      }
      const json = (await res.json()) as {
        owner?: { email?: string; name?: string };
        ownerSettings: OwnerSettings;
        profiles: FinanceProfile[];
        accounts: Account[];
        categories: Category[];
        people: Person[];
        debts: Debt[];
        loans: Loan[];
        transactionTemplates: TransactionTemplate[];
      };
      const snap: QuickRefSnapshot = {
        ownerEmail: json.owner?.email,
        ownerName: json.owner?.name,
        ownerSettings: json.ownerSettings,
        profiles: json.profiles ?? [],
        accounts: json.accounts ?? [],
        categories: json.categories ?? [],
        people: json.people ?? [],
        debts: json.debts ?? [],
        loans: json.loans ?? [],
        transactionTemplates: json.transactionTemplates ?? [],
        updatedAt: new Date().toISOString(),
      };
      dataRef.current = snap;
      setData(snap);
      setError("");
      await saveLocalSnapshot(QUICK_SNAPSHOT_KEY, snap).catch(() => {});
      return snap;
    } catch (err) {
      if (!isOfflineNetworkError(err)) {
        setError(err instanceof Error ? err.message : "Failed to load ledger reference data.");
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const flushOutbox = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const pending = await listOutboxItems().catch(() => []);
    if (!pending.length) {
      setOutbox([]);
      return;
    }
    setSyncingOutbox(true);
    try {
      for (const item of pending) {
        if (item.status === "conflict") continue;
        try {
          const res = await fetch("/api/finance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: item.action,
              ...item.payload,
              idempotencyKey: item.idempotencyKey,
            }),
          });
          if (res.ok) {
            await removeOutboxItem(item.idempotencyKey);
            continue;
          }
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
            await updateOutboxItem({
              ...item,
              status: "conflict",
              conflictReason: errJson.error || `Server rejected (${res.status})`,
            });
          } else {
            break;
          }
        } catch {
          break;
        }
      }
      await refreshOutbox();
      await refreshRemote();
      broadcastTabSync("quick-outbox-flush", tabIdRef.current);
    } finally {
      setSyncingOutbox(false);
    }
  }, [refreshOutbox, refreshRemote]);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setOnline(navigator.onLine);
    }
    let mounted = true;
    (async () => {
      const cached = await loadLocalSnapshot<QuickRefSnapshot>(QUICK_SNAPSHOT_KEY).catch(() => null);
      if (mounted && cached) {
        dataRef.current = cached;
        setData(cached);
        setLoading(false);
      }
      await refreshOutbox();
      await refreshRemote();
      if (typeof navigator === "undefined" || navigator.onLine) {
        await flushOutbox();
      }
    })();

    const onOnline = () => {
      setOnline(true);
      void flushOutbox();
    };
    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      mounted = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [flushOutbox, refreshOutbox, refreshRemote]);

  const rememberUsage = useCallback(
    async (patch: { accountId?: string; categoryName?: string }) => {
      const current = dataRef.current;
      if (!current) return;
      const existingPrefs: QuickEntryPreferences = current.ownerSettings.uiPreferences?.quickEntry ?? {};
      const nextRecentAccounts = patch.accountId
        ? [patch.accountId, ...(existingPrefs.recentAccountIds ?? []).filter((id) => id !== patch.accountId)].slice(0, 6)
        : existingPrefs.recentAccountIds ?? [];
      const nextRecentCategories = patch.categoryName
        ? [patch.categoryName, ...(existingPrefs.recentCategories ?? []).filter((c) => c !== patch.categoryName)].slice(0, 8)
        : existingPrefs.recentCategories ?? [];

      const nextUi = {
        ...(current.ownerSettings.uiPreferences ?? {}),
        quickEntry: {
          ...existingPrefs,
          recentAccountIds: nextRecentAccounts,
          recentCategories: nextRecentCategories,
        },
      };
      const updatedSnap: QuickRefSnapshot = {
        ...current,
        ownerSettings: {
          ...current.ownerSettings,
          uiPreferences: nextUi,
        },
      };
      dataRef.current = updatedSnap;
      setData(updatedSnap);
      await saveLocalSnapshot(QUICK_SNAPSHOT_KEY, updatedSnap).catch(() => {});

      if (typeof navigator === "undefined" || navigator.onLine) {
        void fetch("/api/finance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "settings.update",
            uiPreferences: nextUi,
            idempotencyKey: newIdemKey("qpref"),
          }),
        }).catch(() => {});
      }
    },
    [],
  );

  const submitQuickAction = useCallback(
    async (
      action: string,
      payload: Record<string, unknown>,
      explicitKey?: string,
    ): Promise<QuickSubmitResult> => {
      const idempotencyKey = explicitKey ?? newIdemKey("quick");
      const current = dataRef.current;

      // Optimistic balance update (<50ms)
      if (current) {
        const nextAccounts = applyOptimisticBalanceDelta(current.accounts, action, payload, 1);
        const optimisticSnap = { ...current, accounts: nextAccounts };
        dataRef.current = optimisticSnap;
        setData(optimisticSnap);
        await saveLocalSnapshot(QUICK_SNAPSHOT_KEY, optimisticSnap).catch(() => {});
      }

      const outboxItem: SyncOutboxItem = {
        idempotencyKey,
        action,
        payload,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      await enqueueOutboxItem(outboxItem).catch(() => {});
      await refreshOutbox();

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return {
          status: "queued_offline",
          idempotencyKey,
          message: "Saved offline — will sync automatically when online.",
        };
      }

      try {
        const res = await fetch("/api/finance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...payload, idempotencyKey }),
        });

        if (res.status === 401 || res.status === 403) {
          if (typeof window !== "undefined") {
            const cur = window.location.pathname + window.location.search;
            const next = cur.startsWith("/login") ? "" : `&next=${encodeURIComponent(cur)}`;
            window.location.replace(`/login?reason=expired${next}`);
          }
          return {
            status: "error",
            idempotencyKey,
            message: "Session expired — please sign in again.",
          };
        }

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          const reason = errJson.error || `Request failed (${res.status})`;

          // Server outage (5xx) -> retain in outbox for retry; 4xx validation -> rollback optimistic change
          if (res.status >= 500 || res.status === 408 || res.status === 429) {
            await updateOutboxItem({ ...outboxItem, status: "failed", conflictReason: reason });
            await refreshOutbox();
            return {
              status: "queued_offline",
              idempotencyKey,
              message: `${reason} — kept in pending queue for retry.`,
            };
          }

          await removeOutboxItem(idempotencyKey).catch(() => {});
          await refreshOutbox();
          if (dataRef.current) {
            const rolled = applyOptimisticBalanceDelta(dataRef.current.accounts, action, payload, -1);
            const reverted = { ...dataRef.current, accounts: rolled };
            dataRef.current = reverted;
            setData(reverted);
            await saveLocalSnapshot(QUICK_SNAPSHOT_KEY, reverted).catch(() => {});
          }
          return {
            status: "error",
            idempotencyKey,
            message: reason,
          };
        }

        await removeOutboxItem(idempotencyKey).catch(() => {});
        await refreshOutbox();
        broadcastTabSync("quick-entry", tabIdRef.current);
        void refreshRemote();
        return {
          status: "synced",
          idempotencyKey,
          message: "Synced to database.",
        };
      } catch (err) {
        if (isOfflineNetworkError(err)) {
          return {
            status: "queued_offline",
            idempotencyKey,
            message: "Saved offline — will sync automatically when online.",
          };
        }
        return {
          status: "queued_offline",
          idempotencyKey,
          message: err instanceof Error ? err.message : "Pending sync.",
        };
      }
    },
    [refreshOutbox, refreshRemote],
  );

  const dismissOutboxItem = useCallback(
    async (key: string) => {
      await removeOutboxItem(key).catch(() => {});
      await refreshOutbox();
    },
    [refreshOutbox],
  );

  const clearCachedData = useCallback(async () => {
    await clearLocalFinanceCaches(false).catch(() => {});
    await refreshRemote();
  }, [refreshRemote]);

  return {
    data,
    loading,
    online,
    outbox,
    syncingOutbox,
    error,
    refreshRemote,
    flushOutbox,
    rememberUsage,
    submitQuickAction,
    dismissOutboxItem,
    clearCachedData,
  };
}
