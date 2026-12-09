import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { syncOperations } from "@/lib/db/schema";

type DatabaseClient = NonNullable<typeof db>;

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const v = record[key];
      if (v !== undefined) sorted[key] = sortKeysDeep(v);
    }
    return sorted;
  }
  return value;
}

export function computePayloadHash(action: string, rawBody: Record<string, unknown>): string {
  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawBody)) {
    if (k === "idempotencyKey" || k === "action") continue;
    sanitized[k] = v;
  }
  const canonical = JSON.stringify({ action, payload: sortKeysDeep(sanitized) });
  return createHash("sha256").update(canonical).digest("hex");
}

export class IdempotencyConflictError extends Error {
  status = 409;
  constructor(message: string) {
    super(message);
    this.name = "IdempotencyConflictError";
  }
}

export interface IdempotentResult<T extends Record<string, unknown>> {
  body: T;
  deduplicated: boolean;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Wraps any PostgreSQL create operation with atomic database-level idempotency via `sync_operations`.
 * - Enforces `(owner_id, idempotency_key)` uniqueness so concurrent or duplicate retries execute ONCE.
 * - Rejects mismatched payloads reusing the same key with `IdempotencyConflictError` (HTTP 409).
 * - Cleans up `pending` claims if the create throws before commit so the owner can safely retry with the same key.
 */
export async function executeWithIdempotency<T extends Record<string, unknown>>(params: {
  database: DatabaseClient;
  ownerId: string;
  action: string;
  idempotencyKey?: string | null;
  rawBody: Record<string, unknown>;
  runCreate: () => Promise<{ body: T; recordId?: string | null }>;
}): Promise<IdempotentResult<T>> {
  const { database, ownerId, action, idempotencyKey, rawBody, runCreate } = params;
  const key = idempotencyKey?.trim();

  if (!key) {
    const res = await runCreate();
    return { body: res.body, deduplicated: false };
  }

  const payloadHash = computePayloadHash(action, rawBody);

  const inserted = await database
    .insert(syncOperations)
    .values({
      ownerId,
      idempotencyKey: key,
      operationType: action,
      payload: { payloadHash },
      status: "pending",
    })
    .onConflictDoNothing({
      target: [syncOperations.ownerId, syncOperations.idempotencyKey],
    })
    .returning();

  if (inserted[0]) {
    try {
      const { body, recordId } = await runCreate();
      await database
        .update(syncOperations)
        .set({
          status: "synced",
          payload: {
            payloadHash,
            recordId: recordId ?? null,
            responseBody: body,
          },
          processedAt: new Date(),
        })
        .where(eq(syncOperations.id, inserted[0].id));
      return { body, deduplicated: false };
    } catch (err) {
      await database
        .delete(syncOperations)
        .where(and(eq(syncOperations.id, inserted[0].id), eq(syncOperations.status, "pending")))
        .catch(() => {});
      throw err;
    }
  }

  // Existing claim found — wait briefly if in-flight concurrently, verify hash, and replay stored response
  for (let attempt = 0; attempt < 25; attempt++) {
    const [existing] = await database
      .select()
      .from(syncOperations)
      .where(and(eq(syncOperations.ownerId, ownerId), eq(syncOperations.idempotencyKey, key)))
      .limit(1);

    if (!existing) {
      // Previous pending attempt rolled back cleanly; retry claiming once recursively
      return executeWithIdempotency(params);
    }

    const storedPayload = (existing.payload ?? {}) as {
      payloadHash?: string;
      responseBody?: T;
    };

    if (
      existing.operationType !== action ||
      (storedPayload.payloadHash && storedPayload.payloadHash !== payloadHash)
    ) {
      throw new IdempotencyConflictError(
        "This submission key was already used with different data. Please refresh and retry.",
      );
    }

    if (existing.status === "synced" && storedPayload.responseBody) {
      return {
        body: {
          ...storedPayload.responseBody,
          deduplicated: true,
        },
        deduplicated: true,
      };
    }

    if (existing.status === "conflict" || existing.status === "failed") {
      throw new IdempotencyConflictError(
        existing.conflictReason || "Previous submission failed or conflicted.",
      );
    }

    await wait(Math.min(180, 40 + attempt * 15));
  }

  throw new IdempotencyConflictError(
    "This submission is already processing. Please wait a moment before trying again.",
  );
}
