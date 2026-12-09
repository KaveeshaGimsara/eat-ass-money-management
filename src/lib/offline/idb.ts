import type { SyncOutboxItem } from "@/lib/finance/types";

const DB_NAME = "money-management-private-v2";
const DB_VERSION = 1;
const STORE_SNAPSHOT = "snapshot";
const STORE_OUTBOX = "outbox";

function hasIdb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
        db.createObjectStore(STORE_SNAPSHOT);
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: "idempotencyKey" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalSnapshot<T>(key: string, value: T): Promise<void> {
  if (!hasIdb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOT, "readwrite");
    tx.objectStore(STORE_SNAPSHOT).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadLocalSnapshot<T>(key: string): Promise<T | null> {
  if (!hasIdb()) return null;
  const db = await openDb();
  const result = await new Promise<T | null>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOT, "readonly");
    const req = tx.objectStore(STORE_SNAPSHOT).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result;
}

export async function enqueueOutboxItem(item: SyncOutboxItem): Promise<void> {
  if (!hasIdb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, "readwrite");
    tx.objectStore(STORE_OUTBOX).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOutboxItems(): Promise<SyncOutboxItem[]> {
  if (!hasIdb()) return [];
  const db = await openDb();
  const items = await new Promise<SyncOutboxItem[]>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, "readonly");
    const req = tx.objectStore(STORE_OUTBOX).getAll();
    req.onsuccess = () => resolve((req.result as SyncOutboxItem[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function updateOutboxItem(item: SyncOutboxItem): Promise<void> {
  return enqueueOutboxItem(item);
}

export async function removeOutboxItem(idempotencyKey: string): Promise<void> {
  if (!hasIdb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, "readwrite");
    tx.objectStore(STORE_OUTBOX).delete(idempotencyKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** Clears cached financial snapshots and pending outbox items when signing out or resetting local cache. */
export async function clearLocalFinanceCaches(clearOutbox = false): Promise<void> {
  if (!hasIdb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const stores = clearOutbox ? [STORE_SNAPSHOT, STORE_OUTBOX] : [STORE_SNAPSHOT];
    const tx = db.transaction(stores, "readwrite");
    tx.objectStore(STORE_SNAPSHOT).clear();
    if (clearOutbox) {
      tx.objectStore(STORE_OUTBOX).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
