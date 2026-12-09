import test from "node:test";
import assert from "node:assert/strict";
import {
  computeAccountBalanceTrend,
  computeTransferSummary,
  getAccountDependencies,
  getTimeRangeStart,
} from "../src/lib/finance/ledger";
import {
  computeDebtLoanAnalytics,
  computePaymentApplication,
  computePersonLedgerSummary,
  effectiveDebtLoanStatus,
} from "../src/lib/finance/people-ledger";
import type { Account, Debt, DebtPayment, Loan, LoanPayment, Person, Transaction, Transfer } from "../src/lib/finance/types";

test("People mini-ledger computes total borrowed, lent, paid, received, net outstanding, and overdue indicators", () => {
  const person: Person = {
    id: "p1",
    name: "Kasun Perera",
    relationship: "business_contact",
  };

  const debts: Debt[] = [
    {
      id: "d1",
      profileId: "prof-ba",
      personId: "p1",
      description: "Inventory credit",
      principal: 30000,
      outstanding: 20000,
      interestRatePct: 0,
      currency: "LKR",
      issueDate: "2026-11-01",
      dueDate: "2026-12-20",
      repaymentSchedule: "Monthly",
      status: "partially_paid",
    },
  ];
  const debtPayments: DebtPayment[] = [
    { id: "dp1", debtId: "d1", amount: 10000, interestAmount: 0, occurredAt: "2026-11-15T10:00:00.000Z" },
  ];

  const loans: Loan[] = [
    {
      id: "l1",
      profileId: "prof-pers",
      personId: "p1",
      description: "Travel advance",
      principal: 50000,
      outstanding: 35000,
      interestRatePct: 0,
      currency: "LKR",
      issueDate: "2026-11-05",
      dueDate: "2026-12-01", // past 2026-12-05 -> overdue!
      repaymentSchedule: "2 instalments",
      status: "partially_paid",
    },
  ];
  const loanPayments: LoanPayment[] = [
    { id: "lp1", loanId: "l1", amount: 15000, interestAmount: 0, occurredAt: "2026-11-25T10:00:00.000Z" },
  ];

  const summary = computePersonLedgerSummary(person, debts, debtPayments, loans, loanPayments, "2026-12-05");
  assert.equal(summary.totalBorrowed, 30000);
  assert.equal(summary.totalPaid, 10000);
  assert.equal(summary.outstandingBorrowed, 20000);
  assert.equal(summary.totalLent, 50000);
  assert.equal(summary.totalReceived, 15000);
  assert.equal(summary.outstandingLent, 35000);
  assert.equal(summary.netOutstanding, 15000); // 35,000 owed to owner - 20,000 owner owes
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.paymentHistory.length, 2);
  assert.equal(summary.paymentHistory[0].id, "lp1");

  const analytics = computeDebtLoanAnalytics(debts, loans, undefined, "2026-12-05");
  assert.equal(analytics.overdueLoansCount, 1);
  assert.equal(analytics.overdueDebtsCount, 0);
  assert.equal(analytics.netPosition, 15000);
});

test("Partial payments and full settlement reject overpayments and update status accurately", () => {
  const partial = computePaymentApplication(10000, 4000);
  assert.equal(partial.nextOutstanding, 6000);
  assert.equal(partial.nextStatus, "partially_paid");

  const settled = computePaymentApplication(6000, 6000);
  assert.equal(settled.nextOutstanding, 0);
  assert.equal(settled.nextStatus, "settled");

  assert.throws(() => computePaymentApplication(5000, 5000.01), /exceeds remaining balance/i);
  assert.equal(effectiveDebtLoanStatus({ outstanding: 0, dueDate: "2020-01-01", status: "open" }, "2026-12-05"), "settled");
});

test("Account deletion safety detects dependent transactions, transfers, and loans", () => {
  const tx: Transaction[] = [
    { id: "t1", profileId: "p1", accountId: "acc1", kind: "expense", amount: 500, currency: "LKR", category: "Food", description: "Meal", payee: "", occurredAt: "2026-12-01T10:00:00.000Z" },
  ];
  const tr: Transfer[] = [
    { id: "tr1", sourceProfileId: "p1", destinationProfileId: "p2", sourceAccountId: "acc1", destinationAccountId: "acc2", sourceAmount: 1000, destinationAmount: 1000, sourceCurrency: "LKR", destinationCurrency: "LKR", exchangeRate: 1, fee: 0, note: "", occurredAt: "2026-12-02T10:00:00.000Z" },
  ];

  const deps1 = getAccountDependencies("acc1", tx, tr, [], [], []);
  assert.equal(deps1.transactionCount, 1);
  assert.equal(deps1.transferCount, 1);
  assert.equal(deps1.total, 2);

  const depsUnused = getAccountDependencies("acc3", tx, tr, [], [], []);
  assert.equal(depsUnused.total, 0);
});

test("Analytics balance trend, transfer summary, and time range presets compute accurately", () => {
  const accounts: Account[] = [
    { id: "acc1", profileId: "p1", name: "Bank", type: "bank", currency: "LKR", openingBalance: 10000, balance: 10000, icon: "landmark", color: "#2B4C7E" },
  ];
  const txs: Transaction[] = [
    { id: "t1", profileId: "p1", accountId: "acc1", kind: "income", amount: 25000, currency: "LKR", category: "Salary", description: "Pay", payee: "", occurredAt: "2026-12-02T10:00:00.000Z" },
  ];
  const trs: Transfer[] = [
    { id: "tr1", sourceProfileId: "p1", destinationProfileId: "p2", sourceAccountId: "acc1", destinationAccountId: "acc2", sourceAmount: 5000, destinationAmount: 5000, sourceCurrency: "LKR", destinationCurrency: "LKR", exchangeRate: 1, fee: 0, purpose: "owner_contribution", note: "", occurredAt: "2026-12-03T10:00:00.000Z" },
  ];

  const trend = computeAccountBalanceTrend(accounts, txs, [], trs, ["p1"], "LKR", 3, new Date("2026-12-05T12:00:00.000Z"));
  assert.equal(trend.length, 3);
  assert.equal(trend[2].balance, 30000); // 10,000 + 25,000 - 5,000

  const trSummary = computeTransferSummary(trs, ["p1", "p2"], getTimeRangeStart("month", new Date("2026-12-05T12:00:00.000Z")));
  assert.equal(trSummary.totalCount, 1);
  assert.equal(trSummary.crossProfileCount, 1);
  assert.equal(trSummary.crossProfileVolumeByCurrency.LKR, 5000);
});
