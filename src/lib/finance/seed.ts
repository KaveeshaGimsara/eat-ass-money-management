import { ALL_DASHBOARD_CARDS } from "./dashboard-widgets";
import { buildDefaultCategoriesForProfile } from "./default-categories";
import type {
  Account,
  AccountGroup,
  AccountInterestRateChange,
  AttachmentRecord,
  AutomaticRule,
  Bill,
  Budget,
  Category,
  DashboardWidgetConfig,
  Debt,
  DebtPayment,
  ExchangeRateEntry,
  FinanceProfile,
  FixedDeposit,
  FixedDepositContribution,
  FixedDepositRateChange,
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

const daysAgo = (n: number) => new Date(Date.now() - 86400000 * n).toISOString();
const dateAgo = (n: number) => new Date(Date.now() - 86400000 * n).toISOString().slice(0, 10);
const daysAhead = (n: number) => new Date(Date.now() + 86400000 * n).toISOString().slice(0, 10);

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = ALL_DASHBOARD_CARDS;

export interface LocalFinanceState {
  ownerSettings: OwnerSettings;
  profiles: FinanceProfile[];
  accountGroups: AccountGroup[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  people: Person[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  budgets: Budget[];
  bills: Bill[];
  subscriptions: Subscription[];
  recurringTransactions: RecurringTransaction[];
  savingsGoals: SavingsGoal[];
  investments: Investment[];
  investmentTransactions: InvestmentTransaction[];
  labels: Label[];
  automaticRules: AutomaticRule[];
  transactionTemplates: TransactionTemplate[];
  shoppingLists: ShoppingList[];
  shoppingListItems: ShoppingListItem[];
  warranties: Warranty[];
  exchangeRates: ExchangeRateEntry[];
  fixedDeposits: FixedDeposit[];
  fixedDepositContributions: FixedDepositContribution[];
  fixedDepositRateHistory: FixedDepositRateChange[];
  accountInterestRateHistory: AccountInterestRateChange[];
  attachments: AttachmentRecord[];
}

const seedCategories: Category[] = [
  ...buildDefaultCategoriesForProfile("prof-personal"),
  ...buildDefaultCategoriesForProfile("prof-business-a"),
  ...buildDefaultCategoriesForProfile("prof-business-b"),
];

export const DEFAULT_LOCAL_STATE: LocalFinanceState = {
  ownerSettings: {
    defaultCurrency: "LKR",
    locale: "en-LK",
    timezone: "Asia/Colombo",
    dateFormat: "MMM dd, yyyy",
    privacyHideAmounts: false,
    autoBackupReminders: true,
    sidebarMode: "expanded",
    dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
    uiPreferences: { compactDensity: false, numberFormat: "compact", dashboardPreset: "balanced" },
    notificationPreferences: {
      paymentReminders: true,
      budgetAlerts: true,
      lowBalanceAlerts: true,
      debtReminders: true,
      fdMaturityAlerts: true,
    },
    transferSettings: {
      defaultFromAccountId: "acc-com",
      defaultToAccountId: "acc-sav",
      defaultCurrency: "LKR",
      requireConfirmation: true,
      defaultFee: 0,
      showTransfersInMainFeed: true,
    },
  },
  profiles: [
    { id: "prof-personal", name: "Personal", description: "Household expenses, salary, personal savings & cards", type: "personal", baseCurrency: "LKR", icon: "user-round", iconBg: "#EAF4F0", color: "#13845B", sortOrder: 0, isArchived: false },
    { id: "prof-business-a", name: "Business A", description: "Client studio retainers & operating costs", type: "business", baseCurrency: "LKR", icon: "briefcase-business", iconBg: "#EAF4F0", color: "#13845B", sortOrder: 1, isArchived: false },
    { id: "prof-business-b", name: "Business B", description: "Digital products & recurring vendor tools", type: "business", baseCurrency: "LKR", icon: "laptop", iconBg: "#EAF4F0", color: "#13845B", sortOrder: 2, isArchived: false },
  ],
  accountGroups: [
    { id: "grp-liquid", profileId: "prof-personal", name: "Everyday & Banks", sortOrder: 0 },
    { id: "grp-reserve", profileId: "prof-personal", name: "Savings & Cards", sortOrder: 1 },
    { id: "grp-biz", profileId: "prof-business-a", name: "Operating Accounts", sortOrder: 2 },
  ],
  accounts: [
    { id: "acc-cash", profileId: "prof-personal", accountGroupId: "grp-liquid", name: "Cash Wallet", type: "cash", currency: "LKR", openingBalance: 38500, balance: 37250, label: "Cash float", notes: "Everyday pocket cash", icon: "wallet", color: "#13845B", sortOrder: 0, isArchived: false },
    { id: "acc-com", profileId: "prof-personal", accountGroupId: "grp-liquid", name: "Commercial Bank", type: "bank", currency: "LKR", openingBalance: 120000, balance: 183200, label: "Primary bank", notes: "Salary & household bills", icon: "landmark", color: "#13845B", sortOrder: 1, isArchived: false },
    { id: "acc-sav", profileId: "prof-personal", accountGroupId: "grp-reserve", name: "Personal Savings", type: "savings", currency: "LKR", openingBalance: 150000, balance: 165000, bankName: "Commercial Bank", accountReference: "SAV-8831", interestEnabled: true, annualInterestRate: 7.5, interestCalcMethod: "daily_balance", interestPaymentFrequency: "monthly", interestPaymentDay: 28, minimumBalance: 25000, lowBalanceThreshold: 50000, balanceAlertsEnabled: true, includeInNetWorth: true, excludeFromAnalytics: false, label: "Emergency reserve", notes: "Liquid emergency fund", icon: "piggy-bank", color: "#13845B", sortOrder: 2, isArchived: false },
    { id: "acc-card", profileId: "prof-personal", accountGroupId: "grp-reserve", name: "Personal Credit Card", type: "credit_card", currency: "LKR", openingBalance: 0, balance: -12400, creditLimit: 250000, statementDay: 20, dueDay: 10, label: "Visa Card", notes: "Settled monthly from Commercial Bank", icon: "credit-card", color: "#13845B", sortOrder: 3, isArchived: false },
    { id: "acc-ba", profileId: "prof-business-a", accountGroupId: "grp-biz", name: "Business A Operating", type: "business_account", currency: "LKR", openingBalance: 82000, balance: 127000, label: "Operating bank", notes: "Client invoices & vendor payouts", icon: "building", color: "#13845B", sortOrder: 4, isArchived: false },
    { id: "acc-ba-cash", profileId: "prof-business-a", accountGroupId: "grp-biz", name: "Business A Petty Cash", type: "cash", currency: "LKR", openingBalance: 18000, balance: 18000, label: "Office cash", icon: "wallet", color: "#13845B", sortOrder: 5, isArchived: false },
    { id: "acc-bb", profileId: "prof-business-b", name: "Business B Wallet", type: "wallet", currency: "LKR", openingBalance: 25000, balance: 21800, label: "Merchant wallet", icon: "wallet", color: "#13845B", sortOrder: 6, isArchived: false },
  ],
  categories: seedCategories,
  transactions: [
    { id: "tx1", profileId: "prof-personal", accountId: "acc-com", categoryId: "cat-prof-personal-income", subcategoryId: "cat-prof-personal-salary", kind: "income", transactionType: "income", status: "cleared", amount: 85000, currency: "LKR", category: "Salary", subcategory: "Salary", description: "Monthly salary", payee: "Employer", occurredAt: daysAgo(2), paymentMethod: "Bank transfer" },
    { id: "tx2", profileId: "prof-personal", accountId: "acc-cash", categoryId: "cat-prof-personal-food-drinks", subcategoryId: "cat-prof-personal-restaurants", kind: "expense", transactionType: "expense", status: "cleared", amount: 1250, currency: "LKR", category: "Restaurants", subcategory: "Restaurants", description: "Lunch", payee: "Cafe", occurredAt: daysAgo(1), paymentMethod: "Cash" },
    { id: "tx3", profileId: "prof-business-a", accountId: "acc-ba", categoryId: "cat-prof-business-a-income", subcategoryId: "cat-prof-business-a-business-revenue", kind: "income", transactionType: "income", status: "cleared", amount: 45000, currency: "LKR", category: "Business Revenue", subcategory: "Business Revenue", description: "Website retainer invoice", payee: "Acme Studio", occurredAt: daysAgo(4), paymentMethod: "Bank transfer", tags: ["retainer"] },
    { id: "tx4", profileId: "prof-personal", accountId: "acc-com", categoryId: "cat-prof-personal-housing-utilities", subcategoryId: "cat-prof-personal-internet", kind: "expense", transactionType: "expense", status: "cleared", amount: 6800, currency: "LKR", category: "Internet", subcategory: "Internet", description: "Fiber internet & electricity", payee: "Utility Provider", occurredAt: daysAgo(3), paymentMethod: "Bank transfer" },
    { id: "tx5", profileId: "prof-business-b", accountId: "acc-bb", categoryId: "cat-prof-business-b-business-work", subcategoryId: "cat-prof-business-b-software", kind: "expense", transactionType: "expense", status: "cleared", amount: 3200, currency: "LKR", category: "Software", subcategory: "Software", description: "Cloud software subscription", payee: "SaaS Vendor", occurredAt: daysAgo(5), paymentMethod: "Card", isRecurringInstance: true },
    { id: "tx6", profileId: "prof-personal", accountId: "acc-card", categoryId: "cat-prof-personal-food-drinks", subcategoryId: "cat-prof-personal-groceries", kind: "expense", transactionType: "expense", status: "cleared", amount: 12400, currency: "LKR", category: "Groceries", subcategory: "Groceries", description: "Weekly household groceries", payee: "Supermarket", occurredAt: daysAgo(2), paymentMethod: "Credit card" },
  ],
  refunds: [],
  transfers: [
    {
      id: "tr-seed-1",
      sourceProfileId: "prof-personal",
      destinationProfileId: "prof-personal",
      sourceAccountId: "acc-com",
      destinationAccountId: "acc-sav",
      sourceAmount: 15000,
      destinationAmount: 15000,
      sourceCurrency: "LKR",
      destinationCurrency: "LKR",
      exchangeRate: 1,
      fee: 0,
      purpose: "savings_movement",
      note: "Monthly reserve transfer",
      occurredAt: daysAgo(2),
    },
  ],
  people: [
    { id: "per-1", name: "Kasun Perera", relationship: "friend", phone: "+94 77 123 4567", email: "kasun@example.local", notes: "Short-term personal lending contact" },
    { id: "per-2", name: "Nimali Silva", relationship: "supplier", phone: "+94 71 987 6543", notes: "Packaging supplier for Business A" },
    { id: "per-3", name: "Rohan Fernando", relationship: "lender", phone: "+94 76 555 0192", notes: "Bridge credit for Business A inventory" },
  ],
  debts: [
    {
      id: "debt-1",
      profileId: "prof-business-a",
      personId: "per-3",
      accountId: "acc-ba",
      description: "Short-term inventory working capital",
      principal: 50000,
      outstanding: 35000,
      interestRatePct: 0,
      currency: "LKR",
      issueDate: dateAgo(25),
      dueDate: daysAhead(20),
      repaymentSchedule: "2 instalments of 25,000",
      status: "partially_paid",
      notes: "Zero-interest bridge arrangement",
    },
  ],
  debtPayments: [
    { id: "dp-1", debtId: "debt-1", accountId: "acc-ba", amount: 15000, interestAmount: 0, occurredAt: daysAgo(10), note: "First partial repayment" },
  ],
  loans: [
    {
      id: "loan-1",
      profileId: "prof-personal",
      personId: "per-1",
      accountId: "acc-com",
      description: "Emergency travel advance",
      principal: 20000,
      outstanding: 12000,
      interestRatePct: 0,
      currency: "LKR",
      issueDate: dateAgo(18),
      dueDate: daysAhead(14),
      repaymentSchedule: "Weekly instalments",
      status: "partially_paid",
      notes: "Paid back 8,000 so far",
    },
    {
      id: "loan-2",
      profileId: "prof-business-a",
      personId: "per-2",
      accountId: "acc-ba",
      description: "Supplier deposit advance",
      principal: 18000,
      outstanding: 18000,
      interestRatePct: 0,
      currency: "LKR",
      issueDate: dateAgo(32),
      dueDate: dateAgo(2),
      repaymentSchedule: "Single settlement on delivery",
      status: "open",
      notes: "Follow up on pending credit note",
    },
  ],
  loanPayments: [
    { id: "lp-1", loanId: "loan-1", accountId: "acc-com", amount: 8000, interestAmount: 0, occurredAt: daysAgo(6), note: "Partial settlement received" },
  ],
  budgets: [
    { id: "bud-1", profileId: "prof-personal", categoryId: "cat-prof-personal-food-drinks", name: "Food & Drinks", amount: 35000, currency: "LKR", period: "monthly", envelopeMode: true, rolloverEnabled: false, rolledOverAmount: 0, alertThresholdPct: 80, startsOn: new Date().toISOString().slice(0, 7) + "-01", isActive: true },
    { id: "bud-2", profileId: "prof-personal", categoryId: "cat-prof-personal-housing-utilities", name: "Housing & Utilities", amount: 25000, currency: "LKR", period: "monthly", envelopeMode: false, rolloverEnabled: true, rolledOverAmount: 2500, alertThresholdPct: 85, startsOn: new Date().toISOString().slice(0, 7) + "-01", isActive: true },
  ],
  bills: [
    { id: "bill-1", profileId: "prof-personal", accountId: "acc-com", name: "Fiber Internet", payee: "Telecom", amount: 4800, currency: "LKR", dueDate: daysAhead(5), frequency: "monthly", reminderDaysBefore: 3, status: "upcoming" },
    { id: "bill-2", profileId: "prof-business-a", accountId: "acc-ba", name: "Cloud Hosting", payee: "Cloud Provider", amount: 12500, currency: "LKR", dueDate: daysAhead(11), frequency: "monthly", reminderDaysBefore: 3, status: "upcoming" },
  ],
  subscriptions: [
    { id: "sub-1", profileId: "prof-business-b", name: "Design & Ops Suite", vendor: "Software Vendor", amount: 3200, currency: "LKR", billingCycle: "monthly", nextRenewalDate: daysAhead(9), isActive: true },
  ],
  recurringTransactions: [
    { id: "rec-1", profileId: "prof-personal", accountId: "acc-com", kind: "income", amount: 85000, currency: "LKR", description: "Monthly Salary", payee: "Employer", frequency: "monthly", intervalCount: 1, reminderDaysBefore: 3, nextRunAt: daysAhead(25), autoPost: false, isActive: true },
    { id: "rec-2", profileId: "prof-business-b", accountId: "acc-bb", kind: "expense", amount: 3200, currency: "LKR", description: "Cloud software subscription", payee: "SaaS Vendor", frequency: "monthly", intervalCount: 1, reminderDaysBefore: 3, nextRunAt: daysAhead(9), autoPost: false, isActive: true },
  ],
  savingsGoals: [
    { id: "goal-1", profileId: "prof-personal", linkedAccountId: "acc-sav", name: "Emergency Fund", goalCategory: "Emergency", isSinkingFund: false, targetAmount: 500000, currentAmount: 185000, monthlyTarget: 25000, currency: "LKR", targetDate: daysAhead(180), color: "#13845B" },
  ],
  investments: [
    { id: "inv-1", profileId: "prof-personal", name: "S&P 500 ETF", symbol: "VOO", assetType: "etf", quantity: 2.5, averageCost: 145000, currentPrice: 158000, currency: "LKR", notes: "Long-term index holding" },
    { id: "inv-2", profileId: "prof-personal", name: "Gold Reserve", symbol: "XAU", assetType: "gold", quantity: 10, averageCost: 22000, currentPrice: 24500, currency: "LKR", notes: "Physical gold grams" },
  ],
  investmentTransactions: [
    { id: "itx-1", investmentId: "inv-1", side: "buy", quantity: 2.5, unitPrice: 145000, fee: 500, realizedPnl: 0, tradeDate: daysAgo(45), note: "Initial ETF allocation" },
  ],
  labels: [
    { id: "lbl-1", profileId: "prof-business-a", name: "retainer", color: "#13845B", isProject: true },
    { id: "lbl-2", profileId: "prof-personal", name: "tax-deductible", color: "#13845B", isProject: false },
  ],
  automaticRules: [
    { id: "rule-1", profileId: "prof-personal", name: "Supermarket → Groceries", matchPayee: "Supermarket", assignCategoryName: "Groceries", assignLabel: "household", isActive: true },
  ],
  transactionTemplates: [
    { id: "tpl-1", profileId: "prof-personal", name: "Weekly Groceries", accountId: "acc-com", categoryName: "Groceries", kind: "expense", transactionType: "expense", amount: 8500, currency: "LKR", description: "Weekly household groceries", payee: "Fresh Market", paymentMethod: "Card", tags: ["household"], icon: "shopping-basket", sortOrder: 0, isFavorite: true },
    { id: "tpl-2", profileId: "prof-personal", name: "Monthly Salary", accountId: "acc-com", categoryName: "Salary", kind: "income", transactionType: "income", amount: 85000, currency: "LKR", description: "Monthly salary payout", payee: "Employer", paymentMethod: "Bank transfer", tags: ["salary"], icon: "banknote", sortOrder: 1, isFavorite: true },
    { id: "tpl-3", profileId: "prof-personal", name: "Savings Reserve Transfer", accountId: "acc-com", destinationAccountId: "acc-sav", categoryName: "Savings Contributions", kind: "expense", transactionType: "transfer", amount: 15000, currency: "LKR", description: "Monthly savings transfer", payee: "", paymentMethod: "Transfer", tags: ["savings"], icon: "arrow-left-right", sortOrder: 2, isFavorite: false },
  ],
  shoppingLists: [
    { id: "sl-1", profileId: "prof-personal", name: "Weekly Groceries", currency: "LKR" },
  ],
  shoppingListItems: [
    { id: "sli-1", listId: "sl-1", name: "Rice & Grains (5kg)", quantity: 1, estimatedPrice: 2400, isPurchased: false },
    { id: "sli-2", listId: "sl-1", name: "Fresh Produce", quantity: 1, estimatedPrice: 3500, isPurchased: false },
  ],
  warranties: [
    { id: "war-1", profileId: "prof-personal", productName: "Work Laptop", merchant: "Tech Store", purchaseDate: dateAgo(90), purchasePrice: 320000, currency: "LKR", warrantyMonths: 24, expiryDate: daysAhead(640), receiptName: "laptop-invoice.pdf", invoiceReference: "INV-2026-091" },
  ],
  exchangeRates: [
    { id: "fx-1", baseCurrency: "USD", quoteCurrency: "LKR", rate: 298.5, source: "manual", effectiveAt: daysAgo(1) },
  ],
  fixedDeposits: [
    {
      id: "fd-1",
      profileId: "prof-personal",
      linkedAccountId: "acc-com",
      bankName: "Commercial Bank",
      depositName: "12-Month Treasury Reserve FD",
      principalAmount: 500000,
      currency: "LKR",
      annualInterestRate: 11.25,
      startDate: dateAgo(90),
      maturityDate: daysAhead(275),
      tenureMonths: 12,
      calculationMethod: "compound_monthly",
      compoundingFrequency: "monthly",
      interestPaymentFrequency: "monthly",
      isRecurring: false,
      status: "active",
      documentName: "fd-certificate-001.pdf",
      notes: "Auto-renews unless withdrawn 3 days prior",
    },
    {
      id: "fd-2",
      profileId: "prof-personal",
      linkedAccountId: "acc-com",
      bankName: "Sampath Bank",
      depositName: "Monthly Wealth Builder RD",
      principalAmount: 50000,
      currency: "LKR",
      annualInterestRate: 10.5,
      startDate: dateAgo(60),
      maturityDate: daysAhead(305),
      tenureMonths: 12,
      calculationMethod: "compound_monthly",
      compoundingFrequency: "monthly",
      interestPaymentFrequency: "monthly",
      isRecurring: true,
      monthlyContribution: 25000,
      recurringEndDate: daysAhead(305),
      targetAmount: 350000,
      status: "active",
      notes: "Monthly standing savings allocation",
    },
  ],
  fixedDepositContributions: [
    { id: "fdc-1", fixedDepositId: "fd-2", linkedAccountId: "acc-com", amount: 25000, contributionDate: dateAgo(30), note: "Month 2 deposit" },
  ],
  fixedDepositRateHistory: [
    { id: "fdrh-1", fixedDepositId: "fd-1", previousRate: 10.75, newRate: 11.25, effectiveDate: dateAgo(45), notes: "Bank promotional rate step-up" },
  ],
  accountInterestRateHistory: [
    { id: "airh-1", accountId: "acc-sav", previousRate: 7.0, newRate: 7.5, effectiveDate: dateAgo(30), notes: "Savings tier rate update" },
  ],
  attachments: [],
};
