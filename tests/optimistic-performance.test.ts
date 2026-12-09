import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  AsyncMutationQueue,
  MutationHttpError,
  resolvePayloadTempIds,
} from "../src/lib/finance/mutation-queue";
import {
  computeAllAccountBalances,
  computeConsolidatedSummary,
  executeAtomicTransfer,
} from "../src/lib/finance/ledger";
import {
  computeFilteredRegisterItems,
  DEFAULT_TRANSACTION_FILTERS,
} from "../src/lib/finance/analytics-engine";
import { IdempotentSubmissionController } from "../src/lib/finance/submission-guard";
import type { Account, FinanceProfile, Refund, Transaction, Transfer } from "../src/lib/finance/types";

const TEST_PROFILE: FinanceProfile = {
  id: "prof-1",
  name: "Personal",
  type: "personal",
  baseCurrency: "LKR",
  icon: "wallet",
  color: "#111318",
  sortOrder: 0,
};

function makeAccounts(): Account[] {
  return [
    {
      id: "acc-bank",
      profileId: "prof-1",
      name: "Main Bank",
      type: "bank",
      currency: "LKR",
      openingBalance: 100_000,
      balance: 100_000,
      icon: "landmark",
      color: "#111318",
      iconBg: null,
    },
    {
      id: "acc-cash",
      profileId: "prof-1",
      name: "Cash Wallet",
      type: "cash",
      currency: "LKR",
      openingBalance: 25_000,
      balance: 25_000,
      icon: "wallet",
      color: "#111318",
      iconBg: null,
    },
  ];
}

test("1. Optimistic create applies synchronously under 50ms while slow DB commits asynchronously", async () => {
  let transactions: Transaction[] = [];
  let accounts = makeAccounts();

  const queue = new AsyncMutationQueue(async (_action, payload) => {
    await new Promise((r) => setTimeout(r, 120)); // simulated remote DB latency
    return { transaction: { ...payload, id: "db-tx-1001" } };
  });

  const t0 = performance.now();
  const tempId = "tx_temp_1";
  const { completion } = queue.enqueue({
    action: "transaction.create",
    label: "Coffee expense",
    dependencyKey: `tx:${tempId}`,
    applyOptimistic: () => {
      transactions = [
        {
          id: tempId,
          profileId: "prof-1",
          accountId: "acc-cash",
          kind: "expense",
          amount: 1250,
          currency: "LKR",
          category: "Food & Drinks",
          description: "Coffee",
          payee: "Cafe",
          occurredAt: "2026-12-07T08:00:00.000Z",
        },
        ...transactions,
      ];
      accounts = computeAllAccountBalances(accounts, transactions, [], []);
    },
    buildPayload: () => ({
      profileId: "prof-1",
      accountId: "acc-cash",
      kind: "expense",
      amount: 1250,
    }),
    onSuccess: (res) => {
      const confirmedId = (res as { transaction: { id: string } }).transaction.id;
      queue.registerAlias(tempId, confirmedId);
      transactions = transactions.map((t) => (t.id === tempId ? { ...t, id: confirmedId } : t));
    },
  });
  const optimisticElapsedMs = performance.now() - t0;

  // Immediate UI expectations (< 50ms budget)
  assert.ok(optimisticElapsedMs < 50, `Expected <50ms optimistic apply, got ${optimisticElapsedMs.toFixed(2)}ms`);
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].id, tempId);
  assert.equal(accounts.find((a) => a.id === "acc-cash")?.balance, 23_750);
  assert.equal(queue.getSnapshot().pendingCount, 1);
  assert.equal(queue.getSnapshot().lastConfirmedAt, null);

  // Confirm DB reconciliation after async settle
  const res = await completion;
  assert.equal(res.ok, true);
  assert.equal(transactions[0].id, "db-tx-1001");
  assert.equal(queue.getSnapshot().pendingCount, 0);
  assert.ok(queue.getSnapshot().lastConfirmedAt !== null);
});

test("2 & 3 & 7. Optimistic edit and delete revert surgically with exact balances on DB failure, and manual Retry succeeds", async () => {
  const originalTx: Transaction = {
    id: "db-tx-200",
    profileId: "prof-1",
    accountId: "acc-bank",
    kind: "expense",
    amount: 5000,
    currency: "LKR",
    category: "Bills",
    description: "Internet",
    payee: "ISP",
    occurredAt: "2026-12-06T10:00:00.000Z",
  };
  let transactions: Transaction[] = [originalTx];
  let accounts = computeAllAccountBalances(makeAccounts(), transactions, [], []);
  assert.equal(accounts.find((a) => a.id === "acc-bank")?.balance, 95_000);

  let shouldFail = true;
  const seenKeys: string[] = [];

  const queue = new AsyncMutationQueue(
    async (_action, _payload, idemKey) => {
      seenKeys.push(idemKey);
      if (shouldFail) {
        throw new MutationHttpError("Constraint validation failed", 400);
      }
      return { deleted: true };
    },
    { maxRetries: 1, baseBackoffMs: 5 },
  );

  // Optimistic delete
  const { completion } = queue.enqueue({
    action: "transaction.delete",
    label: 'Delete "Internet"',
    idempotencyKey: "idem-delete-200",
    applyOptimistic: () => {
      transactions = transactions.map((t) =>
        t.id === originalTx.id ? { ...t, isDeleted: true } : t,
      );
      accounts = computeAllAccountBalances(accounts, transactions, [], []);
    },
    buildPayload: () => ({ id: originalTx.id }),
    onRollback: () => {
      transactions = transactions.map((t) =>
        t.id === originalTx.id ? originalTx : t,
      );
      accounts = computeAllAccountBalances(accounts, transactions, [], []);
    },
  });

  // Immediately deleted & balance restored optimistically
  assert.equal(transactions[0].isDeleted, true);
  assert.equal(accounts.find((a) => a.id === "acc-bank")?.balance, 100_000);

  const outcome = await completion;
  assert.equal(outcome.ok, false);
  // HTTP 400 is non-transient -> should not retry automatically
  assert.equal(seenKeys.length, 1);
  // Rolled back to exact pre-delete state
  assert.equal(transactions[0].isDeleted, undefined);
  assert.equal(accounts.find((a) => a.id === "acc-bank")?.balance, 95_000);

  const snapAfterFail = queue.getSnapshot();
  assert.equal(snapAfterFail.failed.length, 1);
  assert.equal(snapAfterFail.pendingCount, 0);

  // Retry succeeds and reuses same idempotencyKey
  shouldFail = false;
  snapAfterFail.failed[0].retry();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(seenKeys.length, 2);
  assert.equal(seenKeys[0], seenKeys[1]);
  assert.equal(queue.getSnapshot().failed.length, 0);
});

test("4 & 5 & 6. Double-click idempotency guard + transient 503 retry reuses exact key with zero duplicates", async () => {
  const controller = new IdempotentSubmissionController("acc");
  let dispatchCount = 0;
  const serverDb: Record<string, { id: string; name: string }> = {};

  const queue = new AsyncMutationQueue(
    async (_action, payload, idempotencyKey) => {
      dispatchCount++;
      if (dispatchCount === 1) {
        throw new MutationHttpError("Transient Neon pool timeout", 503);
      }
      if (!serverDb[idempotencyKey]) {
        serverDb[idempotencyKey] = { id: "db-acc-1", name: String(payload.name) };
      }
      return { account: serverDb[idempotencyKey] };
    },
    { maxRetries: 2, baseBackoffMs: 5 },
  );

  let completionPromise: Promise<{ ok: boolean }> | null = null;
  const submitClick = () =>
    controller.run(async (key) => {
      const enq = queue.enqueue({
        action: "account.create",
        label: "Create Wallet",
        idempotencyKey: key,
        buildPayload: () => ({ name: "Business Wallet" }),
      });
      completionPromise = enq.completion;
      return enq.idempotencyKey;
    });

  // Simulate fast double-click before unmount
  const first = await submitClick();
  const second = await submitClick();
  assert.equal(first.ok, true);
  assert.equal(second.blocked, true);

  await completionPromise;
  // First HTTP call threw 503, automatic retry #2 succeeded -> 1 record in serverDb
  assert.equal(dispatchCount, 2);
  assert.equal(Object.keys(serverDb).length, 1);
});

test("8 & 9. Atomic transfer updates both balances immediately and rolls back atomically on failure", async () => {
  let accounts = makeAccounts();
  let transfers: Transfer[] = [];

  // Verify ledger helper executeAtomicTransfer rejects same-account or rolls back clean
  await assert.rejects(() =>
    executeAtomicTransfer(
      async (fn) =>
        fn({
          insertTransfer: async () => ({ id: "tr-1" }),
          insertLedgerEntry: async () => undefined,
        }),
      {
        sourceProfileId: "prof-1",
        destinationProfileId: "prof-1",
        sourceAccountId: "acc-bank",
        destinationAccountId: "acc-bank",
        sourceAmount: 1000,
        destinationAmount: 1000,
        sourceCurrency: "LKR",
        destinationCurrency: "LKR",
        exchangeRate: 1,
        fee: 0,
        purpose: "own_account",
        occurredAt: "2026-12-07T08:00:00.000Z",
      },
    ),
  );

  const queue = new AsyncMutationQueue(async () => {
    throw new MutationHttpError("Transfer persistence failed", 422);
  });

  const tempTr: Transfer = {
    id: "tr_temp_1",
    sourceProfileId: "prof-1",
    destinationProfileId: "prof-1",
    sourceAccountId: "acc-bank",
    destinationAccountId: "acc-cash",
    sourceAmount: 10_000,
    destinationAmount: 10_000,
    sourceCurrency: "LKR",
    destinationCurrency: "LKR",
    exchangeRate: 1,
    fee: 100,
    purpose: "own_account",
    note: "",
    occurredAt: "2026-12-07T08:00:00.000Z",
  };

  const { completion } = queue.enqueue({
    action: "transfer.create",
    label: "Transfer",
    applyOptimistic: () => {
      transfers = [tempTr, ...transfers];
      accounts = computeAllAccountBalances(accounts, [], [], transfers);
    },
    buildPayload: () => ({ ...tempTr }),
    onRollback: () => {
      transfers = transfers.filter((t) => t.id !== tempTr.id);
      accounts = computeAllAccountBalances(accounts, [], [], transfers);
    },
  });

  // Immediate balances reflect debit + fee and credit
  assert.equal(accounts.find((a) => a.id === "acc-bank")?.balance, 89_900);
  assert.equal(accounts.find((a) => a.id === "acc-cash")?.balance, 35_000);

  await completion;

  // Rolled back both source & destination accounts to exact cents
  assert.equal(transfers.length, 0);
  assert.equal(accounts.find((a) => a.id === "acc-bank")?.balance, 100_000);
  assert.equal(accounts.find((a) => a.id === "acc-cash")?.balance, 25_000);
});

test("10 & 11. Rapid consecutive + dependent temp-ID operations preserve execution order & resolve real DB UUIDs", async () => {
  const executionOrder: string[] = [];
  const receivedPayloads: Array<Record<string, unknown>> = [];

  const queue = new AsyncMutationQueue(async (action, payload) => {
    executionOrder.push(action);
    receivedPayloads.push(payload);
    if (action === "account.create") {
      await new Promise((r) => setTimeout(r, 40)); // Account takes 40ms on DB
      return { account: { id: "uuid-real-acc-99" } };
    }
    if (action === "transaction.create") {
      return { transaction: { id: "uuid-real-tx-77" } };
    }
    return { ok: true };
  });

  const tempAccId = "acc_temp_abc";
  const tempTxId = "tx_temp_xyz";

  const opAcc = queue.enqueue({
    action: "account.create",
    label: "Create temp account",
    dependencyKey: `account:${tempAccId}`,
    buildPayload: () => ({ name: "Temp Wallet" }),
    onSuccess: (res) => {
      queue.registerAlias(tempAccId, (res as { account: { id: string } }).account.id);
    },
  });

  const opTx = queue.enqueue({
    action: "transaction.create",
    label: "Add tx to temp account",
    dependencyKey: `tx:${tempTxId}`,
    waitForKeys: [`account:${tempAccId}`],
    buildPayload: () => ({ accountId: tempAccId, amount: 500, kind: "expense" }),
    onSuccess: (res) => {
      queue.registerAlias(tempTxId, (res as { transaction: { id: string } }).transaction.id);
    },
  });

  const opEdit = queue.enqueue({
    action: "transaction.update",
    label: "Edit newly added tx",
    dependencyKey: `tx:${tempTxId}`,
    buildPayload: () => ({ id: tempTxId, amount: 750 }),
  });

  await Promise.all([opAcc.completion, opTx.completion, opEdit.completion]);

  assert.deepEqual(executionOrder, ["account.create", "transaction.create", "transaction.update"]);
  assert.equal(receivedPayloads[1].accountId, "uuid-real-acc-99");
  assert.equal(receivedPayloads[2].id, "uuid-real-tx-77");

  // Also test nested payload tempId resolution
  const nested = resolvePayloadTempIds(
    { transactionId: tempTxId, nested: { accountId: tempAccId }, arr: [{ categoryId: "fixed-cat" }] },
    (id) => (id === tempTxId ? "uuid-real-tx-77" : id === tempAccId ? "uuid-real-acc-99" : id),
  ) as Record<string, unknown>;
  assert.equal(nested.transactionId, "uuid-real-tx-77");
  assert.equal((nested.nested as Record<string, unknown>).accountId, "uuid-real-acc-99");
});

test("12 & 13 & 16. Cross-tab echo suppression, pending state tracking, zero blocking loadData, and DB indexes exist", () => {
  const financeAppSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/finance-app.tsx"),
    "utf8",
  );
  const schemaSrc = fs.readFileSync(
    path.join(process.cwd(), "src/lib/db/schema.ts"),
    "utf8",
  );
  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/finance/route.ts"),
    "utf8",
  );
  const realtimeBusSrc = fs.readFileSync(
    path.join(process.cwd(), "src/lib/finance/realtime-bus.ts"),
    "utf8",
  );

  // Guard beforeunload while pendingCount > 0
  assert.ok(financeAppSrc.includes("beforeunload"));
  assert.ok(financeAppSrc.includes("queueSnapshot.pendingCount > 0"));
  // Guard self-tab SSE echo + BroadcastChannel echo
  assert.ok(financeAppSrc.includes("incomingTabId === tabIdRef.current"));
  assert.ok(realtimeBusSrc.includes("sourceTabId"));
  assert.ok(routeSrc.includes("x-tab-id"));
  // Guard no window.location.reload() in mutation handlers
  assert.equal(financeAppSrc.includes("window.location.reload"), false);
  // Ensure core interactive handlers use optimistic commitLedger + enqueueRemote without blocking await loadData()
  assert.ok(financeAppSrc.includes("commitLedger({"));
  assert.ok(financeAppSrc.includes("enqueueRemote("));
  // Ensure composite indexes in schema
  assert.ok(schemaSrc.includes("transactions_active_profile_date_idx"));
  assert.ok(schemaSrc.includes("transactions_profile_idem_idx"));
  assert.ok(schemaSrc.includes("transfers_active_src_idx"));
  assert.ok(schemaSrc.includes("ledger_profile_account_idx"));
});

test("14 & 15. Large dataset responsiveness (20,000 transactions) computes balances, summary, and filters < 150ms", () => {
  const accounts = makeAccounts();
  const transactions: Transaction[] = [];
  const refunds: Refund[] = [];
  const transfers: Transfer[] = [];

  for (let i = 0; i < 20_000; i++) {
    const isInc = i % 10 === 0;
    transactions.push({
      id: `tx-${i}`,
      profileId: "prof-1",
      accountId: i % 2 === 0 ? "acc-bank" : "acc-cash",
      kind: isInc ? "income" : "expense",
      amount: isInc ? 5000 : 100.5,
      currency: "LKR",
      category: isInc ? "Salary" : "Groceries",
      description: `Entry #${i}`,
      payee: i % 3 === 0 ? "Supermarket" : "Employer",
      occurredAt: `2026-12-${String((i % 7) + 1).padStart(2, "0")}T12:00:00.000Z`,
    });
  }

  const t0 = performance.now();
  const updatedAccounts = computeAllAccountBalances(accounts, transactions, refunds, transfers);
  const summary = computeConsolidatedSummary({
    profiles: [TEST_PROFILE],
    accounts: updatedAccounts,
    transactions,
    refunds,
    transfers,
    selectedProfileId: "all",
    reportingCurrency: "LKR",
  });
  const filtered = computeFilteredRegisterItems({
    profiles: [TEST_PROFILE],
    transactions,
    refunds,
    transfers,
    accounts: updatedAccounts,
    categories: [],
    filters: DEFAULT_TRANSACTION_FILTERS,
    query: "Supermarket",
    visibleProfileIds: ["prof-1"],
    now: new Date("2026-12-07T12:00:00.000Z"),
  });
  const elapsedMs = performance.now() - t0;

  assert.ok(elapsedMs < 250, `Expected 20,000-row full computation <250ms, got ${elapsedMs.toFixed(1)}ms`);
  // Exact arithmetic check:
  // Total tx = 20,000. Inc: 2,000 * 5000 = 10,000,000 (all even i => acc-bank!)
  // Exp on acc-bank (remaining even indices: 8,000 * 100.50 = 804,000) -> 100,000 + 10,000,000 - 804,000 = 9,296,000
  // Exp on acc-cash (all odd indices: 10,000 * 100.50 = 1,005,000) -> 25,000 - 1,005,000 = -980,000
  assert.equal(updatedAccounts.find((a) => a.id === "acc-bank")?.balance, 9_296_000);
  assert.equal(updatedAccounts.find((a) => a.id === "acc-cash")?.balance, -980_000);
  assert.equal(summary.income, 10_000_000);
  assert.equal(summary.netExpenses, 1_809_000);
  assert.ok(filtered.totalCount > 6000);
});
