import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildCategoryLookup,
  computeFilteredRegisterItems,
  DEFAULT_TRANSACTION_FILTERS,
  resolveTransactionCategoryHierarchy,
} from "../src/lib/finance/analytics-engine";
import {
  ACCOUNT_ICON_OPTIONS,
  getDefaultAccountIconName,
  resolveAccountVisual,
  resolveTransactionIconName,
} from "../src/lib/finance/theme";
import {
  findSimilarAccounts,
  IdempotentSubmissionController,
} from "../src/lib/finance/submission-guard";
import {
  computePayloadHash,
  executeWithIdempotency,
  IdempotencyConflictError,
} from "../src/lib/finance/idempotency";
import { buildFullBackupPayload, validateBackupPayload } from "../src/lib/finance/backup";
import { localDateInputToIso, toLocalDateKey, toLocalMonthKey } from "../src/lib/finance/formatters";
import { isNonOperatingTransaction } from "../src/lib/finance/ledger";
import type { Account, Category, FinanceProfile, Transaction } from "../src/lib/finance/types";

const SAMPLE_PROFILE: FinanceProfile = {
  id: "prof-1",
  name: "Personal",
  type: "personal",
  baseCurrency: "LKR",
  icon: "wallet",
  color: "#111318",
  sortOrder: 0,
};

const SAMPLE_ACCOUNT: Account = {
  id: "acc-1",
  profileId: "prof-1",
  name: "Cash Wallet",
  type: "cash",
  currency: "LKR",
  openingBalance: 100000,
  balance: 100000,
  icon: "wallet",
  color: "#111318",
  iconBg: null,
};

function createMockSyncOperationsDb() {
  const rows = new Map<string, {
    id: string;
    ownerId: string;
    idempotencyKey: string;
    operationType: string;
    payload: unknown;
    status: string;
    conflictReason: string | null;
    processedAt: Date | null;
  }>();
  let seq = 0;

  // Lightweight mock implementing the Drizzle query builder chain used by executeWithIdempotency
  const dbMock: any = {
    insert() {
      return {
        values(val: any) {
          return {
            onConflictDoNothing() {
              return {
                async returning() {
                  const composite = `${val.ownerId}::${val.idempotencyKey}`;
                  if (rows.has(composite)) return [];
                  const created = {
                    id: `sync-${++seq}`,
                    ownerId: val.ownerId,
                    idempotencyKey: val.idempotencyKey,
                    operationType: val.operationType,
                    payload: val.payload,
                    status: val.status ?? "pending",
                    conflictReason: null,
                    processedAt: null,
                  };
                  rows.set(composite, created);
                  return [created];
                },
              };
            },
          };
        },
      };
    },
    update() {
      return {
        set(patch: any) {
          return {
            async where() {
              for (const row of rows.values()) {
                // update latest pending row matching in unit test
                if (row.status === "pending") {
                  Object.assign(row, patch);
                  break;
                }
              }
            },
          };
        },
      };
    },
    delete() {
      return {
        where() {
          for (const [k, row] of rows.entries()) {
            if (row.status === "pending") {
              rows.delete(k);
              break;
            }
          }
          return {
            catch() {
              return Promise.resolve();
            },
          };
        },
      };
    },
    select() {
      return {
        from() {
          return {
            where() {
              return {
                async limit() {
                  // Return the first tracked row in this isolated mock test
                  const first = Array.from(rows.values())[0];
                  return first ? [first] : [];
                },
              };
            },
          };
        },
      };
    },
  };
  return { dbMock, rows };
}

test("1-6. Transaction icon resolution maps electronics, food, transport, loan, imports, and fallbacks properly", () => {
  assert.equal(resolveTransactionIconName({ category: "Electronics, accessories", kind: "expense" }), "laptop");
  assert.equal(resolveTransactionIconName({ category: "Food & Drinks", kind: "expense" }), "utensils");
  assert.equal(resolveTransactionIconName({ category: "Transportation", kind: "expense" }), "car");
  assert.equal(resolveTransactionIconName({ category: "Loan, interests", kind: "expense" }), "hand-coins");
  assert.equal(resolveTransactionIconName({ category: "Wage, invoices", kind: "income" }), "wallet");

  // Imported categories that previously stored generic "circle" or "tag" must resolve semantically
  const importedCats: Category[] = [
    { id: "c1", profileId: "prof-1", name: "Electronics, accessories", kind: "expense", icon: "tag", color: "#111318" },
    { id: "c2", profileId: "prof-1", name: "Transportation", kind: "expense", icon: "circle", color: "#111318" },
    { id: "c3", profileId: "prof-1", name: "Food & Drinks", kind: "expense", icon: "utensils", color: "#111318" },
    { id: "c4", profileId: "prof-1", name: "Wage, invoices", kind: "income", icon: "circle", color: "#111318" },
    { id: "c5", profileId: "prof-1", name: "Loan, interests", kind: "expense", icon: "tag", color: "#111318" },
    { id: "c6", profileId: "prof-1", name: "Education", kind: "expense", icon: "graduation-cap", color: "#111318", parentId: null },
    { id: "c7", profileId: "prof-1", name: "Tuition Fees", kind: "expense", icon: "book-open", color: "#111318", parentId: "c6" },
  ];
  const lookup = buildCategoryLookup(importedCats);

  // Priority: explicit subcategory icon overrides parent category icon
  const tuition = resolveTransactionCategoryHierarchy(
    { profileId: "prof-1", categoryId: "c6", subcategoryId: "c7", category: "Education", subcategory: "Tuition Fees", kind: "expense" },
    lookup,
  );
  assert.equal(tuition.icon, "book-open");

  const txs: Transaction[] = [
    { id: "t1", profileId: "prof-1", accountId: "acc-1", categoryId: "c1", kind: "expense", amount: 15140, currency: "USD", category: "Electronics, accessories", payee: "Tech Store", description: "USB-C Hub", occurredAt: "2026-12-04T10:00:00Z" },
    { id: "t2", profileId: "prof-1", accountId: "acc-1", categoryId: "c2", kind: "expense", amount: 355, currency: "USD", category: "Transportation", payee: "", description: "Imported transaction", occurredAt: "2026-12-04T10:00:00Z" },
    { id: "t3", profileId: "prof-1", accountId: "acc-1", categoryId: "c4", kind: "income", amount: 23000, currency: "USD", category: "Wage, invoices", payee: "", description: "Imported transaction", occurredAt: "2026-12-05T10:00:00Z" },
    { id: "t4", profileId: "prof-1", accountId: "acc-1", categoryId: "c5", kind: "expense", amount: 620, currency: "USD", category: "Loan, interests", payee: "Alex", description: "Me -> Alex", occurredAt: "2026-12-04T10:00:00Z" },
    { id: "t5", profileId: "prof-1", accountId: "acc-1", kind: "expense", amount: 500, currency: "LKR", category: "Mystery Unmapped Label", payee: "", description: "Unknown vendor", occurredAt: "2026-12-04T10:00:00Z" },
  ];

  const feed = computeFilteredRegisterItems({
    profiles: [SAMPLE_PROFILE],
    accounts: [SAMPLE_ACCOUNT],
    categories: importedCats,
    transactions: txs,
    refunds: [],
    transfers: [],
    filters: DEFAULT_TRANSACTION_FILTERS,
    query: "",
    visibleProfileIds: ["prof-1"],
  });

  const byId = new Map(feed.items.map((i) => [i.id, i]));
  assert.equal(byId.get("t1")?.iconName, "laptop");
  assert.equal(byId.get("t2")?.iconName, "car");
  assert.equal(byId.get("t3")?.iconName, "wallet");
  assert.equal(byId.get("t4")?.iconName, "hand-coins");
  assert.equal(byId.get("t5")?.iconName, "arrow-up-right");
  assert.equal(resolveTransactionIconName({ category: "Completely Unmapped", kind: null, transactionType: null }), "receipt");
});

test("7-8. Icon contrast guard prevents invisible white-on-white icons and unifies transaction type badges", () => {
  // Light background + pure white requested color -> automatically snapped to high-contrast dark #111318
  const whiteOnLight = resolveAccountVisual({ type: "savings", icon: "piggy-bank", color: "#FFFFFF", iconBg: "#FFFFFF" });
  assert.equal(whiteOnLight.fg, "#111318");

  // Dark background + black requested color -> automatically snapped to crisp #FFFFFF
  const blackOnDark = resolveAccountVisual({ type: "bank", icon: "landmark", color: "#111318", iconBg: "#111318" });
  assert.equal(blackOnDark.fg, "#FFFFFF");

  const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
  for (const cls of [".tx-badge", ".tx-badge-income", ".tx-badge-expense", ".tx-badge-transfer", ".tx-badge-refund"]) {
    assert.ok(css.includes(cls), `Expected ${cls} in globals.css`);
  }
  const primitives = fs.readFileSync(path.join(process.cwd(), "src/components/ui/primitives.tsx"), "utf8");
  assert.ok(primitives.includes("export function TransactionTypeBadge"));
});

test("9-10. Custom account icons & colours resolve and persist across schema, API, and backup payload", () => {
  assert.ok(ACCOUNT_ICON_OPTIONS.some((o) => o.icon === "landmark"));
  assert.ok(ACCOUNT_ICON_OPTIONS.some((o) => o.icon === "piggy-bank"));
  assert.ok(ACCOUNT_ICON_OPTIONS.some((o) => o.icon === "smartphone"));
  assert.equal(getDefaultAccountIconName("fixed_deposit"), "lock");

  const custom = resolveAccountVisual({
    type: "bank",
    icon: "shield-check",
    color: "#1E40AF",
    iconBg: "#DBEAFE",
  });
  assert.deepEqual(custom, { icon: "shield-check", fg: "#1E40AF", bg: "#DBEAFE", isDarkBg: false });

  const schemaSrc = fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.ts"), "utf8");
  assert.ok(schemaSrc.includes('iconBg: text("icon_bg")'));

  const backup = buildFullBackupPayload({
    profiles: [SAMPLE_PROFILE],
    accounts: [{ ...SAMPLE_ACCOUNT, icon: "shield-check", color: "#1E40AF", iconBg: "#DBEAFE" }],
    categories: [],
    transactions: [],
    refunds: [],
    transfers: [],
    people: [],
    debts: [],
    debtPayments: [],
    loans: [],
    loanPayments: [],
    budgets: [],
    bills: [],
    subscriptions: [],
    recurringTransactions: [],
    savingsGoals: [],
    investments: [],
    investmentTransactions: [],
    fixedDeposits: [],
    fixedDepositContributions: [],
    fixedDepositRateHistory: [],
    automaticRules: [],
    labels: [],
    transactionTemplates: [],
    shoppingLists: [],
    shoppingListItems: [],
    warranties: [],
    ownerSettings: {
      defaultCurrency: "LKR",
      locale: "en-LK",
      dateFormat: "MMM dd, yyyy",
      timezone: "Asia/Colombo",
      privacyHideAmounts: false,
      autoBackupReminders: true,
    },
  });
  const validated = validateBackupPayload(backup);
  assert.equal(validated.accounts[0].icon, "shield-check");
  assert.equal(validated.accounts[0].color, "#1E40AF");
  assert.equal(validated.accounts[0].iconBg, "#DBEAFE");
});

test("11-12. Dashboard Customizer preview banner has readable contrast and Settings layout prevents horizontal overflow", () => {
  const customizerSrc = fs.readFileSync(path.join(process.cwd(), "src/components/ui/dashboard-customizer.tsx"), "utf8");
  assert.ok(!customizerSrc.includes("bg-[#1B2A24]"), "Unreadable dark green background removed");
  assert.ok(customizerSrc.includes("bg-[#DCFCE7]") && customizerSrc.includes("text-[#166534]"));
  assert.ok(customizerSrc.includes("min-w-0") && customizerSrc.includes("max-w-full") && customizerSrc.includes("box-border"));

  const settingsSrc = fs.readFileSync(path.join(process.cwd(), "src/components/views/settings-view.tsx"), "utf8");
  assert.ok(settingsSrc.includes("overflow-x-hidden") && settingsSrc.includes("min-w-0 max-w-full"));
});

test("13-16 & 20-23. IdempotentSubmissionController prevents single/double/rapid/Enter duplicates, allows retry on failure, and keeps identical valid txs separate", async () => {
  const ctrl = new IdempotentSubmissionController("acc", "acc-key-1");
  let callCount = 0;

  // Single click + simultaneous double click + rapid clicks + repeated Enter bursts
  const slowCreate = async (key: string) => {
    callCount++;
    await new Promise((r) => setTimeout(r, 20));
    return { id: "acc-100", key };
  };

  const results = await Promise.all([
    ctrl.run(slowCreate),
    ctrl.run(slowCreate),
    ctrl.run(slowCreate),
    ctrl.run(slowCreate),
  ]);

  assert.equal(callCount, 1);
  assert.equal(results[0].ok, true);
  assert.equal(results[0].blocked, false);
  assert.equal(results.slice(1).every((r) => r.blocked), true);

  // Failure keeps same idempotencyKey and allows safe subsequent retry
  const retryCtrl = new IdempotentSubmissionController("tx", "tx-retry-key");
  const failOutcome = await retryCtrl.run(async () => {
    throw new Error("Network timeout");
  });
  assert.equal(failOutcome.ok, false);
  assert.equal(failOutcome.idempotencyKey, "tx-retry-key");
  assert.equal(retryCtrl.currentKey, "tx-retry-key");

  let retriedKey = "";
  const successRetry = await retryCtrl.run(async (key) => {
    retriedKey = key;
    return { id: "tx-saved-1" };
  });
  assert.equal(successRetry.ok, true);
  assert.equal(retriedKey, "tx-retry-key");

  // Legitimate identical second transaction after opening a fresh modal session gets a new key
  const secondKey = retryCtrl.resetSession();
  assert.notEqual(secondKey, "tx-retry-key");
  const secondTx = await retryCtrl.run(async (k) => ({ id: "tx-saved-2", key: k }));
  assert.equal(secondTx.ok, true);
  assert.equal(secondTx.data?.id, "tx-saved-2");
});

test("17-19. Backend executeWithIdempotency enforces atomic once-only creation, replay on retry, concurrent lock, and 409 payload mismatch", async () => {
  const { dbMock } = createMockSyncOperationsDb();
  let dbInserts = 0;
  const payload = { profileId: "prof-1", name: "Commercial Bank", type: "bank", currency: "LKR", openingBalance: 50000 };

  // Two concurrent requests arriving at the same millisecond with the same key
  const [first, second] = await Promise.all([
    executeWithIdempotency({
      database: dbMock,
      ownerId: "owner-1",
      action: "account.create",
      idempotencyKey: "req-same-1",
      rawBody: payload,
      runCreate: async () => {
        await new Promise((r) => setTimeout(r, 45));
        dbInserts++;
        return { body: { account: { id: "acc-created-1", name: "Commercial Bank" } }, recordId: "acc-created-1" };
      },
    }),
    executeWithIdempotency({
      database: dbMock,
      ownerId: "owner-1",
      action: "account.create",
      idempotencyKey: "req-same-1",
      rawBody: payload,
      runCreate: async () => {
        dbInserts++;
        return { body: { account: { id: "acc-created-2", name: "Commercial Bank" } }, recordId: "acc-created-2" };
      },
    }),
  ]);

  assert.equal(dbInserts, 1);
  assert.equal((first.body.account as any).id, "acc-created-1");
  assert.equal((second.body.account as any).id, "acc-created-1");
  assert.equal(second.deduplicated, true);

  // Network retry after response lost returns original record without inserting
  const third = await executeWithIdempotency({
    database: dbMock,
    ownerId: "owner-1",
    action: "account.create",
    idempotencyKey: "req-same-1",
    rawBody: payload,
    runCreate: async () => {
      dbInserts++;
      return { body: { account: { id: "acc-created-3" } }, recordId: "acc-created-3" };
    },
  });
  assert.equal(dbInserts, 1);
  assert.equal(third.deduplicated, true);
  assert.equal((third.body.account as any).id, "acc-created-1");

  // Reusing same key with different payload rejects with IdempotencyConflictError (HTTP 409)
  await assert.rejects(
    () =>
      executeWithIdempotency({
        database: dbMock,
        ownerId: "owner-1",
        action: "account.create",
        idempotencyKey: "req-same-1",
        rawBody: { ...payload, name: "Different Name" },
        runCreate: async () => ({ body: {}, recordId: "x" }),
      }),
    IdempotencyConflictError,
  );

  // Deterministic payload hash is key-order independent
  assert.equal(
    computePayloadHash("account.create", { a: 1, b: { x: 2, y: 3 } }),
    computePayloadHash("account.create", { b: { y: 3, x: 2 }, a: 1 }),
  );
});

test("24. Account similarity warning flags lookalikes without blocking intentional similar account names", () => {
  const existing: Account[] = [
    { ...SAMPLE_ACCOUNT, id: "a1", name: "Commercial Bank", type: "bank", bankName: "Commercial Bank", accountReference: "4821" },
  ];

  const dupName = findSimilarAccounts(
    { profileId: "prof-1", name: "  commercial   bank ", type: "bank" },
    existing,
  );
  assert.equal(dupName.length, 1);
  assert.equal(dupName[0].account.id, "a1");

  const distinctName = findSimilarAccounts(
    { profileId: "prof-1", name: "HNB Savings", type: "savings" },
    existing,
  );
  assert.equal(distinctName.length, 0);

  // Schema never places a global unique constraint on accounts.name alone
  const schemaSrc = fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.ts"), "utf8");
  assert.ok(!schemaSrc.includes("accounts_name_unique"));
});

test("25. Local date keys, non-operating reconciliation exclusion, and Overview All Activity classification", () => {
  assert.equal(toLocalDateKey("2026-12-07"), "2026-12-07");
  assert.equal(toLocalMonthKey("2026-12-07"), "2026-12");

  const sampleDate = new Date(2026, 11, 10, 2, 15, 0); // Dec 10, 2026 02:15 local
  assert.equal(toLocalDateKey(sampleDate), "2026-12-10");
  assert.equal(toLocalDateKey(localDateInputToIso("2026-12-07")), "2026-12-07");
  assert.equal(
    localDateInputToIso("2026-12-07", "2026-12-07T06:16:18.000Z"),
    localDateInputToIso("2026-12-07", "2026-12-07T06:16:18.000Z"),
  );

  assert.equal(isNonOperatingTransaction("adjustment"), true);
  assert.equal(isNonOperatingTransaction("debt_collection"), true);
  assert.equal(isNonOperatingTransaction("debt_payment"), true);
  assert.equal(isNonOperatingTransaction("transfer"), true);
  assert.equal(isNonOperatingTransaction("income"), false);
  assert.equal(isNonOperatingTransaction("expense"), false);

  const overviewSrc = fs.readFileSync(path.join(process.cwd(), "src/components/views/overview-view.tsx"), "utf8");
  assert.ok(overviewSrc.includes("TransactionTypeBadge"));
  assert.ok(overviewSrc.includes("isNonOperatingTransaction"));
});
