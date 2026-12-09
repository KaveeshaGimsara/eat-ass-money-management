import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  accountGroups,
  accountInterestRateHistory,
  accounts,
  attachments,
  auditLogs,
  automaticRules,
  backupSnapshots,
  bills,
  budgets,
  categories,
  debtPayments,
  debts,
  deletedRecords,
  exchangeRates,
  financeProfiles,
  fixedDepositContributions,
  fixedDepositRateHistory,
  fixedDeposits,
  importBatches,
  importRows,
  investments,
  investmentTransactions,
  labels,
  ledgerEntries,
  loanRepayments,
  loans,
  ownerSettings,
  people,
  reconciliationSessions,
  recurrenceRules,
  refunds,
  savingsGoalContributions,
  savingsGoals,
  shoppingListItems,
  shoppingLists,
  subscriptions,
  transactionLabels,
  transactionSplits,
  transactionTemplates,
  transactions,
  transfers,
  warranties,
} from "@/lib/db/schema";
import { emitOwnerSyncEvent } from "@/lib/finance/realtime-bus";
import { computeDeterministicChecksum, validateBackupPayload } from "@/lib/finance/backup";
import { buildDefaultCategoriesForProfile } from "@/lib/finance/default-categories";
import {
  buildTransferLedgerMovements,
  validateRefundAmount,
  validateTransactionSplits,
} from "@/lib/finance/ledger";
import { computePaymentApplication } from "@/lib/finance/people-ledger";
import { executeWithIdempotency, IdempotencyConflictError } from "@/lib/finance/idempotency";
import { getCategoryIconNameFallback, getDefaultAccountIconName } from "@/lib/finance/theme";
import { apiWriteRateLimiter, extractClientIp } from "@/lib/owner-auth";
import { getVerifiedOwnerSession } from "@/lib/server-session";

const jsonError = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

async function ensureDefaultProfile(ownerId: string) {
  if (!db) return null;
  const existing = await db
    .select()
    .from(financeProfiles)
    .where(eq(financeProfiles.ownerId, ownerId))
    .orderBy(financeProfiles.sortOrder)
    .limit(1);

  if (existing[0]) return existing[0];

  const [profile] = await db
    .insert(financeProfiles)
    .values({
      ownerId,
      name: "Personal",
      type: "personal",
      baseCurrency: "LKR",
      color: "#13845B",
      sortOrder: 0,
    })
    .returning();

  const starterCats = buildDefaultCategoriesForProfile(profile.id);
  const topCats = starterCats.filter((c) => !c.parentId);
  const idMap = new Map<string, string>();
  for (const cat of topCats) {
    const [inserted] = await db
      .insert(categories)
      .values({
        profileId: profile.id,
        name: cat.name,
        description: cat.description ?? null,
        kind: cat.kind,
        nature: cat.nature ?? "need",
        icon: cat.icon,
        iconBg: cat.iconBg ?? "#EAF4F0",
        color: cat.color,
        sortOrder: cat.sortOrder ?? 0,
        isSystem: true,
      })
      .returning();
    idMap.set(cat.id, inserted.id);
  }
  const childCats = starterCats.filter((c) => c.parentId);
  for (const cat of childCats) {
    const parentDbId = cat.parentId ? idMap.get(cat.parentId) ?? null : null;
    const [inserted] = await db
      .insert(categories)
      .values({
        profileId: profile.id,
        name: cat.name,
        description: cat.description ?? null,
        kind: cat.kind,
        nature: cat.nature ?? "need",
        icon: cat.icon,
        iconBg: cat.iconBg ?? "#EAF4F0",
        color: cat.color,
        parentId: parentDbId,
        sortOrder: cat.sortOrder ?? 0,
        isSystem: true,
      })
      .returning();
    idMap.set(cat.id, inserted.id);
  }

  const fallbackCurrency = (process.env.DEFAULT_CURRENCY || "USD").trim().toUpperCase().slice(0, 3) || "USD";
  const fallbackTimezone = (process.env.OWNER_TIMEZONE || "UTC").trim() || "UTC";

  await db
    .insert(ownerSettings)
    .values({
      id: "owner",
      ownerId,
      defaultCurrency: fallbackCurrency,
      locale: fallbackCurrency === "LKR" ? "en-LK" : "en-US",
      timezone: fallbackTimezone,
    })
    .onConflictDoNothing();

  return profile;
}

async function getOwnedProfileIds(ownerId: string): Promise<string[]> {
  if (!db) return [];
  const rows = await db
    .select({ id: financeProfiles.id })
    .from(financeProfiles)
    .where(eq(financeProfiles.ownerId, ownerId));
  return rows.map((r) => r.id);
}

async function assertOwnedProfile(ownerId: string, profileId: string) {
  if (!db) return null;
  const rows = await db
    .select()
    .from(financeProfiles)
    .where(and(eq(financeProfiles.id, profileId), eq(financeProfiles.ownerId, ownerId)))
    .limit(1);
  return rows[0] ?? null;
}

async function recordAudit(
  ownerId: string,
  profileId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
) {
  if (!db) return;
  await db.insert(auditLogs).values({
    ownerId,
    profileId,
    action,
    entityType,
    entityId,
    metadata,
  });
}

export async function GET(req: NextRequest) {
  if (!db) {
    return jsonError(
      "Database is not configured. Copy .env.example to .env.local, add DATABASE_URL, then run npm run db:generate and npm run db:migrate.",
      503,
    );
  }

  const owner = await getVerifiedOwnerSession();
  if (!owner) {
    return jsonError("Please sign in with your owner account to sync your data.", 401);
  }

  const scope = req.nextUrl.searchParams.get("scope");
  const txLimit = Math.min(5000, Math.max(50, Number(req.nextUrl.searchParams.get("txLimit") ?? "2500") || 2500));
  const txOffset = Math.max(0, Number(req.nextUrl.searchParams.get("txOffset") ?? "0") || 0);

  let profileRows = await db
    .select()
    .from(financeProfiles)
    .where(eq(financeProfiles.ownerId, owner.id))
    .orderBy(financeProfiles.sortOrder, financeProfiles.createdAt);

  if (!profileRows.length) {
    const defaultProfile = await ensureDefaultProfile(owner.id);
    if (defaultProfile) profileRows = [defaultProfile];
  }

  const ids = profileRows.map((p) => p.id);

  if (scope === "quick") {
    const [
      accountRows,
      categoryRows,
      ledgerRows,
      peopleRows,
      debtRows,
      loanRows,
      templateRows,
      settingsRows,
    ] = await Promise.all([
      db.select().from(accounts).where(inArray(accounts.profileId, ids)).orderBy(accounts.sortOrder, accounts.createdAt),
      db.select().from(categories).where(inArray(categories.profileId, ids)).orderBy(categories.sortOrder),
      db
        .select({
          accountId: ledgerEntries.accountId,
          total: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)`,
        })
        .from(ledgerEntries)
        .where(inArray(ledgerEntries.profileId, ids))
        .groupBy(ledgerEntries.accountId),
      db.select().from(people).where(eq(people.ownerId, owner.id)).orderBy(people.name),
      db.select().from(debts).where(inArray(debts.profileId, ids)).orderBy(desc(debts.createdAt)),
      db.select().from(loans).where(inArray(loans.profileId, ids)).orderBy(desc(loans.createdAt)),
      db.select().from(transactionTemplates).where(inArray(transactionTemplates.profileId, ids)),
      db.select().from(ownerSettings).where(eq(ownerSettings.ownerId, owner.id)).limit(1),
    ]);

    const catMap = new Map(categoryRows.map((c) => [c.id, c.name]));
    const balanceMap = new Map(ledgerRows.map((x) => [x.accountId, Number(x.total)]));

    return NextResponse.json({
      mode: "database",
      scope: "quick",
      owner: { email: owner.email, name: owner.name },
      ownerSettings: settingsRows[0] ?? {
        defaultCurrency: process.env.DEFAULT_CURRENCY || "USD",
        locale: process.env.DEFAULT_LOCALE || "en-US",
        timezone: process.env.OWNER_TIMEZONE || "UTC",
        dateFormat: "MMM dd, yyyy",
        privacyHideAmounts: false,
        autoBackupReminders: true,
        dashboardWidgets: [],
      },
      profiles: profileRows,
      accounts: accountRows.map((a) => ({
        ...a,
        openingBalance: Number(a.openingBalance),
        creditLimit: a.creditLimit !== null ? Number(a.creditLimit) : null,
        annualInterestRate: a.annualInterestRate !== null ? Number(a.annualInterestRate) : null,
        minimumBalance: a.minimumBalance !== null ? Number(a.minimumBalance) : null,
        lowBalanceThreshold: a.lowBalanceThreshold !== null ? Number(a.lowBalanceThreshold) : null,
        balance: Number(a.openingBalance) + (balanceMap.get(a.id) ?? 0),
      })),
      categories: categoryRows,
      people: peopleRows,
      debts: debtRows.map((d) => ({
        ...d,
        principal: Number(d.principal),
        outstanding: Number(d.outstanding),
        interestRatePct: Number(d.interestRatePct),
      })),
      loans: loanRows.map((l) => ({
        ...l,
        principal: Number(l.principal),
        outstanding: Number(l.outstanding),
        interestRatePct: Number(l.interestRatePct),
      })),
      transactionTemplates: [...templateRows]
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((t) => ({
          ...t,
          amount: t.amount !== null ? Number(t.amount) : null,
          categoryName: t.categoryId ? catMap.get(t.categoryId) ?? "Uncategorised" : "Uncategorised",
          subcategoryName: t.subcategoryName ?? null,
          transactionType: t.transactionType ?? t.kind,
          destinationAccountId: t.destinationAccountId ?? null,
          tags: Array.isArray(t.tags) ? t.tags : [],
          icon: t.icon ?? "bookmark",
          sortOrder: t.sortOrder ?? 0,
          isArchived: Boolean(t.isArchived),
        })),
    });
  }

  const [
    groupRows,
    accountRows,
    categoryRows,
    txRows,
    refundRows,
    transferRows,
    ledgerRows,
    peopleRows,
    debtRows,
    loanRows,
    budgetRows,
    billRows,
    subRows,
    recurringRows,
    goalRows,
    investmentRows,
    labelRows,
    ruleRows,
    templateRows,
    shoppingListRows,
    warrantyRows,
    fxRows,
    batchRows,
    backupRows,
    reconRows,
    settingsRows,
    fixedDepositRows,
    attachmentRows,
  ] = await Promise.all([
    db.select().from(accountGroups).where(inArray(accountGroups.profileId, ids)).orderBy(accountGroups.sortOrder),
    db.select().from(accounts).where(inArray(accounts.profileId, ids)).orderBy(accounts.sortOrder, accounts.createdAt),
    db.select().from(categories).where(inArray(categories.profileId, ids)).orderBy(categories.sortOrder),
    db.select().from(transactions).where(inArray(transactions.profileId, ids)).orderBy(desc(transactions.occurredAt)).limit(txLimit).offset(txOffset),
    db.select().from(refunds).where(inArray(refunds.profileId, ids)).orderBy(desc(refunds.occurredAt)).limit(1000),
    db
      .select()
      .from(transfers)
      .where(and(eq(transfers.isDeleted, false), or(inArray(transfers.sourceProfileId, ids), inArray(transfers.destinationProfileId, ids))))
      .orderBy(desc(transfers.occurredAt))
      .limit(1000),
    db
      .select({
        accountId: ledgerEntries.accountId,
        total: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)`,
      })
      .from(ledgerEntries)
      .where(inArray(ledgerEntries.profileId, ids))
      .groupBy(ledgerEntries.accountId),
    db.select().from(people).where(eq(people.ownerId, owner.id)).orderBy(people.name),
    db.select().from(debts).where(inArray(debts.profileId, ids)).orderBy(desc(debts.createdAt)),
    db.select().from(loans).where(inArray(loans.profileId, ids)).orderBy(desc(loans.createdAt)),
    db.select().from(budgets).where(inArray(budgets.profileId, ids)),
    db.select().from(bills).where(inArray(bills.profileId, ids)).orderBy(bills.dueDate),
    db.select().from(subscriptions).where(inArray(subscriptions.profileId, ids)).orderBy(subscriptions.nextRenewalDate),
    db.select().from(recurrenceRules).where(inArray(recurrenceRules.profileId, ids)),
    db.select().from(savingsGoals).where(inArray(savingsGoals.profileId, ids)),
    db.select().from(investments).where(inArray(investments.profileId, ids)),
    db.select().from(labels).where(inArray(labels.profileId, ids)),
    db.select().from(automaticRules).where(inArray(automaticRules.profileId, ids)),
    db.select().from(transactionTemplates).where(inArray(transactionTemplates.profileId, ids)),
    db.select().from(shoppingLists).where(inArray(shoppingLists.profileId, ids)),
    db.select().from(warranties).where(inArray(warranties.profileId, ids)).orderBy(warranties.expiryDate),
    db.select().from(exchangeRates).orderBy(desc(exchangeRates.effectiveAt)).limit(100),
    db.select().from(importBatches).where(inArray(importBatches.profileId, ids)).orderBy(desc(importBatches.createdAt)).limit(50),
    db.select().from(backupSnapshots).where(eq(backupSnapshots.ownerId, owner.id)).orderBy(desc(backupSnapshots.createdAt)).limit(30),
    db.select().from(reconciliationSessions).where(inArray(reconciliationSessions.profileId, ids)).orderBy(desc(reconciliationSessions.createdAt)).limit(50),
    db.select().from(ownerSettings).where(eq(ownerSettings.ownerId, owner.id)).limit(1),
    db.select().from(fixedDeposits).where(inArray(fixedDeposits.profileId, ids)).orderBy(fixedDeposits.maturityDate),
    db.select().from(attachments).where(inArray(attachments.profileId, ids)).orderBy(desc(attachments.createdAt)).limit(200),
  ]);

  const txIds = txRows.map((t) => t.id);
  const debtIds = debtRows.map((d) => d.id);
  const loanIds = loanRows.map((l) => l.id);
  const invIds = investmentRows.map((i) => i.id);
  const listIds = shoppingListRows.map((l) => l.id);
  const accIds = accountRows.map((a) => a.id);
  const fdIds = fixedDepositRows.map((f) => f.id);

  const [splitRows, txLabelRows, debtPaymentRows, loanPaymentRows, invTxRows, listItemRows, accRateRows, fdContribRows, fdRateRows] = await Promise.all([
    txIds.length ? db.select().from(transactionSplits).where(inArray(transactionSplits.transactionId, txIds)) : Promise.resolve([]),
    txIds.length ? db.select().from(transactionLabels).where(inArray(transactionLabels.transactionId, txIds)) : Promise.resolve([]),
    debtIds.length ? db.select().from(debtPayments).where(inArray(debtPayments.debtId, debtIds)).orderBy(desc(debtPayments.occurredAt)) : Promise.resolve([]),
    loanIds.length ? db.select().from(loanRepayments).where(inArray(loanRepayments.loanId, loanIds)).orderBy(desc(loanRepayments.occurredAt)) : Promise.resolve([]),
    invIds.length ? db.select().from(investmentTransactions).where(inArray(investmentTransactions.investmentId, invIds)).orderBy(desc(investmentTransactions.tradeDate)) : Promise.resolve([]),
    listIds.length ? db.select().from(shoppingListItems).where(inArray(shoppingListItems.listId, listIds)) : Promise.resolve([]),
    accIds.length ? db.select().from(accountInterestRateHistory).where(inArray(accountInterestRateHistory.accountId, accIds)).orderBy(desc(accountInterestRateHistory.effectiveDate)) : Promise.resolve([]),
    fdIds.length ? db.select().from(fixedDepositContributions).where(inArray(fixedDepositContributions.fixedDepositId, fdIds)).orderBy(desc(fixedDepositContributions.contributionDate)) : Promise.resolve([]),
    fdIds.length ? db.select().from(fixedDepositRateHistory).where(inArray(fixedDepositRateHistory.fixedDepositId, fdIds)).orderBy(desc(fixedDepositRateHistory.effectiveDate)) : Promise.resolve([]),
  ]);

  const labelMap = new Map(labelRows.map((l) => [l.id, l.name]));
  const catMap = new Map(categoryRows.map((c) => [c.id, c.name]));
  const splitsByTx = new Map<string, typeof splitRows>();
  for (const s of splitRows) {
    const arr = splitsByTx.get(s.transactionId) ?? [];
    arr.push(s);
    splitsByTx.set(s.transactionId, arr);
  }
  const tagsByTx = new Map<string, string[]>();
  for (const tl of txLabelRows) {
    const name = labelMap.get(tl.labelId);
    if (!name) continue;
    const arr = tagsByTx.get(tl.transactionId) ?? [];
    arr.push(name);
    tagsByTx.set(tl.transactionId, arr);
  }

  const balanceMap = new Map(ledgerRows.map((x) => [x.accountId, Number(x.total)]));

  return NextResponse.json({
    mode: "database",
    owner: { email: owner.email, name: owner.name },
    ownerSettings: settingsRows[0] ?? {
      defaultCurrency: process.env.DEFAULT_CURRENCY || "USD",
      locale: process.env.DEFAULT_LOCALE || "en-US",
      timezone: process.env.OWNER_TIMEZONE || "UTC",
      dateFormat: "MMM dd, yyyy",
      privacyHideAmounts: false,
      autoBackupReminders: true,
      dashboardWidgets: [],
    },
    profiles: profileRows,
    accountGroups: groupRows,
    accounts: accountRows.map((a) => ({
      ...a,
      openingBalance: Number(a.openingBalance),
      creditLimit: a.creditLimit !== null ? Number(a.creditLimit) : null,
      annualInterestRate: a.annualInterestRate !== null ? Number(a.annualInterestRate) : null,
      minimumBalance: a.minimumBalance !== null ? Number(a.minimumBalance) : null,
      lowBalanceThreshold: a.lowBalanceThreshold !== null ? Number(a.lowBalanceThreshold) : null,
      balance: Number(a.openingBalance) + (balanceMap.get(a.id) ?? 0),
    })),
    categories: categoryRows,
    transactions: txRows.map((t) => ({
      ...t,
      amount: Number(t.amount),
      category: t.categoryId ? catMap.get(t.categoryId) ?? "Uncategorised" : "Uncategorised",
      subcategory: t.subcategoryId ? catMap.get(t.subcategoryId) : undefined,
      splits: (splitsByTx.get(t.id) ?? []).map((s) => ({
        ...s,
        amount: Number(s.amount),
        categoryName: s.categoryId ? catMap.get(s.categoryId) ?? "Split" : "Split",
      })),
      tags: tagsByTx.get(t.id) ?? [],
    })),
    refunds: refundRows.map((r) => ({ ...r, amount: Number(r.amount) })),
    transfers: transferRows.map((t) => ({
      ...t,
      sourceAmount: Number(t.sourceAmount),
      destinationAmount: Number(t.destinationAmount),
      exchangeRate: Number(t.exchangeRate),
      fee: Number(t.fee),
    })),
    people: peopleRows,
    debts: debtRows.map((d) => ({
      ...d,
      principal: Number(d.principal),
      outstanding: Number(d.outstanding),
      interestRatePct: Number(d.interestRatePct),
    })),
    debtPayments: debtPaymentRows.map((p) => ({
      ...p,
      amount: Number(p.amount),
      interestAmount: Number(p.interestAmount),
    })),
    loans: loanRows.map((l) => ({
      ...l,
      principal: Number(l.principal),
      outstanding: Number(l.outstanding),
      interestRatePct: Number(l.interestRatePct),
    })),
    loanPayments: loanPaymentRows.map((p) => ({
      ...p,
      amount: Number(p.amount),
      interestAmount: Number(p.interestAmount),
    })),
    budgets: budgetRows.map((b) => ({ ...b, amount: Number(b.amount) })),
    bills: billRows.map((b) => ({ ...b, amount: Number(b.amount) })),
    subscriptions: subRows.map((s) => ({ ...s, amount: Number(s.amount) })),
    recurringTransactions: recurringRows.map((r) => ({ ...r, amount: Number(r.amount) })),
    savingsGoals: goalRows.map((g) => ({
      ...g,
      targetAmount: Number(g.targetAmount),
      currentAmount: Number(g.currentAmount),
      monthlyTarget: g.monthlyTarget !== null ? Number(g.monthlyTarget) : null,
    })),
    investments: investmentRows.map((i) => ({
      ...i,
      quantity: Number(i.quantity),
      averageCost: Number(i.averageCost),
      currentPrice: Number(i.currentPrice),
    })),
    investmentTransactions: invTxRows.map((x) => ({
      ...x,
      quantity: Number(x.quantity),
      unitPrice: Number(x.unitPrice),
      fee: Number(x.fee),
      realizedPnl: Number(x.realizedPnl),
    })),
    labels: labelRows,
    automaticRules: ruleRows.map((r) => ({
      ...r,
      minAmount: r.minAmount !== null ? Number(r.minAmount) : null,
      maxAmount: r.maxAmount !== null ? Number(r.maxAmount) : null,
    })),
    transactionTemplates: [...templateRows]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((t) => ({
        ...t,
        amount: t.amount !== null ? Number(t.amount) : null,
        categoryName: t.categoryId ? catMap.get(t.categoryId) ?? "Uncategorised" : "Uncategorised",
        subcategoryName: t.subcategoryName ?? null,
        transactionType: t.transactionType ?? t.kind,
        destinationAccountId: t.destinationAccountId ?? null,
        tags: Array.isArray(t.tags) ? t.tags : [],
        icon: t.icon ?? "bookmark",
        sortOrder: t.sortOrder ?? 0,
        isArchived: Boolean(t.isArchived),
      })),
    shoppingLists: shoppingListRows,
    shoppingListItems: listItemRows.map((i) => ({
      ...i,
      estimatedPrice: Number(i.estimatedPrice),
      actualPrice: i.actualPrice !== null ? Number(i.actualPrice) : null,
    })),
    warranties: warrantyRows.map((w) => ({ ...w, purchasePrice: Number(w.purchasePrice) })),
    exchangeRates: fxRows.map((f) => ({ ...f, rate: Number(f.rate) })),
    importBatches: batchRows,
    backups: backupRows,
    reconciliationSessions: reconRows.map((r) => ({
      ...r,
      statementClosingBalance: Number(r.statementClosingBalance),
      ledgerBalance: Number(r.ledgerBalance),
      difference: Number(r.difference),
    })),
    fixedDeposits: fixedDepositRows.map((f) => ({
      ...f,
      principalAmount: Number(f.principalAmount),
      annualInterestRate: Number(f.annualInterestRate),
      monthlyContribution: f.monthlyContribution !== null ? Number(f.monthlyContribution) : null,
      targetAmount: f.targetAmount !== null ? Number(f.targetAmount) : null,
      earlyWithdrawalPenalty: f.earlyWithdrawalPenalty !== null ? Number(f.earlyWithdrawalPenalty) : null,
    })),
    fixedDepositContributions: fdContribRows.map((c) => ({ ...c, amount: Number(c.amount) })),
    fixedDepositRateHistory: fdRateRows.map((r) => ({
      ...r,
      previousRate: Number(r.previousRate),
      newRate: Number(r.newRate),
    })),
    accountInterestRateHistory: accRateRows.map((r) => ({
      ...r,
      previousRate: Number(r.previousRate),
      newRate: Number(r.newRate),
    })),
    attachments: attachmentRows,
  });
}

const accountTypeSchema = z.enum([
  "cash",
  "bank",
  "savings",
  "fixed_deposit",
  "credit_card",
  "wallet",
  "prepaid_card",
  "investment",
  "crypto",
  "loan_account",
  "mortgage",
  "overdraft",
  "business_account",
  "external",
  "other",
]);

const relationshipSchema = z.enum([
  "borrower",
  "lender",
  "customer",
  "supplier",
  "friend",
  "family",
  "business_contact",
]);

export async function POST(req: NextRequest) {
  if (!db) return jsonError("Database is not configured.", 503);

  const owner = await getVerifiedOwnerSession();
  if (!owner) return jsonError("Please sign in with your owner account.", 401);

  const ip = extractClientIp(req.headers);
  const rate = apiWriteRateLimiter.consume(`write:${owner.id}:${ip}`);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Slow down slightly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return jsonError("Invalid JSON body.");

  const originTabId = req.headers.get("x-tab-id")?.trim() || undefined;
  const emitSync = (type: string) => emitOwnerSyncEvent(owner.id, type, originTabId);

  try {
    const action = String((body as { action?: string }).action ?? "");
    const reqIdempotencyKey =
      typeof (body as { idempotencyKey?: unknown }).idempotencyKey === "string"
        ? (body as { idempotencyKey: string }).idempotencyKey.trim() || undefined
        : undefined;
    const runIdempotent = <T extends Record<string, unknown>>(
      actionKey: string,
      fn: () => Promise<{ body: T; recordId?: string | null }>,
    ) =>
      executeWithIdempotency({
        database: db!,
        ownerId: owner.id,
        action: actionKey,
        idempotencyKey: reqIdempotencyKey,
        rawBody: body as Record<string, unknown>,
        runCreate: fn,
      });

    if (action === "profile" || action === "profile.create") {
      const input = z
        .object({
          name: z.string().min(1).max(80),
          description: z.string().max(240).optional().nullable(),
          type: z.enum(["personal", "business"]),
          baseCurrency: z.string().length(3).default("LKR"),
          color: z.string().max(20).default("#111318"),
          icon: z.string().max(40).default("wallet"),
          iconBg: z.string().max(20).default("#E5EAF0"),
        })
        .parse(body);

      const res = await runIdempotent("profile.create", async () => {
        const countRows = await db!
          .select({ count: sql<number>`count(*)` })
          .from(financeProfiles)
          .where(eq(financeProfiles.ownerId, owner.id));
        const sortOrder = Number(countRows[0]?.count ?? 0);

        const [profile] = await db!
          .insert(financeProfiles)
          .values({
            ownerId: owner.id,
            name: input.name,
            description: input.description ?? null,
            type: input.type,
            baseCurrency: input.baseCurrency,
            color: input.color,
            icon: input.icon,
            iconBg: input.iconBg,
            sortOrder,
          })
          .returning();

        const starterCats = buildDefaultCategoriesForProfile(profile.id);
        const idMap = new Map<string, string>();
        for (const cat of starterCats.filter((c) => !c.parentId)) {
          const [ins] = await db!
            .insert(categories)
            .values({
              profileId: profile.id,
              name: cat.name,
              description: cat.description ?? null,
              kind: cat.kind,
              nature: cat.nature ?? "need",
              icon: cat.icon,
              iconBg: cat.iconBg ?? "#E5EAF0",
              iconFg: cat.iconFg ?? "#111318",
              iconSize: cat.iconSize ?? 16,
              color: cat.color,
              sortOrder: cat.sortOrder ?? 0,
              isSystem: true,
            })
            .returning();
          idMap.set(cat.id, ins.id);
        }
        for (const cat of starterCats.filter((c) => c.parentId)) {
          await db!.insert(categories).values({
            profileId: profile.id,
            name: cat.name,
            kind: cat.kind,
            nature: cat.nature ?? "need",
            icon: cat.icon,
            iconBg: cat.iconBg ?? "#E5EAF0",
            iconFg: cat.iconFg ?? "#111318",
            iconSize: cat.iconSize ?? 16,
            color: cat.color,
            parentId: cat.parentId ? idMap.get(cat.parentId) ?? null : null,
            sortOrder: cat.sortOrder ?? 0,
            isSystem: true,
          });
        }

        await recordAudit(owner.id, profile.id, "profile.create", "finance_profile", profile.id, { name: profile.name });
        return { body: { profile }, recordId: profile.id };
      });

      if (!res.deduplicated) emitSync("profile.create");
      return NextResponse.json(res.body);
    }

    if (action === "profile.update") {
      const input = z
        .object({
          id: z.string().uuid().optional(),
          profileId: z.string().uuid().optional(),
          name: z.string().min(1).max(80).optional(),
          description: z.string().max(240).optional().nullable(),
          type: z.enum(["personal", "business"]).optional(),
          baseCurrency: z.string().length(3).optional(),
          icon: z.string().max(40).optional(),
          iconBg: z.string().max(20).optional(),
          color: z.string().max(20).optional(),
          sortOrder: z.number().int().optional(),
          isArchived: z.boolean().optional(),
        })
        .parse(body);

      const targetId = input.id ?? input.profileId;
      if (!targetId) return jsonError("Profile id is required.");
      const existing = await assertOwnedProfile(owner.id, targetId);
      if (!existing) return jsonError("Financial profile not found.", 404);

      const [updated] = await db
        .update(financeProfiles)
        .set({
          name: input.name ?? existing.name,
          description: input.description !== undefined ? input.description : existing.description,
          type: input.type ?? existing.type,
          baseCurrency: input.baseCurrency ?? existing.baseCurrency,
          icon: input.icon ?? existing.icon,
          iconBg: input.iconBg ?? existing.iconBg,
          color: input.color ?? existing.color,
          sortOrder: input.sortOrder ?? existing.sortOrder,
          isArchived: input.isArchived ?? existing.isArchived,
          updatedAt: new Date(),
        })
        .where(and(eq(financeProfiles.id, existing.id), eq(financeProfiles.ownerId, owner.id)))
        .returning();

      emitSync("profile.update");
      return NextResponse.json({ profile: updated });
    }

    if (action === "profile.delete") {
      const input = z.object({ id: z.string().uuid().optional(), profileId: z.string().uuid().optional() }).parse(body);
      const targetId = input.id ?? input.profileId;
      if (!targetId) return jsonError("Profile id is required.");
      const existing = await assertOwnedProfile(owner.id, targetId);
      if (!existing) return jsonError("Financial profile not found.", 404);

      const allProfiles = await db.select().from(financeProfiles).where(eq(financeProfiles.ownerId, owner.id));
      if (allProfiles.length <= 1) {
        return jsonError("Cannot delete the last remaining financial profile.", 409);
      }

      const [accRow, txRow] = await Promise.all([
        db.select({ c: sql<number>`count(*)` }).from(accounts).where(eq(accounts.profileId, existing.id)),
        db.select({ c: sql<number>`count(*)` }).from(transactions).where(eq(transactions.profileId, existing.id)),
      ]);
      if (Number(accRow[0]?.c ?? 0) > 0 || Number(txRow[0]?.c ?? 0) > 0) {
        return jsonError("Profile still contains accounts or transactions. Archive it instead or move accounts first.", 409);
      }

      await db.delete(financeProfiles).where(and(eq(financeProfiles.id, existing.id), eq(financeProfiles.ownerId, owner.id)));
      emitSync("profile.delete");
      return NextResponse.json({ deleted: true });
    }

    if (action === "category.create") {
      const input = z
        .object({
          profileId: z.string().uuid(),
          name: z.string().min(1).max(80),
          description: z.string().max(240).optional().nullable(),
          kind: z.enum(["income", "expense"]),
          nature: z.enum(["essential", "need", "want"]).default("need"),
          icon: z.string().default("circle"),
          iconBg: z.string().default("#EAF4F0"),
          iconFg: z.string().default("#13845B"),
          iconSize: z.number().int().min(12).max(24).default(16),
          color: z.string().default("#13845B"),
          parentId: z.string().uuid().optional().nullable(),
        })
        .parse(body);

      const profile = await assertOwnedProfile(owner.id, input.profileId);
      if (!profile) return jsonError("Financial profile not found.", 404);

      const normalizedName = input.name.trim().toLowerCase();
      const duplicateCat = await db
        .select({ id: categories.id, name: categories.name })
        .from(categories)
        .where(
          and(
            eq(categories.profileId, profile.id),
            eq(categories.kind, input.kind),
            eq(categories.isArchived, false),
            sql`lower(trim(${categories.name})) = ${normalizedName}`,
          ),
        )
        .limit(1);
      if (duplicateCat[0]) {
        return jsonError(`Category "${duplicateCat[0].name}" already exists in this profile.`, 409);
      }

      const res = await runIdempotent("category.create", async () => {
        const resolvedIcon =
          input.icon && input.icon !== "circle" ? input.icon : getCategoryIconNameFallback(input.name);
        const [created] = await db!
          .insert(categories)
          .values({
            profileId: profile.id,
            name: input.name,
            description: input.description ?? null,
            kind: input.kind,
            nature: input.nature,
            icon: resolvedIcon,
            iconBg: input.iconBg,
            iconFg: input.iconFg,
            iconSize: input.iconSize,
            color: input.color,
            parentId: input.parentId ?? null,
          })
          .returning();
        return { body: { category: created }, recordId: created.id };
      });

      if (!res.deduplicated) emitSync("category.create");
      return NextResponse.json(res.body);
    }

    if (action === "category.update") {
      const input = z
        .object({
          id: z.string().uuid().optional(),
          categoryId: z.string().uuid().optional(),
          name: z.string().min(1).max(80).optional(),
          description: z.string().max(240).optional().nullable(),
          nature: z.enum(["essential", "need", "want"]).optional(),
          icon: z.string().optional(),
          iconBg: z.string().optional(),
          iconFg: z.string().optional(),
          iconSize: z.number().int().min(12).max(24).optional(),
          sortOrder: z.number().int().optional(),
          isHidden: z.boolean().optional(),
          isArchived: z.boolean().optional(),
        })
        .parse(body);

      const targetId = input.id ?? input.categoryId;
      if (!targetId) return jsonError("Category id is required.");
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(categories)
        .where(and(eq(categories.id, targetId), inArray(categories.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Category not found.", 404);

      const [updated] = await db
        .update(categories)
        .set({
          name: input.name ?? existing.name,
          description: input.description !== undefined ? input.description : existing.description,
          nature: input.nature ?? existing.nature,
          icon: input.icon ?? existing.icon,
          iconBg: input.iconBg ?? existing.iconBg,
          iconFg: input.iconFg ?? existing.iconFg,
          iconSize: input.iconSize ?? existing.iconSize,
          sortOrder: input.sortOrder ?? existing.sortOrder,
          isHidden: input.isHidden ?? existing.isHidden,
          isArchived: input.isArchived ?? existing.isArchived,
        })
        .where(eq(categories.id, existing.id))
        .returning();

      emitSync("category.update");
      return NextResponse.json({ category: updated });
    }

    if (action === "category.delete") {
      const input = z
        .object({
          categoryId: z.string().uuid(),
          reassignToCategoryId: z.string().uuid().optional().nullable(),
        })
        .parse(body);

      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(categories)
        .where(and(eq(categories.id, input.categoryId), inArray(categories.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Category not found.", 404);

      const [childRows, txRows] = await Promise.all([
        db.select({ c: sql<number>`count(*)` }).from(categories).where(and(eq(categories.parentId, existing.id), eq(categories.isArchived, false))),
        db.select({ c: sql<number>`count(*)` }).from(transactions).where(or(eq(transactions.categoryId, existing.id), eq(transactions.subcategoryId, existing.id))),
      ]);
      if (Number(childRows[0]?.c ?? 0) > 0) {
        return jsonError("Cannot delete a parent category that still has active subcategories.", 409);
      }

      const txCount = Number(txRows[0]?.c ?? 0);
      if (txCount > 0 && !input.reassignToCategoryId) {
        return jsonError(`Category "${existing.name}" is used by ${txCount} transaction(s). Provide a replacement category.`, 409);
      }

      if (input.reassignToCategoryId) {
        if (input.reassignToCategoryId === existing.id) return jsonError("Choose a different replacement category.");
        await db.transaction(async (tx) => {
          await tx.update(transactions).set({ categoryId: input.reassignToCategoryId }).where(eq(transactions.categoryId, existing.id));
          await tx.update(transactions).set({ subcategoryId: input.reassignToCategoryId }).where(eq(transactions.subcategoryId, existing.id));
          await tx.update(budgets).set({ categoryId: input.reassignToCategoryId }).where(eq(budgets.categoryId, existing.id));
          await tx.delete(categories).where(eq(categories.id, existing.id));
        });
      } else {
        await db.delete(categories).where(eq(categories.id, existing.id));
      }
      await recordAudit(owner.id, existing.profileId, "category.delete", "category", existing.id, { name: existing.name });
      return NextResponse.json({ deleted: true, categoryId: existing.id });
    }

    if (action === "account" || action === "account.create") {
      const input = z
        .object({
          profileId: z.string().uuid(),
          accountGroupId: z.string().uuid().optional().nullable(),
          name: z.string().min(1).max(80),
          type: accountTypeSchema,
          currency: z.string().length(3).default("LKR"),
          openingBalance: z.number().finite().default(0),
          creditLimit: z.number().finite().positive().optional().nullable(),
          statementDay: z.number().int().min(1).max(31).optional().nullable(),
          dueDay: z.number().int().min(1).max(31).optional().nullable(),
          statementClosingDay: z.number().int().min(1).max(31).optional().nullable(),
          bankName: z.string().max(120).optional().nullable(),
          accountReference: z.string().max(80).optional().nullable(),
          openedOn: z.string().optional().nullable(),
          interestEnabled: z.boolean().default(false),
          annualInterestRate: z.number().min(0).max(100).optional().nullable(),
          interestCalcMethod: z.enum(["simple", "compound_monthly", "compound_quarterly", "daily_balance"]).optional().nullable(),
          interestPaymentFrequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).optional().nullable(),
          interestPaymentDay: z.number().int().min(1).max(31).optional().nullable(),
          minimumBalance: z.number().min(0).optional().nullable(),
          lowBalanceThreshold: z.number().min(0).optional().nullable(),
          balanceAlertsEnabled: z.boolean().default(false),
          includeInNetWorth: z.boolean().default(true),
          excludeFromAnalytics: z.boolean().default(false),
          label: z.string().max(60).optional().nullable(),
          notes: z.string().max(400).optional().nullable(),
          excludeFromStats: z.boolean().default(false),
          hideBalance: z.boolean().default(false),
          icon: z.string().optional(),
          color: z.string().default("#111318"),
          iconBg: z.string().max(24).optional().nullable(),
        })
        .parse(body);

      const profile = await assertOwnedProfile(owner.id, input.profileId);
      if (!profile) return jsonError("Financial profile not found.", 404);

      const res = await runIdempotent("account.create", async () => {
        const [created] = await db!
          .insert(accounts)
          .values({
            profileId: profile.id,
            accountGroupId: input.accountGroupId ?? null,
            name: input.name,
            type: input.type,
            currency: input.currency,
            openingBalance: String(input.openingBalance),
            creditLimit: input.creditLimit != null ? String(input.creditLimit) : null,
            statementDay: input.statementDay ?? null,
            dueDay: input.dueDay ?? null,
            statementClosingDay: input.statementClosingDay ?? null,
            bankName: input.bankName ?? null,
            accountReference: input.accountReference ?? null,
            openedOn: input.openedOn ?? null,
            interestEnabled: input.interestEnabled,
            annualInterestRate: input.annualInterestRate != null ? String(input.annualInterestRate) : null,
            interestCalcMethod: input.interestCalcMethod ?? "daily_balance",
            interestPaymentFrequency: input.interestPaymentFrequency ?? "monthly",
            interestPaymentDay: input.interestPaymentDay ?? null,
            minimumBalance: input.minimumBalance != null ? String(input.minimumBalance) : null,
            lowBalanceThreshold: input.lowBalanceThreshold != null ? String(input.lowBalanceThreshold) : null,
            balanceAlertsEnabled: input.balanceAlertsEnabled,
            includeInNetWorth: input.includeInNetWorth,
            excludeFromAnalytics: input.excludeFromAnalytics,
            label: input.label ?? null,
            notes: input.notes ?? null,
            excludeFromStats: input.excludeFromStats,
            hideBalance: input.hideBalance,
            icon: input.icon?.trim() || getDefaultAccountIconName(input.type),
            color: input.color,
            iconBg: input.iconBg ?? null,
          })
          .returning();

        return {
          body: {
            account: {
              ...created,
              openingBalance: Number(created.openingBalance),
              creditLimit: created.creditLimit !== null ? Number(created.creditLimit) : null,
              balance: Number(created.openingBalance),
            },
          },
          recordId: created.id,
        };
      });

      if (!res.deduplicated) emitSync("account.create");
      return NextResponse.json(res.body);
    }

    if (action === "account.update") {
      const input = z
        .object({
          id: z.string().uuid().optional(),
          accountId: z.string().uuid().optional(),
          name: z.string().min(1).max(80).optional(),
          type: accountTypeSchema.optional(),
          openingBalance: z.number().finite().optional(),
          label: z.string().max(60).optional().nullable(),
          notes: z.string().max(400).optional().nullable(),
          excludeFromStats: z.boolean().optional(),
          excludeFromAnalytics: z.boolean().optional(),
          includeInNetWorth: z.boolean().optional(),
          hideBalance: z.boolean().optional(),
          isArchived: z.boolean().optional(),
          icon: z.string().optional(),
          color: z.string().optional(),
          iconBg: z.string().max(24).optional().nullable(),
          bankName: z.string().max(120).optional().nullable(),
          accountReference: z.string().max(80).optional().nullable(),
          openedOn: z.string().optional().nullable(),
          interestEnabled: z.boolean().optional(),
          annualInterestRate: z.number().min(0).max(100).optional().nullable(),
          interestCalcMethod: z.enum(["simple", "compound_monthly", "compound_quarterly", "daily_balance"]).optional().nullable(),
          interestPaymentFrequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).optional().nullable(),
          interestPaymentDay: z.number().int().min(1).max(31).optional().nullable(),
          minimumBalance: z.number().min(0).optional().nullable(),
          lowBalanceThreshold: z.number().min(0).optional().nullable(),
          balanceAlertsEnabled: z.boolean().optional(),
          creditLimit: z.number().finite().positive().optional().nullable(),
          statementDay: z.number().int().min(1).max(31).optional().nullable(),
          dueDay: z.number().int().min(1).max(31).optional().nullable(),
          statementClosingDay: z.number().int().min(1).max(31).optional().nullable(),
        })
        .parse(body);

      const targetId = input.id ?? input.accountId;
      if (!targetId) return jsonError("Account id is required.");
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(accounts)
        .where(and(eq(accounts.id, targetId), inArray(accounts.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Account not found.", 404);

      const [updated] = await db
        .update(accounts)
        .set({
          name: input.name ?? existing.name,
          type: input.type ?? existing.type,
          openingBalance: input.openingBalance !== undefined ? String(input.openingBalance) : existing.openingBalance,
          label: input.label !== undefined ? input.label : existing.label,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          excludeFromStats: input.excludeFromStats ?? existing.excludeFromStats,
          excludeFromAnalytics: input.excludeFromAnalytics ?? existing.excludeFromAnalytics,
          includeInNetWorth: input.includeInNetWorth ?? existing.includeInNetWorth,
          hideBalance: input.hideBalance ?? existing.hideBalance,
          isArchived: input.isArchived ?? existing.isArchived,
          icon: input.icon ?? existing.icon,
          color: input.color ?? existing.color,
          iconBg: input.iconBg !== undefined ? input.iconBg : existing.iconBg,
          bankName: input.bankName !== undefined ? input.bankName : existing.bankName,
          accountReference: input.accountReference !== undefined ? input.accountReference : existing.accountReference,
          openedOn: input.openedOn !== undefined ? input.openedOn : existing.openedOn,
          interestEnabled: input.interestEnabled ?? existing.interestEnabled,
          annualInterestRate: input.annualInterestRate !== undefined ? (input.annualInterestRate != null ? String(input.annualInterestRate) : null) : existing.annualInterestRate,
          interestCalcMethod: input.interestCalcMethod !== undefined ? input.interestCalcMethod : existing.interestCalcMethod,
          interestPaymentFrequency: input.interestPaymentFrequency !== undefined ? input.interestPaymentFrequency : existing.interestPaymentFrequency,
          interestPaymentDay: input.interestPaymentDay !== undefined ? input.interestPaymentDay : existing.interestPaymentDay,
          minimumBalance: input.minimumBalance !== undefined ? (input.minimumBalance != null ? String(input.minimumBalance) : null) : existing.minimumBalance,
          lowBalanceThreshold: input.lowBalanceThreshold !== undefined ? (input.lowBalanceThreshold != null ? String(input.lowBalanceThreshold) : null) : existing.lowBalanceThreshold,
          balanceAlertsEnabled: input.balanceAlertsEnabled ?? existing.balanceAlertsEnabled,
          creditLimit: input.creditLimit !== undefined ? (input.creditLimit != null ? String(input.creditLimit) : null) : existing.creditLimit,
          statementDay: input.statementDay !== undefined ? input.statementDay : existing.statementDay,
          dueDay: input.dueDay !== undefined ? input.dueDay : existing.dueDay,
          statementClosingDay: input.statementClosingDay !== undefined ? input.statementClosingDay : existing.statementClosingDay,
          updatedAt: new Date(),
        })
        .where(eq(accounts.id, existing.id))
        .returning();

      emitSync("account.update");
      return NextResponse.json({ account: updated });
    }

    if (action === "account.updateInterestRate") {
      const input = z.object({
        accountId: z.string().uuid(),
        newRate: z.number().min(0).max(100),
        effectiveDate: z.string(),
        notes: z.string().max(240).optional().nullable(),
      }).parse(body);

      const ownedIds = await getOwnedProfileIds(owner.id);
      const [acc] = await db.select().from(accounts).where(and(eq(accounts.id, input.accountId), inArray(accounts.profileId, ownedIds))).limit(1);
      if (!acc) return jsonError("Account not found.", 404);

      const prevRate = Number(acc.annualInterestRate ?? 0);
      await db.transaction(async (tx) => {
        await tx.insert(accountInterestRateHistory).values({
          accountId: acc.id,
          previousRate: String(prevRate),
          newRate: String(input.newRate),
          effectiveDate: input.effectiveDate,
          notes: input.notes ?? null,
        });
        await tx.update(accounts).set({ annualInterestRate: String(input.newRate), interestEnabled: true, updatedAt: new Date() }).where(eq(accounts.id, acc.id));
      });
      emitSync("account.updateInterestRate");
      return NextResponse.json({ updated: true });
    }

    if (action === "account.recordInterest") {
      const input = z.object({
        accountId: z.string().uuid(),
        amount: z.number().positive(),
        occurredAt: z.string().optional(),
        note: z.string().max(240).optional(),
      }).parse(body);

      const ownedIds = await getOwnedProfileIds(owner.id);
      const [acc] = await db.select().from(accounts).where(and(eq(accounts.id, input.accountId), inArray(accounts.profileId, ownedIds))).limit(1);
      if (!acc) return jsonError("Account not found.", 404);

      const dateObj = input.occurredAt ? new Date(input.occurredAt) : new Date();
      const txRow = await db.transaction(async (tx) => {
        const [record] = await tx.insert(transactions).values({
          profileId: acc.profileId,
          accountId: acc.id,
          kind: "income",
          transactionType: "income",
          status: "cleared",
          amount: String(input.amount),
          currency: acc.currency,
          description: input.note?.trim() || `Bank interest credited (${acc.name})`,
          payee: acc.bankName ?? acc.name,
          occurredAt: dateObj,
        }).returning();
        await tx.insert(ledgerEntries).values({
          profileId: acc.profileId,
          accountId: acc.id,
          transactionId: record.id,
          amount: String(input.amount),
          currency: acc.currency,
          occurredAt: dateObj,
        });
        return record;
      });
      emitSync("account.recordInterest");
      return NextResponse.json({ transaction: txRow });
    }

    if (action === "account.delete") {
      const input = z
        .object({
          accountId: z.string().uuid(),
          reassignToAccountId: z.string().uuid().optional().nullable(),
        })
        .parse(body);

      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(accounts)
        .where(and(eq(accounts.id, input.accountId), inArray(accounts.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Account not found.", 404);

      const [txCountRow, trCountRow, refCountRow] = await Promise.all([
        db.select({ c: sql<number>`count(*)` }).from(transactions).where(eq(transactions.accountId, existing.id)),
        db
          .select({ c: sql<number>`count(*)` })
          .from(transfers)
          .where(or(eq(transfers.sourceAccountId, existing.id), eq(transfers.destinationAccountId, existing.id))),
        db.select({ c: sql<number>`count(*)` }).from(refunds).where(eq(refunds.accountId, existing.id)),
      ]);
      const depTotal = Number(txCountRow[0]?.c ?? 0) + Number(trCountRow[0]?.c ?? 0) + Number(refCountRow[0]?.c ?? 0);

      if (depTotal > 0 && !input.reassignToAccountId) {
        return jsonError(
          `Cannot delete "${existing.name}" because it has ${depTotal} dependent record(s). Reassign them to another account or archive this account instead.`,
          409,
        );
      }

      if (input.reassignToAccountId) {
        if (input.reassignToAccountId === existing.id) return jsonError("Reassignment target must be a different account.");
        const [target] = await db
          .select()
          .from(accounts)
          .where(and(eq(accounts.id, input.reassignToAccountId), inArray(accounts.profileId, ownedIds)))
          .limit(1);
        if (!target) return jsonError("Reassignment target account not found.", 404);

        await db.transaction(async (tx) => {
          await tx.update(transactions).set({ accountId: target.id, profileId: target.profileId }).where(eq(transactions.accountId, existing.id));
          await tx.update(refunds).set({ accountId: target.id, profileId: target.profileId }).where(eq(refunds.accountId, existing.id));
          await tx.update(transfers).set({ sourceAccountId: target.id, sourceProfileId: target.profileId }).where(eq(transfers.sourceAccountId, existing.id));
          await tx.update(transfers).set({ destinationAccountId: target.id, destinationProfileId: target.profileId }).where(eq(transfers.destinationAccountId, existing.id));
          await tx.update(ledgerEntries).set({ accountId: target.id, profileId: target.profileId }).where(eq(ledgerEntries.accountId, existing.id));
          await tx.update(debts).set({ accountId: target.id }).where(eq(debts.accountId, existing.id));
          await tx.update(loans).set({ accountId: target.id }).where(eq(loans.accountId, existing.id));
          await tx.delete(accounts).where(eq(accounts.id, existing.id));
        });
      } else {
        await db.delete(accounts).where(eq(accounts.id, existing.id));
      }

      return NextResponse.json({ deleted: true, accountId: existing.id });
    }

    if (action === "transaction" || action === "transaction.create") {
      const input = z
        .object({
          profileId: z.string().uuid(),
          accountId: z.string().uuid(),
          categoryId: z.string().uuid().optional().nullable(),
          subcategoryId: z.string().uuid().optional().nullable(),
          categoryName: z.string().max(80).optional(),
          kind: z.enum(["income", "expense"]),
          transactionType: z
            .enum([
              "income",
              "expense",
              "transfer",
              "refund",
              "debt_payment",
              "debt_collection",
              "adjustment",
              "investment_buy",
              "investment_sell",
            ])
            .optional(),
          status: z.enum(["draft", "pending", "cleared", "reconciled"]).default("cleared"),
          amount: z.number().positive(),
          currency: z.string().length(3).default("LKR"),
          description: z.string().max(240).default(""),
          payee: z.string().max(120).optional(),
          paymentMethod: z.string().max(60).optional(),
          referenceNumber: z.string().max(80).optional().nullable(),
          note: z.string().max(500).optional(),
          location: z.string().max(160).optional().nullable(),
          occurredAt: z.string(),
          idempotencyKey: z.string().max(120).optional(),
          tags: z.array(z.string().min(1).max(40)).max(20).optional(),
          splits: z
            .array(
              z.object({
                categoryId: z.string().uuid().optional().nullable(),
                amount: z.number().positive(),
                description: z.string().max(160).default(""),
              }),
            )
            .max(50)
            .optional(),
        })
        .parse(body);

      const [joined] = await db
        .select({ account: accounts, profile: financeProfiles })
        .from(accounts)
        .innerJoin(financeProfiles, eq(accounts.profileId, financeProfiles.id))
        .where(
          and(
            eq(accounts.id, input.accountId),
            eq(accounts.profileId, input.profileId),
            eq(financeProfiles.ownerId, owner.id),
          ),
        )
        .limit(1);
      if (!joined) return jsonError("Account or financial profile not found.", 404);
      const { account, profile } = joined;

      if (input.splits?.length) {
        validateTransactionSplits(input.amount, input.splits);
      }

      const occurredAt = new Date(input.occurredAt);
      const res = await runIdempotent("transaction.create", async () => {
        if (input.idempotencyKey) {
          const dup = await db!
            .select()
            .from(transactions)
            .where(and(eq(transactions.profileId, profile.id), eq(transactions.idempotencyKey, input.idempotencyKey)))
            .limit(1);
          if (dup[0]) return { body: { transaction: dup[0], deduplicated: true }, recordId: dup[0].id };
        }

        let resolvedCategoryId = input.categoryId ?? null;
        if (!resolvedCategoryId && input.categoryName) {
          const existingCat = await db!
            .select()
            .from(categories)
            .where(and(eq(categories.profileId, profile.id), eq(categories.kind, input.kind), eq(categories.name, input.categoryName)))
            .limit(1);
          if (existingCat[0]) {
            resolvedCategoryId = existingCat[0].id;
          } else {
            const [createdCat] = await db!
              .insert(categories)
              .values({
                profileId: profile.id,
                name: input.categoryName,
                kind: input.kind,
                icon: getCategoryIconNameFallback(input.categoryName),
                color: "#111318",
              })
              .returning();
            resolvedCategoryId = createdCat.id;
          }
        }

        const record = await db!.transaction(async (tx) => {
          const [row] = await tx
            .insert(transactions)
            .values({
              profileId: profile.id,
              accountId: account.id,
              categoryId: resolvedCategoryId,
              subcategoryId: input.subcategoryId ?? null,
              kind: input.kind,
              transactionType: input.transactionType ?? input.kind,
              status: input.status,
              amount: String(input.amount),
              currency: account.currency,
              description: input.description,
              payee: input.payee ?? null,
              paymentMethod: input.paymentMethod ?? null,
              referenceNumber: input.referenceNumber ?? null,
              note: input.note ?? null,
              location: input.location ?? null,
              occurredAt,
              idempotencyKey: input.idempotencyKey ?? null,
            })
            .returning();

          const signed = input.kind === "income" ? input.amount : -input.amount;
          await tx.insert(ledgerEntries).values({
            profileId: profile.id,
            accountId: account.id,
            transactionId: row.id,
            amount: String(signed),
            currency: account.currency,
            occurredAt,
          });

          if (input.splits?.length) {
            await tx.insert(transactionSplits).values(
              input.splits.map((s) => ({
                transactionId: row.id,
                categoryId: s.categoryId ?? null,
                amount: String(s.amount),
                description: s.description,
              })),
            );
          }

          if (input.tags?.length) {
            const cleanTags = Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean)));
            if (cleanTags.length) {
              const existingLbls = await tx
                .select()
                .from(labels)
                .where(and(eq(labels.profileId, profile.id), inArray(labels.name, cleanTags)));
              const lblByName = new Map(existingLbls.map((l) => [l.name, l.id]));
              const missingTags = cleanTags.filter((name) => !lblByName.has(name));
              if (missingTags.length) {
                const insertedLbls = await tx
                  .insert(labels)
                  .values(missingTags.map((name) => ({ profileId: profile.id, name })))
                  .returning();
                for (const l of insertedLbls) lblByName.set(l.name, l.id);
              }
              await tx
                .insert(transactionLabels)
                .values(
                  cleanTags
                    .map((name) => lblByName.get(name))
                    .filter((labelId): labelId is string => Boolean(labelId))
                    .map((labelId) => ({ transactionId: row.id, labelId })),
                )
                .onConflictDoNothing();
            }
          }

          return row;
        });

        return { body: { transaction: record, deduplicated: false }, recordId: record.id };
      });

      if (!res.deduplicated) emitSync("transaction.create");
      return NextResponse.json(res.body);
    }

    if (action === "transaction.update") {
      const input = z
        .object({
          id: z.string().uuid().optional(),
          transactionId: z.string().uuid().optional(),
          accountId: z.string().uuid().optional(),
          categoryId: z.string().uuid().optional().nullable(),
          subcategoryId: z.string().uuid().optional().nullable(),
          categoryName: z.string().max(80).optional(),
          kind: z.enum(["income", "expense"]).optional(),
          amount: z.number().positive().optional(),
          description: z.string().max(240).optional(),
          payee: z.string().max(120).optional().nullable(),
          paymentMethod: z.string().max(60).optional().nullable(),
          referenceNumber: z.string().max(80).optional().nullable(),
          note: z.string().max(500).optional().nullable(),
          status: z.enum(["draft", "pending", "cleared", "reconciled"]).optional(),
          occurredAt: z.string().optional(),
        })
        .parse(body);

      const targetTxId = input.transactionId ?? input.id;
      if (!targetTxId) return jsonError("Transaction id is required.");
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, targetTxId), inArray(transactions.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Transaction not found.", 404);

      const nextAccountId = input.accountId ?? existing.accountId;
      const [nextAccount] = await db
        .select()
        .from(accounts)
        .where(and(eq(accounts.id, nextAccountId), inArray(accounts.profileId, ownedIds)))
        .limit(1);
      if (!nextAccount) return jsonError("Account not found.", 404);

      const nextKind = input.kind ?? existing.kind;
      const nextAmount = input.amount ?? Number(existing.amount);
      const nextDate = input.occurredAt ? new Date(input.occurredAt) : existing.occurredAt;

      let nextCategoryId = input.categoryId !== undefined ? input.categoryId : existing.categoryId;
      let nextSubcategoryId = input.subcategoryId !== undefined ? input.subcategoryId : existing.subcategoryId;
      if (input.categoryId === undefined && input.categoryName) {
        const existingCat = await db
          .select()
          .from(categories)
          .where(
            and(
              eq(categories.profileId, nextAccount.profileId),
              eq(categories.kind, nextKind),
              sql`lower(trim(${categories.name})) = ${input.categoryName.trim().toLowerCase()}`,
            ),
          )
          .limit(1);
        if (existingCat[0]) {
          if (existingCat[0].parentId) {
            nextCategoryId = existingCat[0].parentId;
            nextSubcategoryId = existingCat[0].id;
          } else {
            nextCategoryId = existingCat[0].id;
            nextSubcategoryId = null;
          }
        } else {
          const [createdCat] = await db
            .insert(categories)
            .values({
              profileId: nextAccount.profileId,
              name: input.categoryName,
              kind: nextKind,
              icon: getCategoryIconNameFallback(input.categoryName),
              color: "#111318",
            })
            .returning();
          nextCategoryId = createdCat.id;
          nextSubcategoryId = null;
        }
      }

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(transactions)
          .set({
            profileId: nextAccount.profileId,
            accountId: nextAccount.id,
            categoryId: nextCategoryId,
            subcategoryId: nextSubcategoryId,
            kind: nextKind,
            amount: String(nextAmount),
            currency: nextAccount.currency,
            description: input.description ?? existing.description,
            payee: input.payee !== undefined ? input.payee : existing.payee,
            paymentMethod: input.paymentMethod !== undefined ? input.paymentMethod : existing.paymentMethod,
            referenceNumber: input.referenceNumber !== undefined ? input.referenceNumber : existing.referenceNumber,
            note: input.note !== undefined ? input.note : existing.note,
            status: input.status ?? existing.status,
            occurredAt: nextDate,
            updatedAt: new Date(),
          })
          .where(eq(transactions.id, existing.id))
          .returning();

        const signed = nextKind === "income" ? nextAmount : -nextAmount;
        await tx
          .update(ledgerEntries)
          .set({
            profileId: nextAccount.profileId,
            accountId: nextAccount.id,
            amount: String(signed),
            currency: nextAccount.currency,
            occurredAt: nextDate,
          })
          .where(eq(ledgerEntries.transactionId, existing.id));

        return row;
      });

      await recordAudit(owner.id, updated.profileId, "transaction.update", "transaction", updated.id, { amount: updated.amount });
      emitSync("transaction.update");
      return NextResponse.json({ transaction: updated });
    }

    if (action === "transaction.duplicate") {
      const input = z.object({ id: z.string().uuid().optional(), transactionId: z.string().uuid().optional() }).parse(body);
      const targetTxId = input.transactionId ?? input.id;
      if (!targetTxId) return jsonError("Transaction id is required.");
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, targetTxId), inArray(transactions.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Transaction not found.", 404);

      const nowDate = new Date();
      const copy = await db.transaction(async (tx) => {
        const [record] = await tx
          .insert(transactions)
          .values({
            profileId: existing.profileId,
            accountId: existing.accountId,
            categoryId: existing.categoryId,
            subcategoryId: existing.subcategoryId,
            kind: existing.kind,
            transactionType: existing.transactionType,
            status: "cleared",
            amount: existing.amount,
            currency: existing.currency,
            description: existing.description,
            payee: existing.payee,
            paymentMethod: existing.paymentMethod,
            note: existing.note,
            clonedFromId: existing.id,
            occurredAt: nowDate,
          })
          .returning();

        const signed = existing.kind === "income" ? Number(existing.amount) : -Number(existing.amount);
        await tx.insert(ledgerEntries).values({
          profileId: existing.profileId,
          accountId: existing.accountId,
          transactionId: record.id,
          amount: String(signed),
          currency: existing.currency,
          occurredAt: nowDate,
        });
        return record;
      });

      return NextResponse.json({ transaction: copy });
    }

    if (action === "transaction.delete") {
      const input = z.object({ id: z.string().uuid().optional(), transactionId: z.string().uuid().optional() }).parse(body);
      const targetTxId = input.transactionId ?? input.id;
      if (!targetTxId) return jsonError("Transaction id is required.");
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, targetTxId), inArray(transactions.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Transaction not found.", 404);

      await db.transaction(async (tx) => {
        await tx
          .update(transactions)
          .set({ isDeleted: true, deletedAt: new Date(), updatedAt: new Date() })
          .where(eq(transactions.id, existing.id));
        await tx.delete(ledgerEntries).where(eq(ledgerEntries.transactionId, existing.id));
        await tx.insert(deletedRecords).values({
          profileId: existing.profileId,
          entityType: "transaction",
          entityId: existing.id,
          snapshot: existing,
        });
      });

      await recordAudit(owner.id, existing.profileId, "transaction.delete", "transaction", existing.id, { description: existing.description });
      emitSync("transaction.delete");
      return NextResponse.json({ deleted: true, transactionId: existing.id });
    }

    if (action === "transaction.restore") {
      const input = z.object({ id: z.string().uuid().optional(), transactionId: z.string().uuid().optional() }).parse(body);
      const targetTxId = input.transactionId ?? input.id;
      if (!targetTxId) return jsonError("Transaction id is required.");
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [existing] = await db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, targetTxId), inArray(transactions.profileId, ownedIds)))
        .limit(1);
      if (!existing) return jsonError("Transaction not found.", 404);

      await db.transaction(async (tx) => {
        await tx
          .update(transactions)
          .set({ isDeleted: false, deletedAt: null, updatedAt: new Date() })
          .where(eq(transactions.id, existing.id));

        const signed = existing.kind === "income" ? Number(existing.amount) : -Number(existing.amount);
        await tx.insert(ledgerEntries).values({
          profileId: existing.profileId,
          accountId: existing.accountId,
          transactionId: existing.id,
          amount: String(signed),
          currency: existing.currency,
          occurredAt: existing.occurredAt,
        });

        await tx
          .update(deletedRecords)
          .set({ restoredAt: new Date() })
          .where(and(eq(deletedRecords.entityId, existing.id), isNull(deletedRecords.restoredAt)));
      });

      return NextResponse.json({ restored: true, transactionId: existing.id });
    }

    if (action === "transaction.bulkUpdate") {
      const input = z.object({
        transactionIds: z.array(z.string().uuid()).min(1).max(500),
        status: z.enum(["draft", "pending", "cleared", "reconciled"]).optional(),
        categoryId: z.string().uuid().optional(),
        subcategoryId: z.string().uuid().optional().nullable(),
      }).parse(body);
      const ownedIds = await getOwnedProfileIds(owner.id);
      const updateSet: Record<string, unknown> = { updatedAt: new Date() };
      if (input.status) updateSet.status = input.status;
      if (input.categoryId) updateSet.categoryId = input.categoryId;
      if (input.subcategoryId !== undefined) updateSet.subcategoryId = input.subcategoryId;

      await db
        .update(transactions)
        .set(updateSet)
        .where(and(inArray(transactions.id, input.transactionIds), inArray(transactions.profileId, ownedIds)));

      emitSync("transaction.bulkUpdate");
      return NextResponse.json({ updated: input.transactionIds.length });
    }

    if (action === "refund.create") {
      const input = z.object({
        originalTransactionId: z.string().uuid(),
        accountId: z.string().uuid().optional(),
        amount: z.number().positive(),
        reason: z.string().max(240).default("Refund"),
        occurredAt: z.string(),
      }).parse(body);

      const ownedIds = await getOwnedProfileIds(owner.id);
      const [orig] = await db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, input.originalTransactionId), inArray(transactions.profileId, ownedIds)))
        .limit(1);
      if (!orig) return jsonError("Original transaction not found.", 404);

      const priorRefunds = await db.select().from(refunds).where(eq(refunds.originalTransactionId, orig.id));
      validateRefundAmount(
        { id: orig.id, kind: orig.kind, amount: Number(orig.amount), isDeleted: orig.isDeleted },
        priorRefunds.map((r) => ({ originalTransactionId: r.originalTransactionId, amount: Number(r.amount) })),
        input.amount,
      );

      const targetAccountId = input.accountId ?? orig.accountId;
      const [account] = await db
        .select()
        .from(accounts)
        .where(and(eq(accounts.id, targetAccountId), inArray(accounts.profileId, ownedIds)))
        .limit(1);
      if (!account) return jsonError("Refund destination account not found.", 404);

      const occurredAt = new Date(input.occurredAt);
      const res = await runIdempotent("refund.create", async () => {
        const created = await db!.transaction(async (tx) => {
          const [refundRow] = await tx
            .insert(refunds)
            .values({
              profileId: orig.profileId,
              originalTransactionId: orig.id,
              accountId: account.id,
              amount: String(input.amount),
              currency: account.currency,
              reason: input.reason,
              occurredAt,
            })
            .returning();

          await tx.insert(ledgerEntries).values({
            profileId: account.profileId,
            accountId: account.id,
            refundId: refundRow.id,
            amount: String(input.amount),
            currency: account.currency,
            occurredAt,
          });

          return refundRow;
        });
        return { body: { refund: created }, recordId: created.id };
      });

      if (!res.deduplicated) emitSync("refund.create");
      return NextResponse.json(res.body);
    }

    if (action === "transfer" || action === "transfer.create") {
      const input = z.object({
        sourceAccountId: z.string().uuid(),
        destinationAccountId: z.string().uuid(),
        sourceAmount: z.number().positive(),
        destinationAmount: z.number().positive(),
        fee: z.number().min(0).default(0),
        exchangeRate: z.number().positive().default(1),
        purpose: z.enum(["own_account", "owner_contribution", "owner_draw", "savings_movement", "credit_card_payment", "cash_withdrawal", "external_wallet"]).default("own_account"),
        referenceNumber: z.string().max(80).optional().nullable(),
        note: z.string().max(240).optional(),
        occurredAt: z.string(),
      }).parse(body);

      if (input.sourceAccountId === input.destinationAccountId) {
        return jsonError("Choose two different accounts.");
      }

      const pairRows = await db
        .select({ account: accounts })
        .from(accounts)
        .innerJoin(financeProfiles, eq(accounts.profileId, financeProfiles.id))
        .where(
          and(
            inArray(accounts.id, [input.sourceAccountId, input.destinationAccountId]),
            eq(financeProfiles.ownerId, owner.id),
          ),
        );

      const source = pairRows.find((r) => r.account.id === input.sourceAccountId)?.account;
      const destination = pairRows.find((r) => r.account.id === input.destinationAccountId)?.account;
      if (!source || !destination) return jsonError("One of the selected accounts was not found.", 404);

      const movements = buildTransferLedgerMovements({
        sourceProfileId: source.profileId,
        destinationProfileId: destination.profileId,
        sourceAccountId: source.id,
        destinationAccountId: destination.id,
        sourceAmount: input.sourceAmount,
        destinationAmount: input.destinationAmount,
        sourceCurrency: source.currency,
        destinationCurrency: destination.currency,
        exchangeRate: input.exchangeRate,
        fee: input.fee,
        purpose: input.purpose,
        note: input.note,
        occurredAt: input.occurredAt,
      });

      const occurredAt = new Date(input.occurredAt);
      const res = await runIdempotent("transfer.create", async () => {
        const record = await db!.transaction(async (tx) => {
          const [t] = await tx
            .insert(transfers)
            .values({
              sourceProfileId: source.profileId,
              destinationProfileId: destination.profileId,
              sourceAccountId: source.id,
              destinationAccountId: destination.id,
              sourceAmount: String(input.sourceAmount),
              destinationAmount: String(input.destinationAmount),
              sourceCurrency: source.currency,
              destinationCurrency: destination.currency,
              exchangeRate: String(input.exchangeRate),
              fee: String(input.fee),
              purpose: input.purpose,
              referenceNumber: input.referenceNumber ?? null,
              note: input.note ?? null,
              occurredAt,
            })
            .returning();

          await tx.insert(ledgerEntries).values([
            { profileId: movements.sourceEntry.profileId, accountId: movements.sourceEntry.accountId, transferId: t.id, amount: movements.sourceEntry.amount, currency: movements.sourceEntry.currency, occurredAt },
            { profileId: movements.destinationEntry.profileId, accountId: movements.destinationEntry.accountId, transferId: t.id, amount: movements.destinationEntry.amount, currency: movements.destinationEntry.currency, occurredAt },
          ]);

          return t;
        });
        return { body: { transfer: record }, recordId: record.id };
      });

      if (!res.deduplicated) emitSync("transfer.create");
      return NextResponse.json(res.body);
    }

    if (action === "person.create") {
      const input = z.object({
        name: z.string().min(1).max(120),
        relationship: relationshipSchema.default("friend"),
        phone: z.string().max(40).optional().nullable(),
        email: z.string().max(120).optional().nullable(),
        address: z.string().max(240).optional().nullable(),
        avatarUrl: z.string().max(300).optional().nullable(),
        notes: z.string().max(400).optional().nullable(),
      }).parse(body);

      const res = await runIdempotent("person.create", async () => {
        const [created] = await db!
          .insert(people)
          .values({ ownerId: owner.id, name: input.name, relationship: input.relationship, phone: input.phone ?? null, email: input.email ?? null, address: input.address ?? null, avatarUrl: input.avatarUrl ?? null, notes: input.notes ?? null })
          .returning();
        return { body: { person: created }, recordId: created.id };
      });
      if (!res.deduplicated) emitSync("person.create");
      return NextResponse.json(res.body);
    }

    if (action === "person.update") {
      const input = z.object({
        id: z.string().uuid().optional(),
        personId: z.string().uuid().optional(),
        name: z.string().min(1).max(120).optional(),
        relationship: relationshipSchema.optional(),
        phone: z.string().max(40).optional().nullable(),
        email: z.string().max(120).optional().nullable(),
        address: z.string().max(240).optional().nullable(),
        avatarUrl: z.string().max(300).optional().nullable(),
        notes: z.string().max(400).optional().nullable(),
        isArchived: z.boolean().optional(),
      }).parse(body);

      const targetId = input.id ?? input.personId;
      if (!targetId) return jsonError("Person id is required.");
      const [existing] = await db.select().from(people).where(and(eq(people.id, targetId), eq(people.ownerId, owner.id))).limit(1);
      if (!existing) return jsonError("Person not found.", 404);

      const [updated] = await db
        .update(people)
        .set({
          name: input.name ?? existing.name,
          relationship: input.relationship ?? existing.relationship,
          phone: input.phone !== undefined ? input.phone : existing.phone,
          email: input.email !== undefined ? input.email : existing.email,
          address: input.address !== undefined ? input.address : existing.address,
          avatarUrl: input.avatarUrl !== undefined ? input.avatarUrl : existing.avatarUrl,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          isArchived: input.isArchived ?? existing.isArchived,
          updatedAt: new Date(),
        })
        .where(eq(people.id, existing.id))
        .returning();
      emitSync("person.update");
      return NextResponse.json({ person: updated });
    }

    if (action === "person.delete") {
      const input = z.object({ personId: z.string().uuid() }).parse(body);
      const [existing] = await db.select().from(people).where(and(eq(people.id, input.personId), eq(people.ownerId, owner.id))).limit(1);
      if (!existing) return jsonError("Person not found.", 404);

      const [dRows, lRows] = await Promise.all([
        db.select({ c: sql<number>`count(*)` }).from(debts).where(eq(debts.personId, existing.id)),
        db.select({ c: sql<number>`count(*)` }).from(loans).where(eq(loans.personId, existing.id)),
      ]);
      const depCount = Number(dRows[0]?.c ?? 0) + Number(lRows[0]?.c ?? 0);
      if (depCount > 0) return jsonError(`Cannot delete "${existing.name}" because ${depCount} debt/loan record(s) reference them.`, 409);

      await db.delete(people).where(eq(people.id, existing.id));
      return NextResponse.json({ deleted: true, personId: existing.id });
    }

    if (action === "debt.create") {
      const input = z.object({
        profileId: z.string().uuid(),
        personId: z.string().uuid(),
        accountId: z.string().uuid().optional().nullable(),
        description: z.string().max(240).default(""),
        principal: z.number().positive(),
        interestRatePct: z.number().min(0).default(0),
        currency: z.string().length(3).default("LKR"),
        issueDate: z.string(),
        dueDate: z.string().optional().nullable(),
        repaymentSchedule: z.string().max(120).default("Flexible"),
        notes: z.string().max(400).optional().nullable(),
      }).parse(body);

      const profile = await assertOwnedProfile(owner.id, input.profileId);
      if (!profile) return jsonError("Financial profile not found.", 404);
      const [person] = await db.select().from(people).where(and(eq(people.id, input.personId), eq(people.ownerId, owner.id))).limit(1);
      if (!person) return jsonError("Person not found.", 404);

      const res = await runIdempotent("debt.create", async () => {
        const [created] = await db!
          .insert(debts)
          .values({
            profileId: profile.id,
            personId: person.id,
            accountId: input.accountId ?? null,
            description: input.description,
            principal: String(input.principal),
            outstanding: String(input.principal),
            interestRatePct: String(input.interestRatePct),
            currency: input.currency,
            issueDate: input.issueDate,
            dueDate: input.dueDate ?? null,
            repaymentSchedule: input.repaymentSchedule,
            notes: input.notes ?? null,
          })
          .returning();
        return { body: { debt: created }, recordId: created.id };
      });
      if (!res.deduplicated) emitSync("debt.create");
      return NextResponse.json(res.body);
    }

    if (action === "debt.pay" || action === "debt.settle" || action === "debt.forgive") {
      const input = z.object({
        debtId: z.string().uuid(),
        amount: z.number().positive().optional(),
        interestAmount: z.number().min(0).default(0),
        accountId: z.string().uuid().optional().nullable(),
        note: z.string().max(240).optional(),
      }).parse(body);

      const ownedIds = await getOwnedProfileIds(owner.id);
      const [debt] = await db.select().from(debts).where(and(eq(debts.id, input.debtId), inArray(debts.profileId, ownedIds))).limit(1);
      if (!debt) return jsonError("Debt record not found.", 404);

      if (action === "debt.forgive") {
        const [updated] = await db.update(debts).set({ outstanding: "0", status: "forgiven", updatedAt: new Date() }).where(eq(debts.id, debt.id)).returning();
        return NextResponse.json({ debt: updated });
      }

      const payAmount = action === "debt.settle" ? Number(debt.outstanding) : (input.amount ?? 0);
      const { nextOutstanding, nextStatus } = computePaymentApplication(Number(debt.outstanding), payAmount);

      const [updated] = await db.transaction(async (tx) => {
        await tx.insert(debtPayments).values({
          debtId: debt.id,
          accountId: input.accountId ?? debt.accountId ?? null,
          amount: String(payAmount),
          interestAmount: String(input.interestAmount),
          occurredAt: new Date(),
          note: input.note ?? (action === "debt.settle" ? "Full settlement" : null),
        });
        return tx.update(debts).set({ outstanding: String(nextOutstanding), status: nextStatus, updatedAt: new Date() }).where(eq(debts.id, debt.id)).returning();
      });
      return NextResponse.json({ debt: updated });
    }

    if (action === "loan.create") {
      const input = z.object({
        profileId: z.string().uuid(),
        personId: z.string().uuid(),
        accountId: z.string().uuid().optional().nullable(),
        description: z.string().max(240).default(""),
        principal: z.number().positive(),
        interestRatePct: z.number().min(0).default(0),
        currency: z.string().length(3).default("LKR"),
        issueDate: z.string(),
        dueDate: z.string().optional().nullable(),
        repaymentSchedule: z.string().max(120).default("Flexible"),
        notes: z.string().max(400).optional().nullable(),
      }).parse(body);

      const profile = await assertOwnedProfile(owner.id, input.profileId);
      if (!profile) return jsonError("Financial profile not found.", 404);
      const [person] = await db.select().from(people).where(and(eq(people.id, input.personId), eq(people.ownerId, owner.id))).limit(1);
      if (!person) return jsonError("Person not found.", 404);

      const res = await runIdempotent("loan.create", async () => {
        const [created] = await db!
          .insert(loans)
          .values({
            profileId: profile.id,
            personId: person.id,
            accountId: input.accountId ?? null,
            description: input.description,
            principal: String(input.principal),
            outstanding: String(input.principal),
            interestRatePct: String(input.interestRatePct),
            currency: input.currency,
            issueDate: input.issueDate,
            dueDate: input.dueDate ?? null,
            repaymentSchedule: input.repaymentSchedule,
            notes: input.notes ?? null,
          })
          .returning();
        return { body: { loan: created }, recordId: created.id };
      });
      if (!res.deduplicated) emitSync("loan.create");
      return NextResponse.json(res.body);
    }

    if (action === "loan.pay" || action === "loan.settle" || action === "loan.forgive") {
      const input = z.object({
        loanId: z.string().uuid(),
        amount: z.number().positive().optional(),
        interestAmount: z.number().min(0).default(0),
        accountId: z.string().uuid().optional().nullable(),
        note: z.string().max(240).optional(),
      }).parse(body);

      const ownedIds = await getOwnedProfileIds(owner.id);
      const [loan] = await db.select().from(loans).where(and(eq(loans.id, input.loanId), inArray(loans.profileId, ownedIds))).limit(1);
      if (!loan) return jsonError("Loan record not found.", 404);

      if (action === "loan.forgive") {
        const [updated] = await db.update(loans).set({ outstanding: "0", status: "forgiven", updatedAt: new Date() }).where(eq(loans.id, loan.id)).returning();
        return NextResponse.json({ loan: updated });
      }

      const payAmount = action === "loan.settle" ? Number(loan.outstanding) : (input.amount ?? 0);
      const { nextOutstanding, nextStatus } = computePaymentApplication(Number(loan.outstanding), payAmount);

      const [updated] = await db.transaction(async (tx) => {
        await tx.insert(loanRepayments).values({
          loanId: loan.id,
          accountId: input.accountId ?? loan.accountId ?? null,
          amount: String(payAmount),
          interestAmount: String(input.interestAmount),
          occurredAt: new Date(),
          note: input.note ?? (action === "loan.settle" ? "Full settlement" : null),
        });
        return tx.update(loans).set({ outstanding: String(nextOutstanding), status: nextStatus, updatedAt: new Date() }).where(eq(loans.id, loan.id)).returning();
      });
      return NextResponse.json({ loan: updated });
    }

    if (action === "investment.create" || action === "investment.trade") {
      if (action === "investment.create") {
        const input = z.object({
          profileId: z.string().uuid(),
          accountId: z.string().uuid().optional().nullable(),
          symbol: z.string().min(1).max(20),
          name: z.string().min(1).max(100),
          assetType: z.enum(["stock", "etf", "mutual_fund", "crypto", "gold", "bond", "fixed_deposit", "other"]).default("stock"),
          quantity: z.number().min(0).default(0),
          averageCost: z.number().min(0).default(0),
          currentPrice: z.number().min(0).default(0),
          currency: z.string().length(3).default("LKR"),
          notes: z.string().max(300).optional().nullable(),
        }).parse(body);

        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Financial profile not found.", 404);

        const res = await runIdempotent("investment.create", async () => {
          const [created] = await db!
            .insert(investments)
            .values({
              profileId: profile.id,
              accountId: input.accountId ?? null,
              symbol: input.symbol.toUpperCase(),
              name: input.name,
              assetType: input.assetType,
              quantity: String(input.quantity),
              averageCost: String(input.averageCost),
              currentPrice: String(input.currentPrice),
              currency: input.currency,
              notes: input.notes ?? null,
            })
            .returning();
          return { body: { investment: created }, recordId: created.id };
        });
        if (!res.deduplicated) emitSync("investment.create");
        return NextResponse.json(res.body);
      } else {
        const input = z.object({
          investmentId: z.string().uuid(),
          side: z.enum(["buy", "sell"]),
          quantity: z.number().positive(),
          unitPrice: z.number().min(0),
          fee: z.number().min(0).default(0),
          tradeDate: z.string(),
          note: z.string().max(240).optional().nullable(),
        }).parse(body);

        const ownedIds = await getOwnedProfileIds(owner.id);
        const [inv] = await db.select().from(investments).where(and(eq(investments.id, input.investmentId), inArray(investments.profileId, ownedIds))).limit(1);
        if (!inv) return jsonError("Investment holding not found.", 404);

        const prevQty = Number(inv.quantity);
        const prevCost = Number(inv.averageCost);
        let nextQty = prevQty;
        let nextAvg = prevCost;
        let realized = 0;

        if (input.side === "buy") {
          nextQty = prevQty + input.quantity;
          nextAvg = nextQty > 0 ? (prevQty * prevCost + input.quantity * input.unitPrice + input.fee) / nextQty : input.unitPrice;
        } else {
          if (input.quantity > prevQty) return jsonError("Sell quantity exceeds holding quantity.");
          nextQty = prevQty - input.quantity;
          realized = (input.unitPrice - prevCost) * input.quantity - input.fee;
        }

        const [updated] = await db.transaction(async (tx) => {
          await tx.insert(investmentTransactions).values({
            investmentId: inv.id,
            side: input.side,
            quantity: String(input.quantity),
            unitPrice: String(input.unitPrice),
            fee: String(input.fee),
            realizedPnl: String(realized.toFixed(2)),
            tradeDate: new Date(input.tradeDate),
            note: input.note ?? null,
          });
          return tx
            .update(investments)
            .set({ quantity: String(nextQty), averageCost: String(nextAvg.toFixed(4)), currentPrice: String(input.unitPrice), updatedAt: new Date() })
            .where(eq(investments.id, inv.id))
            .returning();
        });
        return NextResponse.json({ investment: updated });
      }
    }

    if (action === "fixedDeposit.create" || action === "fixedDeposit.update" || action === "fixedDeposit.contribute" || action === "fixedDeposit.changeRate" || action === "fixedDeposit.earlyWithdraw") {
      const ownedIds = await getOwnedProfileIds(owner.id);
      if (action === "fixedDeposit.create") {
        const input = z.object({
          profileId: z.string().uuid(),
          linkedAccountId: z.string().uuid().optional().nullable(),
          bankName: z.string().min(1).max(120),
          depositName: z.string().min(1).max(120),
          principalAmount: z.number().min(0),
          currency: z.string().length(3).default("LKR"),
          annualInterestRate: z.number().min(0).max(100),
          startDate: z.string(),
          maturityDate: z.string(),
          tenureMonths: z.number().int().positive().default(12),
          calculationMethod: z.enum(["simple", "compound_monthly", "compound_quarterly", "daily_balance"]).default("compound_monthly"),
          compoundingFrequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).default("monthly"),
          interestPaymentFrequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).default("monthly"),
          isRecurring: z.boolean().default(false),
          monthlyContribution: z.number().min(0).optional().nullable(),
          recurringEndDate: z.string().optional().nullable(),
          targetAmount: z.number().min(0).optional().nullable(),
          documentName: z.string().max(180).optional().nullable(),
          notes: z.string().max(400).optional().nullable(),
        }).parse(body);

        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);

        const res = await runIdempotent("fixedDeposit.create", async () => {
          const [created] = await db!.insert(fixedDeposits).values({
            profileId: profile.id,
            linkedAccountId: input.linkedAccountId ?? null,
            bankName: input.bankName,
            depositName: input.depositName,
            principalAmount: String(input.principalAmount),
            currency: input.currency,
            annualInterestRate: String(input.annualInterestRate),
            startDate: input.startDate,
            maturityDate: input.maturityDate,
            tenureMonths: input.tenureMonths,
            calculationMethod: input.calculationMethod,
            compoundingFrequency: input.compoundingFrequency,
            interestPaymentFrequency: input.interestPaymentFrequency,
            isRecurring: input.isRecurring,
            monthlyContribution: input.monthlyContribution != null ? String(input.monthlyContribution) : null,
            recurringEndDate: input.recurringEndDate ?? null,
            targetAmount: input.targetAmount != null ? String(input.targetAmount) : null,
            documentName: input.documentName ?? null,
            notes: input.notes ?? null,
          }).returning();
          return { body: { fixedDeposit: created }, recordId: created.id };
        });
        if (!res.deduplicated) emitSync("fixedDeposit.create");
        return NextResponse.json(res.body);
      }
      if (action === "fixedDeposit.update") {
        const input = z.object({ id: z.string().uuid(), status: z.enum(["active", "matured", "renewed", "closed_early"]).optional(), notes: z.string().max(400).optional().nullable(), maturityDate: z.string().optional() }).parse(body);
        const [fd] = await db.select().from(fixedDeposits).where(and(eq(fixedDeposits.id, input.id), inArray(fixedDeposits.profileId, ownedIds))).limit(1);
        if (!fd) return jsonError("Fixed deposit not found.", 404);
        const [updated] = await db.update(fixedDeposits).set({ status: input.status ?? fd.status, notes: input.notes !== undefined ? input.notes : fd.notes, maturityDate: input.maturityDate ?? fd.maturityDate, updatedAt: new Date() }).where(eq(fixedDeposits.id, fd.id)).returning();
        emitSync("fixedDeposit.update");
        return NextResponse.json({ fixedDeposit: updated });
      }
      if (action === "fixedDeposit.contribute") {
        const input = z.object({ fixedDepositId: z.string().uuid(), linkedAccountId: z.string().uuid().optional().nullable(), amount: z.number().positive(), contributionDate: z.string(), note: z.string().max(240).optional().nullable() }).parse(body);
        const [fd] = await db.select().from(fixedDeposits).where(and(eq(fixedDeposits.id, input.fixedDepositId), inArray(fixedDeposits.profileId, ownedIds))).limit(1);
        if (!fd) return jsonError("Fixed deposit not found.", 404);
        const [created] = await db.insert(fixedDepositContributions).values({ fixedDepositId: fd.id, linkedAccountId: input.linkedAccountId ?? fd.linkedAccountId ?? null, amount: String(input.amount), contributionDate: input.contributionDate, note: input.note ?? null }).returning();
        emitSync("fixedDeposit.contribute");
        return NextResponse.json({ contribution: created });
      }
      if (action === "fixedDeposit.changeRate") {
        const input = z.object({ fixedDepositId: z.string().uuid(), newRate: z.number().min(0).max(100), effectiveDate: z.string(), notes: z.string().max(240).optional().nullable() }).parse(body);
        const [fd] = await db.select().from(fixedDeposits).where(and(eq(fixedDeposits.id, input.fixedDepositId), inArray(fixedDeposits.profileId, ownedIds))).limit(1);
        if (!fd) return jsonError("Fixed deposit not found.", 404);
        const [created] = await db.transaction(async (tx) => {
          const hist = await tx.insert(fixedDepositRateHistory).values({ fixedDepositId: fd.id, previousRate: fd.annualInterestRate, newRate: String(input.newRate), effectiveDate: input.effectiveDate, notes: input.notes ?? null }).returning();
          await tx.update(fixedDeposits).set({ annualInterestRate: String(input.newRate), updatedAt: new Date() }).where(eq(fixedDeposits.id, fd.id));
          return hist;
        });
        emitSync("fixedDeposit.changeRate");
        return NextResponse.json({ rateChange: created });
      }
      const input = z.object({ fixedDepositId: z.string().uuid(), earlyWithdrawnAt: z.string(), penalty: z.number().min(0).default(0) }).parse(body);
      const [fd] = await db.select().from(fixedDeposits).where(and(eq(fixedDeposits.id, input.fixedDepositId), inArray(fixedDeposits.profileId, ownedIds))).limit(1);
      if (!fd) return jsonError("Fixed deposit not found.", 404);
      const [updated] = await db.update(fixedDeposits).set({ status: "closed_early", earlyWithdrawnAt: input.earlyWithdrawnAt, earlyWithdrawalPenalty: String(input.penalty), updatedAt: new Date() }).where(eq(fixedDeposits.id, fd.id)).returning();
      emitSync("fixedDeposit.earlyWithdraw");
      return NextResponse.json({ fixedDeposit: updated });
    }

    if (action === "attachment.create") {
      const input = z.object({
        profileId: z.string().uuid(),
        transactionId: z.string().uuid().optional().nullable(),
        entityType: z.string().default("transaction"),
        entityId: z.string().optional().nullable(),
        fileName: z.string().min(1).max(180),
        mimeType: z.string().min(1).max(100),
        sizeBytes: z.number().int().positive(),
        storageKey: z.string().min(1),
        thumbnailUrl: z.string().optional().nullable(),
      }).parse(body);
      const profile = await assertOwnedProfile(owner.id, input.profileId);
      if (!profile) return jsonError("Financial profile not found.", 404);
      const res = await runIdempotent("attachment.create", async () => {
        const [created] = await db!.insert(attachments).values({
          profileId: profile.id,
          transactionId: input.transactionId ?? null,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          storageKey: input.storageKey,
          thumbnailUrl: input.thumbnailUrl ?? null,
          uploadStatus: "uploaded",
        }).returning();
        return { body: { attachment: created }, recordId: created.id };
      });
      return NextResponse.json(res.body);
    }

    if (action === "shoppingList.create" || action === "shoppingList.delete" || action === "shoppingItem.add" || action === "shoppingItem.toggle" || action === "shoppingItem.delete") {
      if (action === "shoppingList.create") {
        const input = z.object({ profileId: z.string().uuid(), name: z.string().min(1).max(100), currency: z.string().length(3).default("LKR") }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Financial profile not found.", 404);
        const res = await runIdempotent("shoppingList.create", async () => {
          const [created] = await db!.insert(shoppingLists).values({ profileId: profile.id, name: input.name, currency: input.currency }).returning();
          return { body: { shoppingList: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "shoppingList.delete") {
        const input = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(shoppingListItems).where(eq(shoppingListItems.listId, input.id));
        await db.delete(shoppingLists).where(eq(shoppingLists.id, input.id));
        return NextResponse.json({ deleted: true });
      }
      if (action === "shoppingItem.add") {
        const input = z.object({ listId: z.string().uuid(), name: z.string().min(1).max(120), quantity: z.number().int().positive().default(1), estimatedPrice: z.number().min(0).default(0) }).parse(body);
        const res = await runIdempotent("shoppingItem.add", async () => {
          const [created] = await db!.insert(shoppingListItems).values({ listId: input.listId, name: input.name, quantity: input.quantity, estimatedPrice: String(input.estimatedPrice) }).returning();
          return { body: { item: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "shoppingItem.delete") {
        const input = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(shoppingListItems).where(eq(shoppingListItems.id, input.id));
        return NextResponse.json({ deleted: true });
      }
      const input = z.object({ itemId: z.string().uuid(), isPurchased: z.boolean(), actualPrice: z.number().min(0).optional().nullable() }).parse(body);
      const [updated] = await db
        .update(shoppingListItems)
        .set({ isPurchased: input.isPurchased, actualPrice: input.actualPrice != null ? String(input.actualPrice) : null })
        .where(eq(shoppingListItems.id, input.itemId))
        .returning();
      return NextResponse.json({ item: updated });
    }

    if (action === "warranty.create") {
      const input = z.object({
        profileId: z.string().uuid(),
        productName: z.string().min(1).max(140),
        merchant: z.string().max(120).optional().nullable(),
        purchaseDate: z.string(),
        purchasePrice: z.number().min(0).default(0),
        currency: z.string().length(3).default("LKR"),
        warrantyMonths: z.number().int().min(0).default(12),
        expiryDate: z.string(),
        receiptName: z.string().max(140).optional().nullable(),
        attachmentKey: z.string().max(400).optional().nullable(),
        invoiceReference: z.string().max(100).optional().nullable(),
        notes: z.string().max(400).optional().nullable(),
      }).parse(body);
      const profile = await assertOwnedProfile(owner.id, input.profileId);
      if (!profile) return jsonError("Financial profile not found.", 404);
      const res = await runIdempotent("warranty.create", async () => {
        const [created] = await db!
          .insert(warranties)
          .values({
            profileId: profile.id,
            productName: input.productName,
            merchant: input.merchant ?? null,
            purchaseDate: input.purchaseDate,
            purchasePrice: String(input.purchasePrice),
            currency: input.currency,
            warrantyMonths: input.warrantyMonths,
            expiryDate: input.expiryDate,
            receiptName: input.receiptName ?? null,
            attachmentKey: input.attachmentKey ?? null,
            invoiceReference: input.invoiceReference ?? null,
            notes: input.notes ?? null,
          })
          .returning();
        return { body: { warranty: created }, recordId: created.id };
      });
      return NextResponse.json(res.body);
    }

    if (action === "rule.create" || action === "label.create" || action === "template.create" || action === "template.update" || action === "template.delete" || action === "exchangeRate.create") {
      if (action === "rule.create") {
        const input = z.object({
          profileId: z.string().uuid(),
          name: z.string().min(1).max(100),
          matchPayee: z.string().max(120).optional().nullable(),
          matchKeyword: z.string().max(120).optional().nullable(),
          matchKind: z.enum(["income", "expense"]).optional().nullable(),
          assignCategoryId: z.string().uuid().optional().nullable(),
        }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("rule.create", async () => {
          const [created] = await db!.insert(automaticRules).values({ profileId: profile.id, name: input.name, matchPayee: input.matchPayee ?? null, matchKeyword: input.matchKeyword ?? null, matchKind: input.matchKind ?? null, assignCategoryId: input.assignCategoryId ?? null }).returning();
          return { body: { rule: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "label.create") {
        const input = z.object({ profileId: z.string().uuid(), name: z.string().min(1).max(50), color: z.string().default("#111318"), isProject: z.boolean().default(false) }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("label.create", async () => {
          const [created] = await db!.insert(labels).values({ profileId: profile.id, name: input.name, color: input.color, isProject: input.isProject }).returning();
          return { body: { label: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "template.create") {
        const input = z.object({
          profileId: z.string().uuid(),
          name: z.string().min(1).max(80),
          accountId: z.string().uuid(),
          destinationAccountId: z.string().uuid().optional().nullable(),
          categoryId: z.string().uuid().optional().nullable(),
          subcategoryName: z.string().max(80).optional().nullable(),
          kind: z.enum(["income", "expense"]),
          transactionType: z.enum(["income", "expense", "transfer", "refund", "debt_payment", "debt_collection", "adjustment", "investment_buy", "investment_sell"]).default("expense"),
          amount: z.number().positive().optional().nullable(),
          currency: z.string().length(3).default("LKR"),
          description: z.string().default(""),
          payee: z.string().optional().nullable(),
          paymentMethod: z.string().optional().nullable(),
          tags: z.array(z.string()).default([]),
          icon: z.string().default("bookmark"),
          sortOrder: z.number().int().default(0),
          isFavorite: z.boolean().default(false),
        }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("template.create", async () => {
          const [created] = await db!.insert(transactionTemplates).values({
            profileId: profile.id,
            name: input.name,
            accountId: input.accountId,
            destinationAccountId: input.destinationAccountId ?? null,
            categoryId: input.categoryId ?? null,
            subcategoryName: input.subcategoryName ?? null,
            kind: input.kind,
            transactionType: input.transactionType,
            amount: input.amount != null ? String(input.amount) : null,
            currency: input.currency,
            description: input.description,
            payee: input.payee ?? null,
            paymentMethod: input.paymentMethod ?? null,
            tags: input.tags,
            icon: input.icon,
            sortOrder: input.sortOrder,
            isFavorite: input.isFavorite,
          }).returning();
          return { body: { template: created }, recordId: created.id };
        });
        if (!res.deduplicated) emitSync("template.create");
        return NextResponse.json(res.body);
      }
      if (action === "template.update") {
        const input = z.object({
          id: z.string().uuid(),
          name: z.string().min(1).max(80).optional(),
          accountId: z.string().uuid().optional(),
          destinationAccountId: z.string().uuid().optional().nullable(),
          categoryId: z.string().uuid().optional().nullable(),
          subcategoryName: z.string().max(80).optional().nullable(),
          kind: z.enum(["income", "expense"]).optional(),
          transactionType: z.enum(["income", "expense", "transfer", "refund", "debt_payment", "debt_collection", "adjustment", "investment_buy", "investment_sell"]).optional(),
          amount: z.number().positive().optional().nullable(),
          description: z.string().optional(),
          payee: z.string().optional().nullable(),
          tags: z.array(z.string()).optional(),
          icon: z.string().optional(),
          sortOrder: z.number().int().optional(),
          isFavorite: z.boolean().optional(),
          isArchived: z.boolean().optional(),
        }).parse(body);
        const ownedIds = await getOwnedProfileIds(owner.id);
        const [existing] = await db.select().from(transactionTemplates).where(and(eq(transactionTemplates.id, input.id), inArray(transactionTemplates.profileId, ownedIds))).limit(1);
        if (!existing) return jsonError("Template not found.", 404);
        const [updated] = await db.update(transactionTemplates).set({
          name: input.name ?? existing.name,
          accountId: input.accountId ?? existing.accountId,
          destinationAccountId: input.destinationAccountId !== undefined ? input.destinationAccountId : existing.destinationAccountId,
          categoryId: input.categoryId !== undefined ? input.categoryId : existing.categoryId,
          subcategoryName: input.subcategoryName !== undefined ? input.subcategoryName : existing.subcategoryName,
          kind: input.kind ?? existing.kind,
          transactionType: input.transactionType ?? existing.transactionType,
          amount: input.amount !== undefined ? (input.amount != null ? String(input.amount) : null) : existing.amount,
          description: input.description ?? existing.description,
          payee: input.payee !== undefined ? input.payee : existing.payee,
          tags: input.tags ?? existing.tags,
          icon: input.icon ?? existing.icon,
          sortOrder: input.sortOrder ?? existing.sortOrder,
          isFavorite: input.isFavorite ?? existing.isFavorite,
          isArchived: input.isArchived ?? existing.isArchived,
        }).where(eq(transactionTemplates.id, existing.id)).returning();
        emitSync("template.update");
        return NextResponse.json({ template: updated });
      }
      if (action === "template.delete") {
        const input = z.object({ id: z.string().uuid() }).parse(body);
        const ownedIds = await getOwnedProfileIds(owner.id);
        await db.delete(transactionTemplates).where(and(eq(transactionTemplates.id, input.id), inArray(transactionTemplates.profileId, ownedIds)));
        emitSync("template.delete");
        return NextResponse.json({ deleted: true });
      }
      const input = z.object({ baseCurrency: z.string().length(3), quoteCurrency: z.string().length(3), rate: z.number().positive(), effectiveAt: z.string().optional() }).parse(body);
      const [created] = await db.insert(exchangeRates).values({ baseCurrency: input.baseCurrency.toUpperCase(), quoteCurrency: input.quoteCurrency.toUpperCase(), rate: String(input.rate), effectiveAt: input.effectiveAt ? new Date(input.effectiveAt) : new Date() }).returning();
      return NextResponse.json({ exchangeRate: created });
    }

    if (action === "recurring.create" || action === "recurring.postNow" || action === "budget.create" || action === "bill.create" || action === "bill.markPaid" || action === "subscription.create" || action === "savingsGoal.create" || action === "savingsGoal.contribute" || action === "reconciliation.create") {
      if (action === "recurring.create") {
        const input = z.object({ profileId: z.string().uuid(), accountId: z.string().uuid(), kind: z.enum(["income", "expense"]), amount: z.number().positive(), currency: z.string().length(3).default("LKR"), description: z.string().min(1).max(240), payee: z.string().max(120).optional().nullable(), frequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).default("monthly"), nextRunAt: z.string(), autoPost: z.boolean().default(false) }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("recurring.create", async () => {
          const [created] = await db!.insert(recurrenceRules).values({ profileId: profile.id, accountId: input.accountId, kind: input.kind, amount: String(input.amount), currency: input.currency, description: input.description, payee: input.payee ?? null, frequency: input.frequency, nextRunAt: new Date(input.nextRunAt), autoPost: input.autoPost }).returning();
          return { body: { recurringTransaction: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "recurring.postNow") {
        const input = z.object({ recurringId: z.string().uuid() }).parse(body);
        const ownedIds = await getOwnedProfileIds(owner.id);
        const [rec] = await db.select().from(recurrenceRules).where(and(eq(recurrenceRules.id, input.recurringId), inArray(recurrenceRules.profileId, ownedIds))).limit(1);
        if (!rec) return jsonError("Recurring item not found.", 404);
        const nowDate = new Date();
        const txRow = await db.transaction(async (tx) => {
          const [record] = await tx.insert(transactions).values({ profileId: rec.profileId, accountId: rec.accountId, categoryId: rec.categoryId, kind: rec.kind, transactionType: rec.kind, amount: rec.amount, currency: rec.currency, description: rec.description, payee: rec.payee, isRecurringInstance: true, occurredAt: nowDate }).returning();
          await tx.insert(ledgerEntries).values({ profileId: rec.profileId, accountId: rec.accountId, transactionId: record.id, amount: String(rec.kind === "income" ? Number(rec.amount) : -Number(rec.amount)), currency: rec.currency, occurredAt: nowDate });
          return record;
        });
        return NextResponse.json({ transaction: txRow });
      }
      if (action === "budget.create") {
        const input = z.object({ profileId: z.string().uuid(), categoryId: z.string().uuid().optional().nullable(), name: z.string().min(1).max(80), amount: z.number().positive(), currency: z.string().length(3).default("LKR"), period: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom", "one_time"]).default("monthly"), envelopeMode: z.boolean().default(false), rolloverEnabled: z.boolean().default(false), alertThresholdPct: z.number().int().min(1).max(100).default(80), startsOn: z.string(), endsOn: z.string().optional().nullable() }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("budget.create", async () => {
          const [created] = await db!.insert(budgets).values({ profileId: profile.id, categoryId: input.categoryId ?? null, name: input.name, amount: String(input.amount), currency: input.currency, period: input.period, envelopeMode: input.envelopeMode, rolloverEnabled: input.rolloverEnabled, alertThresholdPct: input.alertThresholdPct, startsOn: input.startsOn, endsOn: input.endsOn ?? null }).returning();
          return { body: { budget: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "bill.create") {
        const input = z.object({ profileId: z.string().uuid(), accountId: z.string().uuid().optional().nullable(), name: z.string().min(1).max(80), payee: z.string().max(120).optional(), amount: z.number().positive(), currency: z.string().length(3).default("LKR"), dueDate: z.string(), frequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).default("monthly") }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("bill.create", async () => {
          const [created] = await db!.insert(bills).values({ profileId: profile.id, accountId: input.accountId ?? null, name: input.name, payee: input.payee ?? null, amount: String(input.amount), currency: input.currency, dueDate: input.dueDate, frequency: input.frequency }).returning();
          return { body: { bill: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "bill.markPaid") {
        const input = z.object({ billId: z.string().uuid(), accountId: z.string().uuid() }).parse(body);
        const ownedIds = await getOwnedProfileIds(owner.id);
        const [bill] = await db.select().from(bills).where(and(eq(bills.id, input.billId), inArray(bills.profileId, ownedIds))).limit(1);
        if (!bill) return jsonError("Bill not found.", 404);
        const [acc] = await db.select().from(accounts).where(and(eq(accounts.id, input.accountId), eq(accounts.profileId, bill.profileId))).limit(1);
        if (!acc) return jsonError("Account not found.", 404);
        const occurredAt = new Date();
        const txRow = await db.transaction(async (tx) => {
          const [record] = await tx.insert(transactions).values({ profileId: bill.profileId, accountId: acc.id, categoryId: bill.categoryId, kind: "expense", transactionType: "expense", amount: bill.amount, currency: acc.currency, description: `Bill: ${bill.name}`, payee: bill.payee ?? bill.name, occurredAt }).returning();
          await tx.insert(ledgerEntries).values({ profileId: bill.profileId, accountId: acc.id, transactionId: record.id, amount: String(-Number(bill.amount)), currency: acc.currency, occurredAt });
          await tx.update(bills).set({ status: "paid", paidTransactionId: record.id }).where(eq(bills.id, bill.id));
          return record;
        });
        return NextResponse.json({ transaction: txRow });
      }
      if (action === "subscription.create") {
        const input = z.object({ profileId: z.string().uuid(), name: z.string().min(1).max(80), vendor: z.string().max(120).optional(), amount: z.number().positive(), currency: z.string().length(3).default("LKR"), billingCycle: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).default("monthly"), nextRenewalDate: z.string() }).parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("subscription.create", async () => {
          const [created] = await db!.insert(subscriptions).values({ profileId: profile.id, name: input.name, vendor: input.vendor ?? null, amount: String(input.amount), currency: input.currency, billingCycle: input.billingCycle, nextRenewalDate: input.nextRenewalDate }).returning();
          return { body: { subscription: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "savingsGoal.create") {
        const input = z
          .object({
            profileId: z.string().uuid(),
            linkedAccountId: z.string().uuid().optional().nullable(),
            name: z.string().min(1).max(80),
            goalCategory: z.string().max(40).optional(),
            isSinkingFund: z.boolean().default(false),
            targetAmount: z.number().positive(),
            currentAmount: z.number().min(0).default(0),
            monthlyTarget: z.number().min(0).optional().nullable(),
            currency: z.string().length(3).default("LKR"),
            targetDate: z.string().optional().nullable(),
            color: z.string().default("#111318"),
          })
          .parse(body);
        const profile = await assertOwnedProfile(owner.id, input.profileId);
        if (!profile) return jsonError("Profile not found.", 404);
        const res = await runIdempotent("savingsGoal.create", async () => {
          const [created] = await db!
            .insert(savingsGoals)
            .values({
              profileId: profile.id,
              linkedAccountId: input.linkedAccountId ?? null,
              name: input.name,
              goalCategory: input.goalCategory ?? "savings",
              isSinkingFund: input.isSinkingFund,
              targetAmount: String(input.targetAmount),
              currentAmount: String(input.currentAmount),
              monthlyTarget: input.monthlyTarget != null ? String(input.monthlyTarget) : null,
              currency: input.currency,
              targetDate: input.targetDate || null,
              color: input.color,
            })
            .returning();
          return { body: { savingsGoal: created }, recordId: created.id };
        });
        return NextResponse.json(res.body);
      }
      if (action === "savingsGoal.contribute") {
        const input = z.object({ goalId: z.string().uuid(), amount: z.number().positive(), note: z.string().max(200).optional() }).parse(body);
        const ownedIds = await getOwnedProfileIds(owner.id);
        const [goal] = await db.select().from(savingsGoals).where(and(eq(savingsGoals.id, input.goalId), inArray(savingsGoals.profileId, ownedIds))).limit(1);
        if (!goal) return jsonError("Goal not found.", 404);
        const nextAmount = Number(goal.currentAmount) + input.amount;
        const [updated] = await db.transaction(async (tx) => {
          await tx.insert(savingsGoalContributions).values({ goalId: goal.id, amount: String(input.amount), note: input.note ?? null });
          return tx.update(savingsGoals).set({ currentAmount: String(nextAmount) }).where(eq(savingsGoals.id, goal.id)).returning();
        });
        return NextResponse.json({ savingsGoal: updated });
      }
      const input = z.object({ accountId: z.string().uuid(), statementClosingBalance: z.number().finite() }).parse(body);
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [account] = await db.select().from(accounts).where(and(eq(accounts.id, input.accountId), inArray(accounts.profileId, ownedIds))).limit(1);
      if (!account) return jsonError("Account not found.", 404);
      const [ledgerSum] = await db.select({ total: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)` }).from(ledgerEntries).where(eq(ledgerEntries.accountId, account.id));
      const ledgerBalance = Number(account.openingBalance) + Number(ledgerSum?.total ?? 0);
      const difference = Number((input.statementClosingBalance - ledgerBalance).toFixed(2));
      const status = difference === 0 ? "balanced" : "discrepancy";
      const [session] = await db.insert(reconciliationSessions).values({ profileId: account.profileId, accountId: account.id, statementClosingBalance: String(input.statementClosingBalance), ledgerBalance: String(ledgerBalance), difference: String(difference), status, reconciledAt: status === "balanced" ? new Date() : null }).returning();
      return NextResponse.json({ reconciliation: session });
    }

    if (action === "import" || action === "import.commit") {
      const input = z.object({
        profileId: z.string().uuid(),
        fileName: z.string().max(255).default("import.csv"),
        transactions: z.array(z.object({ account: z.string().min(1).max(100), category: z.string().max(100), currency: z.string().length(3), amount: z.number().positive(), kind: z.enum(["income", "expense"]), description: z.string().max(240), payee: z.string().max(120), paymentMethod: z.string().max(60), occurredAt: z.string(), externalKey: z.string().max(255).optional() })).max(10000),
        transfers: z.array(z.object({ sourceAccount: z.string().min(1).max(100), destinationAccount: z.string().min(1).max(100), sourceAmount: z.number().positive(), destinationAmount: z.number().positive(), currency: z.string().length(3), occurredAt: z.string(), note: z.string().max(240) })).max(5000),
        skippedRows: z.number().int().min(0).default(0),
      }).parse(body);

      const profile = await assertOwnedProfile(owner.id, input.profileId);
      if (!profile) return jsonError("Financial profile not found.", 404);

      const result = await db.transaction(async (tx) => {
        const [batch] = await tx.insert(importBatches).values({ profileId: profile.id, fileName: input.fileName, sourceFormat: input.fileName.split(".").pop() || "csv", totalRows: input.transactions.length + input.transfers.length * 2 + input.skippedRows, skippedRows: input.skippedRows }).returning();
        const existingAccounts = await tx.select().from(accounts).where(eq(accounts.profileId, profile.id));
        const accountCache = new Map(existingAccounts.map((a) => [`${a.name.toLowerCase()}|${a.currency}`, a]));
        const getAccount = async (name: string, currency: string) => {
          const key = `${name.toLowerCase()}|${currency}`;
          let acc = accountCache.get(key);
          if (!acc) {
            const [created] = await tx.insert(accounts).values({ profileId: profile.id, name, type: "bank", currency, openingBalance: "0", icon: "landmark", color: "#111318" }).returning();
            acc = created;
            accountCache.set(key, acc);
          }
          return acc;
        };
        const existingCategories = await tx.select().from(categories).where(eq(categories.profileId, profile.id));
        const categoryCache = new Map(existingCategories.map((c) => [`${c.kind}:${c.name.toLowerCase()}`, c]));
        let importedCount = 0;

        for (let idx = 0; idx < input.transactions.length; idx++) {
          const row = input.transactions[idx];
          const acc = await getAccount(row.account, row.currency);
          const catKey = `${row.kind}:${row.category.toLowerCase()}`;
          let cat = categoryCache.get(catKey);
          if (!cat) {
            const [createdCat] = await tx
              .insert(categories)
              .values({
                profileId: profile.id,
                name: row.category,
                kind: row.kind,
                icon: getCategoryIconNameFallback(row.category),
                color: "#111318",
              })
              .returning();
            cat = createdCat;
            categoryCache.set(catKey, cat);
          }
          const occurredAt = new Date(row.occurredAt);
          const [record] = await tx.insert(transactions).values({ profileId: profile.id, accountId: acc.id, categoryId: cat.id, kind: row.kind, transactionType: row.kind, amount: String(row.amount), currency: row.currency, description: row.description, payee: row.payee || null, paymentMethod: row.paymentMethod || null, occurredAt, importBatchId: batch.id, externalKey: row.externalKey ?? null }).returning();
          await tx.insert(ledgerEntries).values({ profileId: profile.id, accountId: acc.id, transactionId: record.id, amount: String(row.kind === "income" ? row.amount : -row.amount), currency: row.currency, occurredAt });
          await tx.insert(importRows).values({ batchId: batch.id, rowIndex: idx, rawHash: row.externalKey ?? `${idx}-${row.occurredAt}-${row.amount}`, rawPayload: row, status: "imported" });
          importedCount++;
        }

        let importedTransfers = 0;
        for (const row of input.transfers) {
          const from = await getAccount(row.sourceAccount, row.currency);
          const to = await getAccount(row.destinationAccount, row.currency);
          if (from.id === to.id) continue;
          const occurredAt = new Date(row.occurredAt);
          const [record] = await tx.insert(transfers).values({ sourceProfileId: profile.id, destinationProfileId: profile.id, sourceAccountId: from.id, destinationAccountId: to.id, sourceAmount: String(row.sourceAmount), destinationAmount: String(row.destinationAmount), sourceCurrency: row.currency, destinationCurrency: row.currency, exchangeRate: "1", fee: "0", purpose: "own_account", note: row.note, occurredAt, importBatchId: batch.id }).returning();
          await tx.insert(ledgerEntries).values([
            { profileId: profile.id, accountId: from.id, transferId: record.id, amount: String(-row.sourceAmount), currency: row.currency, occurredAt },
            { profileId: profile.id, accountId: to.id, transferId: record.id, amount: String(row.destinationAmount), currency: row.currency, occurredAt },
          ]);
          importedTransfers++;
        }

        await tx.update(importBatches).set({ importedRows: importedCount + importedTransfers * 2, skippedRows: input.skippedRows }).where(eq(importBatches.id, batch.id));
        return { batchId: batch.id, importedTransactions: importedCount, importedTransfers };
      });
      return NextResponse.json(result);
    }

    if (action === "import.rollback") {
      const input = z.object({ batchId: z.string().uuid() }).parse(body);
      const ownedIds = await getOwnedProfileIds(owner.id);
      const [batch] = await db.select().from(importBatches).where(and(eq(importBatches.id, input.batchId), inArray(importBatches.profileId, ownedIds))).limit(1);
      if (!batch) return jsonError("Import batch not found.", 404);
      if (batch.rolledBackAt) return jsonError("Import batch was already rolled back.");
      await db.transaction(async (tx) => {
        await tx.delete(transactions).where(eq(transactions.importBatchId, batch.id));
        await tx.delete(transfers).where(eq(transfers.importBatchId, batch.id));
        await tx.update(importBatches).set({ rolledBackAt: new Date() }).where(eq(importBatches.id, batch.id));
      });
      return NextResponse.json({ rolledBack: true, batchId: batch.id });
    }

    if (action === "backup.restore") {
      const payload = validateBackupPayload((body as { payload?: unknown }).payload);
      await db.transaction(async (tx) => {
        await tx.delete(financeProfiles).where(eq(financeProfiles.ownerId, owner.id));
        await tx.delete(people).where(eq(people.ownerId, owner.id));

        if (payload.ownerSettings) {
          await tx.insert(ownerSettings).values({ id: "owner", ownerId: owner.id, ...payload.ownerSettings, updatedAt: new Date() }).onConflictDoUpdate({ target: ownerSettings.ownerId, set: { ...payload.ownerSettings, updatedAt: new Date() } });
        }

        const profileMap = new Map<string, string>();
        for (const p of payload.profiles) {
          const [created] = await tx.insert(financeProfiles).values({ ownerId: owner.id, name: p.name, type: p.type, baseCurrency: p.baseCurrency, locale: p.locale ?? "en-LK", timezone: p.timezone ?? "Asia/Colombo", icon: p.icon ?? "wallet", color: p.color, sortOrder: p.sortOrder ?? 0, isArchived: p.isArchived ?? false }).returning();
          profileMap.set(p.id, created.id);
        }

        const personMap = new Map<string, string>();
        for (const per of payload.people) {
          const [created] = await tx.insert(people).values({ ownerId: owner.id, name: per.name, relationship: per.relationship, phone: per.phone ?? null, email: per.email ?? null, notes: per.notes ?? null, isArchived: per.isArchived ?? false }).returning();
          personMap.set(per.id, created.id);
        }

        const accountMap = new Map<string, string>();
        for (const a of payload.accounts) {
          const [created] = await tx.insert(accounts).values({ profileId: profileMap.get(a.profileId)!, name: a.name, type: (a.type as typeof accounts.$inferInsert.type) ?? "bank", currency: a.currency, openingBalance: String(a.openingBalance), creditLimit: a.creditLimit != null ? String(a.creditLimit) : null, statementDay: a.statementDay ?? null, dueDay: a.dueDay ?? null, label: a.label ?? null, notes: a.notes ?? null, excludeFromStats: a.excludeFromStats ?? false, hideBalance: a.hideBalance ?? false, icon: a.icon, color: a.color, sortOrder: a.sortOrder ?? 0, isArchived: a.isArchived ?? false }).returning();
          accountMap.set(a.id, created.id);
        }

        const categoryMap = new Map<string, string>();
        for (const c of payload.categories.filter((x) => !x.parentId)) {
          const [created] = await tx.insert(categories).values({ profileId: profileMap.get(c.profileId)!, name: c.name, description: c.description ?? null, kind: c.kind, nature: c.nature ?? "need", icon: c.icon, iconBg: c.iconBg ?? "#EAF4F0", color: c.color, sortOrder: c.sortOrder ?? 0, isSystem: c.isSystem ?? false, isHidden: c.isHidden ?? false, isArchived: c.isArchived ?? false }).returning();
          categoryMap.set(c.id, created.id);
        }
        for (const c of payload.categories.filter((x) => x.parentId)) {
          const [created] = await tx.insert(categories).values({ profileId: profileMap.get(c.profileId)!, name: c.name, description: c.description ?? null, kind: c.kind, nature: c.nature ?? "need", icon: c.icon, iconBg: c.iconBg ?? "#EAF4F0", color: c.color, parentId: c.parentId ? categoryMap.get(c.parentId) ?? null : null, sortOrder: c.sortOrder ?? 0, isSystem: c.isSystem ?? false, isHidden: c.isHidden ?? false, isArchived: c.isArchived ?? false }).returning();
          categoryMap.set(c.id, created.id);
        }

        const txMap = new Map<string, string>();
        for (const t of payload.transactions) {
          const pid = profileMap.get(t.profileId)!;
          const aid = accountMap.get(t.accountId)!;
          const occurredAt = new Date(t.occurredAt);
          const [created] = await tx.insert(transactions).values({ profileId: pid, accountId: aid, categoryId: t.categoryId ? categoryMap.get(t.categoryId) ?? null : null, subcategoryId: t.subcategoryId ? categoryMap.get(t.subcategoryId) ?? null : null, kind: t.kind, transactionType: t.transactionType ?? t.kind, status: t.status ?? "cleared", amount: String(t.amount), currency: t.currency, description: t.description, payee: t.payee || null, paymentMethod: t.paymentMethod || null, referenceNumber: t.referenceNumber ?? null, note: t.note ?? null, location: t.location ?? null, isRecurringInstance: t.isRecurringInstance ?? false, occurredAt, isArchived: t.isArchived ?? false, isDeleted: t.isDeleted ?? false }).returning();
          txMap.set(t.id, created.id);
          if (!t.isDeleted) {
            await tx.insert(ledgerEntries).values({ profileId: pid, accountId: aid, transactionId: created.id, amount: String(t.kind === "income" ? t.amount : -t.amount), currency: t.currency, occurredAt });
          }
          if (t.splits?.length) {
            await tx.insert(transactionSplits).values(t.splits.map((s) => ({ transactionId: created.id, categoryId: s.categoryId ? categoryMap.get(s.categoryId) ?? null : null, amount: String(s.amount), description: s.description })));
          }
        }

        for (const r of payload.refunds) {
          const pid = profileMap.get(r.profileId)!;
          const aid = accountMap.get(r.accountId)!;
          const occurredAt = new Date(r.occurredAt);
          const [created] = await tx.insert(refunds).values({ profileId: pid, originalTransactionId: txMap.get(r.originalTransactionId)!, accountId: aid, amount: String(r.amount), currency: r.currency, reason: r.reason, occurredAt }).returning();
          await tx.insert(ledgerEntries).values({ profileId: pid, accountId: aid, refundId: created.id, amount: String(r.amount), currency: r.currency, occurredAt });
        }

        for (const tr of payload.transfers) {
          const spid = profileMap.get(tr.sourceProfileId)!;
          const dpid = profileMap.get(tr.destinationProfileId)!;
          const said = accountMap.get(tr.sourceAccountId)!;
          const daid = accountMap.get(tr.destinationAccountId)!;
          const occurredAt = new Date(tr.occurredAt);
          const [created] = await tx.insert(transfers).values({ sourceProfileId: spid, destinationProfileId: dpid, sourceAccountId: said, destinationAccountId: daid, sourceAmount: String(tr.sourceAmount), destinationAmount: String(tr.destinationAmount), sourceCurrency: tr.sourceCurrency, destinationCurrency: tr.destinationCurrency, exchangeRate: String(tr.exchangeRate), fee: String(tr.fee), purpose: tr.purpose ?? "own_account", referenceNumber: tr.referenceNumber ?? null, note: tr.note || null, occurredAt }).returning();
          await tx.insert(ledgerEntries).values([
            { profileId: spid, accountId: said, transferId: created.id, amount: String(-(tr.sourceAmount + tr.fee)), currency: tr.sourceCurrency, occurredAt },
            { profileId: dpid, accountId: daid, transferId: created.id, amount: String(tr.destinationAmount), currency: tr.destinationCurrency, occurredAt },
          ]);
        }

        await tx.insert(backupSnapshots).values({
          ownerId: owner.id,
          label: "Restored Backup",
          version: payload.version,
          checksum: payload.checksum ?? computeDeterministicChecksum(payload),
          recordCount: payload.transactions.length + payload.transfers.length + payload.accounts.length,
          restoreStatus: "restored",
        });
      });
      return NextResponse.json({ restored: true });
    }

    if (action === "budget.update" || action === "budget.delete" || action === "warranty.update" || action === "warranty.delete" || action === "debt.update" || action === "debt.delete" || action === "loan.update" || action === "loan.delete" || action === "investment.update" || action === "investment.delete" || action === "fixedDeposit.update" || action === "fixedDeposit.delete" || action === "bill.update" || action === "bill.delete" || action === "subscription.update" || action === "subscription.delete" || action === "recurring.update" || action === "recurring.delete" || action === "savingsGoal.update" || action === "savingsGoal.delete" || action === "label.update" || action === "label.delete" || action === "rule.update" || action === "rule.delete" || action === "attachment.delete" || action === "transaction.permanentDelete") {
      const ownedIds = await getOwnedProfileIds(owner.id);
      if (action === "budget.update") {
        const input = z.object({ id: z.string().uuid(), name: z.string().min(1).max(100).optional(), amount: z.number().positive().optional(), period: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom", "one_time"]).optional(), categoryId: z.string().uuid().optional().nullable(), rolloverEnabled: z.boolean().optional(), alertThresholdPct: z.number().int().min(10).max(100).optional(), isActive: z.boolean().optional() }).parse(body);
        const [updated] = await db.update(budgets).set({ ...(input.name ? { name: input.name } : {}), ...(input.amount !== undefined ? { amount: String(input.amount) } : {}), ...(input.period ? { period: input.period } : {}), ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}), ...(input.rolloverEnabled !== undefined ? { rolloverEnabled: input.rolloverEnabled } : {}), ...(input.alertThresholdPct !== undefined ? { alertThresholdPct: input.alertThresholdPct } : {}), ...(input.isActive !== undefined ? { isActive: input.isActive } : {}) }).where(and(eq(budgets.id, input.id), inArray(budgets.profileId, ownedIds))).returning();
        return NextResponse.json({ budget: updated });
      }
      if (action === "budget.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(budgets).where(and(eq(budgets.id, id), inArray(budgets.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "warranty.update") {
        const input = z.object({ id: z.string().uuid(), productName: z.string().min(1).optional(), merchant: z.string().optional().nullable(), warrantyMonths: z.number().int().min(0).optional(), expiryDate: z.string().optional(), receiptName: z.string().optional().nullable(), attachmentKey: z.string().optional().nullable(), invoiceReference: z.string().optional().nullable(), notes: z.string().optional().nullable(), isArchived: z.boolean().optional() }).parse(body);
        const { id, ...rest } = input;
        const [updated] = await db.update(warranties).set(rest).where(and(eq(warranties.id, id), inArray(warranties.profileId, ownedIds))).returning();
        return NextResponse.json({ warranty: updated });
      }
      if (action === "warranty.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(warranties).where(and(eq(warranties.id, id), inArray(warranties.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "debt.update") {
        const input = z.object({ id: z.string().uuid(), description: z.string().optional(), principal: z.number().positive().optional(), outstanding: z.number().min(0).optional(), dueDate: z.string().optional().nullable(), repaymentSchedule: z.string().optional(), notes: z.string().optional().nullable() }).parse(body);
        const [updated] = await db.update(debts).set({ ...(input.description !== undefined ? { description: input.description } : {}), ...(input.principal !== undefined ? { principal: String(input.principal) } : {}), ...(input.outstanding !== undefined ? { outstanding: String(input.outstanding) } : {}), ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}), ...(input.repaymentSchedule ? { repaymentSchedule: input.repaymentSchedule } : {}), ...(input.notes !== undefined ? { notes: input.notes } : {}) }).where(and(eq(debts.id, input.id), inArray(debts.profileId, ownedIds))).returning();
        return NextResponse.json({ debt: updated });
      }
      if (action === "debt.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(debts).where(and(eq(debts.id, id), inArray(debts.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "loan.update") {
        const input = z.object({ id: z.string().uuid(), description: z.string().optional(), principal: z.number().positive().optional(), outstanding: z.number().min(0).optional(), dueDate: z.string().optional().nullable(), repaymentSchedule: z.string().optional(), notes: z.string().optional().nullable() }).parse(body);
        const [updated] = await db.update(loans).set({ ...(input.description !== undefined ? { description: input.description } : {}), ...(input.principal !== undefined ? { principal: String(input.principal) } : {}), ...(input.outstanding !== undefined ? { outstanding: String(input.outstanding) } : {}), ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}), ...(input.repaymentSchedule ? { repaymentSchedule: input.repaymentSchedule } : {}), ...(input.notes !== undefined ? { notes: input.notes } : {}) }).where(and(eq(loans.id, input.id), inArray(loans.profileId, ownedIds))).returning();
        return NextResponse.json({ loan: updated });
      }
      if (action === "loan.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(loans).where(and(eq(loans.id, id), inArray(loans.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "investment.update") {
        const input = z.object({ id: z.string().uuid(), name: z.string().optional(), currentPrice: z.number().min(0).optional(), quantity: z.number().min(0).optional(), notes: z.string().optional().nullable() }).parse(body);
        const [updated] = await db.update(investments).set({ ...(input.name ? { name: input.name } : {}), ...(input.currentPrice !== undefined ? { currentPrice: String(input.currentPrice) } : {}), ...(input.quantity !== undefined ? { quantity: String(input.quantity) } : {}), ...(input.notes !== undefined ? { notes: input.notes } : {}) }).where(and(eq(investments.id, input.id), inArray(investments.profileId, ownedIds))).returning();
        return NextResponse.json({ investment: updated });
      }
      if (action === "investment.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(investments).where(and(eq(investments.id, id), inArray(investments.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "fixedDeposit.update") {
        const input = z.object({ id: z.string().uuid(), bankName: z.string().optional(), depositName: z.string().optional(), notes: z.string().optional().nullable(), documentName: z.string().optional().nullable() }).parse(body);
        const { id, ...rest } = input;
        const [updated] = await db.update(fixedDeposits).set(rest).where(and(eq(fixedDeposits.id, id), inArray(fixedDeposits.profileId, ownedIds))).returning();
        return NextResponse.json({ fixedDeposit: updated });
      }
      if (action === "fixedDeposit.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(fixedDeposits).where(and(eq(fixedDeposits.id, id), inArray(fixedDeposits.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "bill.update") {
        const input = z.object({ id: z.string().uuid(), name: z.string().optional(), amount: z.number().positive().optional(), dueDate: z.string().optional() }).parse(body);
        const [updated] = await db.update(bills).set({ ...(input.name ? { name: input.name } : {}), ...(input.amount !== undefined ? { amount: String(input.amount) } : {}), ...(input.dueDate ? { dueDate: input.dueDate } : {}) }).where(and(eq(bills.id, input.id), inArray(bills.profileId, ownedIds))).returning();
        return NextResponse.json({ bill: updated });
      }
      if (action === "bill.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(bills).where(and(eq(bills.id, id), inArray(bills.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "subscription.update") {
        const input = z.object({ id: z.string().uuid(), name: z.string().optional(), amount: z.number().positive().optional(), isActive: z.boolean().optional() }).parse(body);
        const [updated] = await db.update(subscriptions).set({ ...(input.name ? { name: input.name } : {}), ...(input.amount !== undefined ? { amount: String(input.amount) } : {}), ...(input.isActive !== undefined ? { isActive: input.isActive } : {}) }).where(and(eq(subscriptions.id, input.id), inArray(subscriptions.profileId, ownedIds))).returning();
        return NextResponse.json({ subscription: updated });
      }
      if (action === "subscription.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(subscriptions).where(and(eq(subscriptions.id, id), inArray(subscriptions.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "recurring.update") {
        const input = z.object({ id: z.string().uuid(), description: z.string().optional(), amount: z.number().positive().optional(), isActive: z.boolean().optional() }).parse(body);
        const [updated] = await db.update(recurrenceRules).set({ ...(input.description ? { description: input.description } : {}), ...(input.amount !== undefined ? { amount: String(input.amount) } : {}), ...(input.isActive !== undefined ? { isActive: input.isActive } : {}) }).where(and(eq(recurrenceRules.id, input.id), inArray(recurrenceRules.profileId, ownedIds))).returning();
        return NextResponse.json({ recurringTransaction: updated });
      }
      if (action === "recurring.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(recurrenceRules).where(and(eq(recurrenceRules.id, id), inArray(recurrenceRules.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "savingsGoal.update") {
        const input = z
          .object({
            id: z.string().uuid(),
            name: z.string().min(1).max(80).optional(),
            goalCategory: z.string().max(40).optional(),
            isSinkingFund: z.boolean().optional(),
            linkedAccountId: z.string().uuid().optional().nullable(),
            targetAmount: z.number().positive().optional(),
            currentAmount: z.number().min(0).optional(),
            monthlyTarget: z.number().min(0).optional().nullable(),
            targetDate: z.string().optional().nullable(),
            color: z.string().optional(),
          })
          .parse(body);
        const [updated] = await db
          .update(savingsGoals)
          .set({
            ...(input.name ? { name: input.name } : {}),
            ...(input.goalCategory !== undefined ? { goalCategory: input.goalCategory } : {}),
            ...(input.isSinkingFund !== undefined ? { isSinkingFund: input.isSinkingFund } : {}),
            ...(input.linkedAccountId !== undefined ? { linkedAccountId: input.linkedAccountId } : {}),
            ...(input.targetAmount !== undefined ? { targetAmount: String(input.targetAmount) } : {}),
            ...(input.currentAmount !== undefined ? { currentAmount: String(input.currentAmount) } : {}),
            ...(input.monthlyTarget !== undefined ? { monthlyTarget: input.monthlyTarget != null ? String(input.monthlyTarget) : null } : {}),
            ...(input.targetDate !== undefined ? { targetDate: input.targetDate || null } : {}),
            ...(input.color ? { color: input.color } : {}),
          })
          .where(and(eq(savingsGoals.id, input.id), inArray(savingsGoals.profileId, ownedIds)))
          .returning();
        return NextResponse.json({ savingsGoal: updated });
      }
      if (action === "savingsGoal.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(savingsGoals).where(and(eq(savingsGoals.id, id), inArray(savingsGoals.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "label.update") {
        const input = z.object({ id: z.string().uuid(), name: z.string().optional(), color: z.string().optional(), isArchived: z.boolean().optional() }).parse(body);
        const { id, ...rest } = input;
        const [updated] = await db.update(labels).set(rest).where(and(eq(labels.id, id), inArray(labels.profileId, ownedIds))).returning();
        return NextResponse.json({ label: updated });
      }
      if (action === "label.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(labels).where(and(eq(labels.id, id), inArray(labels.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "rule.update") {
        const input = z.object({ id: z.string().uuid(), name: z.string().optional(), isActive: z.boolean().optional() }).parse(body);
        const { id, ...rest } = input;
        const [updated] = await db.update(automaticRules).set(rest).where(and(eq(automaticRules.id, id), inArray(automaticRules.profileId, ownedIds))).returning();
        return NextResponse.json({ rule: updated });
      }
      if (action === "rule.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(automaticRules).where(and(eq(automaticRules.id, id), inArray(automaticRules.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "attachment.delete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(attachments).where(and(eq(attachments.id, id), inArray(attachments.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
      if (action === "transaction.permanentDelete") {
        const { id } = z.object({ id: z.string().uuid() }).parse(body);
        await db.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.isDeleted, true), inArray(transactions.profileId, ownedIds)));
        return NextResponse.json({ deleted: true });
      }
    }

    if (action === "settings.update") {
      const input = z.object({
        defaultCurrency: z.string().length(3).optional(),
        locale: z.string().max(20).optional(),
        timezone: z.string().max(60).optional(),
        dateFormat: z.string().max(30).optional(),
        privacyHideAmounts: z.boolean().optional(),
        autoBackupReminders: z.boolean().optional(),
        sidebarMode: z.enum(["expanded", "collapsed", "hidden"]).optional(),
        dashboardWidgets: z.array(z.object({ id: z.string(), label: z.string(), visible: z.boolean(), enabled: z.boolean().optional(), order: z.number(), size: z.enum(["sm", "md", "lg", "full"]).optional(), layout: z.enum(["compact", "detailed", "chart"]).optional(), range: z.string().optional(), profileId: z.string().optional(), accountId: z.string().optional(), category: z.string().optional() }).passthrough()).optional(),
        uiPreferences: z.object({
          compactDensity: z.boolean().optional(),
          numberFormat: z.enum(["compact", "exact"]).optional(),
          dashboardPreset: z.string().optional(),
          quickEntry: z.object({
            defaultProfileId: z.string().nullable().optional(),
            defaultAccountId: z.string().nullable().optional(),
            favoriteAccountIds: z.array(z.string()).optional(),
            favoriteCategories: z.array(z.string()).optional(),
            recentAccountIds: z.array(z.string()).optional(),
            recentCategories: z.array(z.string()).optional(),
            pinnedTemplateIds: z.array(z.string()).optional(),
          }).passthrough().optional(),
        }).passthrough().optional(),
        notificationPreferences: z.object({ paymentReminders: z.boolean(), budgetAlerts: z.boolean(), lowBalanceAlerts: z.boolean(), debtReminders: z.boolean(), fdMaturityAlerts: z.boolean() }).optional(),
        transferSettings: z.object({
          defaultFromAccountId: z.string().nullable().optional(),
          defaultToAccountId: z.string().nullable().optional(),
          defaultCurrency: z.string().length(3).default("LKR"),
          requireConfirmation: z.boolean().default(true),
          defaultFee: z.number().min(0).default(0),
          showTransfersInMainFeed: z.boolean().default(true),
        }).optional(),
      }).parse(body);

      const [updated] = await db
        .insert(ownerSettings)
        .values({ id: "owner", ownerId: owner.id, ...input, updatedAt: new Date() })
        .onConflictDoUpdate({ target: ownerSettings.ownerId, set: { ...input, updatedAt: new Date() } })
        .returning();
      emitSync("settings.update");
      return NextResponse.json({ ownerSettings: updated });
    }

    return jsonError("Unsupported action.");
  } catch (e) {
    if (e instanceof IdempotencyConflictError) return jsonError(e.message, 409);
    if (e instanceof z.ZodError) return jsonError(e.issues.map((i) => i.message).join(" "));
    return jsonError(e instanceof Error ? e.message : "Unexpected server error.", 500);
  }
}
