import type { Account } from "./types";

export function makeIdempotencyKey(prefix = "idem"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export type SubmitStatus = "idle" | "submitting" | "success" | "error";

export interface SubmitOutcome<T> {
  blocked: boolean;
  ok: boolean;
  data?: T;
  error?: string;
  idempotencyKey: string;
}

/**
 * Pure controller enforcing single in-flight submission and stable idempotency keys
 * across network retries so double-clicks, rapid clicks, and Enter bursts never create duplicates.
 */
export class IdempotentSubmissionController {
  private inFlight = false;
  private completedForCurrentKey = false;
  private key: string;
  private prefix: string;

  constructor(prefix = "idem", initialKey?: string) {
    this.prefix = prefix;
    this.key = initialKey ?? makeIdempotencyKey(prefix);
  }

  get currentKey(): string {
    return this.key;
  }

  get isInFlight(): boolean {
    return this.inFlight;
  }

  get isCompleted(): boolean {
    return this.completedForCurrentKey;
  }

  /**
   * Starts a fresh logical form session (e.g. when reopening a modal for a new record).
   */
  resetSession(): string {
    this.inFlight = false;
    this.completedForCurrentKey = false;
    this.key = makeIdempotencyKey(this.prefix);
    return this.key;
  }

  async run<T>(fn: (idempotencyKey: string) => Promise<T>): Promise<SubmitOutcome<T>> {
    if (this.inFlight || this.completedForCurrentKey) {
      return {
        blocked: true,
        ok: false,
        idempotencyKey: this.key,
      };
    }

    this.inFlight = true;
    const keyForAttempt = this.key;
    try {
      const data = await fn(keyForAttempt);
      this.completedForCurrentKey = true;
      return {
        blocked: false,
        ok: true,
        data,
        idempotencyKey: keyForAttempt,
      };
    } catch (err) {
      // Preserve `this.key` on error so safe retries deduplicate cleanly on the backend!
      return {
        blocked: false,
        ok: false,
        error: err instanceof Error ? err.message : "Operation failed.",
        idempotencyKey: keyForAttempt,
      };
    } finally {
      this.inFlight = false;
    }
  }
}

export interface SimilarAccountMatch {
  account: Account;
  reason: string;
}

export function normalizeAccountMatchKey(value?: string | null): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Detects potentially duplicate accounts (name, institution, reference, or profile+type)
 * to warn the owner before creating a lookalike account without blocking intentional similar names.
 */
export function findSimilarAccounts(
  candidate: {
    id?: string | null;
    profileId: string;
    name: string;
    type: string;
    bankName?: string | null;
    accountReference?: string | null;
  },
  existingAccounts: Account[],
): SimilarAccountMatch[] {
  const targetName = normalizeAccountMatchKey(candidate.name);
  if (!targetName) return [];
  const targetRef = normalizeAccountMatchKey(candidate.accountReference);
  const targetBank = normalizeAccountMatchKey(candidate.bankName);

  const matches: SimilarAccountMatch[] = [];
  for (const acc of existingAccounts) {
    if (acc.isArchived) continue;
    if (candidate.id && acc.id === candidate.id) continue;

    const existingName = normalizeAccountMatchKey(acc.name);
    const existingRef = normalizeAccountMatchKey(acc.accountReference);
    const existingBank = normalizeAccountMatchKey(acc.bankName);

    const sameProfile = acc.profileId === candidate.profileId;
    const exactName = existingName === targetName;
    const closeName =
      !exactName &&
      existingName.length >= 3 &&
      targetName.length >= 3 &&
      (existingName.includes(targetName) || targetName.includes(existingName));
    const sameRef = Boolean(targetRef && existingRef && targetRef === existingRef);
    const sameBankAndType = Boolean(
      targetBank &&
        existingBank &&
        targetBank === existingBank &&
        acc.type === candidate.type &&
        sameProfile,
    );

    if (exactName && sameProfile) {
      matches.push({ account: acc, reason: "Exact same name in this profile" });
    } else if (sameRef) {
      matches.push({ account: acc, reason: `Matching account reference (${acc.accountReference})` });
    } else if (exactName) {
      matches.push({ account: acc, reason: "Same account name in another profile" });
    } else if (sameBankAndType && closeName) {
      matches.push({ account: acc, reason: `Similar ${acc.bankName} ${acc.type.replaceAll("_", " ")} account` });
    } else if (closeName && sameProfile) {
      matches.push({ account: acc, reason: "Similar account name in this profile" });
    }
  }
  return matches;
}
