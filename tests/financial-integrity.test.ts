import test from "node:test";
import assert from "node:assert/strict";
import {
  computeAccountBalance,
  computeConsolidatedSummary,
  executeAtomicTransfer,
  validateRefundAmount,
  validateTransactionSplits,
} from "../src/lib/finance/ledger";
import type { Account, FinanceProfile, Refund, Transaction, Transfer } from "../src/lib/finance/types";

const profiles: FinanceProfile[] = [
  { id: "p-personal", name: "Personal", type: "personal", baseCurrency: "LKR", color: "#5868F2" },
  { id: "p-biz-a", name: "Business A", type: "business", baseCurrency: "LKR", color: "#19A982" },
  { id: "p-biz-b", name: "Business B", type: "business", baseCurrency: "LKR", color: "#E59B43" },
];

test("4, 5 & 6. Multiple profiles belong to one owner; cross-profile transfer updates only balances and zero income/expense totals", () => {
  const accounts: Account[] = [
    { id: "a-pers", profileId: "p-personal", name: "Personal Bank", type: "bank", currency: "LKR", openingBalance: 100000, balance: 100000, icon: "landmark", color: "#5868F2" },
    { id: "a-biza", profileId: "p-biz-a", name: "Business A Bank", type: "bank", currency: "LKR", openingBalance: 50000, balance: 50000, icon: "building", color: "#19A982" },
    { id: "a-bizb", profileId: "p-biz-b", name: "Business B Wallet", type: "wallet", currency: "LKR", openingBalance: 20000, balance: 20000, icon: "wallet", color: "#E59B43" },
  ];

  const transactions: Transaction[] = [
    { id: "t1", profileId: "p-personal", accountId: "a-pers", kind: "income", amount: 80000, currency: "LKR", category: "Salary", description: "Salary", payee: "Employer", occurredAt: "2026-12-01T10:00:00.000Z" },
    { id: "t2", profileId: "p-biz-a", accountId: "a-biza", kind: "expense", amount: 15000, currency: "LKR", category: "Software", description: "Hosting", payee: "Cloud", occurredAt: "2026-12-02T10:00:00.000Z" },
  ];

  const transfers: Transfer[] = [
    {
      id: "tr-1",
      sourceProfileId: "p-personal",
      destinationProfileId: "p-biz-a",
      sourceAccountId: "a-pers",
      destinationAccountId: "a-biza",
      sourceAmount: 25000,
      destinationAmount: 25000,
      sourceCurrency: "LKR",
      destinationCurrency: "LKR",
      exchangeRate: 1,
      fee: 100,
      purpose: "owner_contribution",
      note: "Capital injection",
      occurredAt: "2026-12-03T10:00:00.000Z",
    },
  ];

  const persBal = computeAccountBalance(accounts[0], transactions, [], transfers);
  const bizABal = computeAccountBalance(accounts[1], transactions, [], transfers);
  const bizBBal = computeAccountBalance(accounts[2], transactions, [], transfers);

  assert.equal(persBal, 100000 + 80000 - 25000 - 100); // 154900
  assert.equal(bizABal, 50000 - 15000 + 25000); // 60000
  assert.equal(bizBBal, 20000);

  const consolidated = computeConsolidatedSummary({
    profiles,
    accounts,
    transactions,
    refunds: [],
    transfers,
    selectedProfileId: "all",
    reportingCurrency: "LKR",
  });

  // Cross-profile transfer MUST NOT inflate income or expenses
  assert.equal(consolidated.income, 80000);
  assert.equal(consolidated.netExpenses, 15000);
  assert.equal(consolidated.netCashFlow, 65000);
  assert.equal(consolidated.reportingBalance, 154900 + 60000 + 20000);
});

test("7. Transfer creation is atomic: failure during ledger write rolls back transfer and first ledger entry", async () => {
  const committedTransfers: unknown[] = [];
  const committedLedger: unknown[] = [];

  async function mockDbTransaction<R>(fn: (tx: {
    insertTransfer: (spec: any) => Promise<{ id: string }>;
    insertLedgerEntry: (entry: any) => Promise<void>;
  }) => Promise<R>): Promise<R> {
    const stagedTransfers: unknown[] = [];
    const stagedLedger: unknown[] = [];
    let count = 0;

    const result = await fn({
      async insertTransfer(spec) {
        stagedTransfers.push(spec);
        return { id: "tr-atomic-1" };
      },
      async insertLedgerEntry(entry) {
        count++;
        if (count === 2) {
          throw new Error("Simulated ledger constraint failure");
        }
        stagedLedger.push(entry);
      },
    });

    committedTransfers.push(...stagedTransfers);
    committedLedger.push(...stagedLedger);
    return result;
  }

  await assert.rejects(
    () =>
      executeAtomicTransfer(mockDbTransaction, {
        sourceProfileId: "p-personal",
        destinationProfileId: "p-biz-a",
        sourceAccountId: "a-pers",
        destinationAccountId: "a-biza",
        sourceAmount: 1000,
        destinationAmount: 1000,
        sourceCurrency: "LKR",
        destinationCurrency: "LKR",
        exchangeRate: 1,
        fee: 0,
        purpose: "own_account",
        occurredAt: "2026-12-04T10:00:00.000Z",
      }),
    /Simulated ledger constraint failure/,
  );

  assert.equal(committedTransfers.length, 0);
  assert.equal(committedLedger.length, 0);
});

test("8. Transaction split line amounts must sum exactly to parent transaction amount", () => {
  assert.doesNotThrow(() =>
    validateTransactionSplits(100, [
      { amount: 33.33, description: "Part 1" },
      { amount: 33.33, description: "Part 2" },
      { amount: 33.34, description: "Part 3" },
    ]),
  );

  assert.throws(
    () =>
      validateTransactionSplits(100, [
        { amount: 50, description: "Part 1" },
        { amount: 49.99, description: "Part 2" },
      ]),
    /must sum exactly/i,
  );
});

test("9. Refunds preserve the original transaction, reduce net expense, and prevent over-refunding", () => {
  const accounts: Account[] = [
    { id: "a-pers", profileId: "p-personal", name: "Bank", type: "bank", currency: "LKR", openingBalance: 10000, balance: 10000, icon: "landmark", color: "#5868F2" },
  ];
  const orig: Transaction = {
    id: "tx-orig",
    profileId: "p-personal",
    accountId: "a-pers",
    kind: "expense",
    amount: 4000,
    currency: "LKR",
    category: "Shopping",
    description: "Jacket",
    payee: "Store",
    occurredAt: "2026-12-01T10:00:00.000Z",
  };
  const refunds: Refund[] = [
    {
      id: "ref-1",
      profileId: "p-personal",
      originalTransactionId: "tx-orig",
      accountId: "a-pers",
      amount: 1500,
      currency: "LKR",
      reason: "Partial return",
      occurredAt: "2026-12-02T10:00:00.000Z",
    },
  ];

  assert.throws(() => validateRefundAmount(orig, refunds, 2600), /exceeds remaining refundable amount/i);
  assert.doesNotThrow(() => validateRefundAmount(orig, refunds, 2500));

  const bal = computeAccountBalance(accounts[0], [orig], refunds, []);
  assert.equal(bal, 10000 - 4000 + 1500); // 7500

  const summary = computeConsolidatedSummary({
    profiles: [profiles[0]],
    accounts,
    transactions: [orig],
    refunds,
    transfers: [],
    selectedProfileId: "p-personal",
    reportingCurrency: "LKR",
  });
  assert.equal(summary.grossExpenses, 4000);
  assert.equal(summary.refundsTotal, 1500);
  assert.equal(summary.netExpenses, 2500);
});

test("10. Credit-card purchase and bank-to-card payment transfer do not double-count expenses", () => {
  const accounts: Account[] = [
    { id: "a-bank", profileId: "p-personal", name: "Checking", type: "bank", currency: "LKR", openingBalance: 50000, balance: 50000, icon: "landmark", color: "#19A982" },
    { id: "a-cc", profileId: "p-personal", name: "Visa Card", type: "credit_card", currency: "LKR", openingBalance: 0, balance: 0, creditLimit: 200000, statementDay: 20, dueDay: 10, icon: "credit-card", color: "#E11D48" },
  ];

  // Purchase of 12,000 on credit card
  const transactions: Transaction[] = [
    {
      id: "tx-cc-1",
      profileId: "p-personal",
      accountId: "a-cc",
      kind: "expense",
      amount: 12000,
      currency: "LKR",
      category: "Groceries",
      description: "Supermarket",
      payee: "Mart",
      occurredAt: "2026-12-02T10:00:00.000Z",
    },
  ];

  // Pay 12,000 from bank to credit card as a transfer
  const transfers: Transfer[] = [
    {
      id: "tr-cc-pay",
      sourceProfileId: "p-personal",
      destinationProfileId: "p-personal",
      sourceAccountId: "a-bank",
      destinationAccountId: "a-cc",
      sourceAmount: 12000,
      destinationAmount: 12000,
      sourceCurrency: "LKR",
      destinationCurrency: "LKR",
      exchangeRate: 1,
      fee: 0,
      purpose: "credit_card_payment",
      note: "Pay Visa statement",
      occurredAt: "2026-12-03T10:00:00.000Z",
    },
  ];

  assert.equal(computeAccountBalance(accounts[0], transactions, [], transfers), 38000);
  assert.equal(computeAccountBalance(accounts[1], transactions, [], transfers), 0);

  const summary = computeConsolidatedSummary({
    profiles: [profiles[0]],
    accounts,
    transactions,
    refunds: [],
    transfers,
    selectedProfileId: "p-personal",
    reportingCurrency: "LKR",
  });

  // Expense is 12,000 ONCE, not 24,000!
  assert.equal(summary.netExpenses, 12000);
  assert.equal(summary.creditCardLiabilityByCurrency.LKR ?? 0, 0);
});
