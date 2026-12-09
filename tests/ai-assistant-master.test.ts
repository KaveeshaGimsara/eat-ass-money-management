import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  analyzeCsvRowsForImport,
  buildAnalyticalResponse,
  parseFinancialCommandLocally,
  suggestQuickTemplatesForInstruction,
  type AiContextSummary,
} from "../src/lib/ai/finance-assistant";
import { POST as aiCommandPost } from "../src/app/api/ai/command/route";

const richCtx: AiContextSummary = {
  activeProfileId: "prof-personal",
  profiles: [
    { id: "prof-personal", name: "Personal", type: "personal", baseCurrency: "LKR" },
    { id: "prof-biza", name: "Business A", type: "business", baseCurrency: "LKR" },
    { id: "prof-bizb", name: "Business B", type: "business", baseCurrency: "LKR" },
  ],
  accounts: [
    { id: "acc-cash", profileId: "prof-personal", name: "Cash Wallet", type: "cash", currency: "LKR" },
    { id: "acc-bank", profileId: "prof-personal", name: "Commercial Bank", type: "bank", currency: "LKR" },
    { id: "acc-sav", profileId: "prof-personal", name: "Personal Savings", type: "savings", currency: "LKR" },
    { id: "acc-biza", profileId: "prof-biza", name: "Business A Operating", type: "business_account", currency: "LKR" },
  ],
  categories: [
    { id: "cat-groc", profileId: "prof-personal", name: "Groceries", kind: "expense" },
    { id: "cat-sal", profileId: "prof-personal", name: "Salary", kind: "income" },
    { id: "cat-elec", profileId: "prof-biza", name: "Electronics & Tech", kind: "expense" },
    { id: "cat-net", profileId: "prof-personal", name: "Internet", kind: "expense" },
  ],
  people: [{ id: "per-john", name: "John", relationship: "friend" }],
  financialSummary: {
    currency: "LKR",
    netWorth: 1200000,
    income: 185000,
    expenses: 62500,
    cashFlow: 122500,
    accountCount: 4,
    openDebtsTotal: 15000,
    openLoansTotal: 25000,
    topCategories: [
      { name: "Groceries", amount: 22000 },
      { name: "Electronics & Tech", amount: 18500 },
    ],
  },
  profileSummaries: [
    { id: "prof-personal", name: "Personal", type: "personal", currency: "LKR", netBalance: 850000, income: 85000, expenses: 32500 },
    { id: "prof-biza", name: "Business A", type: "business", currency: "LKR", netBalance: 350000, income: 100000, expenses: 30000 },
  ],
  upcomingBills: [
    { id: "b1", name: "SLT Fiber Internet", amount: 6800, currency: "LKR", dueDate: "2026-12-10", status: "upcoming" },
  ],
  subscriptions: [
    { id: "s1", name: "Cloud Hosting", amount: 4500, currency: "LKR", billingCycle: "monthly", nextRenewalDate: "2026-12-15", isActive: true },
  ],
  fixedDeposits: [
    { id: "fd1", name: "12M HNB FD", bankName: "HNB", principal: 500000, rate: 8, currency: "LKR", maturityDate: "2027-06-01", estimatedInterest: 40000 },
  ],
  obligations: [
    { personName: "John", direction: "loan", outstanding: 10000, currency: "LKR", status: "active" },
  ],
  recentTransactions: [
    { id: "tx1", date: "2026-12-03", kind: "expense", amount: 12500, currency: "LKR", category: "Electronics & Tech", description: "Computer accessories", profileName: "Business A", accountName: "Business A Operating" },
    { id: "tx2", date: "2026-12-02", kind: "expense", amount: 6800, currency: "LKR", category: "Internet", description: "SLT Fiber internet bill", profileName: "Personal", accountName: "Commercial Bank" },
  ],
};

test("AI Master Routing handles expenses, income, transfers, categories, accounts, people, loans, budgets, FDs, templates & recurring", () => {
  // 1. Expense
  const exp = parseFinancialCommandLocally("Add 2,500 LKR for groceries today from my cash account.", richCtx);
  assert.equal(exp.destination, "transaction_expense");
  assert.equal(exp.fields.amount, 2500);
  assert.equal(exp.fields.accountId, "acc-cash");
  assert.equal(exp.fields.categoryName, "Groceries");

  // 2. Salary income
  const inc = parseFinancialCommandLocally("Record 85,000 LKR salary in my Personal profile.", richCtx);
  assert.equal(inc.destination, "transaction_income");
  assert.equal(inc.fields.amount, 85000);
  assert.equal(inc.fields.profileId, "prof-personal");

  // 3. Bank-to-bank transfer
  const tr = parseFinancialCommandLocally("Transfer 20,000 LKR from Commercial Bank to Personal Savings.", richCtx);
  assert.equal(tr.destination, "transfer");
  assert.equal(tr.fields.accountId, "acc-bank");
  assert.equal(tr.fields.destinationAccountId, "acc-sav");

  // 4. Cross-profile transfer
  const crossTr = parseFinancialCommandLocally("Transfer 15,000 LKR from Commercial Bank to Business A Operating.", richCtx);
  assert.equal(crossTr.destination, "transfer");
  assert.equal(crossTr.fields.accountId, "acc-bank");
  assert.equal(crossTr.fields.destinationAccountId, "acc-biza");

  // 5. Category
  const cat = parseFinancialCommandLocally("Add a new category called Software Subscriptions.", richCtx);
  assert.equal(cat.destination, "category_create");
  assert.equal(cat.fields.categoryName, "Software Subscriptions");

  // 6. Account
  const acc = parseFinancialCommandLocally("Create a new savings account named Travel Vault.", richCtx);
  assert.equal(acc.destination, "account_create");
  assert.equal(acc.fields.accountNameNew, "Travel Vault");
  assert.equal(acc.fields.accountTypeNew, "savings");

  // 7. Person
  const per = parseFinancialCommandLocally("Add a new person named Amal Perera.", richCtx);
  assert.equal(per.destination, "person_create");
  assert.equal(per.fields.personName, "Amal Perera");

  // 8. Loan lent
  const lent = parseFinancialCommandLocally("John borrowed 15,000 LKR from me.", richCtx);
  assert.equal(lent.destination, "debt_loan_create");
  assert.equal(lent.fields.personName, "John");
  assert.equal(lent.fields.amount, 15000);

  // 9. Partial repayment
  const repay = parseFinancialCommandLocally("John returned 5,000 LKR today.", richCtx);
  assert.equal(repay.destination, "debt_loan_payment");
  assert.equal(repay.fields.amount, 5000);

  // 10. Monthly budget
  const bud = parseFinancialCommandLocally("Create a monthly budget of 20,000 LKR for groceries.", richCtx);
  assert.equal(bud.destination, "budget_create");
  assert.equal(bud.fields.amount, 20000);

  // 11. Fixed deposit creation
  const fd = parseFinancialCommandLocally("Create a fixed deposit of 500,000 LKR at 8% annual interest.", richCtx);
  assert.equal(fd.destination, "fixed_deposit_create");
  assert.equal(fd.fields.amount, 500000);
  assert.equal(fd.fields.annualInterestRate, 8);

  // 12. FD interest rate update
  const fdRate = parseFinancialCommandLocally("Update HNB FD interest rate to 9.5%.", richCtx);
  assert.equal(fdRate.destination, "fixed_deposit_rate_update");
  assert.equal(fdRate.fields.fixedDepositId, "fd1");
  assert.equal(fdRate.fields.annualInterestRate, 9.5);

  // 13. Recurring payment + Quick template
  const rec = parseFinancialCommandLocally("Create a recurring payment of 6,800 LKR monthly for internet.", richCtx);
  assert.equal(rec.destination, "recurring_create");
  assert.equal(rec.fields.amount, 6800);

  const tpl = parseFinancialCommandLocally("I pay my internet bill every month. Create a quick template for it.", richCtx);
  assert.equal(tpl.destination, "template_create");
  assert.equal(tpl.fields.categoryName, "Internet");
});

test("AI Import handles CSV and OFX formats, detects duplicates, transfer pairs & categorizes accurately", () => {
  const ofxSample = `<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261202<TRNAMT>-6800<NAME>SLT Fiber<MEMO>Internet bill</STMTTRN>
<STMTTRN><TRNTYPE>XFER<DTPOSTED>20261204<TRNAMT>-20000<NAME>Internal Transfer<MEMO>Transfer to savings</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

  const ofxRes = analyzeCsvRowsForImport(ofxSample, "statement.ofx", richCtx, [
    { amount: 6800, date: "2026-12-02", description: "SLT Fiber - Internet bill" },
  ]);
  assert.equal(ofxRes.fileType, "OFX");
  assert.equal(ofxRes.totalRows, 2);
  assert.equal(ofxRes.summary.duplicateCount, 1);
  assert.equal(ofxRes.summary.transferCount, 1);
  assert.equal(ofxRes.rows[0].suggestedCategory, "Internet");
});

test("AI Analytical Engine answers profile comparison, upcoming bills, FD interest, top expenses & search queries accurately", () => {
  const cmp = buildAnalyticalResponse("Compare Personal and Business A.", richCtx);
  assert.ok(cmp.answer.includes("Personal"));
  assert.ok(cmp.answer.includes("Business A"));

  const bills = buildAnalyticalResponse("Which bills are due next week?", richCtx);
  assert.ok(bills.answer.includes("SLT Fiber Internet"));
  assert.equal(bills.navigateFilter?.nav, "planned");

  const fdInt = buildAnalyticalResponse("How much interest will my fixed deposits generate?", richCtx);
  assert.ok(fdInt.answer.includes("40,000"));
  assert.equal(fdInt.navigateFilter?.nav, "investments");

  const findTx = buildAnalyticalResponse("Find all transactions related to internet bills.", richCtx);
  assert.ok(findTx.answer.includes("SLT Fiber internet bill"));
  assert.equal(findTx.navigateFilter?.nav, "transactions");

  const big = buildAnalyticalResponse("Show my biggest expenses this month.", richCtx);
  assert.ok(big.answer.includes("Computer accessories"));
});

test("AI guards unconfirmed destructive actions, ambiguous accounts, and degrades cleanly when Gemini fails", async () => {
  const destructive = parseFinancialCommandLocally("Delete all my transactions from Commercial Bank.", richCtx);
  assert.equal(destructive.needsClarification, true);
  assert.equal(destructive.isDestructiveBlocked, true);

  const ambiguous = parseFinancialCommandLocally("Add 1200 for lunch from my bank account.", richCtx);
  assert.equal(ambiguous.needsClarification, true);
  assert.ok((ambiguous.clarificationOptions?.length ?? 0) >= 2);

  // Provider unavailable fallback test
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  process.env.GEMINI_API_KEY = "invalid-test-key";
  delete process.env.OPENAI_API_KEY;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("Simulated provider outage");
  }) as unknown as typeof fetch;

  try {
    const req = new NextRequest("http://localhost:3000/api/ai/command", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "127.0.0.88" },
      body: JSON.stringify({
        instruction: "Add 3500 LKR for groceries from Cash Wallet.",
        consentAccepted: true,
        context: richCtx,
      }),
    });
    const res = await aiCommandPost(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.provider, "local-parser");
    assert.equal(json.proposal.destination, "transaction_expense");
    assert.ok(json.proposal.actionId);
  } finally {
    globalThis.fetch = origFetch;
    if (prevGemini) process.env.GEMINI_API_KEY = prevGemini;
    else delete process.env.GEMINI_API_KEY;
    if (prevOpenAi) process.env.OPENAI_API_KEY = prevOpenAi;
  }
});

test("AI Command Assistant supports targeted Edit, Delete, Warranty, and Label CRUD with confirmation while blocking bulk wipes", () => {
  const editTx = parseFinancialCommandLocally("Edit the last transaction amount to 999 LKR.", richCtx);
  assert.equal(editTx.destination, "transaction_update");
  assert.equal(editTx.fields.targetId, "tx1");
  assert.equal(editTx.fields.amount, 999);
  assert.equal(editTx.needsClarification, false);

  const delTx = parseFinancialCommandLocally("Delete transaction tx2.", richCtx);
  assert.equal(delTx.destination, "transaction_delete");
  assert.equal(delTx.fields.targetId, "tx2");
  assert.ok(!delTx.isDestructiveBlocked);
  assert.equal(delTx.needsClarification, false);

  const renameCat = parseFinancialCommandLocally("Rename category Internet to Fiber Internet", richCtx);
  assert.equal(renameCat.destination, "category_update");
  assert.equal(renameCat.fields.targetId, "cat-net");
  assert.equal(renameCat.fields.newName, "Fiber Internet");

  const delCat = parseFinancialCommandLocally("Delete category Groceries", richCtx);
  assert.equal(delCat.destination, "category_delete");
  assert.equal(delCat.fields.targetId, "cat-groc");
  assert.ok(!delCat.isDestructiveBlocked);

  const renameAcc = parseFinancialCommandLocally("Rename account Cash Wallet to Main Cash", richCtx);
  assert.equal(renameAcc.destination, "account_update");
  assert.equal(renameAcc.fields.targetId, "acc-cash");
  assert.equal(renameAcc.fields.newName, "Main Cash");

  const addWar = parseFinancialCommandLocally("Add 24 months warranty for MacBook Air 250000 LKR", richCtx);
  assert.equal(addWar.destination, "warranty_create");
  assert.equal(addWar.fields.warrantyMonths, 24);
  assert.equal(addWar.fields.amount, 250000);

  const addLbl = parseFinancialCommandLocally("Add label called Office Upgrade", richCtx);
  assert.equal(addLbl.destination, "label_create");
  assert.equal(addLbl.fields.labelName, "Office Upgrade");

  const wipeAll = parseFinancialCommandLocally("Wipe everything now", richCtx);
  assert.equal(wipeAll.isDestructiveBlocked, true);
});

test("AI Master features cover period comparisons, budget checks, FD interest credit, subscription toggle & Quick Template matching", () => {
  const ctxWithPeriods: AiContextSummary = {
    ...richCtx,
    periodMetrics: {
      thisMonthIncome: 95000,
      thisMonthExpenses: 42000,
      lastMonthIncome: 80000,
      lastMonthExpenses: 35000,
      thisYearIncome: 450000,
      thisYearExpenses: 220000,
      thisYearSaved: 230000,
      thisMonthTopCategories: [{ name: "Groceries", amount: 24000 }],
    },
    budgets: [
      { id: "bud1", name: "Groceries", categoryName: "Groceries", amount: 20000, currency: "LKR", period: "monthly" },
    ],
    templates: [
      { id: "tpl1", name: "SLT Fiber Bill", categoryName: "Internet", amount: 6800, kind: "expense" },
    ],
    recentTransactions: [
      ...richCtx.recentTransactions!,
      { id: "tx3", date: "2026-12-01", kind: "expense", amount: 450, currency: "LKR", category: "Food & Drinks", description: "Lunch", profileName: "Personal", accountName: "Cash Wallet" },
      { id: "tx4", date: "2026-12-02", kind: "expense", amount: 450, currency: "LKR", category: "Food & Drinks", description: "Lunch", profileName: "Personal", accountName: "Cash Wallet" },
      { id: "tx5", date: "2026-12-03", kind: "expense", amount: 450, currency: "LKR", category: "Food & Drinks", description: "Lunch", profileName: "Personal", accountName: "Cash Wallet" },
    ],
  };

  const cmpMonths = buildAnalyticalResponse("Compare this month with last month", ctxWithPeriods);
  assert.ok(cmpMonths.answer.includes("42,000"));
  assert.ok(cmpMonths.answer.includes("35,000"));

  const yearSaved = buildAnalyticalResponse("How much money did I save this year?", ctxWithPeriods);
  assert.ok(yearSaved.answer.includes("230,000"));

  const budgetCheck = buildAnalyticalResponse("How are my budgets doing? Any overspending?", ctxWithPeriods);
  assert.ok(budgetCheck.answer.includes("Over budget"));

  const pauseSub = parseFinancialCommandLocally("Pause Cloud Hosting subscription", ctxWithPeriods);
  assert.equal(pauseSub.destination, "subscription_toggle");
  assert.equal(pauseSub.fields.targetId, "s1");
  assert.equal(pauseSub.fields.isActive, false);

  const fdIntCredit = parseFinancialCommandLocally("Record 4500 LKR FD interest to Commercial Bank", ctxWithPeriods);
  assert.equal(fdIntCredit.destination, "fd_interest_credit");
  assert.equal(fdIntCredit.fields.amount, 4500);
  assert.equal(fdIntCredit.fields.accountId, "acc-bank");

  const tplMatch = suggestQuickTemplatesForInstruction("pay internet bill", ctxWithPeriods);
  assert.equal(tplMatch.matchingTemplates.length, 1);
  assert.equal(tplMatch.matchingTemplates[0].id, "tpl1");

  const patternMatch = suggestQuickTemplatesForInstruction("log food expense", ctxWithPeriods);
  assert.ok(patternMatch.suggestedTemplatePattern);
  assert.equal(patternMatch.suggestedTemplatePattern?.occurrences, 3);
});
