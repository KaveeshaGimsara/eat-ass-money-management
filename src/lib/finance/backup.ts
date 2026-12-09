import { z } from "zod";
import { validateTransactionSplits } from "./ledger";
import type {
  Account,
  AccountGroup,
  AutomaticRule,
  Bill,
  Budget,
  Category,
  Debt,
  DebtPayment,
  FinanceProfile,
  Investment,
  InvestmentTransaction,
  Label,
  Loan,
  LoanPayment,
  OwnerSettings,
  Person,
  RecurringTransaction,
  Refund,
  SavingsGoal,
  ShoppingList,
  ShoppingListItem,
  Subscription,
  Transaction,
  TransactionTemplate,
  Transfer,
  Warranty,
} from "./types";

export const BACKUP_FORMAT_VERSION = "3.0-single-owner";

const profileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["personal", "business"]),
  baseCurrency: z.string().length(3).default("LKR"),
  locale: z.string().optional(),
  timezone: z.string().optional(),
  icon: z.string().optional(),
  color: z.string().default("#13845B"),
  sortOrder: z.number().int().optional(),
  isArchived: z.boolean().optional(),
});

const accountGroupSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  sortOrder: z.number().int().default(0),
});

const accountSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  accountGroupId: z.string().nullable().optional(),
  linkedAccountId: z.string().nullable().optional(),
  name: z.string().min(1),
  type: z.string().min(1),
  currency: z.string().length(3),
  openingBalance: z.number().finite(),
  creditLimit: z.number().finite().nullable().optional(),
  statementDay: z.number().int().nullable().optional(),
  dueDay: z.number().int().nullable().optional(),
  label: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  icon: z.string().default("wallet"),
  color: z.string().default("#13845B"),
  iconBg: z.string().nullable().optional(),
  excludeFromStats: z.boolean().optional(),
  hideBalance: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  isArchived: z.boolean().optional(),
});

const categorySchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  kind: z.enum(["income", "expense"]),
  nature: z.enum(["essential", "need", "want"]).nullable().optional(),
  icon: z.string().default("circle"),
  iconBg: z.string().optional(),
  color: z.string().default("#13845B"),
  parentId: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
  isSystem: z.boolean().optional(),
  isHidden: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

const splitSchema = z.object({
  id: z.string().min(1),
  transactionId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  categoryName: z.string().optional(),
  labelId: z.string().nullable().optional(),
  amount: z.number().positive(),
  description: z.string().default(""),
});

const transactionSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  accountId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  subcategoryId: z.string().nullable().optional(),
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
  status: z.enum(["draft", "pending", "cleared", "reconciled"]).optional(),
  amount: z.number().positive(),
  currency: z.string().length(3),
  category: z.string().default("Uncategorised"),
  subcategory: z.string().optional(),
  description: z.string().default(""),
  payee: z.string().default(""),
  paymentMethod: z.string().optional(),
  referenceNumber: z.string().nullable().optional(),
  note: z.string().optional(),
  location: z.string().nullable().optional(),
  isRecurringInstance: z.boolean().optional(),
  occurredAt: z.string().min(1),
  importBatchId: z.string().nullable().optional(),
  externalKey: z.string().nullable().optional(),
  isArchived: z.boolean().optional(),
  isDeleted: z.boolean().optional(),
  deletedAt: z.string().nullable().optional(),
  splits: z.array(splitSchema).optional(),
  tags: z.array(z.string()).optional(),
});

const refundSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  originalTransactionId: z.string().min(1),
  accountId: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().length(3),
  reason: z.string().default(""),
  occurredAt: z.string().min(1),
});

const transferSchema = z.object({
  id: z.string().min(1),
  sourceProfileId: z.string().min(1),
  destinationProfileId: z.string().min(1),
  sourceAccountId: z.string().min(1),
  destinationAccountId: z.string().min(1),
  sourceAmount: z.number().positive(),
  destinationAmount: z.number().positive(),
  sourceCurrency: z.string().length(3),
  destinationCurrency: z.string().length(3),
  exchangeRate: z.number().positive().default(1),
  fee: z.number().min(0).default(0),
  purpose: z
    .enum([
      "own_account",
      "owner_contribution",
      "owner_draw",
      "savings_movement",
      "credit_card_payment",
      "cash_withdrawal",
      "external_wallet",
    ])
    .optional(),
  referenceNumber: z.string().nullable().optional(),
  note: z.string().default(""),
  occurredAt: z.string().min(1),
  isDeleted: z.boolean().optional(),
});

const personSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  relationship: z.enum([
    "borrower",
    "lender",
    "customer",
    "supplier",
    "friend",
    "family",
    "business_contact",
  ]),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  isArchived: z.boolean().optional(),
});

const debtSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  personId: z.string().min(1),
  accountId: z.string().nullable().optional(),
  description: z.string().default(""),
  principal: z.number().positive(),
  outstanding: z.number().min(0),
  interestRatePct: z.number().min(0).default(0),
  currency: z.string().length(3),
  issueDate: z.string().min(1),
  dueDate: z.string().nullable().optional(),
  repaymentSchedule: z.string().default("Flexible"),
  status: z.enum(["open", "partially_paid", "settled", "overdue", "closed", "forgiven"]),
  notes: z.string().nullable().optional(),
});

const debtPaymentSchema = z.object({
  id: z.string().min(1),
  debtId: z.string().min(1),
  accountId: z.string().nullable().optional(),
  transactionId: z.string().nullable().optional(),
  amount: z.number().positive(),
  interestAmount: z.number().min(0).default(0),
  occurredAt: z.string().min(1),
  note: z.string().nullable().optional(),
});

const loanSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  personId: z.string().min(1),
  accountId: z.string().nullable().optional(),
  description: z.string().default(""),
  principal: z.number().positive(),
  outstanding: z.number().min(0),
  interestRatePct: z.number().min(0).default(0),
  currency: z.string().length(3),
  issueDate: z.string().min(1),
  dueDate: z.string().nullable().optional(),
  repaymentSchedule: z.string().default("Flexible"),
  status: z.enum(["open", "partially_paid", "settled", "overdue", "closed", "forgiven"]),
  notes: z.string().nullable().optional(),
});

const loanPaymentSchema = z.object({
  id: z.string().min(1),
  loanId: z.string().min(1),
  accountId: z.string().nullable().optional(),
  transactionId: z.string().nullable().optional(),
  amount: z.number().positive(),
  interestAmount: z.number().min(0).default(0),
  occurredAt: z.string().min(1),
  note: z.string().nullable().optional(),
});

const budgetSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  categoryIds: z.array(z.string()).optional(),
  accountId: z.string().nullable().optional(),
  labelId: z.string().nullable().optional(),
  name: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().length(3),
  period: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom", "one_time"]),
  envelopeMode: z.boolean().optional(),
  rolloverEnabled: z.boolean().default(false),
  rolledOverAmount: z.number().optional(),
  alertThresholdPct: z.number().int().min(1).max(100).default(80),
  startsOn: z.string().min(1),
  endsOn: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

const billSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  accountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  name: z.string().min(1),
  payee: z.string().nullable().optional(),
  amount: z.number().positive(),
  currency: z.string().length(3),
  dueDate: z.string().min(1),
  frequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]),
  reminderDaysBefore: z.number().int().optional(),
  status: z.enum(["upcoming", "due", "paid", "skipped", "overdue", "paused"]),
  paidTransactionId: z.string().nullable().optional(),
});

const subscriptionSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  accountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  name: z.string().min(1),
  vendor: z.string().nullable().optional(),
  amount: z.number().positive(),
  currency: z.string().length(3),
  billingCycle: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]),
  nextRenewalDate: z.string().min(1),
  trialEndsOn: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

const recurringTransactionSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  accountId: z.string().min(1),
  destinationAccountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  kind: z.enum(["income", "expense"]),
  isTransfer: z.boolean().optional(),
  amount: z.number().positive(),
  currency: z.string().length(3),
  description: z.string().min(1),
  payee: z.string().nullable().optional(),
  frequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]),
  intervalCount: z.number().int().positive().default(1),
  reminderDaysBefore: z.number().int().optional(),
  nextRunAt: z.string().min(1),
  autoPost: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

const savingsGoalSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  linkedAccountId: z.string().nullable().optional(),
  name: z.string().min(1),
  goalCategory: z.string().optional(),
  isSinkingFund: z.boolean().default(false),
  targetAmount: z.number().positive(),
  currentAmount: z.number().min(0),
  monthlyTarget: z.number().nullable().optional(),
  currency: z.string().length(3),
  targetDate: z.string().nullable().optional(),
  color: z.string().default("#13845B"),
});

const investmentSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  accountId: z.string().nullable().optional(),
  symbol: z.string().min(1),
  name: z.string().min(1),
  assetType: z.enum(["stock", "etf", "mutual_fund", "crypto", "gold", "bond", "fixed_deposit", "other"]),
  quantity: z.number().min(0),
  averageCost: z.number().min(0),
  currentPrice: z.number().min(0),
  currency: z.string().length(3),
  notes: z.string().nullable().optional(),
});

const investmentTxSchema = z.object({
  id: z.string().min(1),
  investmentId: z.string().min(1),
  side: z.enum(["buy", "sell"]),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  fee: z.number().min(0).default(0),
  realizedPnl: z.number().default(0),
  tradeDate: z.string().min(1),
  note: z.string().nullable().optional(),
});

const labelSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  color: z.string().default("#13845B"),
  isProject: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

const ruleSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  matchPayee: z.string().nullable().optional(),
  matchKeyword: z.string().nullable().optional(),
  matchAccountId: z.string().nullable().optional(),
  matchKind: z.enum(["income", "expense"]).nullable().optional(),
  minAmount: z.number().nullable().optional(),
  maxAmount: z.number().nullable().optional(),
  assignCategoryName: z.string().nullable().optional(),
  assignLabel: z.string().nullable().optional(),
  markAsTransfer: z.boolean().optional(),
  isActive: z.boolean().default(true),
});

const templateSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  accountId: z.string().min(1),
  destinationAccountId: z.string().nullable().optional(),
  categoryName: z.string().min(1),
  subcategoryName: z.string().nullable().optional(),
  kind: z.enum(["income", "expense"]),
  transactionType: z.enum(["income", "expense", "transfer", "refund", "debt_payment", "debt_collection", "adjustment", "investment_buy", "investment_sell"]).optional(),
  amount: z.number().nullable().optional(),
  currency: z.string().length(3),
  description: z.string().default(""),
  payee: z.string().nullable().optional(),
  paymentMethod: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  icon: z.string().optional(),
  sortOrder: z.number().int().optional(),
  isFavorite: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

const shoppingListSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  currency: z.string().length(3),
});

const shoppingListItemSchema = z.object({
  id: z.string().min(1),
  listId: z.string().min(1),
  name: z.string().min(1),
  quantity: z.number().int().positive(),
  estimatedPrice: z.number().min(0),
  actualPrice: z.number().nullable().optional(),
  isPurchased: z.boolean(),
  transactionId: z.string().nullable().optional(),
});

const warrantySchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  transactionId: z.string().nullable().optional(),
  productName: z.string().min(1),
  merchant: z.string().nullable().optional(),
  purchaseDate: z.string().min(1),
  purchasePrice: z.number().min(0),
  currency: z.string().length(3),
  warrantyMonths: z.number().int().min(0),
  expiryDate: z.string().min(1),
  receiptName: z.string().nullable().optional(),
  attachmentKey: z.string().nullable().optional(),
  invoiceReference: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  isArchived: z.boolean().optional(),
});

const fixedDepositSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  linkedAccountId: z.string().nullable().optional(),
  bankName: z.string().min(1),
  depositName: z.string().min(1),
  principalAmount: z.number().min(0),
  currency: z.string().length(3),
  annualInterestRate: z.number().min(0),
  startDate: z.string().min(1),
  maturityDate: z.string().min(1),
  tenureMonths: z.number().int().positive().default(12),
  calculationMethod: z.enum(["simple", "compound_monthly", "compound_quarterly", "daily_balance"]).default("compound_monthly"),
  compoundingFrequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).default("monthly"),
  interestPaymentFrequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "custom"]).default("monthly"),
  isRecurring: z.boolean().default(false),
  monthlyContribution: z.number().nullable().optional(),
  recurringEndDate: z.string().nullable().optional(),
  targetAmount: z.number().nullable().optional(),
  earlyWithdrawnAt: z.string().nullable().optional(),
  earlyWithdrawalPenalty: z.number().nullable().optional(),
  status: z.enum(["active", "matured", "renewed", "closed_early"]).default("active"),
  documentName: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

const fixedDepositContributionSchema = z.object({
  id: z.string().min(1),
  fixedDepositId: z.string().min(1),
  linkedAccountId: z.string().nullable().optional(),
  amount: z.number().positive(),
  contributionDate: z.string().min(1),
  note: z.string().nullable().optional(),
});

const fixedDepositRateChangeSchema = z.object({
  id: z.string().min(1),
  fixedDepositId: z.string().min(1),
  previousRate: z.number().min(0),
  newRate: z.number().min(0),
  effectiveDate: z.string().min(1),
  notes: z.string().nullable().optional(),
});

const accountInterestRateChangeSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  previousRate: z.number().min(0),
  newRate: z.number().min(0),
  effectiveDate: z.string().min(1),
  notes: z.string().nullable().optional(),
});

const ownerSettingsSchema = z.object({
  defaultCurrency: z.string().length(3).default("LKR"),
  locale: z.string().default("en-LK"),
  timezone: z.string().default("Asia/Colombo"),
  dateFormat: z.string().default("MMM dd, yyyy"),
  privacyHideAmounts: z.boolean().default(false),
  autoBackupReminders: z.boolean().default(true),
  sidebarMode: z.enum(["expanded", "collapsed", "hidden"]).optional(),
  dashboardWidgets: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        visible: z.boolean(),
        enabled: z.boolean().optional(),
        order: z.number(),
        size: z.enum(["sm", "md", "lg", "full"]).optional(),
        layout: z.enum(["compact", "detailed", "chart"]).optional(),
        range: z.enum(["today", "week", "month", "last_month", "quarter", "year", "last_year", "custom", "all"]).optional(),
        profileId: z.string().optional(),
        accountId: z.string().optional(),
        category: z.string().optional(),
      }),
    )
    .optional(),
  uiPreferences: z
    .object({
      compactDensity: z.boolean().optional(),
      numberFormat: z.enum(["compact", "exact"]).optional(),
      dashboardPreset: z.string().optional(),
    })
    .optional(),
  notificationPreferences: z
    .object({
      paymentReminders: z.boolean().default(true),
      budgetAlerts: z.boolean().default(true),
      lowBalanceAlerts: z.boolean().default(true),
      debtReminders: z.boolean().default(true),
      fdMaturityAlerts: z.boolean().default(true),
    })
    .optional(),
  transferSettings: z
    .object({
      defaultFromAccountId: z.string().nullable().optional(),
      defaultToAccountId: z.string().nullable().optional(),
      defaultCurrency: z.string().default("LKR"),
      requireConfirmation: z.boolean().default(true),
      defaultFee: z.number().default(0),
      showTransfersInMainFeed: z.boolean().default(true),
    })
    .optional(),
});

export const backupPayloadSchema = z.object({
  version: z.string().min(1),
  exportedAt: z.string().min(1),
  checksum: z.string().optional(),
  ownerSettings: ownerSettingsSchema.optional(),
  profiles: z.array(profileSchema).min(1),
  accountGroups: z.array(accountGroupSchema).default([]),
  accounts: z.array(accountSchema).default([]),
  categories: z.array(categorySchema).default([]),
  transactions: z.array(transactionSchema).default([]),
  refunds: z.array(refundSchema).default([]),
  transfers: z.array(transferSchema).default([]),
  people: z.array(personSchema).default([]),
  debts: z.array(debtSchema).default([]),
  debtPayments: z.array(debtPaymentSchema).default([]),
  loans: z.array(loanSchema).default([]),
  loanPayments: z.array(loanPaymentSchema).default([]),
  budgets: z.array(budgetSchema).default([]),
  bills: z.array(billSchema).default([]),
  subscriptions: z.array(subscriptionSchema).default([]),
  recurringTransactions: z.array(recurringTransactionSchema).default([]),
  savingsGoals: z.array(savingsGoalSchema).default([]),
  investments: z.array(investmentSchema).default([]),
  investmentTransactions: z.array(investmentTxSchema).default([]),
  labels: z.array(labelSchema).default([]),
  automaticRules: z.array(ruleSchema).default([]),
  transactionTemplates: z.array(templateSchema).default([]),
  shoppingLists: z.array(shoppingListSchema).default([]),
  shoppingListItems: z.array(shoppingListItemSchema).default([]),
  warranties: z.array(warrantySchema).default([]),
  fixedDeposits: z.array(fixedDepositSchema).default([]),
  fixedDepositContributions: z.array(fixedDepositContributionSchema).default([]),
  fixedDepositRateHistory: z.array(fixedDepositRateChangeSchema).default([]),
  accountInterestRateHistory: z.array(accountInterestRateChangeSchema).default([]),
});

export type BackupPayload = z.infer<typeof backupPayloadSchema>;

export interface BackupBuildInput {
  ownerSettings?: OwnerSettings;
  profiles: FinanceProfile[];
  accountGroups?: AccountGroup[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  refunds?: Refund[];
  transfers: Transfer[];
  people?: Person[];
  debts?: Debt[];
  debtPayments?: DebtPayment[];
  loans?: Loan[];
  loanPayments?: LoanPayment[];
  budgets?: Budget[];
  bills?: Bill[];
  subscriptions?: Subscription[];
  recurringTransactions?: RecurringTransaction[];
  savingsGoals?: SavingsGoal[];
  investments?: Investment[];
  investmentTransactions?: InvestmentTransaction[];
  labels?: Label[];
  automaticRules?: AutomaticRule[];
  transactionTemplates?: TransactionTemplate[];
  shoppingLists?: ShoppingList[];
  shoppingListItems?: ShoppingListItem[];
  warranties?: Warranty[];
  fixedDeposits?: import("./types").FixedDeposit[];
  fixedDepositContributions?: import("./types").FixedDepositContribution[];
  fixedDepositRateHistory?: import("./types").FixedDepositRateChange[];
  accountInterestRateHistory?: import("./types").AccountInterestRateChange[];
}

export function computeDeterministicChecksum(data: unknown): string {
  const json = JSON.stringify(data);
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}-${json.length}`;
}

export function buildFullBackupPayload(input: BackupBuildInput): BackupPayload {
  const body = {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    ownerSettings: input.ownerSettings,
    profiles: input.profiles,
    accountGroups: input.accountGroups ?? [],
    accounts: input.accounts.map(({ balance: _balance, ...rest }) => rest),
    categories: input.categories,
    transactions: input.transactions,
    refunds: input.refunds ?? [],
    transfers: input.transfers,
    people: input.people ?? [],
    debts: input.debts ?? [],
    debtPayments: input.debtPayments ?? [],
    loans: input.loans ?? [],
    loanPayments: input.loanPayments ?? [],
    budgets: input.budgets ?? [],
    bills: input.bills ?? [],
    subscriptions: input.subscriptions ?? [],
    recurringTransactions: input.recurringTransactions ?? [],
    savingsGoals: input.savingsGoals ?? [],
    investments: input.investments ?? [],
    investmentTransactions: input.investmentTransactions ?? [],
    labels: input.labels ?? [],
    automaticRules: input.automaticRules ?? [],
    transactionTemplates: input.transactionTemplates ?? [],
    shoppingLists: input.shoppingLists ?? [],
    shoppingListItems: input.shoppingListItems ?? [],
    warranties: input.warranties ?? [],
    fixedDeposits: input.fixedDeposits ?? [],
    fixedDepositContributions: input.fixedDepositContributions ?? [],
    fixedDepositRateHistory: input.fixedDepositRateHistory ?? [],
    accountInterestRateHistory: input.accountInterestRateHistory ?? [],
  };

  return {
    ...body,
    checksum: computeDeterministicChecksum({
      profiles: body.profiles,
      accounts: body.accounts,
      categories: body.categories,
      transactions: body.transactions,
      refunds: body.refunds,
      transfers: body.transfers,
      people: body.people,
      debts: body.debts,
      loans: body.loans,
      investments: body.investments,
    }),
  };
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  const parsed = backupPayloadSchema.parse(raw);

  const profileIds = new Set(parsed.profiles.map((p) => p.id));
  const accountMap = new Map(parsed.accounts.map((a) => [a.id, a]));
  const txMap = new Map(parsed.transactions.map((t) => [t.id, t]));
  const personIds = new Set(parsed.people.map((p) => p.id));
  const debtIds = new Set(parsed.debts.map((d) => d.id));
  const loanIds = new Set(parsed.loans.map((l) => l.id));

  for (const account of parsed.accounts) {
    if (!profileIds.has(account.profileId)) {
      throw new Error(`Account "${account.name}" references unknown profile "${account.profileId}".`);
    }
  }

  for (const cat of parsed.categories) {
    if (!profileIds.has(cat.profileId)) {
      throw new Error(`Category "${cat.name}" references unknown profile "${cat.profileId}".`);
    }
  }

  for (const tx of parsed.transactions) {
    if (!profileIds.has(tx.profileId)) {
      throw new Error(`Transaction "${tx.id}" references unknown profile "${tx.profileId}".`);
    }
    const acc = accountMap.get(tx.accountId);
    if (!acc || acc.profileId !== tx.profileId) {
      throw new Error(`Transaction "${tx.id}" account does not belong to its profile.`);
    }
    if (tx.splits?.length) {
      validateTransactionSplits(tx.amount, tx.splits);
    }
  }

  for (const refund of parsed.refunds) {
    const orig = txMap.get(refund.originalTransactionId);
    if (!orig) {
      throw new Error(`Refund "${refund.id}" references missing transaction "${refund.originalTransactionId}".`);
    }
    if (!accountMap.has(refund.accountId)) {
      throw new Error(`Refund "${refund.id}" references missing account "${refund.accountId}".`);
    }
  }

  for (const tr of parsed.transfers) {
    if (tr.sourceAccountId === tr.destinationAccountId) {
      throw new Error(`Transfer "${tr.id}" cannot use the same account for source and destination.`);
    }
    const src = accountMap.get(tr.sourceAccountId);
    const dst = accountMap.get(tr.destinationAccountId);
    if (!src || !dst) {
      throw new Error(`Transfer "${tr.id}" references a missing account.`);
    }
    if (src.profileId !== tr.sourceProfileId || dst.profileId !== tr.destinationProfileId) {
      throw new Error(`Transfer "${tr.id}" profile IDs do not match its account profiles.`);
    }
  }

  for (const debt of parsed.debts) {
    if (!profileIds.has(debt.profileId)) {
      throw new Error(`Debt "${debt.id}" references unknown profile "${debt.profileId}".`);
    }
    if (!personIds.has(debt.personId)) {
      throw new Error(`Debt "${debt.id}" references unknown person "${debt.personId}".`);
    }
  }

  for (const dp of parsed.debtPayments) {
    if (!debtIds.has(dp.debtId)) {
      throw new Error(`Debt payment "${dp.id}" references missing debt "${dp.debtId}".`);
    }
  }

  for (const loan of parsed.loans) {
    if (!profileIds.has(loan.profileId)) {
      throw new Error(`Loan "${loan.id}" references unknown profile "${loan.profileId}".`);
    }
    if (!personIds.has(loan.personId)) {
      throw new Error(`Loan "${loan.id}" references unknown person "${loan.personId}".`);
    }
  }

  for (const lp of parsed.loanPayments) {
    if (!loanIds.has(lp.loanId)) {
      throw new Error(`Loan payment "${lp.id}" references missing loan "${lp.loanId}".`);
    }
  }

  return parsed;
}
