export interface FailedMutationRecord {
  id: string;
  action: string;
  label: string;
  error: string;
  idempotencyKey: string;
  createdAt: string;
  retriable: boolean;
  retry: () => void;
  dismiss: () => void;
}

export interface MutationQueueSnapshot {
  pendingCount: number;
  inFlightLabels: string[];
  failed: FailedMutationRecord[];
  lastConfirmedAt: number | null;
  lastConfirmedLabel: string | null;
}

export class MutationHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "MutationHttpError";
    this.status = status;
  }
}

export interface EnqueueMutationOptions<TResult = Record<string, unknown>> {
  id?: string;
  action: string;
  label: string;
  idempotencyKey?: string;
  /** Mutations sharing a dependencyKey execute sequentially in FIFO order; distinct keys run concurrently. */
  dependencyKey?: string;
  /** Additional dependencyKeys that must finish before this mutation runs (e.g., parent temp account creation). */
  waitForKeys?: string[];
  /** Optimistic UI update executed synchronously (<5ms) before network dispatch. Returns rollback snapshot data if needed. */
  applyOptimistic?: () => void;
  /** Builds the server payload right when ready to send (resolving any parent temp IDs to real DB UUIDs). */
  buildPayload: (resolveId: (id: string) => string) => Record<string, unknown>;
  /** Called immediately after server confirms success so temporary IDs & computed records reconcile cleanly. */
  onSuccess?: (result: TResult, idempotencyKey: string) => void;
  /** Called if server rejects or retries exhaust so deleted/edited/created UI state & balances revert cleanly. */
  onRollback?: (err: Error) => void;
}

export type MutationExecutor = (
  action: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
) => Promise<Record<string, unknown>>;

const tempIdAliases = new Map<string, string>();

export function isTransientMutationError(err: unknown): boolean {
  if (err instanceof MutationHttpError) {
    return err.status >= 500 || err.status === 408 || err.status === 429;
  }
  if (err instanceof TypeError) return true; // fetch network disconnect
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return (
    msg.includes("network") ||
    msg.includes("fetch") ||
    msg.includes("timeout") ||
    msg.includes("econn") ||
    msg.includes("temporarily")
  );
}

const TEMP_ID_FIELDS = new Set([
  "id",
  "accountId",
  "sourceAccountId",
  "destinationAccountId",
  "profileId",
  "sourceProfileId",
  "destinationProfileId",
  "categoryId",
  "subcategoryId",
  "personId",
  "debtId",
  "loanId",
  "investmentId",
  "fixedDepositId",
  "linkedAccountId",
  "transactionId",
  "originalTransactionId",
  "listId",
  "goalId",
  "billId",
  "labelId",
  "reassignToAccountId",
  "reassignToCategoryId",
]);

export function resolvePayloadTempIds(
  value: unknown,
  resolver: (id: string) => string,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => resolvePayloadTempIds(item, resolver));
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v === "string" && TEMP_ID_FIELDS.has(k)) {
        out[k] = resolver(v);
      } else if (v && typeof v === "object") {
        out[k] = resolvePayloadTempIds(v, resolver);
      } else {
        out[k] = v;
      }
    }
    return out;
  }
  return value;
}

export class AsyncMutationQueue {
  private executor: MutationExecutor;
  private aliases = new Map<string, string>();
  private lanes = new Map<string, Promise<void>>();
  private pending = new Map<string, string>();
  private failed: FailedMutationRecord[] = [];
  private listeners = new Set<(snap: MutationQueueSnapshot) => void>();
  private lastConfirmedAt: number | null = null;
  private lastConfirmedLabel: string | null = null;
  private maxRetries: number;
  private baseBackoffMs: number;

  constructor(
    executor: MutationExecutor,
    options?: { maxRetries?: number; baseBackoffMs?: number },
  ) {
    this.executor = executor;
    this.maxRetries = options?.maxRetries ?? 2;
    this.baseBackoffMs = options?.baseBackoffMs ?? 200;
  }

  resolveId = (id: string): string => {
    let curr = id;
    let guard = 0;
    while (this.aliases.has(curr) && guard < 10) {
      curr = this.aliases.get(curr)!;
      guard++;
    }
    while (tempIdAliases.has(curr) && guard < 15) {
      curr = tempIdAliases.get(curr)!;
      guard++;
    }
    return curr;
  };

  registerAlias(tempId: string, confirmedId: string) {
    if (!tempId || !confirmedId || tempId === confirmedId) return;
    this.aliases.set(tempId, confirmedId);
    tempIdAliases.set(tempId, confirmedId);
  }

  getSnapshot(): MutationQueueSnapshot {
    return {
      pendingCount: this.pending.size,
      inFlightLabels: Array.from(this.pending.values()),
      failed: [...this.failed],
      lastConfirmedAt: this.lastConfirmedAt,
      lastConfirmedLabel: this.lastConfirmedLabel,
    };
  }

  subscribe(listener: (snap: MutationQueueSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  dismissFailed(id: string) {
    this.failed = this.failed.filter((f) => f.id !== id);
    this.emit();
  }

  /**
   * Synchronously applies `applyOptimistic()`, registers pending status, and schedules the async DB write.
   * Dependent `dependencyKey` / `waitForKeys` run strictly in FIFO order; independent mutations execute concurrently.
   */
  enqueue<TResult = Record<string, unknown>>(
    opts: EnqueueMutationOptions<TResult>,
  ): {
    operationId: string;
    idempotencyKey: string;
    completion: Promise<{ ok: boolean; result?: TResult; error?: Error }>;
  } {
    const opId = opts.id ?? `op-${crypto.randomUUID()}`;
    const idempotencyKey =
      opts.idempotencyKey?.trim() || `idem-${Date.now()}-${crypto.randomUUID()}`;

    // 1. Apply optimistic UI state synchronously (< 5ms)
    if (opts.applyOptimistic) {
      opts.applyOptimistic();
    }

    this.pending.set(opId, opts.label);
    this.emit();

    const laneKey = opts.dependencyKey || `independent:${opId}`;
    const waitKeys = Array.from(
      new Set([laneKey, ...(opts.waitForKeys ?? []).filter(Boolean)]),
    );

    const priorPromises = waitKeys
      .map((k) => this.lanes.get(k))
      .filter((p): p is Promise<void> => Boolean(p));

    const runTask = async (): Promise<{ ok: boolean; result?: TResult; error?: Error }> => {
      if (priorPromises.length > 0) {
        await Promise.allSettled(priorPromises);
      }

      let lastErr: Error | null = null;
      for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
        try {
          const rawPayload = opts.buildPayload(this.resolveId);
          const resolvedPayload = resolvePayloadTempIds(
            rawPayload,
            this.resolveId,
          ) as Record<string, unknown>;
          const result = (await this.executor(
            opts.action,
            resolvedPayload,
            idempotencyKey,
          )) as TResult;

          opts.onSuccess?.(result, idempotencyKey);
          this.pending.delete(opId);
          this.failed = this.failed.filter((f) => f.id !== opId);
          this.lastConfirmedAt = Date.now();
          this.lastConfirmedLabel = opts.label;
          this.emit();
          return { ok: true, result };
        } catch (err) {
          lastErr = err instanceof Error ? err : new Error("Database synchronization failed.");
          if (attempt < this.maxRetries && isTransientMutationError(err)) {
            await new Promise((r) => setTimeout(r, this.baseBackoffMs * Math.pow(2, attempt)));
            continue;
          }
          break;
        }
      }

      const finalError = lastErr ?? new Error("Database operation failed.");
      this.pending.delete(opId);
      try {
        opts.onRollback?.(finalError);
      } catch {
        // Ignore rollback safeguard exceptions
      }

      const failRecord: FailedMutationRecord = {
        id: opId,
        action: opts.action,
        label: opts.label,
        error: finalError.message,
        idempotencyKey,
        createdAt: new Date().toISOString(),
        retriable: true,
        retry: () => {
          this.dismissFailed(opId);
          void this.enqueue({
            ...opts,
            id: opId,
            idempotencyKey,
          });
        },
        dismiss: () => this.dismissFailed(opId),
      };
      this.failed = [failRecord, ...this.failed.filter((f) => f.id !== opId)].slice(0, 6);
      this.emit();
      return { ok: false, error: finalError };
    };

    const completion = runTask();
    const settledVoid = completion.then(
      () => undefined,
      () => undefined,
    );
    this.lanes.set(laneKey, settledVoid);
    void settledVoid.finally(() => {
      if (this.lanes.get(laneKey) === settledVoid) {
        this.lanes.delete(laneKey);
      }
    });

    return { operationId: opId, idempotencyKey, completion };
  }
}
