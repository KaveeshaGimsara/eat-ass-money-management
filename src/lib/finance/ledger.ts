import type {
  Account,
  Debt,
  FinanceProfile,
  Investment,
  Loan,
  Refund,
  TimeRangePreset,
  Transaction,
  TransactionSplit,
  Transfer,
  TransferPurpose,
} from "./types";

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error("Monetary amount must be a finite number.");
  }
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function roundAmount(amount: number): number {
  return fromCents(toCents(amount));
}

export interface SplitLineInput {
  categoryId?: string | null;
  categoryName?: string;
  labelId?: string | null;
  amount: number;
  description?: string;
}

export function validateTransactionSplits(parentAmount: number, splits: SplitLineInput[]): void {
  if (!splits.length) return;
  const parentCents = toCents(parentAmount);
  if (parentCents <= 0) {
    throw new Error("Parent transaction amount must be greater than zero.");
  }

  let splitSumCents = 0;
  for (const line of splits) {
    const lineCents = toCents(line.amount);
    if (lineCents <= 0) {
      throw new Error("Every split line amount must be greater than zero.");
    }
    splitSumCents += lineCents;
  }

  if (splitSumCents !== parentCents) {
    throw new Error(
      `Split amounts (${fromCents(splitSumCents).toFixed(2)}) must sum exactly to the transaction amount (${fromCents(parentCents).toFixed(2)}).`,
    );
  }
}

export function validateRefundAmount(
  originalTransaction: Pick<Transaction, "id" | "kind" | "amount" | "isDeleted">,
  existingRefunds: Array<Pick<Refund, "originalTransactionId" | "amount">>,
  newRefundAmount: number,
): void {
  if (originalTransaction.isDeleted) {
    throw new Error("Cannot refund a deleted transaction.");
  }
  if (originalTransaction.kind !== "expense") {
    throw new Error("Refunds can only be linked to expense transactions.");
  }
  const newCents = toCents(newRefundAmount);
  if (newCents <= 0) {
    throw new Error("Refund amount must be greater than zero.");
  }

  const originalCents = toCents(originalTransaction.amount);
  const alreadyRefundedCents = existingRefunds
    .filter((r) => r.originalTransactionId === originalTransaction.id)
    .reduce((sum, r) => sum + toCents(r.amount), 0);

  if (alreadyRefundedCents + newCents > originalCents) {
    const remaining = fromCents(Math.max(0, originalCents - alreadyRefundedCents));
    throw new Error(`Refund exceeds remaining refundable amount (${remaining.toFixed(2)}).`);
  }
}

export interface TransferMovementSpec {
  sourceProfileId: string;
  destinationProfileId: string;
  sourceAccountId: string;
  destinationAccountId: string;
  sourceAmount: number;
  destinationAmount: number;
  sourceCurrency: string;
  destinationCurrency: string;
  exchangeRate: number;
  fee: number;
  purpose: TransferPurpose;
  note?: string;
  occurredAt: string;
}

export interface LedgerMovementDraft {
  profileId: string;
  accountId: string;
  amount: string;
  currency: string;
  occurredAt: Date;
}

export function buildTransferLedgerMovements(spec: TransferMovementSpec): {
  sourceEntry: LedgerMovementDraft;
  destinationEntry: LedgerMovementDraft;
} {
  if (spec.sourceAccountId === spec.destinationAccountId) {
    throw new Error("Source and destination accounts must be different.");
  }
  const sourceCents = toCents(spec.sourceAmount);
  const destCents = toCents(spec.destinationAmount);
  const feeCents = toCents(spec.fee);

  if (sourceCents <= 0 || destCents <= 0) {
    throw new Error("Transfer amounts must be greater than zero.");
  }
  if (feeCents < 0) {
    throw new Error("Transfer fee cannot be negative.");
  }
  if (!Number.isFinite(spec.exchangeRate) || spec.exchangeRate <= 0) {
    throw new Error("Exchange rate must be greater than zero.");
  }

  const occurredAt = new Date(spec.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) {
    throw new Error("Transfer date is invalid.");
  }

  const debitCents = -(sourceCents + feeCents);

  return {
    sourceEntry: {
      profileId: spec.sourceProfileId,
      accountId: spec.sourceAccountId,
      amount: fromCents(debitCents).toFixed(2),
      currency: spec.sourceCurrency,
      occurredAt,
    },
    destinationEntry: {
      profileId: spec.destinationProfileId,
      accountId: spec.destinationAccountId,
      amount: fromCents(destCents).toFixed(2),
      currency: spec.destinationCurrency,
      occurredAt,
    },
  };
}

export interface AtomicTransferStore {
  insertTransfer: (spec: TransferMovementSpec) => Promise<{ id: string }>;
  insertLedgerEntry: (entry: LedgerMovementDraft & { transferId: string }) => Promise<void>;
}

export async function executeAtomicTransfer<T extends AtomicTransferStore>(
  runInTransaction: <R>(fn: (tx: T) => Promise<R>) => Promise<R>,
  spec: TransferMovementSpec,
): Promise<{ transferId: string; movements: ReturnType<typeof buildTransferLedgerMovements> }> {
  const movements = buildTransferLedgerMovements(spec);

  return runInTransaction(async (tx) => {
    const created = await tx.insertTransfer(spec);
    await tx.insertLedgerEntry({ ...movements.sourceEntry, transferId: created.id });
    await tx.insertLedgerEntry({ ...movements.destinationEntry, transferId: created.id });
    return { transferId: created.id, movements };
  });
}

export function computeAccountBalance(
  account: Pick<Account, "id" | "openingBalance">,
  transactions: Array<Pick<Transaction, "accountId" | "kind" | "amount" | "isDeleted">>,
  refunds: Array<Pick<Refund, "accountId" | "amount">>,
  transfers: Array<
    Pick<
      Transfer,
      "sourceAccountId" | "destinationAccountId" | "sourceAmount" | "destinationAmount" | "fee" | "isDeleted"
    >
  >,
): number {
  let cents = toCents(account.openingBalance);

  for (const tx of transactions) {
    if (tx.isDeleted || tx.accountId !== account.id) continue;
    cents += tx.kind === "income" ? toCents(tx.amount) : -toCents(tx.amount);
  }

  for (const refund of refunds) {
    if (refund.accountId !== account.id) continue;
    cents += toCents(refund.amount);
  }

  for (const tr of transfers) {
    if (tr.isDeleted) continue;
    if (tr.sourceAccountId === account.id) {
      cents -= toCents(tr.sourceAmount) + toCents(tr.fee);
    }
    if (tr.destinationAccountId === account.id) {
      cents += toCents(tr.destinationAmount);
    }
  }

  return fromCents(cents);
}

export interface AccountDependencySummary {
  transactionCount: number;
  transferCount: number;
  refundCount: number;
  debtCount: number;
  loanCount: number;
  total: number;
}

export function getAccountDependencies(
  accountId: string,
  transactions: Array<Pick<Transaction, "accountId">>,
  transfers: Array<Pick<Transfer, "sourceAccountId" | "destinationAccountId">>,
  refunds: Array<Pick<Refund, "accountId">>,
  debts: Array<Pick<Debt, "accountId">> = [],
  loans: Array<Pick<Loan, "accountId">> = [],
): AccountDependencySummary {
  const transactionCount = transactions.filter((t) => t.accountId === accountId).length;
  const transferCount = transfers.filter(
    (t) => t.sourceAccountId === accountId || t.destinationAccountId === accountId,
  ).length;
  const refundCount = refunds.filter((r) => r.accountId === accountId).length;
  const debtCount = debts.filter((d) => d.accountId === accountId).length;
  const loanCount = loans.filter((l) => l.accountId === accountId).length;

  return {
    transactionCount,
    transferCount,
    refundCount,
    debtCount,
    loanCount,
    total: transactionCount + transferCount + refundCount + debtCount + loanCount,
  };
}

export function getTimeRangeBounds(
  preset: TimeRangePreset,
  customStart?: string,
  customEnd?: string,
  now = new Date(),
): { start: Date | null; end: Date | null } {
  const start = new Date(now);
  const end = new Date(now);

  switch (preset) {
    case "today":
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    case "week": {
      const day = start.getDay();
      start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
      start.setHours(0, 0, 0, 0);
      return { start, end: null };
    }
    case "month":
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      return { start, end: null };
    case "last_month": {
      const s = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const e = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start: s, end: e };
    }
    case "quarter": {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      const s = new Date(now.getFullYear(), qMonth, 1, 0, 0, 0, 0);
      return { start: s, end: null };
    }
    case "year":
      start.setMonth(0, 1);
      start.setHours(0, 0, 0, 0);
      return { start, end: null };
    case "last_year": {
      const s = new Date(now.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
      const e = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
      return { start: s, end: e };
    }
    case "custom":
      return {
        start: customStart ? new Date(`${customStart}T00:00:00`) : null,
        end: customEnd ? new Date(`${customEnd}T23:59:59`) : null,
      };
    case "all":
      return { start: null, end: null };
  }
}

export function getTimeRangeStart(preset: TimeRangePreset, now = new Date()): Date | null {
  return getTimeRangeBounds(preset, undefined, undefined, now).start;
}

export interface ConsolidatedSummaryInput {
  profiles: FinanceProfile[];
  accounts: Account[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  debts?: Debt[];
  loans?: Loan[];
  investments?: Investment[];
  selectedProfileId: string;
  reportingCurrency: string;
  periodStart?: Date | null;
  periodEnd?: Date | null;
}

export interface ConsolidatedSummary {
  visibleProfileIds: string[];
  balanceByCurrency: Record<string, number>;
  creditCardLiabilityByCurrency: Record<string, number>;
  reportingBalance: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  income: number;
  grossExpenses: number;
  refundsTotal: number;
  netExpenses: number;
  netCashFlow: number;
  savingsRate: number;
}

const LIABILITY_ACCOUNT_TYPES = new Set(["credit_card", "loan_account", "mortgage", "overdraft"]);

export const NON_OPERATING_TRANSACTION_TYPES = new Set<string>([
  "transfer",
  "investment_buy",
  "investment_sell",
  "adjustment",
  "debt_collection",
  "debt_payment",
]);

/**
 * Returns true for non-operating ledger movements (balance reconciliations,
 * transfers, debt settlements, and investment buys/sells) that adjust balances
 * without counting toward ordinary operating Income or Expenses.
 */
export function isNonOperatingTransaction(
  txOrType: string | { transactionType?: string | null; txType?: string | null } | null | undefined,
): boolean {
  if (!txOrType) return false;
  const raw =
    typeof txOrType === "string"
      ? txOrType
      : txOrType.transactionType ?? txOrType.txType ?? "";
  return NON_OPERATING_TRANSACTION_TYPES.has(raw.toLowerCase());
}

export function computeConsolidatedSummary(input: ConsolidatedSummaryInput): ConsolidatedSummary {
  const activeProfiles = input.profiles.filter((p) => !p.isArchived);
  const visibleProfileIds =
    input.selectedProfileId === "all" ? activeProfiles.map((p) => p.id) : [input.selectedProfileId];

  const visibleAccounts = input.accounts.filter(
    (a) =>
      !a.isArchived &&
      !a.excludeFromStats &&
      !a.excludeFromAnalytics &&
      visibleProfileIds.includes(a.profileId),
  );
  const excludedAccountIds = new Set(
    input.accounts.filter((a) => a.excludeFromStats || a.excludeFromAnalytics).map((a) => a.id),
  );

  const balanceByCurrencyCents: Record<string, number> = {};
  const ccLiabilityByCurrencyCents: Record<string, number> = {};
  let assetsCents = 0;
  let liabilitiesCents = 0;

  for (const acc of visibleAccounts) {
    const bal = computeAccountBalance(acc, input.transactions, input.refunds, input.transfers);
    const balCents = toCents(bal);
    balanceByCurrencyCents[acc.currency] = (balanceByCurrencyCents[acc.currency] ?? 0) + balCents;

    if (acc.currency === input.reportingCurrency && acc.includeInNetWorth !== false) {
      if (balCents >= 0 && !LIABILITY_ACCOUNT_TYPES.has(acc.type)) {
        assetsCents += balCents;
      } else if (balCents < 0) {
        liabilitiesCents += Math.abs(balCents);
      } else if (LIABILITY_ACCOUNT_TYPES.has(acc.type) && balCents > 0) {
        assetsCents += balCents;
      }
    }

    if (acc.type === "credit_card" && balCents < 0) {
      ccLiabilityByCurrencyCents[acc.currency] =
        (ccLiabilityByCurrencyCents[acc.currency] ?? 0) + Math.abs(balCents);
    }
  }

  for (const inv of input.investments ?? []) {
    if (!visibleProfileIds.includes(inv.profileId) || inv.currency !== input.reportingCurrency) continue;
    assetsCents += toCents(inv.quantity * inv.currentPrice);
  }

  for (const loan of input.loans ?? []) {
    if (!visibleProfileIds.includes(loan.profileId) || loan.currency !== input.reportingCurrency) continue;
    if (loan.status !== "forgiven" && loan.status !== "closed") {
      assetsCents += toCents(loan.outstanding);
    }
  }

  for (const debt of input.debts ?? []) {
    if (!visibleProfileIds.includes(debt.profileId) || debt.currency !== input.reportingCurrency) continue;
    if (debt.status !== "forgiven" && debt.status !== "closed") {
      liabilitiesCents += toCents(debt.outstanding);
    }
  }

  const inPeriod = (iso: string) => {
    const ts = new Date(iso).getTime();
    if (input.periodStart && ts < input.periodStart.getTime()) return false;
    if (input.periodEnd && ts > input.periodEnd.getTime()) return false;
    return true;
  };

  let incomeCents = 0;
  let grossExpenseCents = 0;
  for (const tx of input.transactions) {
    if (tx.isDeleted || tx.isArchived) continue;
    if (excludedAccountIds.has(tx.accountId)) continue;
    if (!visibleProfileIds.includes(tx.profileId)) continue;
    if (tx.currency !== input.reportingCurrency) continue;
    if (!inPeriod(tx.occurredAt)) continue;
    // Investment purchases/sales, transfers, loan principal settlements, & balance adjustments do not inflate ordinary operating income/expense
    if (isNonOperatingTransaction(tx)) {
      continue;
    }

    if (tx.kind === "income") {
      incomeCents += toCents(tx.amount);
    } else {
      grossExpenseCents += toCents(tx.amount);
    }
  }

  let refundsCents = 0;
  for (const refund of input.refunds) {
    if (!visibleProfileIds.includes(refund.profileId)) continue;
    if (refund.currency !== input.reportingCurrency) continue;
    if (!inPeriod(refund.occurredAt)) continue;
    refundsCents += toCents(refund.amount);
  }

  const netExpenseCents = Math.max(0, grossExpenseCents - refundsCents);
  const netCashFlowCents = incomeCents - netExpenseCents;

  const balanceByCurrency = Object.fromEntries(
    Object.entries(balanceByCurrencyCents).map(([c, v]) => [c, fromCents(v)]),
  );
  const creditCardLiabilityByCurrency = Object.fromEntries(
    Object.entries(ccLiabilityByCurrencyCents).map(([c, v]) => [c, fromCents(v)]),
  );

  const income = fromCents(incomeCents);
  const netExpenses = fromCents(netExpenseCents);
  const netCashFlow = fromCents(netCashFlowCents);
  const savingsRate = income > 0 ? Math.max(0, (netCashFlow / income) * 100) : 0;

  return {
    visibleProfileIds,
    balanceByCurrency,
    creditCardLiabilityByCurrency,
    reportingBalance: balanceByCurrency[input.reportingCurrency] ?? 0,
    totalAssets: fromCents(assetsCents),
    totalLiabilities: fromCents(liabilitiesCents),
    netWorth: fromCents(assetsCents - liabilitiesCents),
    income,
    grossExpenses: fromCents(grossExpenseCents),
    refundsTotal: fromCents(refundsCents),
    netExpenses,
    netCashFlow,
    savingsRate,
  };
}

export interface BalanceTrendPoint {
  month: string;
  balance: number;
  income: number;
  expenses: number;
}

export function computeAccountBalanceTrend(
  accounts: Account[],
  transactions: Transaction[],
  refunds: Refund[],
  transfers: Transfer[],
  visibleProfileIds: string[],
  reportingCurrency: string,
  monthsCount = 6,
  now = new Date(),
): BalanceTrendPoint[] {
  const scopedAccounts = accounts.filter(
    (a) =>
      !a.isArchived &&
      !a.excludeFromStats &&
      visibleProfileIds.includes(a.profileId) &&
      a.currency === reportingCurrency,
  );
  const scopedAccountIds = new Set(scopedAccounts.map((a) => a.id));

  const points: BalanceTrendPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
    const label = startOfMonth.toLocaleString("en-US", { month: "short" });

    let balCents = scopedAccounts.reduce((s, a) => s + toCents(a.openingBalance), 0);
    let monthIncomeCents = 0;
    let monthExpenseCents = 0;

    for (const tx of transactions) {
      if (tx.isDeleted || !scopedAccountIds.has(tx.accountId)) continue;
      const dt = new Date(tx.occurredAt);
      if (dt <= endOfMonth) {
        balCents += tx.kind === "income" ? toCents(tx.amount) : -toCents(tx.amount);
      }
      if (dt >= startOfMonth && dt <= endOfMonth) {
        if (tx.kind === "income") monthIncomeCents += toCents(tx.amount);
        else monthExpenseCents += toCents(tx.amount);
      }
    }

    for (const r of refunds) {
      if (!scopedAccountIds.has(r.accountId)) continue;
      const dt = new Date(r.occurredAt);
      if (dt <= endOfMonth) balCents += toCents(r.amount);
    }

    for (const tr of transfers) {
      if (tr.isDeleted) continue;
      const dt = new Date(tr.occurredAt);
      if (dt <= endOfMonth) {
        if (scopedAccountIds.has(tr.sourceAccountId)) {
          balCents -= toCents(tr.sourceAmount) + toCents(tr.fee);
        }
        if (scopedAccountIds.has(tr.destinationAccountId)) {
          balCents += toCents(tr.destinationAmount);
        }
      }
    }

    points.push({
      month: label,
      balance: fromCents(balCents),
      income: fromCents(monthIncomeCents),
      expenses: fromCents(monthExpenseCents),
    });
  }

  return points;
}

export interface TransferSummaryReport {
  totalCount: number;
  sameProfileCount: number;
  crossProfileCount: number;
  totalVolumeByCurrency: Record<string, number>;
  crossProfileVolumeByCurrency: Record<string, number>;
  byPurpose: Array<{ purpose: string; count: number; totalSourceAmount: number }>;
}

export function computeTransferSummary(
  transfers: Transfer[],
  visibleProfileIds: string[],
  periodStart?: Date | null,
): TransferSummaryReport {
  const volumeCents: Record<string, number> = {};
  const crossCents: Record<string, number> = {};
  const purposeMap = new Map<string, { count: number; totalCents: number }>();

  let totalCount = 0;
  let sameProfileCount = 0;
  let crossProfileCount = 0;

  for (const tr of transfers) {
    if (tr.isDeleted) continue;
    if (
      !visibleProfileIds.includes(tr.sourceProfileId) &&
      !visibleProfileIds.includes(tr.destinationProfileId)
    ) {
      continue;
    }
    if (periodStart && new Date(tr.occurredAt) < periodStart) continue;

    totalCount++;
    const isCross = tr.sourceProfileId !== tr.destinationProfileId;
    if (isCross) crossProfileCount++;
    else sameProfileCount++;

    const amtCents = toCents(tr.sourceAmount);
    volumeCents[tr.sourceCurrency] = (volumeCents[tr.sourceCurrency] ?? 0) + amtCents;
    if (isCross) {
      crossCents[tr.sourceCurrency] = (crossCents[tr.sourceCurrency] ?? 0) + amtCents;
    }

    const p = tr.purpose || "own_account";
    const cur = purposeMap.get(p) ?? { count: 0, totalCents: 0 };
    cur.count += 1;
    cur.totalCents += amtCents;
    purposeMap.set(p, cur);
  }

  return {
    totalCount,
    sameProfileCount,
    crossProfileCount,
    totalVolumeByCurrency: Object.fromEntries(
      Object.entries(volumeCents).map(([k, v]) => [k, fromCents(v)]),
    ),
    crossProfileVolumeByCurrency: Object.fromEntries(
      Object.entries(crossCents).map(([k, v]) => [k, fromCents(v)]),
    ),
    byPurpose: [...purposeMap.entries()].map(([purpose, data]) => ({
      purpose,
      count: data.count,
      totalSourceAmount: fromCents(data.totalCents),
    })),
  };
}

export function buildSplitSummary(splits: TransactionSplit[]): string {
  if (!splits.length) return "";
  return splits.map((s) => `${s.categoryName || "Split"}: ${s.amount}`).join(" · ");
}

/**
 * Single-pass O(A + T + R + Tr) balance recomputation across all accounts.
 * Equivalent to calling computeAccountBalance() per account without quadratic scans.
 */
export function computeAllAccountBalances<
  TAcc extends Pick<Account, "id" | "openingBalance"> & { balance?: number },
>(
  accounts: TAcc[],
  transactions: Array<Pick<Transaction, "accountId" | "kind" | "amount" | "isDeleted">>,
  refunds: Array<Pick<Refund, "accountId" | "amount">>,
  transfers: Array<
    Pick<
      Transfer,
      "sourceAccountId" | "destinationAccountId" | "sourceAmount" | "destinationAmount" | "fee" | "isDeleted"
    >
  >,
): Array<TAcc & { balance: number }> {
  const centsMap = new Map<string, number>();
  for (const acc of accounts) {
    centsMap.set(acc.id, toCents(acc.openingBalance));
  }

  for (const tx of transactions) {
    if (tx.isDeleted) continue;
    const prev = centsMap.get(tx.accountId);
    if (prev === undefined) continue;
    centsMap.set(tx.accountId, prev + (tx.kind === "income" ? toCents(tx.amount) : -toCents(tx.amount)));
  }

  for (const refund of refunds) {
    const prev = centsMap.get(refund.accountId);
    if (prev === undefined) continue;
    centsMap.set(refund.accountId, prev + toCents(refund.amount));
  }

  for (const tr of transfers) {
    if (tr.isDeleted) continue;
    const srcPrev = centsMap.get(tr.sourceAccountId);
    if (srcPrev !== undefined) {
      centsMap.set(tr.sourceAccountId, srcPrev - (toCents(tr.sourceAmount) + toCents(tr.fee)));
    }
    const dstPrev = centsMap.get(tr.destinationAccountId);
    if (dstPrev !== undefined) {
      centsMap.set(tr.destinationAccountId, dstPrev + toCents(tr.destinationAmount));
    }
  }

  return accounts.map((acc) => ({
    ...acc,
    balance: fromCents(centsMap.get(acc.id) ?? toCents(acc.openingBalance)),
  }));
}
