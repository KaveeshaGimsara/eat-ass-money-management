import test from "node:test";
import assert from "node:assert/strict";
import { buildImportPreview } from "../src/lib/importers";
import { buildFullBackupPayload, validateBackupPayload } from "../src/lib/finance/backup";
import { DEFAULT_LOCAL_STATE } from "../src/lib/finance/seed";

test("11. Wallet CSV import matches safe transfer pairs, flags unmatched transfer rows, and detects duplicates", () => {
  const csv = [
    "account;category;currency;amount;ref_currency_amount;type;payment_type;payment_type_local;note;date;gps_latitude;gps_longitude;gps_accuracy;warranty_in_month;transfer;payee;labels;envelope_id;custom_category",
    "Cash Wallet;Food & Drinks;LKR;-1250;-1250;Expenses;CASH;Cash;Lunch;2026-12-01T12:00:00.000Z;;;;0;false;Cafe;;;",
    "Cash Wallet;Food & Drinks;LKR;-1250;-1250;Expenses;CASH;Cash;Lunch;2026-12-01T12:00:00.000Z;;;;0;false;Cafe;;;",
    "Commercial Bank;TRANSFER;LKR;-10000;-10000;Expenses;TRANSFER;Transfer;ATM withdrawal;2026-12-02T09:00:00.000Z;;;;0;true;;;;",
    "Cash Wallet;TRANSFER;LKR;10000;10000;Income;TRANSFER;Transfer;ATM withdrawal;2026-12-02T09:00:00.000Z;;;;0;true;;;;",
    "Commercial Bank;TRANSFER;LKR;-5000;-5000;Expenses;TRANSFER;Transfer;Unpaired transfer;2026-12-03T15:00:00.000Z;;;;0;true;;;;",
  ].join("\n");

  const preview = buildImportPreview(csv);
  assert.equal(preview.source, "wallet");
  assert.equal(preview.transactions.length, 1);
  assert.equal(preview.internalDuplicateCount, 1);
  assert.equal(preview.transfers.length, 1);
  assert.equal(preview.transfers[0].sourceAccount, "Commercial Bank");
  assert.equal(preview.transfers[0].destinationAccount, "Cash Wallet");
  assert.equal(preview.unresolvedTransfers.length, 1);
  assert.equal(preview.unresolvedTransfers[0].amount, 5000);
});

test("12. Full-fidelity JSON backup/restore preserves profiles, accounts, splits, refunds, transfers, people, debts & loans", () => {
  const backup = buildFullBackupPayload({
    ownerSettings: DEFAULT_LOCAL_STATE.ownerSettings,
    profiles: DEFAULT_LOCAL_STATE.profiles,
    accounts: DEFAULT_LOCAL_STATE.accounts,
    categories: DEFAULT_LOCAL_STATE.categories,
    transactions: [
      ...DEFAULT_LOCAL_STATE.transactions,
      {
        id: "tx-split-test",
        profileId: "prof-personal",
        accountId: "acc-com",
        kind: "expense",
        amount: 3000,
        currency: "LKR",
        category: "Food & Drinks",
        description: "Split order",
        payee: "Store",
        occurredAt: "2026-12-04T10:00:00.000Z",
        splits: [
          { id: "sp-1", transactionId: "tx-split-test", amount: 1800, description: "Groceries" },
          { id: "sp-2", transactionId: "tx-split-test", amount: 1200, description: "Household" },
        ],
      },
    ],
    refunds: [
      {
        id: "ref-test",
        profileId: "prof-personal",
        originalTransactionId: "tx-split-test",
        accountId: "acc-com",
        amount: 500,
        currency: "LKR",
        reason: "Damaged item",
        occurredAt: "2026-12-05T10:00:00.000Z",
      },
    ],
    transfers: [
      ...DEFAULT_LOCAL_STATE.transfers,
      {
        id: "tr-cross",
        sourceProfileId: "prof-personal",
        destinationProfileId: "prof-business-a",
        sourceAccountId: "acc-com",
        destinationAccountId: "acc-ba",
        sourceAmount: 10000,
        destinationAmount: 10000,
        sourceCurrency: "LKR",
        destinationCurrency: "LKR",
        exchangeRate: 1,
        fee: 0,
        purpose: "owner_contribution",
        note: "Funding Business A",
        occurredAt: "2026-12-04T12:00:00.000Z",
      },
    ],
    people: DEFAULT_LOCAL_STATE.people,
    debts: DEFAULT_LOCAL_STATE.debts,
    debtPayments: DEFAULT_LOCAL_STATE.debtPayments,
    loans: DEFAULT_LOCAL_STATE.loans,
    loanPayments: DEFAULT_LOCAL_STATE.loanPayments,
    budgets: DEFAULT_LOCAL_STATE.budgets,
    bills: DEFAULT_LOCAL_STATE.bills,
    subscriptions: DEFAULT_LOCAL_STATE.subscriptions,
    recurringTransactions: DEFAULT_LOCAL_STATE.recurringTransactions,
    savingsGoals: DEFAULT_LOCAL_STATE.savingsGoals,
  });

  const roundTripped = validateBackupPayload(JSON.parse(JSON.stringify(backup)));
  assert.equal(roundTripped.profiles.length, 3);
  assert.equal(roundTripped.people.length, DEFAULT_LOCAL_STATE.people.length);
  assert.equal(roundTripped.debts.length, DEFAULT_LOCAL_STATE.debts.length);
  assert.equal(roundTripped.loans.length, DEFAULT_LOCAL_STATE.loans.length);
  assert.equal(roundTripped.transfers.length, 2);
  assert.equal(roundTripped.refunds.length, 1);
  assert.equal(roundTripped.transactions.find((t) => t.id === "tx-split-test")?.splits?.length, 2);

  const broken = structuredClone(backup);
  const splitTx = broken.transactions.find((t) => t.id === "tx-split-test")!;
  splitTx.splits![0].amount = 1000;
  assert.throws(() => validateBackupPayload(broken), /must sum exactly/i);
});
