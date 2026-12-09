export type ProfileType = "personal" | "business";
export type AccountType =
  | "cash"
  | "bank"
  | "savings"
  | "fixed_deposit"
  | "credit_card"
  | "wallet"
  | "prepaid_card"
  | "investment"
  | "crypto"
  | "loan_account"
  | "mortgage"
  | "overdraft"
  | "business_account"
  | "external"
  | "other";

export type TransactionKind = "income" | "expense";
export type TransactionEntryKind =
  | "income"
  | "expense"
  | "transfer"
  | "refund"
  | "debt_payment"
  | "debt_collection"
  | "adjustment"
  | "investment_buy"
  | "investment_sell";
export type TransactionStatus = "draft" | "pending" | "cleared" | "reconciled";
export type CategoryNature = "essential" | "need" | "want";

export type TransferPurpose =
  | "own_account"
  | "owner_contribution"
  | "owner_draw"
  | "savings_movement"
  | "credit_card_payment"
  | "cash_withdrawal"
  | "external_wallet";

export type BudgetPeriod =
  | "daily"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "yearly"
  | "custom"
  | "one_time";

export type RecurrenceFrequency = "daily" | "weekly" | "monthly" | "quarterly" | "yearly" | "custom";
export type OccurrenceStatus = "upcoming" | "due" | "paid" | "skipped" | "overdue" | "paused";
export type PersonRelationship =
  | "borrower"
  | "lender"
  | "customer"
  | "supplier"
  | "friend"
  | "family"
  | "business_contact";
export type DebtLoanStatus = "open" | "partially_paid" | "settled" | "overdue" | "closed" | "forgiven";
export type InvestmentAssetType =
  | "stock"
  | "etf"
  | "mutual_fund"
  | "crypto"
  | "gold"
  | "bond"
  | "fixed_deposit"
  | "other";
export type FixedDepositStatus = "active" | "matured" | "renewed" | "closed_early";
export type InterestCalcMethod = "simple" | "compound_monthly" | "compound_quarterly" | "daily_balance";

export interface TransferPreferences {
  defaultFromAccountId?: string | null;
  defaultToAccountId?: string | null;
  defaultCurrency: string;
  requireConfirmation: boolean;
  defaultFee: number;
  showTransfersInMainFeed: boolean;
}

export interface AttachmentRecord {
  id: string;
  profileId: string;
  transactionId?: string | null;
  entityType: string;
  entityId?: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  thumbnailUrl?: string | null;
  uploadStatus: "uploading" | "uploaded" | "failed";
  createdAt?: string;
}

export type TimeRangePreset =
  | "today"
  | "week"
  | "month"
  | "last_month"
  | "quarter"
  | "year"
  | "last_year"
  | "custom"
  | "all";

export interface TransactionFilterState {
  kind:
    | "all"
    | "income"
    | "expense"
    | "transfer"
    | "refund"
    | "debt_payment"
    | "debt_collection"
    | "adjustment";
  profileId: string;
  accountId: string;
  category: string;
  subcategory: string;
  payee: string;
  tag: string;
  paymentMethod: string;
  status: string;
  range: TimeRangePreset;
  customStart: string;
  customEnd: string;
  currency?: string;
  sortBy: "date-desc" | "date-asc" | "amount-desc" | "amount-asc";
  viewMode: "active" | "archived" | "trash";
}

export type SidebarVisibilityMode = "expanded" | "collapsed" | "hidden";

export interface DashboardWidgetConfig {
  id: string;
  label: string;
  visible: boolean;
  enabled?: boolean;
  order: number;
  size?: "sm" | "md" | "lg" | "full";
  layout?: "compact" | "detailed" | "chart";
  range?: TimeRangePreset;
  profileId?: string;
  accountId?: string;
  category?: string;
}

export interface QuickEntryPreferences {
  defaultProfileId?: string | null;
  defaultAccountId?: string | null;
  favoriteAccountIds?: string[];
  favoriteCategories?: string[];
  recentAccountIds?: string[];
  recentCategories?: string[];
  pinnedTemplateIds?: string[];
}

export interface UiPreferences {
  compactDensity?: boolean;
  numberFormat?: "compact" | "exact";
  dashboardPreset?: string;
  quickEntry?: QuickEntryPreferences;
}

export interface NotificationPreferences {
  paymentReminders: boolean;
  budgetAlerts: boolean;
  lowBalanceAlerts: boolean;
  debtReminders: boolean;
  fdMaturityAlerts: boolean;
}

export interface FinanceProfile {
  id: string;
  name: string;
  description?: string | null;
  type: ProfileType;
  baseCurrency: string;
  locale?: string;
  timezone?: string;
  icon?: string;
  iconBg?: string;
  color: string;
  sortOrder?: number;
  isArchived?: boolean;
}

export interface AccountGroup {
  id: string;
  profileId: string;
  name: string;
  sortOrder: number;
}

export interface Account {
  id: string;
  profileId: string;
  accountGroupId?: string | null;
  linkedAccountId?: string | null;
  name: string;
  type: AccountType | string;
  currency: string;
  openingBalance: number;
  balance: number;
  creditLimit?: number | null;
  statementDay?: number | null;
  dueDay?: number | null;
  statementClosingDay?: number | null;
  bankName?: string | null;
  accountReference?: string | null;
  openedOn?: string | null;
  interestEnabled?: boolean;
  annualInterestRate?: number | null;
  interestCalcMethod?: InterestCalcMethod | null;
  interestPaymentFrequency?: RecurrenceFrequency | null;
  interestPaymentDay?: number | null;
  minimumBalance?: number | null;
  lowBalanceThreshold?: number | null;
  balanceAlertsEnabled?: boolean;
  includeInNetWorth?: boolean;
  excludeFromAnalytics?: boolean;
  label?: string | null;
  notes?: string | null;
  icon: string;
  color: string;
  iconBg?: string | null;
  excludeFromStats?: boolean;
  hideBalance?: boolean;
  sortOrder?: number;
  isArchived?: boolean;
}

export interface AccountInterestRateChange {
  id: string;
  accountId: string;
  previousRate: number;
  newRate: number;
  effectiveDate: string;
  notes?: string | null;
  createdAt?: string;
}

export interface FixedDeposit {
  id: string;
  profileId: string;
  linkedAccountId?: string | null;
  bankName: string;
  depositName: string;
  principalAmount: number;
  currency: string;
  annualInterestRate: number;
  startDate: string;
  maturityDate: string;
  tenureMonths: number;
  calculationMethod: InterestCalcMethod;
  compoundingFrequency: RecurrenceFrequency;
  interestPaymentFrequency: RecurrenceFrequency;
  isRecurring: boolean;
  monthlyContribution?: number | null;
  recurringEndDate?: string | null;
  targetAmount?: number | null;
  earlyWithdrawnAt?: string | null;
  earlyWithdrawalPenalty?: number | null;
  status: FixedDepositStatus;
  documentName?: string | null;
  notes?: string | null;
  isArchived?: boolean;
}

export interface FixedDepositContribution {
  id: string;
  fixedDepositId: string;
  linkedAccountId?: string | null;
  amount: number;
  contributionDate: string;
  note?: string | null;
}

export interface FixedDepositRateChange {
  id: string;
  fixedDepositId: string;
  previousRate: number;
  newRate: number;
  effectiveDate: string;
  notes?: string | null;
}

export interface Category {
  id: string;
  profileId: string;
  name: string;
  description?: string | null;
  kind: TransactionKind;
  nature?: CategoryNature | null;
  icon: string;
  iconBg?: string;
  iconFg?: string;
  iconSize?: number;
  color: string;
  parentId?: string | null;
  sortOrder?: number;
  isSystem?: boolean;
  isHidden?: boolean;
  isArchived?: boolean;
}

export interface TransactionSplit {
  id: string;
  transactionId: string;
  categoryId?: string | null;
  categoryName?: string;
  labelId?: string | null;
  amount: number;
  description: string;
}

export interface Refund {
  id: string;
  profileId: string;
  originalTransactionId: string;
  accountId: string;
  amount: number;
  currency: string;
  reason: string;
  occurredAt: string;
}

export interface Transaction {
  id: string;
  profileId: string;
  accountId: string;
  categoryId?: string | null;
  subcategoryId?: string | null;
  kind: TransactionKind;
  transactionType?: TransactionEntryKind;
  status?: TransactionStatus;
  amount: number;
  currency: string;
  category: string;
  subcategory?: string;
  description: string;
  payee: string;
  paymentMethod?: string;
  referenceNumber?: string | null;
  note?: string;
  location?: string | null;
  isRecurringInstance?: boolean;
  clonedFromId?: string | null;
  occurredAt: string;
  importBatchId?: string | null;
  externalKey?: string | null;
  idempotencyKey?: string | null;
  isArchived?: boolean;
  isDeleted?: boolean;
  deletedAt?: string | null;
  splits?: TransactionSplit[];
  tags?: string[];
}

export interface Transfer {
  id: string;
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
  purpose?: TransferPurpose;
  referenceNumber?: string | null;
  note: string;
  occurredAt: string;
  importBatchId?: string | null;
  isDeleted?: boolean;
}

export interface Person {
  id: string;
  name: string;
  relationship: PersonRelationship;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  avatarUrl?: string | null;
  notes?: string | null;
  isArchived?: boolean;
  createdAt?: string;
}

export interface Debt {
  id: string;
  profileId: string;
  personId: string;
  accountId?: string | null;
  description: string;
  principal: number;
  outstanding: number;
  interestRatePct: number;
  currency: string;
  issueDate: string;
  dueDate?: string | null;
  repaymentSchedule: string;
  status: DebtLoanStatus;
  notes?: string | null;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  accountId?: string | null;
  transactionId?: string | null;
  amount: number;
  interestAmount: number;
  occurredAt: string;
  note?: string | null;
}

export interface Loan {
  id: string;
  profileId: string;
  personId: string;
  accountId?: string | null;
  description: string;
  principal: number;
  outstanding: number;
  interestRatePct: number;
  currency: string;
  issueDate: string;
  dueDate?: string | null;
  repaymentSchedule: string;
  status: DebtLoanStatus;
  notes?: string | null;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  accountId?: string | null;
  transactionId?: string | null;
  amount: number;
  interestAmount: number;
  occurredAt: string;
  note?: string | null;
}

export interface Budget {
  id: string;
  profileId: string;
  categoryId?: string | null;
  categoryIds?: string[];
  accountId?: string | null;
  labelId?: string | null;
  name: string;
  amount: number;
  currency: string;
  period: BudgetPeriod;
  envelopeMode?: boolean;
  rolloverEnabled: boolean;
  rolledOverAmount?: number;
  alertThresholdPct: number;
  startsOn: string;
  endsOn?: string | null;
  isActive: boolean;
  isArchived?: boolean;
}

export interface Bill {
  id: string;
  profileId: string;
  accountId?: string | null;
  categoryId?: string | null;
  name: string;
  payee?: string | null;
  amount: number;
  currency: string;
  dueDate: string;
  frequency: RecurrenceFrequency;
  reminderDaysBefore?: number;
  status: OccurrenceStatus;
  paidTransactionId?: string | null;
}

export interface Subscription {
  id: string;
  profileId: string;
  accountId?: string | null;
  categoryId?: string | null;
  name: string;
  vendor?: string | null;
  amount: number;
  currency: string;
  billingCycle: RecurrenceFrequency;
  nextRenewalDate: string;
  trialEndsOn?: string | null;
  isActive: boolean;
}

export interface RecurringTransaction {
  id: string;
  profileId: string;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  kind: TransactionKind;
  isTransfer?: boolean;
  amount: number;
  currency: string;
  description: string;
  payee?: string | null;
  frequency: RecurrenceFrequency;
  intervalCount: number;
  reminderDaysBefore?: number;
  nextRunAt: string;
  autoPost: boolean;
  isActive: boolean;
}

export interface SavingsGoal {
  id: string;
  profileId: string;
  linkedAccountId?: string | null;
  name: string;
  goalCategory?: string;
  isSinkingFund: boolean;
  targetAmount: number;
  currentAmount: number;
  monthlyTarget?: number | null;
  currency: string;
  targetDate?: string | null;
  color: string;
}

export interface Investment {
  id: string;
  profileId: string;
  accountId?: string | null;
  symbol: string;
  name: string;
  assetType: InvestmentAssetType;
  quantity: number;
  averageCost: number;
  currentPrice: number;
  currency: string;
  notes?: string | null;
  isArchived?: boolean;
}

export interface InvestmentTransaction {
  id: string;
  investmentId: string;
  side: "buy" | "sell";
  quantity: number;
  unitPrice: number;
  fee: number;
  realizedPnl: number;
  tradeDate: string;
  note?: string | null;
}

export interface Label {
  id: string;
  profileId: string;
  name: string;
  color: string;
  isProject?: boolean;
  isArchived?: boolean;
}

export interface AutomaticRule {
  id: string;
  profileId: string;
  name: string;
  matchPayee?: string | null;
  matchKeyword?: string | null;
  matchAccountId?: string | null;
  matchKind?: TransactionKind | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  assignCategoryName?: string | null;
  assignLabel?: string | null;
  markAsTransfer?: boolean;
  isActive: boolean;
}

export interface TransactionTemplate {
  id: string;
  profileId: string;
  name: string;
  accountId: string;
  destinationAccountId?: string | null;
  categoryName: string;
  subcategoryName?: string | null;
  kind: TransactionKind;
  transactionType?: TransactionEntryKind;
  amount?: number | null;
  currency: string;
  description: string;
  payee?: string | null;
  paymentMethod?: string | null;
  tags?: string[];
  icon?: string;
  sortOrder?: number;
  isFavorite?: boolean;
  isArchived?: boolean;
}

export interface ShoppingList {
  id: string;
  profileId: string;
  name: string;
  currency: string;
}

export interface ShoppingListItem {
  id: string;
  listId: string;
  name: string;
  quantity: number;
  estimatedPrice: number;
  actualPrice?: number | null;
  isPurchased: boolean;
  transactionId?: string | null;
}

export interface Warranty {
  id: string;
  profileId: string;
  transactionId?: string | null;
  productName: string;
  merchant?: string | null;
  purchaseDate: string;
  purchasePrice: number;
  currency: string;
  warrantyMonths: number;
  expiryDate: string;
  receiptName?: string | null;
  attachmentKey?: string | null;
  invoiceReference?: string | null;
  notes?: string | null;
  isArchived?: boolean;
}

export interface ExchangeRateEntry {
  id: string;
  baseCurrency: string;
  quoteCurrency: string;
  rate: number;
  source: string;
  effectiveAt: string;
}

export interface ImportBatchSummary {
  id: string;
  profileId: string;
  fileName: string;
  sourceFormat: string;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  rolledBackAt?: string | null;
  createdAt: string;
}

export interface BackupSnapshotRecord {
  id: string;
  label: string;
  version: string;
  checksum: string;
  recordCount: number;
  restoreStatus: string;
  createdAt: string;
}

export interface ReconciliationSessionSummary {
  id: string;
  profileId: string;
  accountId: string;
  statementClosingBalance: number;
  ledgerBalance: number;
  difference: number;
  status: "in_progress" | "balanced" | "discrepancy";
  reconciledAt?: string | null;
  createdAt: string;
}

export interface OwnerSettings {
  defaultCurrency: string;
  locale: string;
  timezone: string;
  dateFormat: string;
  privacyHideAmounts: boolean;
  autoBackupReminders: boolean;
  sidebarMode?: SidebarVisibilityMode;
  dashboardWidgets?: DashboardWidgetConfig[];
  transferSettings?: TransferPreferences;
  uiPreferences?: UiPreferences;
  notificationPreferences?: NotificationPreferences;
}

export interface SyncOutboxItem {
  idempotencyKey: string;
  action: string;
  payload: Record<string, unknown>;
  status: "pending" | "synced" | "conflict" | "failed";
  conflictReason?: string;
  createdAt: string;
}
