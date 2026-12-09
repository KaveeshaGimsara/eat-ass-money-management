import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { POST as presignPost } from "../src/app/api/attachments/presign/route";
import { POST as aiCommandPost } from "../src/app/api/ai/command/route";
import { POST as aiImportAnalyzePost } from "../src/app/api/ai/import-analyze/route";
import { GET as analyticsGet } from "../src/app/api/finance/analytics/route";
import {
  buildTimeSeries,
  computeAdvancedAnalytics,
  computeFilteredRegisterItems,
  DEFAULT_TRANSACTION_FILTERS,
} from "../src/lib/finance/analytics-engine";
import {
  analyzeCsvRowsForImport,
  buildOfflineFinancialAnswer,
  isConversationalFinanceQuestion,
  parseFinancialCommandLocally,
  sanitizeAiActionProposal,
  type AiContextSummary,
} from "../src/lib/ai/finance-assistant";
import { BACKUP_FORMAT_VERSION, buildFullBackupPayload, validateBackupPayload } from "../src/lib/finance/backup";
import {
  formatCompactAxis,
  formatCompactCurrency,
  formatCompactNumber,
  formatExactCurrency,
} from "../src/lib/finance/formatters";
import {
  buildDefaultCategoriesForProfile,
  DEFAULT_CATEGORY_TAXONOMY,
  safeDeleteCategoryFromState,
} from "../src/lib/finance/default-categories";
import {
  computeBankAccountInterestProjection,
  computeFixedDepositSummary,
} from "../src/lib/finance/interest-engine";
import {
  ALL_DASHBOARD_CARDS,
  applyDashboardPreset,
  DASHBOARD_LAYOUT_PRESETS,
  mergeDashboardWidgets,
} from "../src/lib/finance/dashboard-widgets";
import {
  CHART_COLORS,
  getCategoryVisualTone,
  KPI_CARD_TONE_MAP,
  NAV_TONE_MAP,
} from "../src/lib/finance/theme";
import { computeConsolidatedSummary } from "../src/lib/finance/ledger";
import {
  applyRuleMatchesToTransactions,
  evaluateAmountExpression,
  previewAutomaticRules,
} from "../src/lib/finance/rules-engine";
import type {
  Account,
  AccountInterestRateChange,
  AutomaticRule,
  FinanceProfile,
  FixedDeposit,
  FixedDepositContribution,
  FixedDepositRateChange,
  Transaction,
} from "../src/lib/finance/types";

test("13-group category taxonomy builds hierarchical nodes, 3rd-level subcategories, and custom icon fields", () => {
  assert.equal(DEFAULT_CATEGORY_TAXONOMY.length, 13);
  const cats = buildDefaultCategoriesForProfile("prof-personal");
  const topLevel = cats.filter((c) => !c.parentId);
  assert.equal(topLevel.length, 13);

  const salary = cats.find((c) => c.name === "Salary")!;
  const tuition = cats.find((c) => c.name === "Tuition")!;
  const investments = cats.find((c) => c.name === "Investments")!;
  assert.equal(salary.icon, "banknote");
  assert.equal(tuition.icon, "notebook-pen");
  assert.equal(investments.icon, "chart-no-axes-combined");
  assert.equal(salary.iconBg, "#DCF5E8");
  assert.equal(salary.iconFg, "#13845B");
  assert.equal(tuition.iconBg, "#EDE7FE");
  assert.equal(investments.iconBg, "#E0EEFF");
  assert.equal(salary.iconSize, 16);

  // Verify 3-level nested subcategory chain exists
  const laptops = cats.find((c) => c.name === "Computers & Laptops")!;
  const electronics = cats.find((c) => c.id === laptops.parentId)!;
  const shopping = cats.find((c) => c.id === electronics.parentId)!;
  assert.ok(laptops && electronics && shopping);
  assert.equal(shopping.parentId, null);

  const groceries = cats.find((c) => c.name === "Groceries")!;
  const otherSub = cats.find((c) => c.kind === "expense" && c.id !== groceries.id && c.parentId !== null)!;
  const foodParent = cats.find((c) => c.id === groceries.parentId)!;

  const txs: Transaction[] = [
    {
      id: "tx-1",
      profileId: "prof-personal",
      accountId: "acc-1",
      categoryId: groceries.id,
      kind: "expense",
      amount: 3200,
      currency: "LKR",
      category: groceries.name,
      description: "Weekly market",
      payee: "Fresh Market",
      occurredAt: "2026-12-01T10:00:00.000Z",
    },
  ];

  assert.throws(() => safeDeleteCategoryFromState(foodParent.id, cats, txs), /active subcategories/);
  assert.throws(() => safeDeleteCategoryFromState(groceries.id, cats, txs), /Select a replacement/);

  const res = safeDeleteCategoryFromState(groceries.id, cats, txs, otherSub.id);
  assert.equal(res.categories.some((c) => c.id === groceries.id), false);
  assert.equal(res.transactions[0].categoryId, otherSub.id);
  assert.equal(res.transactions[0].category, otherSub.name);
});

test("Arithmetic transaction calculator evaluates expressions safely without eval", () => {
  assert.equal(evaluateAmountExpression("1250 + 400"), 1650);
  assert.equal(evaluateAmountExpression("(1500 * 2) - 350.5"), 2649.5);
  assert.equal(evaluateAmountExpression("1000 / 3"), 333.33);
  assert.equal(evaluateAmountExpression("10 / 0"), null);
  assert.equal(evaluateAmountExpression("process.exit(1)"), null);
});

test("Deterministic automatic rules preview and apply only targeted updates", () => {
  const rules: AutomaticRule[] = [
    {
      id: "rule-1",
      profileId: "prof-personal",
      name: "PickMe -> Taxi & Ride Hailing",
      matchPayee: "PickMe",
      assignCategoryName: "Taxi & Ride Hailing",
      assignLabel: "commute",
      isActive: true,
    },
  ];
  const txs: Transaction[] = [
    {
      id: "t1",
      profileId: "prof-personal",
      accountId: "a1",
      kind: "expense",
      amount: 950,
      currency: "LKR",
      category: "Uncategorised",
      description: "Ride home",
      payee: "PickMe Sri Lanka",
      occurredAt: "2026-12-01T10:00:00.000Z",
    },
    {
      id: "t2",
      profileId: "prof-personal",
      accountId: "a1",
      kind: "expense",
      amount: 4200,
      currency: "LKR",
      category: "Groceries",
      description: "Milk and fruit",
      payee: "Cargills",
      occurredAt: "2026-12-01T12:00:00.000Z",
    },
  ];

  const preview = previewAutomaticRules(rules, txs);
  assert.equal(preview.length, 1);
  assert.equal(preview[0].nextCategory, "Taxi & Ride Hailing");

  const updated = applyRuleMatchesToTransactions(preview, txs);
  assert.equal(updated[0].category, "Taxi & Ride Hailing");
  assert.deepEqual(updated[0].tags, ["commute"]);
  assert.equal(updated[1].category, "Groceries");
});

test("Fixed deposits & recurring deposits preserve historical rates across effectiveDate rate changes", () => {
  const fd: FixedDeposit = {
    id: "fd-1",
    profileId: "prof-personal",
    bankName: "Commercial Bank",
    depositName: "12M Fixed Deposit",
    principalAmount: 100000,
    currency: "LKR",
    annualInterestRate: 12,
    startDate: "2026-01-01",
    maturityDate: "2027-01-01",
    tenureMonths: 12,
    calculationMethod: "simple",
    compoundingFrequency: "monthly",
    interestPaymentFrequency: "monthly",
    isRecurring: false,
    status: "active",
  };

  // Bank changed rate from 10% -> 12% on 2026-07-01 (181 days at 10%, then days at 12%)
  const rateHistory: FixedDepositRateChange[] = [
    {
      id: "rh-1",
      fixedDepositId: "fd-1",
      previousRate: 10,
      newRate: 12,
      effectiveDate: "2026-07-01",
      notes: "Mid-year step-up",
    },
  ];

  const summaryAtYearEnd = computeFixedDepositSummary(fd, rateHistory, [], "2026-12-31");
  assert.equal(summaryAtYearEnd.segments.length, 2);
  assert.equal(summaryAtYearEnd.segments[0].annualRatePct, 10); // Historical rate strictly preserved!
  assert.equal(summaryAtYearEnd.segments[1].annualRatePct, 12);
  assert.equal(summaryAtYearEnd.currentApplicableRate, 12);
  assert.ok(summaryAtYearEnd.interestEarnedToDate > 10000 && summaryAtYearEnd.interestEarnedToDate < 12000);

  // Adding a future rate change effective 2027-02-01 must NOT change interest as of 2026-12-31
  const withFutureChange: FixedDepositRateChange[] = [
    ...rateHistory,
    { id: "rh-2", fixedDepositId: "fd-1", previousRate: 12, newRate: 15, effectiveDate: "2027-02-01" },
  ];
  const unchangedSummary = computeFixedDepositSummary(fd, withFutureChange, [], "2026-12-31");
  assert.equal(unchangedSummary.interestEarnedToDate, summaryAtYearEnd.interestEarnedToDate);

  // Recurring deposit sums initial principal + logged monthly contributions
  const rd: FixedDeposit = { ...fd, id: "fd-2", isRecurring: true, principalAmount: 25000, monthlyContribution: 25000 };
  const contribs: FixedDepositContribution[] = [
    { id: "c1", fixedDepositId: "fd-2", amount: 25000, contributionDate: "2026-02-01" },
    { id: "c2", fixedDepositId: "fd-2", amount: 25000, contributionDate: "2026-03-01" },
  ];
  const rdSummary = computeFixedDepositSummary(rd, [], contribs, "2026-04-01");
  assert.equal(rdSummary.totalPrincipalContributed, 75000);
});

test("Optional bank account interest calculates projections without mutating balance & honors min balance", () => {
  const sav: Account = {
    id: "acc-sav",
    profileId: "p1",
    name: "Savings",
    type: "savings",
    currency: "LKR",
    openingBalance: 100000,
    balance: 100000,
    interestEnabled: true,
    annualInterestRate: 6,
    interestCalcMethod: "simple",
    minimumBalance: 50000,
    icon: "piggy-bank",
    color: "#13845B",
  };
  const history: AccountInterestRateChange[] = [
    { id: "ah1", accountId: "acc-sav", previousRate: 6, newRate: 12, effectiveDate: "2026-10-01" },
  ];

  const proj = computeBankAccountInterestProjection(sav, history, "2026-12-01");
  assert.equal(proj.interestEnabled, true);
  assert.equal(proj.effectiveAnnualRate, 12);
  assert.equal(proj.estimatedMonthlyInterest, 1000);
  assert.equal(proj.estimatedYearlyInterest, 12000);
  assert.equal(proj.meetsMinimumBalance, true);
  assert.equal(sav.balance, 100000); // Estimated interest never mutates real balance!

  const belowMin = computeBankAccountInterestProjection({ ...sav, balance: 20000 }, history, "2026-12-01");
  assert.equal(belowMin.meetsMinimumBalance, false);
  assert.equal(belowMin.estimatedMonthlyInterest, 0);
});

test("Net Worth respects includeInNetWorth, excludeFromAnalytics & scales cleanly to 20,000 transactions", () => {
  const profiles: FinanceProfile[] = [
    { id: "p1", name: "Personal", type: "personal", baseCurrency: "LKR", color: "#13845B" },
  ];
  const accounts: Account[] = [
    { id: "a1", profileId: "p1", name: "Bank", type: "bank", currency: "LKR", openingBalance: 100000, balance: 100000, icon: "bank", color: "#13845B" },
    { id: "a2", profileId: "p1", name: "Escrow", type: "savings", currency: "LKR", openingBalance: 50000, balance: 50000, includeInNetWorth: false, excludeFromAnalytics: true, icon: "savings", color: "#13845B" },
  ];

  const largeTx: Transaction[] = Array.from({ length: 20_000 }, (_, i) => ({
    id: `tx-${i}`,
    profileId: "p1",
    accountId: "a1",
    kind: i % 5 === 0 ? "income" : "expense",
    amount: 100,
    currency: "LKR",
    category: "Groceries",
    description: `Item ${i}`,
    payee: "Store",
    occurredAt: "2026-12-01T10:00:00.000Z",
  }));

  const t0 = performance.now();
  const sum = computeConsolidatedSummary({
    profiles,
    accounts,
    transactions: largeTx,
    refunds: [],
    transfers: [],
    selectedProfileId: "all",
    reportingCurrency: "LKR",
  });
  const elapsedMs = performance.now() - t0;

  assert.equal(sum.income, 400_000);
  assert.equal(sum.grossExpenses, 1_600_000);
  assert.ok(elapsedMs < 500, `Expected 20k transaction summary under 500ms, got ${elapsedMs.toFixed(1)}ms`);
});

test("Backup 3.0-single-owner preserves fixed deposits, rate histories, transfer preferences, and investments", () => {
  const payload = buildFullBackupPayload({
    ownerSettings: {
      defaultCurrency: "LKR",
      locale: "en-LK",
      timezone: "Asia/Colombo",
      dateFormat: "MMM dd, yyyy",
      privacyHideAmounts: false,
      autoBackupReminders: true,
      transferSettings: {
        defaultFromAccountId: "a1",
        defaultToAccountId: "a2",
        defaultCurrency: "LKR",
        requireConfirmation: true,
        defaultFee: 50,
        showTransfersInMainFeed: true,
      },
    },
    profiles: [{ id: "p1", name: "Personal", description: "Main", type: "personal", baseCurrency: "LKR", icon: "user-round", iconBg: "#EAF4F0", color: "#13845B" }],
    accounts: [{ id: "a1", profileId: "p1", name: "Cash", type: "cash", currency: "LKR", openingBalance: 5000, balance: 5000, icon: "wallet", color: "#13845B" }],
    categories: buildDefaultCategoriesForProfile("p1"),
    transactions: [],
    transfers: [],
    investments: [{ id: "inv-1", profileId: "p1", symbol: "MF1", name: "Growth Fund", assetType: "mutual_fund", quantity: 10, averageCost: 100, currentPrice: 120, currency: "LKR" }],
    fixedDeposits: [{ id: "fd1", profileId: "p1", bankName: "ComBank", depositName: "FD", principalAmount: 100000, currency: "LKR", annualInterestRate: 11, startDate: "2026-01-01", maturityDate: "2027-01-01", tenureMonths: 12, calculationMethod: "compound_monthly", compoundingFrequency: "monthly", interestPaymentFrequency: "monthly", isRecurring: false, status: "active" }],
    fixedDepositRateHistory: [{ id: "rh1", fixedDepositId: "fd1", previousRate: 10, newRate: 11, effectiveDate: "2026-06-01" }],
  });

  assert.equal(payload.version, BACKUP_FORMAT_VERSION);
  const validated = validateBackupPayload(JSON.parse(JSON.stringify(payload)));
  assert.equal(validated.investments[0].assetType, "mutual_fund");
  assert.equal(validated.fixedDeposits.length, 1);
  assert.equal(validated.fixedDepositRateHistory[0].newRate, 11);
  assert.equal(validated.ownerSettings?.transferSettings?.defaultFee, 50);
});

test("Signed attachment presign rejects oversized/unsafe files and returns direct upload key", async () => {
  const badReq = new NextRequest("http://localhost:3000/api/attachments/presign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      profileId: "p1",
      fileName: "malware.exe",
      mimeType: "application/x-msdownload",
      sizeBytes: 1024,
    }),
  });
  const badRes = await presignPost(badReq);
  assert.equal(badRes.status, 400);

  const okReq = new NextRequest("http://localhost:3000/api/attachments/presign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      profileId: "p1",
      fileName: "receipt-grocery.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 245_000,
    }),
  });
  const okRes = await presignPost(okReq);
  assert.equal(okRes.status, 200);
  const json = await okRes.json();
  assert.ok(String(json.storageKey).includes("receipt-grocery.jpg"));
  assert.ok(String(json.uploadUrl).includes("/api/attachments/presign?key="));
});

test("Compact K/M/B financial formatters scale KPI values while preserving exact precision for ledger views", () => {
  assert.equal(formatCompactNumber(0), "0");
  assert.equal(formatCompactNumber(850), "850");
  assert.equal(formatCompactNumber(1250), "1.25K");
  assert.equal(formatCompactNumber(12500), "12.5K");
  assert.equal(formatCompactNumber(130000), "130K");
  assert.equal(formatCompactNumber(1185190), "1.19M");
  assert.equal(formatCompactNumber(25000000), "25M");
  assert.equal(formatCompactNumber(1500000000), "1.5B");
  assert.equal(formatCompactNumber(-12500), "-12.5K");
  assert.equal(formatCompactNumber(Number.NaN), "0");

  assert.equal(formatCompactCurrency(1185190, "LKR"), "LKR 1.19M");
  assert.equal(formatCompactCurrency(-12500, "USD"), "-USD 12.5K");
  assert.equal(formatCompactCurrency(12500, "LKR", "en-US", true), "LKR ••••••");
  assert.equal(formatCompactAxis(250000), "250K");
  assert.equal(formatExactCurrency(1185190, "LKR"), "LKR 1,185,190");
});

test("AI Finance Assistant parses natural commands deterministically without API keys and asks clarification when ambiguous", async () => {
  const ctx: AiContextSummary = {
    activeProfileId: "prof-personal",
    profiles: [
      { id: "prof-personal", name: "Personal", type: "personal", baseCurrency: "LKR" },
      { id: "prof-biza", name: "Business A", type: "business", baseCurrency: "LKR" },
    ],
    accounts: [
      { id: "acc-cash", profileId: "prof-personal", name: "Cash Wallet", type: "cash", currency: "LKR" },
      { id: "acc-combank", profileId: "prof-personal", name: "Commercial Bank", type: "bank", currency: "LKR" },
      { id: "acc-hnb", profileId: "prof-personal", name: "HNB Bank", type: "bank", currency: "LKR" },
      { id: "acc-sav", profileId: "prof-personal", name: "Savings Reserve", type: "savings", currency: "LKR" },
      { id: "acc-biza", profileId: "prof-biza", name: "Business A Operating", type: "business_account", currency: "LKR" },
    ],
    categories: buildDefaultCategoriesForProfile("prof-personal").map((c) => ({
      id: c.id,
      profileId: c.profileId,
      name: c.name,
      kind: c.kind,
      parentId: c.parentId ?? null,
    })),
    people: [{ id: "per-john", name: "John Silva", relationship: "friend" }],
  };

  const groceries = parseFinancialCommandLocally("Add 2500 LKR for groceries today from my cash account", ctx);
  assert.equal(groceries.destination, "transaction_expense");
  assert.equal(groceries.fields.amount, 2500);
  assert.equal(groceries.fields.accountId, "acc-cash");
  assert.equal(groceries.fields.categoryName, "Groceries");

  const salary = parseFinancialCommandLocally("Record 45000 LKR salary as income in Personal", ctx);
  assert.equal(salary.destination, "transaction_income");
  assert.equal(salary.fields.amount, 45000);
  assert.equal(salary.fields.profileId, "prof-personal");
  assert.equal(salary.fields.categoryName, "Salary");

  const bizInternet = parseFinancialCommandLocally("Business A paid 12000 LKR for internet", ctx);
  assert.equal(bizInternet.destination, "transaction_expense");
  assert.equal(bizInternet.fields.profileId, "prof-biza");
  assert.equal(bizInternet.fields.amount, 12000);

  const transfer = parseFinancialCommandLocally("Transfer 20000 from Commercial Bank to my savings account", ctx);
  assert.equal(transfer.destination, "transfer");
  assert.equal(transfer.fields.amount, 20000);
  assert.equal(transfer.fields.accountId, "acc-combank");
  assert.equal(transfer.fields.destinationAccountId, "acc-sav");

  const lent = parseFinancialCommandLocally("I lent 15000 LKR to John today", ctx);
  assert.equal(lent.destination, "debt_loan_create");
  assert.equal(lent.fields.loanOrDebtDirection, "lent");
  assert.equal(lent.fields.amount, 15000);

  const repaid = parseFinancialCommandLocally("John returned 5000 LKR today", ctx);
  assert.equal(repaid.destination, "debt_loan_payment");
  assert.equal(repaid.fields.amount, 5000);

  const fd = parseFinancialCommandLocally("Create a fixed deposit of 500000 LKR at 8% annual interest for 12 months", ctx);
  assert.equal(fd.destination, "fixed_deposit_create");
  assert.equal(fd.fields.amount, 500000);
  assert.equal(fd.fields.annualInterestRate, 8);
  assert.equal(fd.fields.tenureMonths, 12);

  const newAcc = parseFinancialCommandLocally("Add a new business account named Business B Cash", ctx);
  assert.equal(newAcc.destination, "account_create");
  assert.equal(newAcc.fields.accountNameNew, "Business B Cash");
  assert.equal(newAcc.fields.accountTypeNew, "business_account");

  // Ambiguous generic "bank" reference asks clarification instead of guessing blindly
  const ambiguous = parseFinancialCommandLocally("Spent 3000 for groceries from my bank account", ctx);
  assert.equal(ambiguous.needsClarification, true);
  assert.ok((ambiguous.clarificationOptions?.length ?? 0) >= 2);

  // Server route falls back cleanly to local-parser when no external AI key exists
  const apiRes = await aiCommandPost(
    new NextRequest("http://localhost:3000/api/ai/command", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        instruction: "Add 2500 LKR for groceries today from my cash account",
        context: ctx,
      }),
    }),
  );
  assert.equal(apiRes.status, 200);
  const apiJson = await apiRes.json();
  assert.equal(apiJson.proposal.destination, "transaction_expense");
  assert.equal(apiJson.proposal.fields.amount, 2500);
});

test("AI CSV Import Assistant categorizes rows, detects duplicates and transfers, and enforces consent", async () => {
  const ctx: AiContextSummary = {
    activeProfileId: "prof-personal",
    profiles: [{ id: "prof-personal", name: "Personal", type: "personal", baseCurrency: "LKR" }],
    accounts: [{ id: "acc-cash", profileId: "prof-personal", name: "Cash Wallet", type: "cash", currency: "LKR" }],
    categories: buildDefaultCategoriesForProfile("prof-personal").map((c) => ({
      id: c.id,
      profileId: c.profileId,
      name: c.name,
      kind: c.kind,
      parentId: c.parentId ?? null,
    })),
    people: [],
  };

  const sampleCsv = [
    "date,description,amount,currency,account,type",
    "2026-12-01,Amazon Online Order,-4500,LKR,Cash Wallet,expense",
    "2026-12-01,Amazon Online Order,-4500,LKR,Cash Wallet,expense",
    "2026-12-02,Dialog Mobile Bill,-1800,LKR,Cash Wallet,expense",
    "2026-12-03,Monthly Salary Deposit,185000,LKR,Cash Wallet,income",
    "2026-12-04,Own Transfer to Savings,-20000,LKR,Cash Wallet,transfer",
    "2026-12-04,University Book Store,-3200,LKR,Cash Wallet,expense",
  ].join("\n");

  const analysis = analyzeCsvRowsForImport(sampleCsv, "december.csv", ctx);
  assert.equal(analysis.totalRows, 6);
  assert.equal(analysis.rows[0].suggestedCategory, "Online Shopping");
  assert.equal(analysis.rows[1].isDuplicate, true);
  assert.equal(analysis.rows[1].selected, false);
  assert.equal(analysis.rows[2].suggestedCategory, "Mobile Bills");
  assert.equal(analysis.rows[3].suggestedType, "income");
  assert.equal(analysis.rows[3].suggestedCategory, "Salary");
  assert.equal(analysis.rows[4].isTransferCandidate, true);
  assert.equal(analysis.rows[5].suggestedCategory, "Books");
  assert.equal(analysis.summary.duplicateCount, 1);

  const noConsentRes = await aiImportAnalyzePost(
    new NextRequest("http://localhost:3000/api/ai/import-analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        consentAccepted: false,
        fileName: "december.csv",
        rawText: sampleCsv,
        context: ctx,
      }),
    }),
  );
  assert.equal(noConsentRes.status, 400);

  const okConsentRes = await aiImportAnalyzePost(
    new NextRequest("http://localhost:3000/api/ai/import-analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        consentAccepted: true,
        fileName: "december.csv",
        rawText: sampleCsv,
        context: ctx,
      }),
    }),
  );
  assert.equal(okConsentRes.status, 200);
  const okJson = await okConsentRes.json();
  assert.equal(okJson.analysis.totalRows, 6);
});

test("AI Command Assistant routes conversational Q&A, invokes Gemini Flash with X-goog-api-key, and guards hallucinated IDs", async () => {
  const ctx: AiContextSummary = {
    activeProfileId: "prof-personal",
    profiles: [{ id: "prof-personal", name: "Personal", type: "personal", baseCurrency: "LKR" }],
    accounts: [{ id: "acc-cash", profileId: "prof-personal", name: "Cash Wallet", type: "cash", currency: "LKR" }],
    categories: [{ id: "cat-1", profileId: "prof-personal", name: "Groceries", kind: "expense", parentId: null }],
    people: [],
    financialSummary: {
      currency: "LKR",
      netWorth: 950000,
      income: 220000,
      expenses: 85000,
      cashFlow: 135000,
      accountCount: 1,
      openDebtsTotal: 0,
      openLoansTotal: 25000,
      topCategories: [{ name: "Groceries", amount: 34000 }],
    },
  };

  assert.equal(isConversationalFinanceQuestion("Summarize my finances?"), true);
  assert.equal(isConversationalFinanceQuestion("Add 2500 LKR groceries from cash"), false);
  const offlineSummary = buildOfflineFinancialAnswer("Summarize my net worth", ctx);
  assert.ok(offlineSummary.includes("950,000"));

  // Anti-hallucination guard rejects non-existent accountId returned by any model
  const baseline = parseFinancialCommandLocally("Add 2500 LKR for groceries from my cash account", ctx);
  const sanitized = sanitizeAiActionProposal(
    { fields: { accountId: "acc-fake-invented", amount: 2500 } },
    baseline,
    ctx,
  );
  assert.ok(sanitized);
  assert.equal(sanitized!.fields.accountId, "acc-cash");

  const origKey = process.env.GEMINI_API_KEY;
  const origModel = process.env.GEMINI_MODEL;
  const origFetch = globalThis.fetch;
  const calls: Array<{ url: string; apiKey: string | null }> = [];

  try {
    process.env.GEMINI_API_KEY = "test-gemini-placeholder-key";
    process.env.GEMINI_MODEL = "gemini-flash-latest";
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const hdrs = new Headers(init?.headers);
      calls.push({ url, apiKey: hdrs.get("X-goog-api-key") });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "Net Worth is LKR 950,000 with positive monthly cash flow of LKR 135,000." }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const qRes = await aiCommandPost(
      new NextRequest("http://localhost:3000/api/ai/command", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          instruction: "Summarize my finances",
          consentAccepted: true,
          context: ctx,
        }),
      }),
    );
    assert.equal(qRes.status, 200);
    const qJson = await qRes.json();
    assert.equal(qJson.provider, "gemini");
    assert.equal(qJson.kind, "answer");
    assert.ok(qJson.answer.includes("950,000"));
    assert.equal(calls.length, 1);
    assert.equal(
      calls[0].url,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent",
    );
    assert.equal(calls[0].apiKey, "test-gemini-placeholder-key");
  } finally {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origKey;
    if (origModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = origModel;
  }
});

test("Transactions multi-filter combination, category drill-down analytics, period comparisons, and clean UI rules", async () => {
  const profiles: FinanceProfile[] = [
    { id: "p-per", name: "Personal", type: "personal", baseCurrency: "LKR", icon: "wallet", iconBg: "#E7F3ED", color: "#13845B" },
    { id: "p-biza", name: "Business A", type: "business", baseCurrency: "LKR", icon: "briefcase", iconBg: "#E7F3ED", color: "#13845B" },
  ];
  const accounts: Account[] = [
    { id: "a-per", profileId: "p-per", name: "ComBank Personal", type: "bank", currency: "LKR", openingBalance: 100000, balance: 100000, icon: "bank", color: "#13845B" },
    { id: "a-biza", profileId: "p-biza", name: "Business A Bank", type: "business_account", currency: "LKR", openingBalance: 250000, balance: 250000, icon: "bank", color: "#13845B" },
  ];
  const catsPer = buildDefaultCategoriesForProfile("p-per");
  const catsBiz = buildDefaultCategoriesForProfile("p-biza");
  const allCats = [...catsPer, ...catsBiz];

  const bizShopping = catsBiz.find((c) => c.name === "Shopping" && !c.parentId)!;
  const bizElectronics = catsBiz.find((c) => c.name === "Electronics & Tech" && c.parentId === bizShopping.id)!;
  const bizClothing = catsBiz.find((c) => c.name === "Clothing" && c.parentId === bizShopping.id)!;
  const perSalary = catsPer.find((c) => c.name === "Salary")!;

  const txs: Transaction[] = [
    {
      id: "tx-dec-elec",
      profileId: "p-biza",
      accountId: "a-biza",
      categoryId: bizElectronics.id,
      kind: "expense",
      amount: 25000,
      currency: "LKR",
      category: "Electronics & Tech",
      subcategory: "Electronics & Tech",
      description: "Office monitor",
      payee: "Barclays",
      paymentMethod: "card",
      tags: ["equipment"],
      occurredAt: "2026-12-03T10:00:00.000Z",
    },
    {
      id: "tx-dec-cloth",
      profileId: "p-biza",
      accountId: "a-biza",
      categoryId: bizClothing.id,
      kind: "expense",
      amount: 12000,
      currency: "LKR",
      category: "Clothing",
      subcategory: "Clothing",
      description: "Team polos",
      payee: "Odel",
      paymentMethod: "cash",
      occurredAt: "2026-12-04T10:00:00.000Z",
    },
    {
      id: "tx-nov-elec",
      profileId: "p-biza",
      accountId: "a-biza",
      categoryId: bizElectronics.id,
      kind: "expense",
      amount: 10000,
      currency: "LKR",
      category: "Electronics & Tech",
      subcategory: "Electronics & Tech",
      description: "USB dock",
      payee: "Barclays",
      paymentMethod: "card",
      occurredAt: "2026-11-15T10:00:00.000Z",
    },
    {
      id: "tx-dec-sal",
      profileId: "p-per",
      accountId: "a-per",
      categoryId: perSalary.id,
      kind: "income",
      amount: 150000,
      currency: "LKR",
      category: "Salary",
      description: "Dec salary",
      payee: "Employer",
      paymentMethod: "bank_transfer",
      occurredAt: "2026-12-01T10:00:00.000Z",
    },
  ];
  const transfers = [
    {
      id: "tr-1",
      sourceProfileId: "p-per",
      destinationProfileId: "p-biza",
      sourceAccountId: "a-per",
      destinationAccountId: "a-biza",
      sourceAmount: 50000,
      destinationAmount: 50000,
      sourceCurrency: "LKR",
      destinationCurrency: "LKR",
      exchangeRate: 1,
      fee: 0,
      note: "Owner funding",
      occurredAt: "2026-12-02T10:00:00.000Z",
    },
  ];

  // Multi-filter test: Expenses + Shopping + Electronics + Business A + Dec 2026
  const refNow = new Date("2026-12-05T12:00:00.000Z");
  const filtered = computeFilteredRegisterItems({
    profiles,
    accounts,
    categories: allCats,
    transactions: txs,
    refunds: [],
    transfers,
    filters: {
      ...DEFAULT_TRANSACTION_FILTERS,
      kind: "expense",
      category: "Shopping",
      subcategory: "Electronics & Tech",
      profileId: "p-biza",
      range: "custom",
      customStart: "2026-12-01",
      customEnd: "2026-12-31",
    },
    query: "",
    visibleProfileIds: ["p-per", "p-biza"],
    now: refNow,
  });
  assert.equal(filtered.totalCount, 1);
  assert.equal(filtered.items[0].id, "tx-dec-elec");
  assert.equal(filtered.summary.expenses, 25000);

  // Transfer-only filter + verifies transfers don't distort income/expenses
  const trFiltered = computeFilteredRegisterItems({
    profiles,
    accounts,
    categories: allCats,
    transactions: txs,
    refunds: [],
    transfers,
    filters: { ...DEFAULT_TRANSACTION_FILTERS, kind: "transfer" },
    query: "",
    visibleProfileIds: ["p-per", "p-biza"],
    now: refNow,
  });
  assert.equal(trFiltered.totalCount, 1);
  assert.equal(trFiltered.summary.income, 0);
  assert.equal(trFiltered.summary.expenses, 0);
  assert.equal(trFiltered.summary.transfersVolume, 50000);

  // Category & Subcategory Drill-down + Period-over-Period Comparison (Dec 2026 vs Nov 2026)
  const analytics = computeAdvancedAnalytics({
    profiles,
    accounts,
    categories: allCats,
    transactions: txs,
    refunds: [],
    transfers,
    selectedProfileId: "all",
    reportingCurrency: "LKR",
    range: "month",
    now: refNow,
  });

  assert.equal(analytics.overview.totalIncome, 150000); // transfer 50k excluded!
  assert.equal(analytics.overview.totalExpenses, 37000); // 25k + 12k
  assert.equal(analytics.overview.netCashFlow, 113000);
  assert.equal(analytics.comparison.prevExpenses, 10000); // Nov 15
  assert.equal(analytics.comparison.expenseDelta, 27000);
  assert.equal(analytics.expenseCategories[0].name, "Shopping");
  assert.equal(analytics.expenseCategories[0].total, 37000);
  assert.equal(analytics.expenseCategories[0].subcategories[0].name, "Electronics & Tech");
  assert.equal(analytics.expenseCategories[0].subcategories[0].total, 25000);
  assert.equal(analytics.personalVsBusiness.find((x) => x.group === "Personal")?.income, 150000);
  assert.equal(analytics.personalVsBusiness.find((x) => x.group === "Business")?.expenses, 37000);

  const dailySeries = buildTimeSeries({
    accounts,
    transactions: txs,
    refunds: [],
    transfers,
    visibleProfileIds: ["p-per", "p-biza"],
    accountId: "all",
    reportingCurrency: "LKR",
    granularity: "daily",
    now: refNow,
  });
  assert.equal(dailySeries.length, 14);

  // Fail closed SQL analytics endpoint without DB/auth
  const sqlRes = await analyticsGet(new NextRequest("http://localhost:3000/api/finance/analytics"));
  assert.ok([401, 503].includes(sqlRes.status));

  // Verify zero Sparkles/Ask AI chrome remains in primary UI files & zero select next to Transactions nav item
  const uiFiles = [
    "src/components/finance-app.tsx",
    "src/components/views/overview-view.tsx",
    "src/components/ui/unified-transaction-modal.tsx",
    "src/components/views/import-export-backups-view.tsx",
    "src/components/ui/ai-command-bar.tsx",
  ];
  for (const rel of uiFiles) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.equal(/\bSparkles\b/.test(src), false, `Sparkles icon must be removed from ${rel}`);
    assert.equal(src.includes("Ask AI"), false, `"Ask AI" button must be removed from ${rel}`);
  }
});

test("Centralized Settings, 3-Mode Sidebar, 22-Card Dashboard Customization, Safe CRUD & Data Recovery", () => {
  // 1. Sidebar centralization check: Accounts, Profiles, Categories, Budgets, Import/Export, Warranties & Backup removed from sidebar
  const shellSrc = fs.readFileSync(path.join(process.cwd(), "src/components/finance-app.tsx"), "utf8");
  const mainNavMatch = shellSrc.match(/export const MAIN_NAV_ITEMS[\s\S]*?\];/);
  const bottomNavMatch = shellSrc.match(/export const BOTTOM_NAV_ITEMS[\s\S]*?\];/);
  assert.ok(mainNavMatch && bottomNavMatch, "MAIN_NAV_ITEMS and BOTTOM_NAV_ITEMS must exist");
  const combinedSidebarBlock = `${mainNavMatch[0]}\n${bottomNavMatch[0]}`;
  for (const centralizedKey of ["accounts", "profiles", "categories", "budgets", "import_export", "warranties", "backup"]) {
    assert.equal(
      combinedSidebarBlock.includes(`key: "${centralizedKey}"`),
      false,
      `"${centralizedKey}" must not appear as a separate main sidebar item`,
    );
  }
  assert.ok(combinedSidebarBlock.includes('key: "settings"'), "Settings must remain in bottom sidebar utility rail");

  // 2. 6 Settings groups verified in settings-view.tsx
  const settingsSrc = fs.readFileSync(path.join(process.cwd(), "src/components/views/settings-view.tsx"), "utf8");
  for (const groupLabel of [
    "General",
    "Financial Management",
    "Records & Organization",
    "Data Management",
    "Privacy & Security",
    "Notifications",
  ]) {
    assert.ok(settingsSrc.includes(`"${groupLabel}"`), `Settings must expose group "${groupLabel}"`);
  }

  // 3. 3-mode sidebar visibility + shortcut + desktop show-sidebar trigger
  for (const modeToken of ['"expanded"', '"collapsed"', '"hidden"', "ea_sidebar_mode", 'aria-label="Show sidebar"']) {
    assert.ok(shellSrc.includes(modeToken), `Sidebar 3-mode support missing token: ${modeToken}`);
  }

  // 4. Complete 22-card catalog, 4 layout presets, merge & non-destructive card visibility
  assert.equal(ALL_DASHBOARD_CARDS.length, 22);
  assert.equal(DASHBOARD_LAYOUT_PRESETS.length, 4);
  const minimalPreset = applyDashboardPreset("minimalist");
  assert.equal(minimalPreset.length, 22);
  assert.equal(minimalPreset.filter((w) => w.visible).length, 5);

  const customMerged = mergeDashboardWidgets([
    {
      id: "monthly_trends",
      label: "Business Cashflow",
      visible: true,
      enabled: true,
      order: 0,
      size: "full",
      layout: "chart",
      range: "quarter",
      profileId: "prof-biza",
    },
    { id: "total_assets", label: "Total Assets", visible: false, enabled: false, order: 1, size: "sm", layout: "compact" },
  ]);
  assert.equal(customMerged.length, 22);
  assert.equal(customMerged[0].id, "monthly_trends");
  assert.equal(customMerged[0].profileId, "prof-biza");
  assert.equal(customMerged[0].range, "quarter");

  // 5. Full backup round-trip for sidebarMode, uiPreferences, notificationPreferences, extended widgets, warranty attachmentKey
  const sampleProfile: FinanceProfile = { id: "p-1", name: "Personal", type: "personal", baseCurrency: "LKR", color: "#13845B" };
  const sampleAccount: Account = { id: "a-1", profileId: "p-1", name: "Bank", type: "bank", currency: "LKR", openingBalance: 10000, balance: 10000, icon: "bank", color: "#13845B" };
  const sampleCats = buildDefaultCategoriesForProfile("p-1");
  const backup = buildFullBackupPayload({
    ownerSettings: {
      defaultCurrency: "LKR",
      locale: "en-LK",
      timezone: "Asia/Colombo",
      dateFormat: "MMM dd, yyyy",
      privacyHideAmounts: false,
      autoBackupReminders: true,
      sidebarMode: "hidden",
      uiPreferences: { compactDensity: true, numberFormat: "compact" },
      notificationPreferences: {
        paymentReminders: true,
        budgetAlerts: true,
        lowBalanceAlerts: true,
        debtReminders: false,
        fdMaturityAlerts: true,
      },
      dashboardWidgets: customMerged,
    },
    profiles: [sampleProfile],
    accounts: [sampleAccount],
    categories: sampleCats,
    transactions: [
      { id: "tx-active", profileId: "p-1", accountId: "a-1", kind: "expense", amount: 500, currency: "LKR", category: "Groceries", description: "Active", payee: "Store", occurredAt: "2026-12-01T10:00:00Z" },
      { id: "tx-bin", profileId: "p-1", accountId: "a-1", kind: "expense", amount: 900, currency: "LKR", category: "Groceries", description: "Soft deleted", payee: "Store", isDeleted: true, deletedAt: "2026-12-02T10:00:00Z", occurredAt: "2026-12-01T12:00:00Z" },
    ],
    transfers: [],
    warranties: [
      {
        id: "war-1",
        profileId: "p-1",
        productName: "MacBook Pro",
        purchaseDate: "2026-01-10",
        purchasePrice: 450000,
        currency: "LKR",
        warrantyMonths: 24,
        expiryDate: "2028-01-10",
        attachmentKey: "warranties/p-1/invoice-mbp.pdf",
        isArchived: false,
      },
    ],
  });

  const roundTripped = validateBackupPayload(JSON.parse(JSON.stringify(backup)));
  assert.equal(roundTripped.ownerSettings?.sidebarMode, "hidden");
  assert.equal(roundTripped.ownerSettings?.uiPreferences?.compactDensity, true);
  assert.equal(roundTripped.ownerSettings?.notificationPreferences?.debtReminders, false);
  assert.equal(roundTripped.ownerSettings?.dashboardWidgets?.[0]?.id, "monthly_trends");
  assert.equal(roundTripped.warranties?.[0]?.attachmentKey, "warranties/p-1/invoice-mbp.pdf");
  assert.equal(roundTripped.transactions.filter((t) => t.isDeleted).length, 1);

  // 6. Safe category deletion reassigns dependent transactions before deleting
  const topExpenseCats = sampleCats.filter((c) => !c.parentId && c.kind === "expense");
  assert.ok(topExpenseCats.length >= 2, "At least two default expense categories must exist");
  const groceriesSub = sampleCats.find((c) => c.parentId === topExpenseCats[0].id) ?? topExpenseCats[0];
  const fallbackCat = topExpenseCats[1];
  assert.ok(groceriesSub && fallbackCat, "Default expense categories must exist");
  const txToReassign: Transaction = {
    id: "tx-re",
    profileId: "p-1",
    accountId: "a-1",
    kind: "expense",
    amount: 1200,
    currency: "LKR",
    categoryId: groceriesSub.id,
    category: groceriesSub.name,
    description: "Weekly produce",
    payee: "Market",
    occurredAt: "2026-12-03T09:00:00Z",
  };
  assert.throws(() => safeDeleteCategoryFromState(groceriesSub.id, sampleCats, [txToReassign]));
  const reassigned = safeDeleteCategoryFromState(groceriesSub.id, sampleCats, [txToReassign], fallbackCat.id);
  assert.equal(reassigned.categories.some((c) => c.id === groceriesSub.id), false);
  assert.equal(reassigned.transactions[0].categoryId, fallbackCat.id);
  assert.equal(reassigned.transactions[0].category, fallbackCat.name);

  // 7. Complete backend CRUD actions present in /api/finance
  const apiSrc = fs.readFileSync(path.join(process.cwd(), "src/app/api/finance/route.ts"), "utf8");
  for (const actionName of [
    "budget.update",
    "budget.delete",
    "warranty.update",
    "warranty.delete",
    "debt.update",
    "debt.delete",
    "loan.update",
    "loan.delete",
    "investment.update",
    "investment.delete",
    "fixedDeposit.update",
    "fixedDeposit.delete",
    "bill.update",
    "bill.delete",
    "subscription.update",
    "subscription.delete",
    "recurring.update",
    "recurring.delete",
    "savingsGoal.update",
    "savingsGoal.delete",
    "label.update",
    "label.delete",
    "rule.update",
    "rule.delete",
    "shoppingList.delete",
    "shoppingItem.delete",
    "attachment.delete",
    "transaction.permanentDelete",
  ]) {
    assert.ok(apiSrc.includes(`"${actionName}"`), `API route must implement "${actionName}"`);
  }
});

test("Purposeful multi-color icon and chart design system maps all modules and categories cleanly", () => {
  // Navigation semantic tones
  assert.equal(NAV_TONE_MAP.overview, "emerald");
  assert.equal(NAV_TONE_MAP.transactions, "blue");
  assert.equal(NAV_TONE_MAP.planned, "orange");
  assert.equal(NAV_TONE_MAP.calendar, "purple");
  assert.equal(NAV_TONE_MAP.loans, "coral");
  assert.equal(NAV_TONE_MAP.savings, "teal");
  assert.equal(NAV_TONE_MAP.reports, "purple");
  assert.equal(NAV_TONE_MAP.settings, "slate");

  // Financial KPI card tones
  assert.equal(KPI_CARD_TONE_MAP.total_assets, "emerald");
  assert.equal(KPI_CARD_TONE_MAP.total_liabilities, "orange");
  assert.equal(KPI_CARD_TONE_MAP.net_worth, "blue");
  assert.equal(KPI_CARD_TONE_MAP.total_income, "mint");
  assert.equal(KPI_CARD_TONE_MAP.total_expenses, "coral");
  assert.equal(KPI_CARD_TONE_MAP.net_cash_flow, "purple");

  // Category icon tones
  assert.equal(getCategoryVisualTone("Groceries", "expense").tone, "mint");
  assert.equal(getCategoryVisualTone("Electronics", "expense").tone, "blue");
  assert.equal(getCategoryVisualTone("Education", "expense").tone, "purple");
  assert.equal(getCategoryVisualTone("Food & Drinks", "expense").tone, "orange");
  assert.equal(getCategoryVisualTone("Transport", "expense").tone, "teal");
  assert.equal(getCategoryVisualTone("Healthcare", "expense").tone, "coral");
  assert.equal(getCategoryVisualTone("Salary", "income").tone, "emerald");
  assert.equal(getCategoryVisualTone("Investments", "income").tone, "blue");

  // Meaningful chart series colors
  assert.notEqual(CHART_COLORS.income, CHART_COLORS.expense);
  assert.notEqual(CHART_COLORS.expense, CHART_COLORS.netWorth);
  assert.notEqual(CHART_COLORS.investment, CHART_COLORS.savings);

  // Starter category seed preserves distinct semantic colors instead of monochrome green only
  const seeded = buildDefaultCategoriesForProfile("prof-theme");
  const distinctBgs = new Set(seeded.map((c) => c.iconBg));
  assert.ok(distinctBgs.size >= 5, "Seeded categories should cover multiple semantic color families");
});
