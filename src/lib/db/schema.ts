import {
  pgTable,
  text,
  timestamp,
  boolean,
  numeric,
  uuid,
  pgEnum,
  integer,
  date,
  uniqueIndex,
  index,
  check,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Better Auth tables (restricted strictly to the single provisioned application owner).
export const authUser = pgTable("auth_user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const authSession = pgTable(
  "auth_session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
  },
  (t) => [index("auth_session_user_idx").on(t.userId)],
);

export const authAccount = pgTable(
  "auth_account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_account_user_idx").on(t.userId)],
);

export const authVerification = pgTable(
  "auth_verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_verification_identifier_idx").on(t.identifier)],
);

// Single-owner domain enums (zero member, role, invite, or tenant enums).
export const profileTypeEnum = pgEnum("profile_type", ["personal", "business"]);
export const accountTypeEnum = pgEnum("account_type", [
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
export const transactionKindEnum = pgEnum("transaction_kind", ["income", "expense"]);
export const transactionTypeEnum = pgEnum("transaction_type", [
  "income",
  "expense",
  "transfer",
  "refund",
  "debt_payment",
  "debt_collection",
  "adjustment",
  "investment_buy",
  "investment_sell",
]);
export const transactionStatusEnum = pgEnum("transaction_status", ["draft", "pending", "cleared", "reconciled"]);
export const categoryNatureEnum = pgEnum("category_nature", ["essential", "need", "want"]);
export const transferPurposeEnum = pgEnum("transfer_purpose", [
  "own_account",
  "owner_contribution",
  "owner_draw",
  "savings_movement",
  "credit_card_payment",
  "cash_withdrawal",
  "external_wallet",
]);
export const budgetPeriodEnum = pgEnum("budget_period", [
  "daily",
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
  "custom",
  "one_time",
]);
export const recurrenceFrequencyEnum = pgEnum("recurrence_frequency", [
  "daily",
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
  "custom",
]);
export const occurrenceStatusEnum = pgEnum("occurrence_status", ["upcoming", "due", "paid", "skipped", "overdue", "paused"]);
export const personRelationshipEnum = pgEnum("person_relationship", [
  "borrower",
  "lender",
  "customer",
  "supplier",
  "friend",
  "family",
  "business_contact",
]);
export const debtLoanStatusEnum = pgEnum("debt_loan_status", [
  "open",
  "partially_paid",
  "settled",
  "overdue",
  "closed",
  "forgiven",
]);
export const investmentAssetTypeEnum = pgEnum("investment_asset_type", [
  "stock",
  "etf",
  "mutual_fund",
  "crypto",
  "gold",
  "bond",
  "fixed_deposit",
  "other",
]);
export const fixedDepositStatusEnum = pgEnum("fixed_deposit_status", [
  "active",
  "matured",
  "renewed",
  "closed_early",
]);
export const interestCalcMethodEnum = pgEnum("interest_calc_method", [
  "simple",
  "compound_monthly",
  "compound_quarterly",
  "daily_balance",
]);
export const reimbursementStatusEnum = pgEnum("reimbursement_status", ["pending", "partial", "reimbursed", "written_off"]);
export const reconciliationStatusEnum = pgEnum("reconciliation_status", ["in_progress", "balanced", "discrepancy"]);
export const syncOperationStatusEnum = pgEnum("sync_operation_status", ["pending", "synced", "conflict", "failed"]);

// Singleton owner preferences (one row for the single owner).
export const ownerSettings = pgTable("owner_settings", {
  id: text("id").primaryKey().default("owner"),
  ownerId: text("owner_id")
    .notNull()
    .unique()
    .references(() => authUser.id, { onDelete: "cascade" }),
  defaultCurrency: text("default_currency").notNull().default("LKR"),
  locale: text("locale").notNull().default("en-LK"),
  timezone: text("timezone").notNull().default("Asia/Colombo"),
  dateFormat: text("date_format").notNull().default("MMM dd, yyyy"),
  privacyHideAmounts: boolean("privacy_hide_amounts").notNull().default(false),
  autoBackupReminders: boolean("auto_backup_reminders").notNull().default(true),
  sidebarMode: text("sidebar_mode").notNull().default("expanded"),
  dashboardWidgets: jsonb("dashboard_widgets").notNull().default(sql`'[]'::jsonb`),
  transferSettings: jsonb("transfer_settings").notNull().default(sql`'{}'::jsonb`),
  uiPreferences: jsonb("ui_preferences").notNull().default(sql`'{}'::jsonb`),
  notificationPreferences: jsonb("notification_preferences").notNull().default(sql`'{}'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Financial profiles replace workspaces: Personal, Business A, Business B, etc., all owned by one owner.
export const financeProfiles = pgTable(
  "finance_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    type: profileTypeEnum("type").notNull().default("personal"),
    baseCurrency: text("base_currency").notNull().default("LKR"),
    locale: text("locale").notNull().default("en-LK"),
    timezone: text("timezone").notNull().default("Asia/Colombo"),
    icon: text("icon").notNull().default("wallet"),
    iconBg: text("icon_bg").notNull().default("#EAF4F0"),
    color: text("color").notNull().default("#13845B"),
    sortOrder: integer("sort_order").notNull().default(0),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("finance_profiles_owner_idx").on(t.ownerId, t.sortOrder)],
);

export const accountGroups = pgTable(
  "account_groups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_groups_profile_idx").on(t.profileId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountGroupId: uuid("account_group_id").references(() => accountGroups.id, { onDelete: "set null" }),
    linkedAccountId: uuid("linked_account_id"),
    name: text("name").notNull(),
    type: accountTypeEnum("type").notNull().default("bank"),
    currency: text("currency").notNull().default("LKR"),
    openingBalance: numeric("opening_balance", { precision: 20, scale: 2 }).notNull().default("0"),
    creditLimit: numeric("credit_limit", { precision: 20, scale: 2 }),
    statementDay: integer("statement_day"),
    dueDay: integer("due_day"),
    statementClosingDay: integer("statement_closing_day"),
    bankName: text("bank_name"),
    accountReference: text("account_reference"),
    openedOn: date("opened_on"),
    interestEnabled: boolean("interest_enabled").notNull().default(false),
    annualInterestRate: numeric("annual_interest_rate", { precision: 7, scale: 4 }),
    interestCalcMethod: interestCalcMethodEnum("interest_calc_method").default("daily_balance"),
    interestPaymentFrequency: recurrenceFrequencyEnum("interest_payment_frequency").default("monthly"),
    interestPaymentDay: integer("interest_payment_day"),
    minimumBalance: numeric("minimum_balance", { precision: 20, scale: 2 }),
    lowBalanceThreshold: numeric("low_balance_threshold", { precision: 20, scale: 2 }),
    balanceAlertsEnabled: boolean("balance_alerts_enabled").notNull().default(false),
    includeInNetWorth: boolean("include_in_net_worth").notNull().default(true),
    excludeFromAnalytics: boolean("exclude_from_analytics").notNull().default(false),
    label: text("label"),
    notes: text("notes"),
    icon: text("icon").notNull().default("wallet"),
    color: text("color").notNull().default("#111318"),
    iconBg: text("icon_bg"),
    excludeFromStats: boolean("exclude_from_stats").notNull().default(false),
    hideBalance: boolean("hide_balance").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("accounts_profile_idx").on(t.profileId, t.sortOrder),
    index("accounts_profile_archived_idx").on(t.profileId, t.isArchived),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    kind: transactionKindEnum("kind").notNull(),
    nature: categoryNatureEnum("nature").default("need"),
    icon: text("icon").notNull().default("circle"),
    iconBg: text("icon_bg").notNull().default("#EAF4F0"),
    iconFg: text("icon_fg").notNull().default("#13845B"),
    iconSize: integer("icon_size").notNull().default(16),
    color: text("color").notNull().default("#13845B"),
    parentId: uuid("parent_id"),
    sortOrder: integer("sort_order").notNull().default(0),
    isSystem: boolean("is_system").notNull().default(false),
    isHidden: boolean("is_hidden").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("categories_profile_idx").on(t.profileId, t.sortOrder),
    index("categories_parent_idx").on(t.profileId, t.parentId),
  ],
);

export const payees = pgTable(
  "payees",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    defaultCategoryId: uuid("default_category_id").references(() => categories.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payees_profile_name_unique").on(t.profileId, t.name)],
);

export const incomeSources = pgTable(
  "income_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    expectedMonthlyAmount: numeric("expected_monthly_amount", { precision: 20, scale: 2 }),
    currency: text("currency").notNull().default("LKR"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("income_sources_profile_name_unique").on(t.profileId, t.name)],
);

export const labels = pgTable(
  "labels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("#13845B"),
    isProject: boolean("is_project").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("labels_profile_name_unique").on(t.profileId, t.name)],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    subcategoryId: uuid("subcategory_id").references(() => categories.id, { onDelete: "set null" }),
    payeeId: uuid("payee_id").references(() => payees.id, { onDelete: "set null" }),
    incomeSourceId: uuid("income_source_id").references(() => incomeSources.id, { onDelete: "set null" }),
    kind: transactionKindEnum("kind").notNull(),
    transactionType: transactionTypeEnum("transaction_type").notNull().default("expense"),
    status: transactionStatusEnum("status").notNull().default("cleared"),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    description: text("description").notNull().default(""),
    payee: text("payee"),
    paymentMethod: text("payment_method"),
    referenceNumber: text("reference_number"),
    note: text("note"),
    location: text("location"),
    isRecurringInstance: boolean("is_recurring_instance").notNull().default(false),
    clonedFromId: uuid("cloned_from_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    statementSequence: integer("statement_sequence"),
    importBatchId: uuid("import_batch_id"),
    externalKey: text("external_key"),
    idempotencyKey: text("idempotency_key"),
    isArchived: boolean("is_archived").notNull().default(false),
    isDeleted: boolean("is_deleted").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("transactions_profile_date_idx").on(t.profileId, t.occurredAt),
    index("transactions_active_profile_date_idx").on(t.profileId, t.isDeleted, t.occurredAt),
    index("transactions_profile_idem_idx").on(t.profileId, t.idempotencyKey),
    index("transactions_account_date_idx").on(t.accountId, t.occurredAt),
    index("transactions_category_idx").on(t.categoryId, t.occurredAt),
    index("transactions_profile_status_idx").on(t.profileId, t.status),
    index("transactions_profile_type_date_idx").on(t.profileId, t.transactionType, t.occurredAt),
    check("transactions_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const transactionSplits = pgTable(
  "transaction_splits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    labelId: uuid("label_id").references(() => labels.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("transaction_splits_tx_idx").on(t.transactionId),
    check("transaction_splits_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    originalTransactionId: uuid("original_transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    reason: text("reason").notNull().default(""),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("refunds_original_tx_idx").on(t.originalTransactionId),
    check("refunds_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const transactionLabels = pgTable(
  "transaction_labels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    labelId: uuid("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("transaction_label_unique").on(t.transactionId, t.labelId)],
);

export const transfers = pgTable(
  "transfers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceProfileId: uuid("source_profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    destinationProfileId: uuid("destination_profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    sourceAccountId: uuid("source_account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    destinationAccountId: uuid("destination_account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    sourceAmount: numeric("source_amount", { precision: 20, scale: 2 }).notNull(),
    destinationAmount: numeric("destination_amount", { precision: 20, scale: 2 }).notNull(),
    sourceCurrency: text("source_currency").notNull(),
    destinationCurrency: text("destination_currency").notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 8 }).notNull().default("1"),
    fee: numeric("fee", { precision: 20, scale: 2 }).notNull().default("0"),
    purpose: transferPurposeEnum("purpose").notNull().default("own_account"),
    referenceNumber: text("reference_number"),
    note: text("note"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    importBatchId: uuid("import_batch_id"),
    isDeleted: boolean("is_deleted").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("transfers_source_profile_idx").on(t.sourceProfileId, t.occurredAt),
    index("transfers_active_src_idx").on(t.sourceProfileId, t.isDeleted, t.occurredAt),
    index("transfers_destination_profile_idx").on(t.destinationProfileId, t.occurredAt),
    check("transfers_positive_amounts", sql`${t.sourceAmount} > 0 AND ${t.destinationAmount} > 0 AND ${t.fee} >= 0`),
    check("transfers_different_accounts", sql`${t.sourceAccountId} <> ${t.destinationAccountId}`),
  ],
);

// Signed ledger rows are the single source of truth for account balances.
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "cascade" }),
    transferId: uuid("transfer_id").references(() => transfers.id, { onDelete: "cascade" }),
    refundId: uuid("refund_id").references(() => refunds.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ledger_account_date_idx").on(t.accountId, t.occurredAt),
    index("ledger_profile_account_idx").on(t.profileId, t.accountId),
    check("ledger_one_source", sql`num_nonnulls(${t.transactionId}, ${t.transferId}, ${t.refundId}) = 1`),
  ],
);

// People / Contacts directory strictly for owner-tracked debt/loan relationships (never user logins).
export const people = pgTable(
  "people",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    relationship: personRelationshipEnum("relationship").notNull().default("friend"),
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    avatarUrl: text("avatar_url"),
    notes: text("notes"),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("people_owner_idx").on(t.ownerId, t.name)],
);

// Money the owner BORROWED from a person.
export const debts = pgTable(
  "debts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    description: text("description").notNull().default(""),
    principal: numeric("principal", { precision: 20, scale: 2 }).notNull(),
    outstanding: numeric("outstanding", { precision: 20, scale: 2 }).notNull(),
    interestRatePct: numeric("interest_rate_pct", { precision: 7, scale: 3 }).notNull().default("0"),
    currency: text("currency").notNull().default("LKR"),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date"),
    repaymentSchedule: text("repayment_schedule").notNull().default("Flexible"),
    status: debtLoanStatusEnum("status").notNull().default("open"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("debts_profile_idx").on(t.profileId),
    index("debts_person_idx").on(t.personId),
    index("debts_status_idx").on(t.profileId, t.status),
    check("debts_positive_principal", sql`${t.principal} > 0 AND ${t.outstanding} >= 0`),
  ],
);

export const debtPayments = pgTable(
  "debt_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    debtId: uuid("debt_id")
      .notNull()
      .references(() => debts.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    interestAmount: numeric("interest_amount", { precision: 20, scale: 2 }).notNull().default("0"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("debt_payments_debt_idx").on(t.debtId)],
);

// Money the owner LENT to a person.
export const loans = pgTable(
  "loans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    description: text("description").notNull().default(""),
    principal: numeric("principal", { precision: 20, scale: 2 }).notNull(),
    outstanding: numeric("outstanding", { precision: 20, scale: 2 }).notNull(),
    interestRatePct: numeric("interest_rate_pct", { precision: 7, scale: 3 }).notNull().default("0"),
    currency: text("currency").notNull().default("LKR"),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date"),
    repaymentSchedule: text("repayment_schedule").notNull().default("Flexible"),
    status: debtLoanStatusEnum("status").notNull().default("open"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("loans_profile_idx").on(t.profileId),
    index("loans_person_idx").on(t.personId),
    index("loans_status_idx").on(t.profileId, t.status),
    check("loans_positive_principal", sql`${t.principal} > 0 AND ${t.outstanding} >= 0`),
  ],
);

export const loanRepayments = pgTable(
  "loan_repayments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    loanId: uuid("loan_id")
      .notNull()
      .references(() => loans.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    interestAmount: numeric("interest_amount", { precision: 20, scale: 2 }).notNull().default("0"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("loan_repayments_loan_idx").on(t.loanId)],
);

export const budgets = pgTable(
  "budgets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    labelId: uuid("label_id").references(() => labels.id, { onDelete: "set null" }),
    accountGroupId: uuid("account_group_id").references(() => accountGroups.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    period: budgetPeriodEnum("period").notNull().default("monthly"),
    envelopeMode: boolean("envelope_mode").notNull().default(false),
    rolloverEnabled: boolean("rollover_enabled").notNull().default(false),
    alertThresholdPct: integer("alert_threshold_pct").notNull().default(80),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("budgets_profile_idx").on(t.profileId)],
);

export const budgetCategories = pgTable(
  "budget_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    budgetId: uuid("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("budget_category_unique").on(t.budgetId, t.categoryId)],
);

export const budgetAllocations = pgTable(
  "budget_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    budgetId: uuid("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    plannedAmount: numeric("planned_amount", { precision: 20, scale: 2 }).notNull(),
    rolledOverAmount: numeric("rolled_over_amount", { precision: 20, scale: 2 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("budget_allocations_budget_idx").on(t.budgetId, t.periodStart)],
);

export const recurrenceRules = pgTable(
  "recurrence_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    destinationAccountId: uuid("destination_account_id").references(() => accounts.id, { onDelete: "set null" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    kind: transactionKindEnum("kind").notNull(),
    isTransfer: boolean("is_transfer").notNull().default(false),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    description: text("description").notNull(),
    payee: text("payee"),
    frequency: recurrenceFrequencyEnum("frequency").notNull().default("monthly"),
    intervalCount: integer("interval_count").notNull().default(1),
    reminderDaysBefore: integer("reminder_days_before").notNull().default(3),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).notNull(),
    autoPost: boolean("auto_post").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("recurrence_rules_profile_idx").on(t.profileId, t.nextRunAt)],
);

export const scheduledOccurrences = pgTable(
  "scheduled_occurrences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => recurrenceRules.id, { onDelete: "cascade" }),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    status: occurrenceStatusEnum("status").notNull().default("upcoming"),
    postedTransactionId: uuid("posted_transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scheduled_occurrences_profile_idx").on(t.profileId, t.dueAt)],
);

export const bills = pgTable(
  "bills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    payee: text("payee"),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    dueDate: date("due_date").notNull(),
    frequency: recurrenceFrequencyEnum("frequency").notNull().default("monthly"),
    reminderDaysBefore: integer("reminder_days_before").notNull().default(3),
    status: occurrenceStatusEnum("status").notNull().default("upcoming"),
    paidTransactionId: uuid("paid_transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bills_profile_due_idx").on(t.profileId, t.dueDate)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    vendor: text("vendor"),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    billingCycle: recurrenceFrequencyEnum("billing_cycle").notNull().default("monthly"),
    nextRenewalDate: date("next_renewal_date").notNull(),
    trialEndsOn: date("trial_ends_on"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("subscriptions_profile_idx").on(t.profileId, t.nextRenewalDate)],
);

export const savingsGoals = pgTable(
  "savings_goals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    linkedAccountId: uuid("linked_account_id").references(() => accounts.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    goalCategory: text("goal_category").notNull().default("savings"),
    isSinkingFund: boolean("is_sinking_fund").notNull().default(false),
    targetAmount: numeric("target_amount", { precision: 20, scale: 2 }).notNull(),
    currentAmount: numeric("current_amount", { precision: 20, scale: 2 }).notNull().default("0"),
    monthlyTarget: numeric("monthly_target", { precision: 20, scale: 2 }),
    currency: text("currency").notNull().default("LKR"),
    targetDate: date("target_date"),
    color: text("color").notNull().default("#13845B"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("savings_goals_profile_idx").on(t.profileId)],
);

export const savingsGoalContributions = pgTable(
  "savings_goal_contributions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => savingsGoals.id, { onDelete: "cascade" }),
    transferId: uuid("transfer_id").references(() => transfers.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    note: text("note"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("savings_goal_contributions_goal_idx").on(t.goalId)],
);

export const investments = pgTable(
  "investments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    assetType: investmentAssetTypeEnum("asset_type").notNull().default("stock"),
    quantity: numeric("quantity", { precision: 24, scale: 8 }).notNull().default("0"),
    averageCost: numeric("average_cost", { precision: 20, scale: 4 }).notNull().default("0"),
    currentPrice: numeric("current_price", { precision: 20, scale: 4 }).notNull().default("0"),
    currency: text("currency").notNull().default("LKR"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("investments_profile_idx").on(t.profileId)],
);

export const investmentTransactions = pgTable(
  "investment_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investmentId: uuid("investment_id")
      .notNull()
      .references(() => investments.id, { onDelete: "cascade" }),
    side: text("side").notNull(), // buy | sell
    quantity: numeric("quantity", { precision: 24, scale: 8 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 20, scale: 4 }).notNull(),
    fee: numeric("fee", { precision: 20, scale: 2 }).notNull().default("0"),
    realizedPnl: numeric("realized_pnl", { precision: 20, scale: 2 }).notNull().default("0"),
    tradeDate: timestamp("trade_date", { withTimezone: true }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("investment_transactions_inv_idx").on(t.investmentId, t.tradeDate)],
);

export const automaticRules = pgTable(
  "automatic_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    matchPayee: text("match_payee"),
    matchKeyword: text("match_keyword"),
    matchAccountId: uuid("match_account_id").references(() => accounts.id, { onDelete: "set null" }),
    matchKind: transactionKindEnum("match_kind"),
    minAmount: numeric("min_amount", { precision: 20, scale: 2 }),
    maxAmount: numeric("max_amount", { precision: 20, scale: 2 }),
    assignCategoryId: uuid("assign_category_id").references(() => categories.id, { onDelete: "set null" }),
    assignLabelId: uuid("assign_label_id").references(() => labels.id, { onDelete: "set null" }),
    markAsTransfer: boolean("mark_as_transfer").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("automatic_rules_profile_idx").on(t.profileId)],
);

export const transactionTemplates = pgTable(
  "transaction_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    destinationAccountId: uuid("destination_account_id").references(() => accounts.id, { onDelete: "set null" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    subcategoryName: text("subcategory_name"),
    kind: transactionKindEnum("kind").notNull(),
    transactionType: transactionTypeEnum("transaction_type").notNull().default("expense"),
    amount: numeric("amount", { precision: 20, scale: 2 }),
    currency: text("currency").notNull().default("LKR"),
    description: text("description").notNull().default(""),
    payee: text("payee"),
    paymentMethod: text("payment_method"),
    tags: jsonb("tags").notNull().default(sql`'[]'::jsonb`),
    icon: text("icon").notNull().default("bookmark"),
    sortOrder: integer("sort_order").notNull().default(0),
    isFavorite: boolean("is_favorite").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("transaction_templates_profile_idx").on(t.profileId, t.sortOrder)],
);

export const shoppingLists = pgTable(
  "shopping_lists",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    currency: text("currency").notNull().default("LKR"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("shopping_lists_profile_idx").on(t.profileId)],
);

export const shoppingListItems = pgTable(
  "shopping_list_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listId: uuid("list_id")
      .notNull()
      .references(() => shoppingLists.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    quantity: integer("quantity").notNull().default(1),
    estimatedPrice: numeric("estimated_price", { precision: 20, scale: 2 }).notNull().default("0"),
    actualPrice: numeric("actual_price", { precision: 20, scale: 2 }),
    isPurchased: boolean("is_purchased").notNull().default(false),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("shopping_list_items_list_idx").on(t.listId)],
);

export const warranties = pgTable(
  "warranties",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    productName: text("product_name").notNull(),
    merchant: text("merchant"),
    purchaseDate: date("purchase_date").notNull(),
    purchasePrice: numeric("purchase_price", { precision: 20, scale: 2 }).notNull().default("0"),
    currency: text("currency").notNull().default("LKR"),
    warrantyMonths: integer("warranty_months").notNull().default(12),
    expiryDate: date("expiry_date").notNull(),
    receiptName: text("receipt_name"),
    attachmentKey: text("attachment_key"),
    invoiceReference: text("invoice_reference"),
    notes: text("notes"),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("warranties_profile_idx").on(t.profileId, t.expiryDate)],
);

export const reimbursementClaims = pgTable(
  "reimbursement_claims",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    counterparty: text("counterparty").notNull(),
    expectedAmount: numeric("expected_amount", { precision: 20, scale: 2 }).notNull(),
    receivedAmount: numeric("received_amount", { precision: 20, scale: 2 }).notNull().default("0"),
    currency: text("currency").notNull().default("LKR"),
    status: reimbursementStatusEnum("status").notNull().default("pending"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reimbursement_claims_profile_idx").on(t.profileId)],
);

export const accountStatements = pgTable(
  "account_statements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    openingBalance: numeric("opening_balance", { precision: 20, scale: 2 }).notNull(),
    closingBalance: numeric("closing_balance", { precision: 20, scale: 2 }).notNull(),
    sourceFileName: text("source_file_name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_statements_account_idx").on(t.accountId, t.periodEnd)],
);

export const reconciliationSessions = pgTable(
  "reconciliation_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    statementId: uuid("statement_id").references(() => accountStatements.id, { onDelete: "set null" }),
    statementClosingBalance: numeric("statement_closing_balance", { precision: 20, scale: 2 }).notNull(),
    ledgerBalance: numeric("ledger_balance", { precision: 20, scale: 2 }).notNull(),
    difference: numeric("difference", { precision: 20, scale: 2 }).notNull(),
    status: reconciliationStatusEnum("status").notNull().default("in_progress"),
    reconciledAt: timestamp("reconciled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reconciliation_sessions_account_idx").on(t.accountId)],
);

export const reconciliationMatches = pgTable(
  "reconciliation_matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => reconciliationSessions.id, { onDelete: "cascade" }),
    ledgerEntryId: uuid("ledger_entry_id")
      .notNull()
      .references(() => ledgerEntries.id, { onDelete: "cascade" }),
    statementReference: text("statement_reference"),
    matchedAt: timestamp("matched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reconciliation_matches_session_idx").on(t.sessionId)],
);

export const importBatches = pgTable(
  "import_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    sourceFormat: text("source_format").notNull(),
    totalRows: integer("total_rows").notNull().default(0),
    importedRows: integer("imported_rows").notNull().default(0),
    skippedRows: integer("skipped_rows").notNull().default(0),
    rolledBackAt: timestamp("rolled_back_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_batches_profile_idx").on(t.profileId)],
);

export const importRows = pgTable(
  "import_rows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => importBatches.id, { onDelete: "cascade" }),
    rowIndex: integer("row_index").notNull(),
    rawHash: text("raw_hash").notNull(),
    rawPayload: jsonb("raw_payload").notNull().default(sql`'{}'::jsonb`),
    status: text("status").notNull().default("imported"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_rows_batch_idx").on(t.batchId)],
);

export const importMappings = pgTable(
  "import_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sourceFormat: text("source_format").notNull().default("csv"),
    mappingConfig: jsonb("mapping_config").notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_mappings_profile_idx").on(t.profileId)],
);

export const importMatchCandidates = pgTable(
  "import_match_candidates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => importBatches.id, { onDelete: "cascade" }),
    candidateType: text("candidate_type").notNull(),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    resolution: text("resolution").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_match_candidates_batch_idx").on(t.batchId)],
);

export const accountInterestRateHistory = pgTable(
  "account_interest_rate_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    previousRate: numeric("previous_rate", { precision: 7, scale: 4 }).notNull().default("0"),
    newRate: numeric("new_rate", { precision: 7, scale: 4 }).notNull(),
    effectiveDate: date("effective_date").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_interest_rate_history_acc_idx").on(t.accountId, t.effectiveDate)],
);

export const fixedDeposits = pgTable(
  "fixed_deposits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    linkedAccountId: uuid("linked_account_id").references(() => accounts.id, { onDelete: "set null" }),
    bankName: text("bank_name").notNull(),
    depositName: text("deposit_name").notNull(),
    principalAmount: numeric("principal_amount", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("LKR"),
    annualInterestRate: numeric("annual_interest_rate", { precision: 7, scale: 4 }).notNull(),
    startDate: date("start_date").notNull(),
    maturityDate: date("maturity_date").notNull(),
    tenureMonths: integer("tenure_months").notNull().default(12),
    calculationMethod: interestCalcMethodEnum("calculation_method").notNull().default("compound_monthly"),
    compoundingFrequency: recurrenceFrequencyEnum("compounding_frequency").notNull().default("monthly"),
    interestPaymentFrequency: recurrenceFrequencyEnum("interest_payment_frequency").notNull().default("monthly"),
    isRecurring: boolean("is_recurring").notNull().default(false),
    monthlyContribution: numeric("monthly_contribution", { precision: 20, scale: 2 }),
    recurringEndDate: date("recurring_end_date"),
    targetAmount: numeric("target_amount", { precision: 20, scale: 2 }),
    earlyWithdrawnAt: date("early_withdrawn_at"),
    earlyWithdrawalPenalty: numeric("early_withdrawal_penalty", { precision: 20, scale: 2 }),
    status: fixedDepositStatusEnum("status").notNull().default("active"),
    documentName: text("document_name"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("fixed_deposits_profile_idx").on(t.profileId, t.maturityDate),
    index("fixed_deposits_status_idx").on(t.profileId, t.status),
    check("fixed_deposits_positive_principal", sql`${t.principalAmount} >= 0`),
  ],
);

export const fixedDepositContributions = pgTable(
  "fixed_deposit_contributions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fixedDepositId: uuid("fixed_deposit_id")
      .notNull()
      .references(() => fixedDeposits.id, { onDelete: "cascade" }),
    linkedAccountId: uuid("linked_account_id").references(() => accounts.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
    contributionDate: date("contribution_date").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fixed_deposit_contributions_fd_idx").on(t.fixedDepositId, t.contributionDate)],
);

export const fixedDepositRateHistory = pgTable(
  "fixed_deposit_rate_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fixedDepositId: uuid("fixed_deposit_id")
      .notNull()
      .references(() => fixedDeposits.id, { onDelete: "cascade" }),
    previousRate: numeric("previous_rate", { precision: 7, scale: 4 }).notNull(),
    newRate: numeric("new_rate", { precision: 7, scale: 4 }).notNull(),
    effectiveDate: date("effective_date").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fixed_deposit_rate_history_fd_idx").on(t.fixedDepositId, t.effectiveDate)],
);

export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => financeProfiles.id, { onDelete: "cascade" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull().default("transaction"),
    entityId: text("entity_id"),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    uploadStatus: text("upload_status").notNull().default("uploaded"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attachments_profile_idx").on(t.profileId)],
);

export const exchangeRates = pgTable(
  "exchange_rates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    baseCurrency: text("base_currency").notNull(),
    quoteCurrency: text("quote_currency").notNull(),
    rate: numeric("rate", { precision: 24, scale: 10 }).notNull(),
    source: text("source").notNull().default("manual"),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("exchange_rates_pair_date_idx").on(t.baseCurrency, t.quoteCurrency, t.effectiveAt)],
);

export const backupSnapshots = pgTable(
  "backup_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    label: text("label").notNull().default("Manual JSON Backup"),
    version: text("version").notNull().default("3.0-single-owner"),
    checksum: text("checksum").notNull(),
    recordCount: integer("record_count").notNull().default(0),
    restoreStatus: text("restore_status").notNull().default("exported"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("backup_snapshots_owner_idx").on(t.ownerId, t.createdAt)],
);

export const deletedRecords = pgTable(
  "deleted_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").references(() => financeProfiles.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }).notNull().defaultNow(),
    restoredAt: timestamp("restored_at", { withTimezone: true }),
  },
  (t) => [index("deleted_records_profile_idx").on(t.profileId, t.deletedAt)],
);

export const deviceSyncState = pgTable(
  "device_sync_state",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    deviceId: text("device_id").notNull(),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    syncCursor: text("sync_cursor"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("device_sync_owner_device_unique").on(t.ownerId, t.deviceId)],
);

export const syncOperations = pgTable(
  "sync_operations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    operationType: text("operation_type").notNull(),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    status: syncOperationStatusEnum("status").notNull().default("pending"),
    conflictReason: text("conflict_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("sync_operations_owner_key_unique").on(t.ownerId, t.idempotencyKey)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").references(() => financeProfiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    kind: text("kind").notNull().default("reminder"),
    isRead: boolean("is_read").notNull().default(false),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_profile_idx").on(t.profileId, t.isRead)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").references(() => financeProfiles.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").references(() => authUser.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_profile_date_idx").on(t.profileId, t.createdAt)],
);
