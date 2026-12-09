// Event-based real-time notification bus for cross-device SSE and cross-tab BroadcastChannel sync.
// Avoids permanent Neon database connections in serverless environments.

export interface FinanceSyncEvent {
  type: string;
  timestamp: number;
  sourceTabId?: string;
}

type Listener = (event: FinanceSyncEvent) => void;

const listenersByOwner = new Map<string, Set<Listener>>();

export function subscribeOwnerEvents(ownerId: string, listener: Listener): () => void {
  let set = listenersByOwner.get(ownerId);
  if (!set) {
    set = new Set();
    listenersByOwner.set(ownerId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      listenersByOwner.delete(ownerId);
    }
  };
}

export function emitOwnerSyncEvent(ownerId: string, type: string, sourceTabId?: string): void {
  const set = listenersByOwner.get(ownerId);
  if (!set?.size) return;
  const event: FinanceSyncEvent = { type, timestamp: Date.now(), ...(sourceTabId ? { sourceTabId } : {}) };
  for (const fn of set) {
    try {
      fn(event);
    } catch {
      // Ignore closed stream listener
    }
  }
}

export const CROSS_TAB_CHANNEL_NAME = "money-ledger-realtime-v1";

export function broadcastTabSync(type: string, sourceTabId: string): void {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(CROSS_TAB_CHANNEL_NAME);
    ch.postMessage({ type, timestamp: Date.now(), sourceTabId } satisfies FinanceSyncEvent);
    ch.close();
  } catch {
    // Ignore environments without BroadcastChannel
  }
}
