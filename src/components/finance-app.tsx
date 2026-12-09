"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion, MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  Bot,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CreditCard,
  Eye,
  EyeOff,
  HandCoins,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import { authClient } from "@/lib/auth-client";
import { buildFullBackupPayload, validateBackupPayload } from "@/lib/finance/backup";
import { buildDefaultCategoriesForProfile, safeDeleteCategoryFromState } from "@/lib/finance/default-categories";
import {
  computeAccountBalance,
  computeAllAccountBalances,
  computeConsolidatedSummary,
  fromCents,
  toCents,
  validateRefundAmount,
  validateTransactionSplits,
} from "@/lib/finance/ledger";
import {
  AsyncMutationQueue,
  MutationHttpError,
  type MutationQueueSnapshot,
} from "@/lib/finance/mutation-queue";
import { computePaymentApplication } from "@/lib/finance/people-ledger";
import { broadcastTabSync, CROSS_TAB_CHANNEL_NAME } from "@/lib/finance/realtime-bus";
import { applyRuleMatchesToTransactions } from "@/lib/finance/rules-engine";
import { DEFAULT_DASHBOARD_WIDGETS, DEFAULT_LOCAL_STATE } from "@/lib/finance/seed";
import { DARK_TONE_STYLES, getDefaultAccountIconName, NAV_TONE_MAP } from "@/lib/finance/theme";
import { findSimilarAccounts } from "@/lib/finance/submission-guard";
import type {
  Account,
  AccountGroup,
  AccountInterestRateChange,
  AccountType,
  AttachmentRecord,
  AutomaticRule,
  BackupSnapshotRecord,
  Bill,
  Budget,
  BudgetPeriod,
  Category,
  DashboardWidgetConfig,
  Debt,
  DebtPayment,
  ExchangeRateEntry,
  FinanceProfile,
  FixedDeposit,
  FixedDepositContribution,
  FixedDepositRateChange,
  ImportBatchSummary,
  InterestCalcMethod,
  Investment,
  InvestmentAssetType,
  InvestmentTransaction,
  Label,
  Loan,
  LoanPayment,
  OwnerSettings,
  Person,
  PersonRelationship,
  ReconciliationSessionSummary,
  RecurrenceFrequency,
  RecurringTransaction,
  Refund,
  SavingsGoal,
  ShoppingList,
  ShoppingListItem,
  SidebarVisibilityMode,
  Subscription,
  SyncOutboxItem,
  Transaction,
  TransactionFilterState,
  TransactionTemplate,
  Transfer,
  Warranty,
} from "@/lib/finance/types";
import { computeFixedDepositSummary } from "@/lib/finance/interest-engine";
import { buildImportPreview, parseDelimited, type ColumnMapping, type ImportPreview } from "@/lib/importers";
import {
  clearLocalFinanceCaches,
  enqueueOutboxItem,
  listOutboxItems,
  loadLocalSnapshot,
  removeOutboxItem,
  saveLocalSnapshot,
  updateOutboxItem,
} from "@/lib/offline/idb";
import { AccountCustomizationPicker } from "@/components/ui/account-customization-picker";
import { AppLoader } from "@/components/ui/app-loader";
import { IconPicker } from "@/components/ui/icon-picker";
import { AiCommandModal } from "@/components/ui/ai-command-bar";
import { useIdempotentSubmit } from "@/components/ui/use-idempotent-submit";
import { DEFAULT_TRANSACTION_FILTERS } from "@/lib/finance/analytics-engine";
import { formatCompactCurrency, toLocalDateKey } from "@/lib/finance/formatters";
import type { AiContextSummary, AnalyzedImportRow, ProposedAiAction } from "@/lib/ai/finance-assistant";
import { DrawerShell, fmtDate, fmtMoney, ModalShell, NavigationIcon } from "@/components/ui/primitives";
import {
  UnifiedTransactionModal,
  type UnifiedEntryMode,
  type UnifiedTransactionSubmitPayload,
} from "@/components/ui/unified-transaction-modal";
import { OverviewView } from "@/components/views/overview-view";
import { TransactionsView } from "@/components/views/transactions-view";
import { DebtsLoansView } from "@/components/views/debts-loans-view";
import { PeopleView } from "@/components/views/people-view";
import {
  CalendarView,
  GOAL_CATEGORIES,
  GOAL_COLORS,
  PlannedPaymentsView,
  SavingsView,
} from "@/components/views/planning-view";
import { ShoppingListView } from "@/components/views/shopping-warranties-view";
import type { SettingsTab } from "@/components/views/settings-view";

function SkeletonSection() {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading view">
      <div className="h-7 w-48 rounded-[8px] ea-shimmer" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-26 rounded-[12px] border border-[var(--line)] ea-shimmer" />
        <div className="h-26 rounded-[12px] border border-[var(--line)] ea-shimmer" />
        <div className="h-26 rounded-[12px] border border-[var(--line)] ea-shimmer" />
      </div>
      <div className="h-64 rounded-[12px] border border-[var(--line)] ea-shimmer" />
    </div>
  );
}

const AnalyticsView = dynamic(
  () => import("@/components/views/analytics-view").then((m) => m.AnalyticsView),
  { loading: () => <SkeletonSection /> },
);
const InvestmentsView = dynamic(
  () => import("@/components/views/investments-view").then((m) => m.InvestmentsView),
  { loading: () => <SkeletonSection /> },
);
const SettingsView = dynamic(
  () => import("@/components/views/settings-view").then((m) => m.SettingsView),
  { loading: () => <SkeletonSection /> },
);

export type NavKey =
  | "overview"
  | "transactions"
  | "planned"
  | "calendar"
  | "loans"
  | "people"
  | "savings"
  | "investments"
  | "shopping"
  | "reports"
  | "settings";

type NavItemDef = {
  key: NavKey;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
};

// Centralized configuration modules (Accounts, Profiles, Categories, Budgets, Import/Export, Backup & Restore,
// Warranties & Documents) are unified under the Settings Control Center rather than duplicating sidebar items.
export const MAIN_NAV_ITEMS: NavItemDef[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "transactions", label: "Transactions", icon: CreditCard },
  { key: "planned", label: "Planned Payments", icon: CalendarClock },
  { key: "calendar", label: "Calendar", icon: CalendarDays },
  { key: "loans", label: "Debts & Loans", icon: HandCoins },
  { key: "people", label: "People & Contacts", icon: Users },
  { key: "savings", label: "Savings & Goals", icon: PiggyBank },
  { key: "investments", label: "Investments & Deposits", icon: TrendingUp },
  { key: "shopping", label: "Shopping List", icon: ShoppingCart },
  { key: "reports", label: "Reports & Analytics", icon: ChartNoAxesCombined },
];

export const BOTTOM_NAV_ITEMS: NavItemDef[] = [
  { key: "settings", label: "Settings", icon: Settings },
];

const ALL_NAV_ITEMS: NavItemDef[] = [...MAIN_NAV_ITEMS, ...BOTTOM_NAV_ITEMS];

const SETTINGS_ROUTE_MAP: Record<string, SettingsTab> = {
  settings: "general",
  general: "general",
  dashboard: "dashboard",
  customize_dashboard: "dashboard",
  profiles: "profiles",
  accounts: "accounts",
  categories: "categories",
  budgets: "budgets",
  transfers: "transfers",
  currencies: "currencies",
  templates: "templates",
  labels: "labels",
  rules: "rules",
  warranties: "warranties",
  import_export: "import_export",
  backup: "backup_restore",
  backup_restore: "backup_restore",
  data_recovery: "data_recovery",
  recycle_bin: "recycle_bin",
  security: "security",
  notifications: "notifications",
};

const uid = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

function normalizeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  refunds: Refund[],
  transfers: Transfer[],
): Account[] {
  return accounts.map((a) => ({
    ...a,
    balance: computeAccountBalance(a, transactions, refunds, transfers),
  }));
}

function FinanceAppShell({ initialNav = "overview" }: { initialNav?: NavKey }) {
  const queryClient = useQueryClient();
  const tabIdRef = useRef<string>(uid("tab"));
  const executedAiActionIdsRef = useRef<Set<string>>(new Set());

  const [nav, setNavState] = useState<NavKey>(initialNav);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [txFilters, setTxFilters] = useState<TransactionFilterState>({ ...DEFAULT_TRANSACTION_FILTERS });
  const [analyticsBreadcrumb, setAnalyticsBreadcrumb] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const setNav = (next: NavKey) => {
    setNavState(next);
    if (typeof window !== "undefined") {
      const targetPath =
        next === "transactions"
          ? "/transactions"
          : next === "reports"
            ? "/analytics"
            : "/";
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, "", targetPath);
      }
    }
  };

  const navigateToTarget = (target: string) => {
    const mappedSettingsTab = SETTINGS_ROUTE_MAP[target];
    if (mappedSettingsTab) {
      setSettingsTab(mappedSettingsTab);
      setNav("settings");
      return;
    }
    const validPrimary = ALL_NAV_ITEMS.some((item) => item.key === target);
    setNav(validPrimary ? (target as NavKey) : "overview");
  };

  const [sidebarMode, setSidebarModeState] = useState<SidebarVisibilityMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("ea_sidebar_mode");
      if (saved === "expanded" || saved === "collapsed" || saved === "hidden") return saved;
    }
    return "expanded";
  });
  const [aiCommandModal, setAiCommandModal] = useState<{ initialPrompt?: string } | null>(null);
  const [pendingAiImportFile, setPendingAiImportFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [remote, setRemote] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState<string>("");
  const [ownerName, setOwnerName] = useState<string>("Owner");
  const [selectedProfileId, setSelectedProfileId] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [focusedPersonId, setFocusedPersonId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAiCommandModal({});
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarModeState((curr) => {
          const next: SidebarVisibilityMode =
            curr === "expanded" ? "collapsed" : curr === "collapsed" ? "hidden" : "expanded";
          if (typeof window !== "undefined") window.localStorage.setItem("ea_sidebar_mode", next);
          setOwnerSettings((s) => ({ ...s, sidebarMode: next }));
          return next;
        });
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (e.key === "/" && tag !== "input" && tag !== "textarea" && tag !== "select") {
        e.preventDefault();
        setAiCommandModal({});
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Domain State (empty until database or local snapshot hydrates — never pre-populate fake sample data)
  const [ownerSettings, setOwnerSettings] = useState<OwnerSettings>(DEFAULT_LOCAL_STATE.ownerSettings);
  const [profiles, setProfiles] = useState<FinanceProfile[]>([]);
  const [accountGroups, setAccountGroups] = useState<AccountGroup[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [debtPayments, setDebtPayments] = useState<DebtPayment[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loanPayments, setLoanPayments] = useState<LoanPayment[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [investmentTransactions, setInvestmentTransactions] = useState<InvestmentTransaction[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [automaticRules, setAutomaticRules] = useState<AutomaticRule[]>([]);
  const [transactionTemplates, setTransactionTemplates] = useState<TransactionTemplate[]>([]);
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>([]);
  const [shoppingListItems, setShoppingListItems] = useState<ShoppingListItem[]>([]);
  const [warranties, setWarranties] = useState<Warranty[]>([]);
  const [exchangeRates, setExchangeRates] = useState<ExchangeRateEntry[]>([]);
  const [fixedDeposits, setFixedDeposits] = useState<FixedDeposit[]>([]);
  const [fixedDepositContributions, setFixedDepositContributions] = useState<FixedDepositContribution[]>([]);
  const [fixedDepositRateHistory, setFixedDepositRateHistory] = useState<FixedDepositRateChange[]>([]);
  const [accountInterestRateHistory, setAccountInterestRateHistory] = useState<AccountInterestRateChange[]>([]);
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);

  const [importBatches, setImportBatches] = useState<ImportBatchSummary[]>([]);
  const [backups, setBackups] = useState<BackupSnapshotRecord[]>([]);
  const [reconciliationSessions, setReconciliationSessions] = useState<ReconciliationSessionSummary[]>([]);
  const [outboxItems, setOutboxItems] = useState<SyncOutboxItem[]>([]);

  // Unified Transaction Modal State
  const [txModalConfig, setTxModalConfig] = useState<{
    mode: UnifiedEntryMode;
    editingTx?: Transaction | null;
    initialTemplate?: TransactionTemplate | null;
    defaultProfileId?: string;
    defaultAccountId?: string;
    defaultDate?: string;
  } | null>(null);

  // Other Modals
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [accAdvancedOpen, setAccAdvancedOpen] = useState(false);
  const [adjustModalAccount, setAdjustModalAccount] = useState<Account | null>(null);
  const [interestCreditAcc, setInterestCreditAcc] = useState<Account | null>(null);
  const [interestRateAcc, setInterestRateAcc] = useState<Account | null>(null);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<FinanceProfile | null>(null);
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [debtLoanModal, setDebtLoanModal] = useState<{ mode: "debt" | "loan"; defaultPersonId?: string } | null>(null);
  const [payObligationModal, setPayObligationModal] = useState<{
    mode: "debt" | "loan";
    record: Debt | Loan;
  } | null>(null);
  const [refundModalTx, setRefundModalTx] = useState<Transaction | null>(null);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [plannedModalMode, setPlannedModalMode] = useState<"bill" | "subscription" | "recurring" | null>(null);
  const [investmentModalOpen, setInvestmentModalOpen] = useState(false);
  const [tradeModalInvestment, setTradeModalInvestment] = useState<Investment | null>(null);

  const [fdModalOpen, setFdModalOpen] = useState(false);
  const [fdRateChangeTarget, setFdRateChangeTarget] = useState<FixedDeposit | null>(null);
  const [fdContributeTarget, setFdContributeTarget] = useState<FixedDeposit | null>(null);
  const [fdWithdrawTarget, setFdWithdrawTarget] = useState<FixedDeposit | null>(null);

  const [warrantyModalOpen, setWarrantyModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [reconcileModalOpen, setReconcileModalOpen] = useState(false);

  // Account Form State (with Progressive Disclosure for Interest & Alerts)
  const [accProfileId, setAccProfileId] = useState("prof-personal");
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<AccountType>("bank");
  const [accCurrency, setAccCurrency] = useState("LKR");
  const [accOpening, setAccOpening] = useState("0");
  const [accLimit, setAccLimit] = useState("");
  const [accStatementDay, setAccStatementDay] = useState("");
  const [accDueDay, setAccDueDay] = useState("");
  const [accBankName, setAccBankName] = useState("");
  const [accReference, setAccReference] = useState("");
  const [accInterestEnabled, setAccInterestEnabled] = useState(false);
  const [accAnnualRate, setAccAnnualRate] = useState("6.5");
  const [accInterestMethod, setAccInterestMethod] = useState<InterestCalcMethod>("daily_balance");
  const [accInterestFreq, setAccInterestFreq] = useState<RecurrenceFrequency>("monthly");
  const [accMinBalance, setAccMinBalance] = useState("");
  const [accLowThreshold, setAccLowThreshold] = useState("");
  const [accAlertsEnabled, setAccAlertsEnabled] = useState(false);
  const [accIncludeNetWorth, setAccIncludeNetWorth] = useState(true);
  const [accExcludeAnalytics, setAccExcludeAnalytics] = useState(false);
  const [accLabel, setAccLabel] = useState("");
  const [accNotes, setAccNotes] = useState("");
  const [accHideBalance, setAccHideBalance] = useState(false);
  const [accIcon, setAccIcon] = useState("landmark");
  const [accColor, setAccColor] = useState("#111318");
  const [accIconBg, setAccIconBg] = useState<string | null>(null);
  const [similarAccReviewed, setSimilarAccReviewed] = useState(false);
  const accountSubmit = useIdempotentSubmit("acc");
  const profileSubmit = useIdempotentSubmit("prof");
  const personSubmit = useIdempotentSubmit("per");
  const dlSubmit = useIdempotentSubmit("dl");
  const goalSubmit = useIdempotentSubmit("goal");
  const budgetSubmit = useIdempotentSubmit("bud");
  const plannedSubmit = useIdempotentSubmit("pl");
  const invSubmit = useIdempotentSubmit("inv");
  const fdSubmit = useIdempotentSubmit("fd");
  const warSubmit = useIdempotentSubmit("war");

  useEffect(() => { if (profileModalOpen) profileSubmit.reset(); }, [profileModalOpen, profileSubmit]);
  useEffect(() => { if (personModalOpen) personSubmit.reset(); }, [personModalOpen, personSubmit]);
  useEffect(() => { if (debtLoanModal) dlSubmit.reset(); }, [debtLoanModal, dlSubmit]);
  useEffect(() => { if (goalModalOpen) goalSubmit.reset(); }, [goalModalOpen, goalSubmit]);
  useEffect(() => { if (budgetModalOpen) budgetSubmit.reset(); }, [budgetModalOpen, budgetSubmit]);
  useEffect(() => { if (plannedModalMode) plannedSubmit.reset(); }, [plannedModalMode, plannedSubmit]);
  useEffect(() => { if (investmentModalOpen) invSubmit.reset(); }, [investmentModalOpen, invSubmit]);
  useEffect(() => { if (fdModalOpen) fdSubmit.reset(); }, [fdModalOpen, fdSubmit]);
  useEffect(() => { if (warrantyModalOpen) warSubmit.reset(); }, [warrantyModalOpen, warSubmit]);
  const [adjustTargetBalance, setAdjustTargetBalance] = useState("0");
  const [interestCreditAmt, setInterestCreditAmt] = useState("1000");
  const [interestNewRate, setInterestNewRate] = useState("7.5");
  const [interestEffDate, setInterestEffDate] = useState(toLocalDateKey());

  // Profile Form State (with IconPicker!)
  const [profName, setProfName] = useState("");
  const [profDesc, setProfDesc] = useState("");
  const [profType, setProfType] = useState<"personal" | "business">("business");
  const [profCurrency, setProfCurrency] = useState("LKR");
  const [profIcon, setProfIcon] = useState("briefcase-business");
  const [profIconBg, setProfIconBg] = useState("#EAF4F0");

  // Person Form State (with address + avatarUrl!)
  const [personName, setPersonName] = useState("");
  const [personRel, setPersonRel] = useState<PersonRelationship>("friend");
  const [personPhone, setPersonPhone] = useState("");
  const [personEmail, setPersonEmail] = useState("");
  const [personAddress, setPersonAddress] = useState("");
  const [personNotes, setPersonNotes] = useState("");

  // Debt / Loan Form State
  const [dlPersonId, setDlPersonId] = useState("");
  const [dlProfileId, setDlProfileId] = useState("prof-personal");
  const [dlAccountId, setDlAccountId] = useState("");
  const [dlAmount, setDlAmount] = useState("");
  const [dlDesc, setDlDesc] = useState("");
  const [dlInterest, setDlInterest] = useState("0");
  const [dlSchedule, setDlSchedule] = useState("Monthly");
  const [dlDueDate, setDlDueDate] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payAccountId, setPayAccountId] = useState("");
  const [payNote, setPayNote] = useState("");

  // Refund, Budget, Goal, Planned, Investment, FD, Warranty, Reconcile, Import Form States
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("Merchant refund");
  const [budName, setBudName] = useState("");
  const [budAmount, setBudAmount] = useState("50000");
  const [budCategoryId, setBudCategoryId] = useState("");
  const [budPeriod, setBudPeriod] = useState<BudgetPeriod>("monthly");
  const [budEnvelope, setBudEnvelope] = useState(false);
  const [budRollover, setBudRollover] = useState(true);
  const [budProfileId, setBudProfileId] = useState("prof-personal");
  const [goalName, setGoalName] = useState("");
  const [goalCategory, setGoalCategory] = useState("General Savings");
  const [goalProfileId, setGoalProfileId] = useState("prof-personal");
  const [goalLinkedAccountId, setGoalLinkedAccountId] = useState("");
  const [goalTarget, setGoalTarget] = useState("250000");
  const [goalCurrent, setGoalCurrent] = useState("0");
  const [goalMonthly, setGoalMonthly] = useState("25000");
  const [goalTargetDate, setGoalTargetDate] = useState("");
  const [goalColor, setGoalColor] = useState("#111318");
  const [goalSinking, setGoalSinking] = useState(false);
  const [plName, setPlName] = useState("");
  const [plPayee, setPlPayee] = useState("");
  const [plAmount, setPlAmount] = useState("5000");
  const [plFreq, setPlFreq] = useState<RecurrenceFrequency>("monthly");
  const [plDate, setPlDate] = useState(toLocalDateKey());
  const [plKind, setPlKind] = useState<"income" | "expense">("expense");

  const [invSymbol, setInvSymbol] = useState("");
  const [invName, setInvName] = useState("");
  const [invType, setInvType] = useState<InvestmentAssetType>("etf");
  const [invQty, setInvQty] = useState("10");
  const [invCost, setInvCost] = useState("100");
  const [invPrice, setInvPrice] = useState("100");
  const [invCurrency, setInvCurrency] = useState("USD");
  const [tradeSide, setTradeSide] = useState<"buy" | "sell">("buy");
  const [tradeQty, setTradeQty] = useState("5");
  const [tradePrice, setTradePrice] = useState("105");
  const [tradeFee, setTradeFee] = useState("0");

  // Fixed Deposit Form State
  const [fdBankName, setFdBankName] = useState("");
  const [fdDepositName, setFdDepositName] = useState("");
  const [fdPrincipal, setFdPrincipal] = useState("500000");
  const [fdRate, setFdRate] = useState("11.0");
  const [fdStartDate, setFdStartDate] = useState(toLocalDateKey());
  const [fdMaturityDate, setFdMaturityDate] = useState(toLocalDateKey(new Date(Date.now() + 365 * 86400000)));
  const [fdTenureMonths, setFdTenureMonths] = useState("12");
  const [fdMethod, setFdMethod] = useState<InterestCalcMethod>("compound_monthly");
  const [fdIsRecurring, setFdIsRecurring] = useState(false);
  const [fdMonthlyContrib, setFdMonthlyContrib] = useState("25000");
  const [fdLinkedAccId, setFdLinkedAccId] = useState("");
  const [fdDocName, setFdDocName] = useState("");
  const [fdNotes, setFdNotes] = useState("");

  const [fdNewRate, setFdNewRate] = useState("12.0");
  const [fdRateEffDate, setFdRateEffDate] = useState(toLocalDateKey());
  const [fdRateNote, setFdRateNote] = useState("");
  const [fdContribAmt, setFdContribAmt] = useState("25000");
  const [fdPenalty, setFdPenalty] = useState("0");

  const [warProduct, setWarProduct] = useState("");
  const [warMerchant, setWarMerchant] = useState("");
  const [warPurchaseDate, setWarPurchaseDate] = useState(toLocalDateKey());
  const [warPrice, setWarPrice] = useState("50000");
  const [warMonths, setWarMonths] = useState("24");
  const [warInvoice, setWarInvoice] = useState("");
  const [reconAccountId, setReconAccountId] = useState("");
  const [reconClosing, setReconClosing] = useState("0");
  const [importProfileId, setImportProfileId] = useState("prof-personal");
  const [importFileName, setImportFileName] = useState("");
  const [importRawText, setImportRawText] = useState("");
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [importMapping, setImportMapping] = useState<ColumnMapping>({});
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3600);
  };

  // Debounce search input (200ms) for smooth large-dataset filtering
  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput), 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Global keyboard shortcut: N opens Unified Add Transaction Modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setTxModalConfig({ mode: "expense", defaultProfileId: selectedProfileId });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedProfileId]);

  // Persist local IndexedDB snapshot whenever core domain state changes
  useEffect(() => {
    if (loading) return;
    const snap = {
      ownerSettings,
      profiles,
      accountGroups,
      accounts,
      categories,
      transactions,
      refunds,
      transfers,
      people,
      debts,
      debtPayments,
      loans,
      loanPayments,
      budgets,
      bills,
      subscriptions,
      recurringTransactions,
      savingsGoals,
      investments,
      investmentTransactions,
      labels,
      automaticRules,
      transactionTemplates,
      shoppingLists,
      shoppingListItems,
      warranties,
      exchangeRates,
      fixedDeposits,
      fixedDepositContributions,
      fixedDepositRateHistory,
      accountInterestRateHistory,
      attachments,
    };
    void saveLocalSnapshot("state", snap);
  }, [
    loading,
    ownerSettings,
    profiles,
    accountGroups,
    accounts,
    categories,
    transactions,
    refunds,
    transfers,
    people,
    debts,
    debtPayments,
    loans,
    loanPayments,
    budgets,
    bills,
    subscriptions,
    recurringTransactions,
    savingsGoals,
    investments,
    investmentTransactions,
    labels,
    automaticRules,
    transactionTemplates,
    shoppingLists,
    shoppingListItems,
    warranties,
    exchangeRates,
    fixedDeposits,
    fixedDepositContributions,
    fixedDepositRateHistory,
    accountInterestRateHistory,
    attachments,
  ]);

  const applyHydratedState = (data: Partial<typeof DEFAULT_LOCAL_STATE> & Record<string, any>, isRemoteMode: boolean) => {
    setRemote(isRemoteMode);
    if (data.owner) {
      setOwnerEmail(data.owner.email ?? "");
      setOwnerName(data.owner.name ?? "Owner");
    }
    const nextSettings: OwnerSettings = {
      ...DEFAULT_LOCAL_STATE.ownerSettings,
      ...(data.ownerSettings ?? {}),
      dashboardWidgets: data.ownerSettings?.dashboardWidgets?.length
        ? data.ownerSettings.dashboardWidgets
        : DEFAULT_DASHBOARD_WIDGETS,
    };
    setOwnerSettings(nextSettings);
    if (nextSettings.sidebarMode === "expanded" || nextSettings.sidebarMode === "collapsed" || nextSettings.sidebarMode === "hidden") {
      setSidebarModeState(nextSettings.sidebarMode);
      if (typeof window !== "undefined") window.localStorage.setItem("ea_sidebar_mode", nextSettings.sidebarMode);
    }
    setProfiles(isRemoteMode ? (data.profiles ?? []) : (data.profiles ?? DEFAULT_LOCAL_STATE.profiles));
    setAccountGroups(data.accountGroups ?? []);
    setCategories(
      isRemoteMode
        ? (data.categories ?? [])
        : (data.categories?.length ? data.categories : DEFAULT_LOCAL_STATE.categories),
    );
    const txs = data.transactions ?? [];
    const refs = data.refunds ?? [];
    const trs = data.transfers ?? [];
    setTransactions(txs);
    setRefunds(refs);
    setTransfers(trs);
    setAccounts(isRemoteMode ? data.accounts ?? [] : normalizeAccountBalances(data.accounts ?? [], txs, refs, trs));
    setPeople(data.people ?? []);
    setDebts(data.debts ?? []);
    setDebtPayments(data.debtPayments ?? []);
    setLoans(data.loans ?? []);
    setLoanPayments(data.loanPayments ?? []);
    setBudgets(data.budgets ?? []);
    setBills(data.bills ?? []);
    setSubscriptions(data.subscriptions ?? []);
    setRecurringTransactions(data.recurringTransactions ?? []);
    setSavingsGoals(data.savingsGoals ?? []);
    setInvestments(data.investments ?? []);
    setInvestmentTransactions(data.investmentTransactions ?? []);
    setLabels(data.labels ?? []);
    setAutomaticRules(data.automaticRules ?? []);
    setTransactionTemplates(data.transactionTemplates ?? []);
    setShoppingLists(data.shoppingLists ?? []);
    setShoppingListItems(data.shoppingListItems ?? []);
    setWarranties(data.warranties ?? []);
    setExchangeRates(data.exchangeRates ?? []);
    setFixedDeposits(data.fixedDeposits ?? []);
    setFixedDepositContributions(data.fixedDepositContributions ?? []);
    setFixedDepositRateHistory(data.fixedDepositRateHistory ?? []);
    setAccountInterestRateHistory(data.accountInterestRateHistory ?? []);
    setAttachments(data.attachments ?? []);
    if (data.importBatches) setImportBatches(data.importBatches);
    if (data.backups) setBackups(data.backups);
    if (data.reconciliationSessions) setReconciliationSessions(data.reconciliationSessions);
  };

  // React Query hydrated loader + cross-tab & cross-device SSE listener
  const financeQuery = useQuery({
    queryKey: ["finance-ledger"],
    queryFn: async () => {
      try {
        const res = await fetch("/api/finance", { cache: "no-store" });
        if (res.status === 401 || res.status === 403) {
          if (typeof window !== "undefined") {
            const cur = window.location.pathname + window.location.search;
            const nextParam = cur.startsWith("/login") ? "" : `&next=${encodeURIComponent(cur)}`;
            window.location.replace(`/login?reason=expired${nextParam}`);
          }
          throw new Error("AUTH_REQUIRED");
        }
        if (res.ok) {
          const json = await res.json();
          return { mode: "remote" as const, data: json };
        }
      } catch (err) {
        if (err instanceof Error && err.message === "AUTH_REQUIRED") {
          throw err;
        }
        // Fallback to local IndexedDB snapshot only on transient offline/network error
      }
      const cached = await loadLocalSnapshot<typeof DEFAULT_LOCAL_STATE>("state");
      return { mode: "local" as const, data: cached ?? DEFAULT_LOCAL_STATE };
    },
    retry: (failureCount, err) => {
      if (err instanceof Error && err.message === "AUTH_REQUIRED") return false;
      return failureCount < 2;
    },
    staleTime: 10_000,
  });

  // Synchronous state mirrors so rapid consecutive optimistic updates compute against latest mutations
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;
  const transactionsRef = useRef(transactions);
  transactionsRef.current = transactions;
  const refundsRef = useRef(refunds);
  refundsRef.current = refunds;
  const transfersRef = useRef(transfers);
  transfersRef.current = transfers;
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;
  const peopleRef = useRef(people);
  peopleRef.current = people;
  const debtsRef = useRef(debts);
  debtsRef.current = debts;
  const loansRef = useRef(loans);
  loansRef.current = loans;
  const budgetsRef = useRef(budgets);
  budgetsRef.current = budgets;
  const billsRef = useRef(bills);
  billsRef.current = bills;
  const subscriptionsRef = useRef(subscriptions);
  subscriptionsRef.current = subscriptions;
  const recurringRef = useRef(recurringTransactions);
  recurringRef.current = recurringTransactions;
  const savingsGoalsRef = useRef(savingsGoals);
  savingsGoalsRef.current = savingsGoals;
  const investmentsRef = useRef(investments);
  investmentsRef.current = investments;
  const fixedDepositsRef = useRef(fixedDeposits);
  fixedDepositsRef.current = fixedDeposits;
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  const rulesRef = useRef(automaticRules);
  rulesRef.current = automaticRules;
  const templatesRef = useRef(transactionTemplates);
  templatesRef.current = transactionTemplates;
  const warrantiesRef = useRef(warranties);
  warrantiesRef.current = warranties;
  const shoppingListsRef = useRef(shoppingLists);
  shoppingListsRef.current = shoppingLists;
  const shoppingItemsRef = useRef(shoppingListItems);
  shoppingItemsRef.current = shoppingListItems;

  const [queueSnapshot, setQueueSnapshot] = useState<MutationQueueSnapshot>({
    pendingCount: 0,
    inFlightLabels: [],
    failed: [],
    lastConfirmedAt: null,
    lastConfirmedLabel: null,
  });
  const [justSynced, setJustSynced] = useState(false);
  const needsDeferredRefreshRef = useRef(false);
  const prevPendingCountRef = useRef(0);
  const mutationQueueRef = useRef<AsyncMutationQueue | null>(null);

  const commitLedger = (opts: {
    accounts?: Account[];
    transactions?: Transaction[];
    refunds?: Refund[];
    transfers?: Transfer[];
  }) => {
    const baseAcc = opts.accounts ?? accountsRef.current;
    const nextTx = opts.transactions ?? transactionsRef.current;
    const nextRef = opts.refunds ?? refundsRef.current;
    const nextTr = opts.transfers ?? transfersRef.current;
    const balanced = computeAllAccountBalances(baseAcc, nextTx, nextRef, nextTr);
    accountsRef.current = balanced;
    transactionsRef.current = nextTx;
    refundsRef.current = nextRef;
    transfersRef.current = nextTr;
    setAccounts(balanced);
    if (opts.transactions !== undefined) setTransactions(nextTx);
    if (opts.refunds !== undefined) setRefunds(nextRef);
    if (opts.transfers !== undefined) setTransfers(nextTr);
  };

  useEffect(() => {
    if (!financeQuery.data) return;
    // Never clobber unconfirmed optimistic edits with a stale server snapshot
    if ((mutationQueueRef.current?.getSnapshot().pendingCount ?? 0) > 0) {
      needsDeferredRefreshRef.current = true;
      return;
    }
    applyHydratedState(financeQuery.data.data, financeQuery.data.mode === "remote");
    void listOutboxItems().then(setOutboxItems);
    setLoading(false);
  }, [financeQuery.data]);

  // Warn before unloading tab while DB writes are still syncing
  useEffect(() => {
    if (queueSnapshot.pendingCount === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [queueSnapshot.pendingCount]);

  // Cross-tab BroadcastChannel listener + Cross-device SSE listener (skips self-tab echoes)
  useEffect(() => {
    const handleExternalSync = (incomingTabId?: string | null) => {
      if (incomingTabId && incomingTabId === tabIdRef.current) return;
      if ((mutationQueueRef.current?.getSnapshot().pendingCount ?? 0) > 0) {
        needsDeferredRefreshRef.current = true;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["finance-ledger"] });
    };

    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      ch = new BroadcastChannel(CROSS_TAB_CHANNEL_NAME);
      ch.onmessage = (ev) => {
        handleExternalSync(ev.data?.sourceTabId);
      };
    }

    let es: EventSource | null = null;
    if (remote && typeof EventSource !== "undefined") {
      es = new EventSource("/api/finance/events");
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed?.type && parsed.type !== "connected") {
            handleExternalSync(parsed.sourceTabId);
          }
        } catch {
          // Ignore keepalive
        }
      };
    }

    return () => {
      ch?.close();
      es?.close();
    };
  }, [remote, queryClient]);

  const notifyRealtimeChange = async (actionName: string) => {
    broadcastTabSync(actionName, tabIdRef.current);
  };

  const loadData = async () => {
    await queryClient.invalidateQueries({ queryKey: ["finance-ledger"] });
    await queryClient.refetchQueries({ queryKey: ["finance-ledger"] });
  };

  const visibleProfileIds = useMemo(() => {
    if (selectedProfileId !== "all") return [selectedProfileId];
    return profiles.filter((p) => !p.isArchived).map((p) => p.id);
  }, [profiles, selectedProfileId]);

  const activeProfiles = useMemo(() => profiles.filter((p) => !p.isArchived), [profiles]);
  const selectedProfile = profiles.find((p) => p.id === selectedProfileId);
  const reportingCurrency = selectedProfile?.baseCurrency ?? ownerSettings.defaultCurrency ?? "LKR";
  const selectedProfileLabel = selectedProfile ? selectedProfile.name : "All Profiles";

  const visibleAccounts = useMemo(
    () => accounts.filter((a) => visibleProfileIds.includes(a.profileId)),
    [accounts, visibleProfileIds],
  );
  const visibleTransactions = useMemo(
    () => transactions.filter((t) => visibleProfileIds.includes(t.profileId)),
    [transactions, visibleProfileIds],
  );
  const visibleTransfers = useMemo(
    () =>
      transfers.filter(
        (t) =>
          !t.isDeleted &&
          (visibleProfileIds.includes(t.sourceProfileId) ||
            visibleProfileIds.includes(t.destinationProfileId)),
      ),
    [transfers, visibleProfileIds],
  );
  const visibleCategories = useMemo(() => {
    if (selectedProfileId !== "all") return categories.filter((c) => c.profileId === selectedProfileId);
    return categories;
  }, [categories, selectedProfileId]);

  const summary = useMemo(
    () =>
      computeConsolidatedSummary({
        profiles,
        accounts,
        transactions,
        refunds,
        transfers,
        selectedProfileId,
        reportingCurrency,
      }),
    [profiles, accounts, transactions, refunds, transfers, selectedProfileId, reportingCurrency],
  );

  const postRemote = async (action: string, payload: Record<string, unknown>, idempotencyKey?: string) => {
    const key = idempotencyKey ?? uid("idem");
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-tab-id": tabIdRef.current,
        "Idempotency-Key": key,
      },
      body: JSON.stringify({ action, idempotencyKey: key, ...payload }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Operation failed" }));
      if (res.status === 409) {
        await enqueueOutboxItem({
          idempotencyKey: key,
          action,
          payload,
          status: "conflict",
          conflictReason: err.error,
          createdAt: new Date().toISOString(),
        });
        setOutboxItems(await listOutboxItems());
      }
      throw new MutationHttpError(err.error || "Operation failed", res.status);
    }
    broadcastTabSync(action, tabIdRef.current);
    return res.json();
  };

  if (!mutationQueueRef.current) {
    mutationQueueRef.current = new AsyncMutationQueue(
      (action, payload, idempotencyKey) => postRemote(action, payload, idempotencyKey),
    );
  }

  useEffect(() => {
    const q = mutationQueueRef.current;
    if (!q) return;
    let syncedTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = q.subscribe((snap) => {
      setQueueSnapshot(snap);
      const prev = prevPendingCountRef.current;
      prevPendingCountRef.current = snap.pendingCount;
      if (prev > 0 && snap.pendingCount === 0) {
        if (snap.failed.length === 0) {
          setJustSynced(true);
          if (syncedTimer) clearTimeout(syncedTimer);
          syncedTimer = setTimeout(() => setJustSynced(false), 2200);
        }
        if (needsDeferredRefreshRef.current) {
          needsDeferredRefreshRef.current = false;
          void queryClient.invalidateQueries({ queryKey: ["finance-ledger"] });
        }
      }
    });
    return () => {
      unsub();
      if (syncedTimer) clearTimeout(syncedTimer);
    };
  }, [queryClient]);

  const enqueueRemote = (
    action: string,
    label: string,
    payload: Record<string, unknown>,
    opts: {
      idempotencyKey?: string;
      tempId?: string;
      dependencyKey?: string;
      waitForKeys?: string[];
      onSuccess?: (result: unknown) => void;
      rollback?: () => void;
    } = {},
  ) => {
    if (!remote || !mutationQueueRef.current) return;
    mutationQueueRef.current.enqueue({
      action,
      label,
      buildPayload: () => payload,
      idempotencyKey: opts.idempotencyKey ?? uid("idem"),
      dependencyKey: opts.dependencyKey,
      waitForKeys: opts.waitForKeys,
      onSuccess: (res) => {
        opts.onSuccess?.(res);
      },
      onRollback: () => {
        opts.rollback?.();
        showToast(`Failed: ${label} — changes reverted.`);
      },
    });
  };

  const recomputeLocalAccounts = (
    nextAccounts: Account[],
    nextTx: Transaction[],
    nextRefunds: Refund[],
    nextTransfers: Transfer[],
  ) => {
    const balanced = computeAllAccountBalances(nextAccounts, nextTx, nextRefunds, nextTransfers);
    accountsRef.current = balanced;
    transactionsRef.current = nextTx;
    refundsRef.current = nextRefunds;
    transfersRef.current = nextTransfers;
    setAccounts(balanced);
  };

  const handleSignOut = async () => {
    await clearLocalFinanceCaches(true).catch(() => {});
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_STATIC_CACHES" });
    }
    await fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => authClient.signOut().catch(() => {}));
    window.location.replace("/login");
  };

  const flushOutbox = async () => {
    if (!remote) {
      showToast("Sign in as the owner to sync local changes to PostgreSQL.");
      return;
    }
    let synced = 0;
    for (const item of outboxItems.filter((x) => x.status === "pending")) {
      try {
        await postRemote(item.action, item.payload, item.idempotencyKey);
        await removeOutboxItem(item.idempotencyKey);
        synced++;
      } catch (e) {
        await updateOutboxItem({
          ...item,
          status: "conflict",
          conflictReason: e instanceof Error ? e.message : "Sync failed",
        });
      }
    }
    setOutboxItems(await listOutboxItems());
    await loadData();
    showToast(`Synced ${synced} queued operation(s).`);
  };

  // Unified Submit Handler for Income | Expense | Transfer
  const handleUnifiedSubmit = async (p: UnifiedTransactionSubmitPayload) => {
    if (p.mode === "transfer") {
      if (!p.sourceAccountId || !p.destinationAccountId || p.sourceAccountId === p.destinationAccountId) {
        showToast("Choose two distinct accounts for a transfer.");
        return;
      }
      const srcAcc = accountsRef.current.find((a) => a.id === p.sourceAccountId);
      const dstAcc = accountsRef.current.find((a) => a.id === p.destinationAccountId);
      const tempTrId = uid("tr");
      const created: Transfer = {
        id: tempTrId,
        sourceProfileId: p.sourceProfileId ?? srcAcc?.profileId ?? p.profileId,
        destinationProfileId: p.destinationProfileId ?? dstAcc?.profileId ?? p.profileId,
        sourceAccountId: p.sourceAccountId,
        destinationAccountId: p.destinationAccountId,
        sourceAmount: p.amount,
        destinationAmount: p.destinationAmount ?? p.amount,
        sourceCurrency: srcAcc?.currency ?? p.currency,
        destinationCurrency: dstAcc?.currency ?? p.currency,
        exchangeRate: p.exchangeRate ?? 1,
        fee: p.fee ?? 0,
        purpose: p.purpose ?? "own_account",
        note: p.note,
        occurredAt: p.occurredAt,
      };
      const nextTr = [created, ...transfersRef.current];
      commitLedger({ transfers: nextTr });
      setTxModalConfig(null);

      if (remote) {
        const waitKeys: string[] = [];
        if (p.sourceAccountId.startsWith("acc_")) waitKeys.push(`account:${p.sourceAccountId}`);
        if (p.destinationAccountId.startsWith("acc_")) waitKeys.push(`account:${p.destinationAccountId}`);
        enqueueRemote(
          "transfer.create",
          "Transfer",
          {
            sourceAccountId: p.sourceAccountId,
            destinationAccountId: p.destinationAccountId,
            sourceAmount: p.amount,
            destinationAmount: p.destinationAmount ?? p.amount,
            exchangeRate: p.exchangeRate ?? 1,
            fee: p.fee ?? 0,
            purpose: p.purpose ?? "own_account",
            note: p.note,
            occurredAt: p.occurredAt,
          },
          {
            idempotencyKey: p.idempotencyKey,
            tempId: tempTrId,
            dependencyKey: `transfer:${tempTrId}`,
            waitForKeys: waitKeys,
            onSuccess: (res) => {
              const confirmedId = (res as { transfer?: { id?: string } })?.transfer?.id;
              if (confirmedId && confirmedId !== tempTrId) {
                mutationQueueRef.current?.registerAlias(tempTrId, confirmedId);
                const patched = transfersRef.current.map((tr) => (tr.id === tempTrId ? { ...tr, id: confirmedId } : tr));
                transfersRef.current = patched;
                setTransfers(patched);
              }
            },
            rollback: () => {
              const reverted = transfersRef.current.filter((tr) => tr.id !== tempTrId);
              commitLedger({ transfers: reverted });
            },
          },
        );
      } else {
        showToast("Atomic transfer posted across ledger.");
      }
      return;
    }

    if (p.splits.length) {
      try {
        validateTransactionSplits(p.amount, p.splits);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Splits must equal total amount.");
        return;
      }
    }

    const waitKeys: string[] = [];
    if (p.accountId.startsWith("acc_")) waitKeys.push(`account:${p.accountId}`);
    if (p.editingTxId?.startsWith("tx_")) waitKeys.push(`tx:${p.editingTxId}`);

    if (p.editingTxId) {
      const targetId = p.editingTxId;
      const prevTx = transactionsRef.current.find((t) => t.id === targetId);
      const nextTx = transactionsRef.current.map((t) =>
        t.id === targetId
          ? {
              ...t,
              profileId: p.profileId,
              accountId: p.accountId,
              categoryId: p.categoryId,
              subcategoryId: p.subcategoryId,
              kind: p.mode as "income" | "expense",
              amount: p.amount,
              currency: p.currency,
              category: p.categoryName,
              subcategory: p.subcategoryName,
              description: p.description,
              payee: p.payee,
              paymentMethod: p.paymentMethod,
              referenceNumber: p.referenceNumber ?? null,
              note: p.note,
              status: p.status,
              tags: p.tags,
              occurredAt: p.occurredAt,
              splits: p.splits,
            }
          : t,
      );
      commitLedger({ transactions: nextTx });
      if (p.attachment) {
        setAttachments((prev) => [p.attachment!, ...prev]);
      }
      setTxModalConfig(null);

      if (remote) {
        enqueueRemote(
          "transaction.update",
          `Update "${p.description || p.categoryName}"`,
          {
            id: targetId,
            profileId: p.profileId,
            accountId: p.accountId,
            categoryId: p.categoryId ?? undefined,
            subcategoryId: p.subcategoryId ?? undefined,
            kind: p.mode,
            amount: p.amount,
            category: p.categoryName,
            description: p.description,
            payee: p.payee,
            paymentMethod: p.paymentMethod,
            referenceNumber: p.referenceNumber,
            note: p.note,
            status: p.status,
            tags: p.tags,
            occurredAt: p.occurredAt,
            splits: p.splits,
          },
          {
            idempotencyKey: p.idempotencyKey,
            waitForKeys: waitKeys,
            rollback: () => {
              if (!prevTx) return;
              const restored = transactionsRef.current.map((t) => (t.id === prevTx.id ? prevTx : t));
              commitLedger({ transactions: restored });
            },
          },
        );
        if (p.attachment) {
          enqueueRemote("attachment.create", "Attachment upload", {
            profileId: p.profileId,
            transactionId: targetId,
            entityType: "transaction",
            fileName: p.attachment.fileName,
            mimeType: p.attachment.mimeType,
            sizeBytes: p.attachment.sizeBytes,
            storageKey: p.attachment.storageKey,
            thumbnailUrl: p.attachment.thumbnailUrl ?? null,
          }, {
            waitForKeys: targetId.startsWith("tx_") ? [`tx:${targetId}`] : undefined,
          });
        }
      } else {
        showToast("Transaction updated.");
      }
      return;
    }

    const tempTxId = uid("tx");
    const created: Transaction = {
      id: tempTxId,
      profileId: p.profileId,
      accountId: p.accountId,
      categoryId: p.categoryId,
      subcategoryId: p.subcategoryId,
      kind: p.mode as "income" | "expense",
      transactionType: p.mode,
      status: p.status,
      amount: p.amount,
      currency: p.currency,
      category: p.categoryName,
      subcategory: p.subcategoryName,
      description: p.description,
      payee: p.payee,
      paymentMethod: p.paymentMethod,
      referenceNumber: p.referenceNumber ?? null,
      note: p.note,
      occurredAt: p.occurredAt,
      splits: p.splits,
      tags: p.tags,
    };
    commitLedger({ transactions: [created, ...transactionsRef.current] });
    if (p.attachment) {
      setAttachments((prev) => [p.attachment!, ...prev]);
    }
    setTxModalConfig(null);

    if (remote) {
      enqueueRemote(
        "transaction.create",
        `Add "${p.description || p.categoryName}"`,
        {
          profileId: p.profileId,
          accountId: p.accountId,
          categoryId: p.categoryId ?? undefined,
          subcategoryId: p.subcategoryId ?? undefined,
          kind: p.mode,
          amount: p.amount,
          category: p.categoryName,
          description: p.description,
          payee: p.payee,
          paymentMethod: p.paymentMethod,
          referenceNumber: p.referenceNumber,
          note: p.note,
          status: p.status,
          tags: p.tags,
          occurredAt: p.occurredAt,
          splits: p.splits,
        },
        {
          idempotencyKey: p.idempotencyKey,
          tempId: tempTxId,
          dependencyKey: `tx:${tempTxId}`,
          waitForKeys: waitKeys,
          onSuccess: (res) => {
            const confirmedId = (res as { transaction?: { id?: string } })?.transaction?.id;
            if (confirmedId && confirmedId !== tempTxId) {
              mutationQueueRef.current?.registerAlias(tempTxId, confirmedId);
              const patched = transactionsRef.current.map((t) => (t.id === tempTxId ? { ...t, id: confirmedId } : t));
              transactionsRef.current = patched;
              setTransactions(patched);
            }
          },
          rollback: () => {
            const reverted = transactionsRef.current.filter((t) => t.id !== tempTxId);
            commitLedger({ transactions: reverted });
          },
        },
      );
      if (p.attachment) {
        enqueueRemote("attachment.create", "Attachment upload", {
          profileId: p.profileId,
          transactionId: tempTxId,
          entityType: "transaction",
          fileName: p.attachment.fileName,
          mimeType: p.attachment.mimeType,
          sizeBytes: p.attachment.sizeBytes,
          storageKey: p.attachment.storageKey,
          thumbnailUrl: p.attachment.thumbnailUrl ?? null,
        }, {
          waitForKeys: [`tx:${tempTxId}`],
        });
      }
    } else {
      showToast("Entry saved.");
    }
  };

  // Account Handlers
  const openAccountModal = (acc?: Account) => {
    accountSubmit.reset();
    setSimilarAccReviewed(false);
    setAccAdvancedOpen(Boolean(acc?.interestEnabled || acc?.balanceAlertsEnabled));
    if (acc) {
      setEditingAccount(acc);
      setAccProfileId(acc.profileId);
      setAccName(acc.name);
      setAccType(acc.type as AccountType);
      setAccCurrency(acc.currency);
      setAccOpening(String(acc.openingBalance));
      setAccLimit(acc.creditLimit ? String(acc.creditLimit) : "");
      setAccStatementDay(acc.statementDay ? String(acc.statementDay) : "");
      setAccDueDay(acc.dueDay ? String(acc.dueDay) : "");
      setAccBankName(acc.bankName ?? "");
      setAccReference(acc.accountReference ?? "");
      setAccInterestEnabled(Boolean(acc.interestEnabled));
      setAccAnnualRate(acc.annualInterestRate ? String(acc.annualInterestRate) : "6.5");
      setAccInterestMethod(acc.interestCalcMethod ?? "daily_balance");
      setAccInterestFreq(acc.interestPaymentFrequency ?? "monthly");
      setAccMinBalance(acc.minimumBalance ? String(acc.minimumBalance) : "");
      setAccLowThreshold(acc.lowBalanceThreshold ? String(acc.lowBalanceThreshold) : "");
      setAccAlertsEnabled(Boolean(acc.balanceAlertsEnabled));
      setAccIncludeNetWorth(acc.includeInNetWorth !== false);
      setAccExcludeAnalytics(Boolean(acc.excludeFromAnalytics || acc.excludeFromStats));
      setAccLabel(acc.label ?? "");
      setAccNotes(acc.notes ?? "");
      setAccHideBalance(Boolean(acc.hideBalance));
      setAccIcon(acc.icon && acc.icon !== "circle" ? acc.icon : getDefaultAccountIconName(acc.type));
      setAccColor(acc.color && acc.color !== "#13845B" ? acc.color : "#111318");
      setAccIconBg(acc.iconBg ?? null);
    } else {
      setEditingAccount(null);
      setAccProfileId(selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId);
      setAccName("");
      setAccType("bank");
      setAccCurrency(reportingCurrency);
      setAccOpening("0");
      setAccLimit("");
      setAccStatementDay("");
      setAccDueDay("");
      setAccBankName("");
      setAccReference("");
      setAccInterestEnabled(false);
      setAccAnnualRate("6.5");
      setAccInterestMethod("daily_balance");
      setAccInterestFreq("monthly");
      setAccMinBalance("");
      setAccLowThreshold("");
      setAccAlertsEnabled(false);
      setAccIncludeNetWorth(true);
      setAccExcludeAnalytics(false);
      setAccLabel("");
      setAccNotes("");
      setAccHideBalance(false);
      setAccIcon(getDefaultAccountIconName("bank"));
      setAccColor("#111318");
      setAccIconBg(null);
    }
    setAccountModalOpen(true);
  };

  const similarAccounts = useMemo(
    () =>
      editingAccount
        ? []
        : findSimilarAccounts(
            {
              profileId: accProfileId,
              name: accName,
              type: accType,
              bankName: accBankName,
              accountReference: accReference,
            },
            accounts,
          ),
    [editingAccount, accProfileId, accName, accType, accBankName, accReference, accounts],
  );

  const handleSaveAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!accName.trim() || accountSubmit.isSubmitting) return;
    if (!editingAccount && similarAccounts.length > 0 && !similarAccReviewed) {
      accountSubmit.setError("Please review the similar existing account notice and check the confirmation box to proceed.");
      return;
    }

    const baseFields = {
      profileId: accProfileId,
      name: accName.trim(),
      type: accType,
      currency: accCurrency,
      openingBalance: Number(accOpening) || 0,
      creditLimit: accLimit ? Number(accLimit) : null,
      statementDay: accStatementDay ? Number(accStatementDay) : null,
      dueDay: accDueDay ? Number(accDueDay) : null,
      bankName: accBankName.trim() || null,
      accountReference: accReference.trim() || null,
      interestEnabled: accInterestEnabled,
      annualInterestRate: accInterestEnabled ? Number(accAnnualRate) || 0 : null,
      interestCalcMethod: accInterestEnabled ? accInterestMethod : null,
      interestPaymentFrequency: accInterestEnabled ? accInterestFreq : null,
      minimumBalance: accMinBalance ? Number(accMinBalance) : null,
      lowBalanceThreshold: accLowThreshold ? Number(accLowThreshold) : null,
      balanceAlertsEnabled: accAlertsEnabled,
      includeInNetWorth: accIncludeNetWorth,
      excludeFromAnalytics: accExcludeAnalytics,
      excludeFromStats: accExcludeAnalytics,
      label: accLabel.trim() || null,
      notes: accNotes.trim() || null,
      hideBalance: accHideBalance,
      icon: accIcon || getDefaultAccountIconName(accType),
      color: accColor || "#111318",
      iconBg: accIconBg,
    };

    const res = await accountSubmit.execute(async (idempotencyKey) => {
      if (editingAccount) {
        const prevAcc = accountsRef.current.find((a) => a.id === editingAccount.id);
        const nextAcc = accountsRef.current.map((a) =>
          a.id === editingAccount.id ? { ...a, ...baseFields } : a,
        );
        commitLedger({ accounts: nextAcc });
        if (remote) {
          enqueueRemote(
            "account.update",
            `Update account "${baseFields.name}"`,
            { id: editingAccount.id, ...baseFields },
            {
              idempotencyKey,
              waitForKeys: editingAccount.id.startsWith("acc_")
                ? [`account:${editingAccount.id}`]
                : undefined,
              rollback: () => {
                if (!prevAcc) return;
                commitLedger({
                  accounts: accountsRef.current.map((a) => (a.id === prevAcc.id ? prevAcc : a)),
                });
              },
            },
          );
        }
        return undefined;
      }

      const tempAccId = uid("acc");
      const created: Account = {
        id: tempAccId,
        ...baseFields,
        balance: baseFields.openingBalance,
        isArchived: false,
      };
      commitLedger({ accounts: [...accountsRef.current, created] });
      if (remote) {
        enqueueRemote(
          "account.create",
          `Create account "${baseFields.name}"`,
          { ...baseFields },
          {
            idempotencyKey,
            tempId: tempAccId,
            dependencyKey: `account:${tempAccId}`,
            onSuccess: (apiRes) => {
              const confirmedAcc = (apiRes as { account?: Account })?.account;
              if (confirmedAcc?.id && confirmedAcc.id !== tempAccId) {
                mutationQueueRef.current?.registerAlias(tempAccId, confirmedAcc.id);
                const patchedAcc = accountsRef.current.map((a) =>
                  a.id === tempAccId ? { ...a, id: confirmedAcc.id } : a,
                );
                const patchedTx = transactionsRef.current.map((t) =>
                  t.accountId === tempAccId ? { ...t, accountId: confirmedAcc.id } : t,
                );
                const patchedTr = transfersRef.current.map((tr) => ({
                  ...tr,
                  sourceAccountId: tr.sourceAccountId === tempAccId ? confirmedAcc.id : tr.sourceAccountId,
                  destinationAccountId:
                    tr.destinationAccountId === tempAccId ? confirmedAcc.id : tr.destinationAccountId,
                }));
                const patchedRef = refundsRef.current.map((rf) =>
                  rf.accountId === tempAccId ? { ...rf, accountId: confirmedAcc.id } : rf,
                );
                commitLedger({
                  accounts: patchedAcc,
                  transactions: patchedTx,
                  transfers: patchedTr,
                  refunds: patchedRef,
                });
              }
            },
            rollback: () => {
              commitLedger({
                accounts: accountsRef.current.filter((a) => a.id !== tempAccId),
              });
            },
          },
        );
      }
      return created;
    });

    if (res.ok) {
      setAccountModalOpen(false);
      if (!remote) {
        showToast(editingAccount ? "Account updated." : "Account created.");
      }
    }
  };

  const handleAdjustBalanceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustModalAccount) return;
    const desired = Number(adjustTargetBalance);
    if (!Number.isFinite(desired)) return;
    const diff = fromCents(toCents(desired) - toCents(adjustModalAccount.balance));
    if (diff === 0) {
      setAdjustModalAccount(null);
      return;
    }
    const kind: "income" | "expense" = diff > 0 ? "income" : "expense";
    const absAmount = Math.abs(diff);
    const tempTxId = uid("tx");
    const adjTx: Transaction = {
      id: tempTxId,
      profileId: adjustModalAccount.profileId,
      accountId: adjustModalAccount.id,
      kind,
      transactionType: "adjustment",
      status: "reconciled",
      amount: absAmount,
      currency: adjustModalAccount.currency,
      category: "Balance Adjustment",
      description: `Balance adjustment to ${desired}`,
      payee: "Owner Adjustment",
      occurredAt: new Date().toISOString(),
    };
    commitLedger({ transactions: [adjTx, ...transactionsRef.current] });
    const targetAccountId = adjustModalAccount.id;
    const targetProfileId = adjustModalAccount.profileId;
    setAdjustModalAccount(null);

    if (remote) {
      enqueueRemote(
        "transaction.create",
        `Adjust balance to ${desired}`,
        {
          profileId: targetProfileId,
          accountId: targetAccountId,
          kind,
          transactionType: "adjustment",
          amount: absAmount,
          category: "Balance Adjustment",
          description: `Balance adjustment to ${desired}`,
          payee: "Owner Adjustment",
          status: "reconciled",
          occurredAt: adjTx.occurredAt,
        },
        {
          tempId: tempTxId,
          dependencyKey: `tx:${tempTxId}`,
          waitForKeys: targetAccountId.startsWith("acc_") ? [`account:${targetAccountId}`] : undefined,
          onSuccess: (res) => {
            const confirmedId = (res as { transaction?: { id?: string } })?.transaction?.id;
            if (confirmedId && confirmedId !== tempTxId) {
              mutationQueueRef.current?.registerAlias(tempTxId, confirmedId);
              const patched = transactionsRef.current.map((t) =>
                t.id === tempTxId ? { ...t, id: confirmedId } : t,
              );
              transactionsRef.current = patched;
              setTransactions(patched);
            }
          },
          rollback: () => {
            commitLedger({
              transactions: transactionsRef.current.filter((t) => t.id !== tempTxId),
            });
          },
        },
      );
    } else {
      showToast("Account balance adjusted.");
    }
  };

  // Exports & Backups
  const handleExportCsv = () => {
    const headers = ["Date", "Kind", "Account", "Category", "Subcategory", "Amount", "Currency", "Payee", "Description"];
    const rows = visibleTransactions
      .filter((t) => !t.isDeleted)
      .map((t) => [
        t.occurredAt.slice(0, 10),
        t.kind,
        accounts.find((a) => a.id === t.accountId)?.name ?? "",
        t.category,
        t.subcategory ?? "",
        t.amount,
        t.currency,
        t.payee,
        t.description,
      ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `money-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    showToast("CSV exported.");
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const txSheet = XLSX.utils.json_to_sheet(
      visibleTransactions.filter((t) => !t.isDeleted).map((t) => ({
        Date: t.occurredAt.slice(0, 10),
        Type: t.kind,
        Account: accounts.find((a) => a.id === t.accountId)?.name ?? "",
        Category: t.category,
        Subcategory: t.subcategory ?? "",
        Amount: t.amount,
        Currency: t.currency,
        Payee: t.payee,
        Description: t.description,
        Status: t.status ?? "cleared",
      })),
    );
    XLSX.utils.book_append_sheet(wb, txSheet, "Transactions");
    XLSX.writeFile(wb, `money-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast("Excel workbook exported.");
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`Financial Summary — ${selectedProfileLabel}`, 14, 18);
    doc.setFontSize(11);
    doc.text(`Net Worth: ${reportingCurrency} ${summary.netWorth.toLocaleString()}`, 14, 28);
    doc.text(`Assets: ${summary.totalAssets.toLocaleString()} | Liabilities: ${summary.totalLiabilities.toLocaleString()}`, 14, 35);
    doc.text(`Income: ${summary.income.toLocaleString()} | Net Expenses: ${summary.netExpenses.toLocaleString()}`, 14, 42);
    doc.save(`financial-summary-${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast("PDF report downloaded.");
  };

  const handleExportJsonBackup = () => {
    const payload = buildFullBackupPayload({
      ownerSettings,
      profiles,
      accountGroups,
      accounts,
      categories,
      transactions,
      refunds,
      transfers,
      people,
      debts,
      debtPayments,
      loans,
      loanPayments,
      budgets,
      bills,
      subscriptions,
      recurringTransactions,
      savingsGoals,
      investments,
      investmentTransactions,
      labels,
      automaticRules,
      transactionTemplates,
      shoppingLists,
      shoppingListItems,
      warranties,
      fixedDeposits,
      fixedDepositContributions,
      fixedDepositRateHistory,
      accountInterestRateHistory,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `money-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setBackups((prev) => [
      {
        id: uid("bak"),
        label: "Full Owner Backup",
        version: payload.version,
        checksum: payload.checksum ?? "",
        recordCount: payload.transactions.length + payload.transfers.length + payload.accounts.length,
        restoreStatus: "completed",
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    showToast("Full JSON backup downloaded.");
  };

  const handleRestoreJsonBackup = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const p = validateBackupPayload(parsed);
      if (remote) {
        await postRemote("backup.restore", { payload: p });
        await notifyRealtimeChange("backup.restore");
      } else {
        setOwnerSettings(p.ownerSettings ?? DEFAULT_LOCAL_STATE.ownerSettings);
        setProfiles(p.profiles);
        setAccountGroups(p.accountGroups ?? []);
        setCategories(p.categories);
        setTransactions(p.transactions);
        setRefunds(p.refunds);
        setTransfers(p.transfers);
        recomputeLocalAccounts(p.accounts.map((a) => ({ ...a, balance: a.openingBalance })), p.transactions, p.refunds, p.transfers);
        setPeople(p.people);
        setDebts(p.debts);
        setDebtPayments(p.debtPayments);
        setLoans(p.loans);
        setLoanPayments(p.loanPayments);
        setBudgets(p.budgets);
        setBills(p.bills);
        setSubscriptions(p.subscriptions);
        setRecurringTransactions(p.recurringTransactions);
        setSavingsGoals(p.savingsGoals);
        setInvestments(p.investments ?? []);
        setInvestmentTransactions(p.investmentTransactions ?? []);
        setLabels(p.labels ?? []);
        setAutomaticRules(p.automaticRules ?? []);
        setTransactionTemplates(p.transactionTemplates ?? []);
        setShoppingLists(p.shoppingLists ?? []);
        setShoppingListItems(p.shoppingListItems ?? []);
        setWarranties(p.warranties ?? []);
        setFixedDeposits(p.fixedDeposits ?? []);
        setFixedDepositContributions(p.fixedDepositContributions ?? []);
        setFixedDepositRateHistory(p.fixedDepositRateHistory ?? []);
        setAccountInterestRateHistory(p.accountInterestRateHistory ?? []);
      }
      showToast("Backup restored cleanly.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Invalid backup file.");
    }
  };

  const refreshImportPreview = (rawText: string, mapping: ColumnMapping) => {
    const prev = buildImportPreview(rawText, mapping);
    setImportHeaders(prev.headers);
    setImportPreview(prev);
  };

  const handleImportFileUpload = async (file: File) => {
    setImportFileName(file.name);
    let text = "";
    if (file.name.toLowerCase().endsWith(".xlsx")) {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      text = XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
    } else {
      text = await file.text();
    }
    const parsed = parseDelimited(text);
    const autoMap: ColumnMapping = {};
    for (const h of parsed.headers) {
      const low = h.toLowerCase();
      if (!autoMap.date && (low.includes("date") || low.includes("time"))) autoMap.date = h;
      if (!autoMap.amount && (low.includes("amount") || low.includes("value") || low.includes("debit"))) autoMap.amount = h;
      if (!autoMap.account && low.includes("account")) autoMap.account = h;
      if (!autoMap.category && low.includes("category")) autoMap.category = h;
    }
    setImportRawText(text);
    setImportMapping(autoMap);
    refreshImportPreview(text, autoMap);
  };

  const handleCommitImport = async () => {
    if (!importPreview) return;
    const skipped = importPreview.duplicateCount + importPreview.unresolvedTransfers.length;
    if (remote) {
      await postRemote("import.commit", {
        profileId: importProfileId,
        fileName: importFileName || "statement.csv",
        transactions: importPreview.transactions,
        transfers: importPreview.transfers,
        skippedRows: skipped,
      });
      await notifyRealtimeChange("import.commit");
    } else {
      const batchId = uid("batch");
      const nextAccounts = [...accounts];
      const findOrMakeAcc = (name: string, cur: string) => {
        const hit = nextAccounts.find((a) => a.profileId === importProfileId && a.name.toLowerCase() === name.toLowerCase());
        if (hit) return hit;
        const created: Account = { id: uid("acc"), profileId: importProfileId, name, type: "bank", currency: cur || reportingCurrency, openingBalance: 0, balance: 0, icon: "bank", color: "#13845B" };
        nextAccounts.push(created);
        return created;
      };
      const newTx: Transaction[] = importPreview.transactions.map((row) => ({
        id: uid("tx"),
        profileId: importProfileId,
        accountId: findOrMakeAcc(row.account, row.currency).id,
        kind: row.kind,
        transactionType: row.kind,
        status: "cleared",
        amount: row.amount,
        currency: row.currency,
        category: row.category,
        description: row.description,
        payee: row.payee,
        paymentMethod: row.paymentMethod,
        occurredAt: row.occurredAt,
        importBatchId: batchId,
        externalKey: row.externalKey,
      }));
      const mergedTx = [...newTx, ...transactions];
      setTransactions(mergedTx);
      recomputeLocalAccounts(nextAccounts, mergedTx, refunds, transfers);
      setImportBatches((prev) => [{ id: batchId, profileId: importProfileId, fileName: importFileName || "statement.csv", sourceFormat: importPreview.source, totalRows: importPreview.rows, importedRows: newTx.length, skippedRows: skipped, createdAt: new Date().toISOString() }, ...prev]);
    }
    setImportModalOpen(false);
    setImportPreview(null);
    showToast("Import committed.");
  };

  const aiContext: AiContextSummary = useMemo(() => {
    const catTotals = new Map<string, number>();
    for (const tx of visibleTransactions) {
      if (tx.isDeleted || tx.kind !== "expense") continue;
      catTotals.set(tx.category, (catTotals.get(tx.category) ?? 0) + tx.amount);
    }
    const topCategories = Array.from(catTotals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    const prevMonthDate = new Date(curYear, curMonth - 1, 1);
    const prevMonth = prevMonthDate.getMonth();
    const prevMonthYear = prevMonthDate.getFullYear();

    let thisMonthIncome = 0;
    let thisMonthExpenses = 0;
    let lastMonthIncome = 0;
    let lastMonthExpenses = 0;
    let thisYearIncome = 0;
    let thisYearExpenses = 0;
    const thisMonthCatTotals = new Map<string, number>();

    for (const tx of visibleTransactions) {
      if (tx.isDeleted || tx.isArchived) continue;
      if (tx.transactionType === "transfer" || tx.transactionType === "adjustment" || tx.transactionType === "investment_buy" || tx.transactionType === "investment_sell") continue;
      const dt = new Date(tx.occurredAt);
      const y = dt.getFullYear();
      const m = dt.getMonth();
      if (y === curYear) {
        if (tx.kind === "income") thisYearIncome += tx.amount;
        else thisYearExpenses += tx.amount;
      }
      if (y === curYear && m === curMonth) {
        if (tx.kind === "income") {
          thisMonthIncome += tx.amount;
        } else {
          thisMonthExpenses += tx.amount;
          thisMonthCatTotals.set(tx.category, (thisMonthCatTotals.get(tx.category) ?? 0) + tx.amount);
        }
      } else if (y === prevMonthYear && m === prevMonth) {
        if (tx.kind === "income") lastMonthIncome += tx.amount;
        else lastMonthExpenses += tx.amount;
      }
    }
    const thisMonthTopCategories = Array.from(thisMonthCatTotals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    return {
      activeProfileId: selectedProfileId,
      profiles: activeProfiles.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        baseCurrency: p.baseCurrency,
      })),
      accounts: accounts
        .filter((a) => !a.isArchived)
        .map((a) => ({
          id: a.id,
          profileId: a.profileId,
          name: a.name,
          type: a.type,
          currency: a.currency,
          balance: a.balance,
        })),
      categories: categories.map((c) => ({
        id: c.id,
        profileId: c.profileId,
        name: c.name,
        kind: c.kind,
        parentId: c.parentId ?? null,
      })),
      people: people
        .filter((p) => !p.isArchived)
        .map((p) => ({
          id: p.id,
          name: p.name,
          relationship: p.relationship,
        })),
      financialSummary: {
        currency: reportingCurrency,
        netWorth: summary.netWorth,
        income: summary.income,
        expenses: summary.netExpenses,
        cashFlow: summary.income - summary.netExpenses,
        accountCount: visibleAccounts.filter((a) => !a.isArchived).length,
        openDebtsTotal: debts.filter((d) => d.status !== "settled").reduce((s, d) => s + d.outstanding, 0),
        openLoansTotal: loans.filter((l) => l.status !== "settled").reduce((s, l) => s + l.outstanding, 0),
        topCategories,
      },
      periodMetrics: {
        thisMonthIncome,
        thisMonthExpenses,
        lastMonthIncome,
        lastMonthExpenses,
        thisYearIncome,
        thisYearExpenses,
        thisYearSaved: thisYearIncome - thisYearExpenses,
        thisMonthTopCategories,
      },
      profileSummaries: activeProfiles.map((p) => {
        const pSum = computeConsolidatedSummary({
          profiles: activeProfiles,
          accounts,
          transactions,
          refunds,
          transfers,
          selectedProfileId: p.id,
          reportingCurrency: p.baseCurrency,
        });
        return {
          id: p.id,
          name: p.name,
          type: p.type,
          currency: p.baseCurrency,
          netBalance: pSum.netWorth,
          income: pSum.income,
          expenses: pSum.netExpenses,
        };
      }),
      budgets: budgets
        .filter((b) => visibleProfileIds.includes(b.profileId))
        .map((b) => ({
          id: b.id,
          name: b.name,
          categoryName: categories.find((c) => c.id === b.categoryId)?.name,
          amount: b.amount,
          currency: b.currency,
          period: b.period,
        })),
      upcomingBills: bills
        .filter((b) => visibleProfileIds.includes(b.profileId))
        .map((b) => ({
          id: b.id,
          name: b.name,
          amount: b.amount,
          currency: b.currency,
          dueDate: b.dueDate,
          status: b.status,
        })),
      subscriptions: subscriptions
        .filter((s) => visibleProfileIds.includes(s.profileId))
        .map((s) => ({
          id: s.id,
          name: s.name,
          amount: s.amount,
          currency: s.currency,
          billingCycle: s.billingCycle,
          nextRenewalDate: s.nextRenewalDate,
          isActive: s.isActive,
        })),
      recurringTransactions: recurringTransactions
        .filter((r) => visibleProfileIds.includes(r.profileId))
        .map((r) => ({
          id: r.id,
          description: r.description,
          amount: r.amount,
          currency: r.currency,
          frequency: r.frequency,
          kind: r.kind,
        })),
      fixedDeposits: fixedDeposits
        .filter((f) => !f.isArchived && f.status === "active" && visibleProfileIds.includes(f.profileId))
        .map((f) => {
          const fSum = computeFixedDepositSummary(
            f,
            fixedDepositRateHistory.filter((r) => r.fixedDepositId === f.id),
            fixedDepositContributions.filter((c) => c.fixedDepositId === f.id),
          );
          return {
            id: f.id,
            name: f.depositName,
            bankName: f.bankName,
            principal: fSum.totalPrincipalContributed,
            rate: fSum.currentApplicableRate,
            currency: f.currency,
            maturityDate: f.maturityDate,
            estimatedInterest: Math.max(0, fSum.totalMaturityValueEstimate - fSum.totalPrincipalContributed),
          };
        }),
      savingsGoals: savingsGoals
        .filter((g) => visibleProfileIds.includes(g.profileId))
        .map((g) => ({
          id: g.id,
          name: g.name,
          targetAmount: g.targetAmount,
          currentAmount: g.currentAmount,
          currency: g.currency,
        })),
      investments: investments
        .filter((inv) => visibleProfileIds.includes(inv.profileId))
        .map((inv) => ({
          id: inv.id,
          symbol: inv.symbol,
          name: inv.name,
          quantity: inv.quantity,
          currentPrice: inv.currentPrice,
          currency: inv.currency,
        })),
      warranties: warranties
        .filter((w) => !w.isArchived && visibleProfileIds.includes(w.profileId))
        .map((w) => ({
          id: w.id,
          productName: w.productName,
          merchant: w.merchant ?? null,
          purchasePrice: w.purchasePrice,
          currency: w.currency,
          expiryDate: w.expiryDate,
        })),
      labels: labels
        .filter((l) => !l.isArchived && visibleProfileIds.includes(l.profileId))
        .map((l) => ({
          id: l.id,
          name: l.name,
          isProject: Boolean(l.isProject),
        })),
      obligations: [
        ...debts
          .filter((d) => visibleProfileIds.includes(d.profileId))
          .map((d) => ({
            id: d.id,
            personId: d.personId,
            personName: people.find((p) => p.id === d.personId)?.name ?? "Contact",
            description: d.description,
            direction: "debt" as const,
            outstanding: d.outstanding,
            currency: d.currency,
            dueDate: d.dueDate ?? null,
            status: d.status,
          })),
        ...loans
          .filter((l) => visibleProfileIds.includes(l.profileId))
          .map((l) => ({
            id: l.id,
            personId: l.personId,
            personName: people.find((p) => p.id === l.personId)?.name ?? "Contact",
            description: l.description,
            direction: "loan" as const,
            outstanding: l.outstanding,
            currency: l.currency,
            dueDate: l.dueDate ?? null,
            status: l.status,
          })),
      ],
      recentTransactions: visibleTransactions
        .filter((t) => !t.isDeleted && !t.isArchived)
        .slice(0, 150)
        .map((t) => ({
          id: t.id,
          date: t.occurredAt.slice(0, 10),
          kind: t.kind,
          amount: t.amount,
          currency: t.currency,
          category: t.category,
          description: t.description,
          profileName: profiles.find((p) => p.id === t.profileId)?.name ?? "Profile",
          accountName: accounts.find((a) => a.id === t.accountId)?.name ?? "Account",
        })),
      templates: transactionTemplates
        .filter((tpl) => !tpl.isArchived)
        .map((tpl) => ({
          id: tpl.id,
          name: tpl.name,
          categoryName: tpl.categoryName,
          amount: tpl.amount ?? null,
          kind: tpl.kind,
        })),
    };
  }, [
    selectedProfileId,
    activeProfiles,
    accounts,
    visibleAccounts,
    visibleTransactions,
    transactions,
    refunds,
    transfers,
    visibleProfileIds,
    profiles,
    categories,
    people,
    reportingCurrency,
    summary,
    debts,
    loans,
    budgets,
    bills,
    subscriptions,
    recurringTransactions,
    fixedDeposits,
    fixedDepositRateHistory,
    fixedDepositContributions,
    savingsGoals,
    investments,
    warranties,
    labels,
    transactionTemplates,
  ]);

  // Quick Templates CRUD Handlers
  const optimisticPatchItem = <T extends { id: string }>(
    ref: { current: T[] },
    setter: (next: T[]) => void,
    id: string,
    patch: Partial<T>,
    remoteSpec: { action: string; label: string; payload?: Record<string, unknown> },
    localToast?: string,
  ) => {
    const prevItem = ref.current.find((x) => x.id === id);
    if (!prevItem) return;
    const next = ref.current.map((x) => (x.id === id ? { ...x, ...patch } : x));
    ref.current = next;
    setter(next);
    if (remote) {
      enqueueRemote(remoteSpec.action, remoteSpec.label, remoteSpec.payload ?? { id, ...patch }, {
        waitForKeys: [id],
        rollback: () => {
          const restored = ref.current.map((x) => (x.id === prevItem.id ? prevItem : x));
          ref.current = restored;
          setter(restored);
        },
      });
    } else if (localToast) {
      showToast(localToast);
    }
  };

  const optimisticRemoveItem = <T extends { id: string }>(
    ref: { current: T[] },
    setter: (next: T[]) => void,
    id: string,
    remoteSpec: { action: string; label: string; payload?: Record<string, unknown> },
    localToast?: string,
  ) => {
    const prevIdx = ref.current.findIndex((x) => x.id === id);
    if (prevIdx < 0) return;
    const prevItem = ref.current[prevIdx];
    const next = ref.current.filter((x) => x.id !== id);
    ref.current = next;
    setter(next);
    if (remote) {
      enqueueRemote(remoteSpec.action, remoteSpec.label, remoteSpec.payload ?? { id }, {
        waitForKeys: [id],
        rollback: () => {
          if (ref.current.some((x) => x.id === prevItem.id)) return;
          const copy = [...ref.current];
          copy.splice(Math.min(prevIdx, copy.length), 0, prevItem);
          ref.current = copy;
          setter(copy);
        },
      });
    } else if (localToast) {
      showToast(localToast);
    }
  };

  const handleCreateTemplate = async (input: Omit<TransactionTemplate, "id">, idempotencyKey?: string) => {
    const tempId = uid("tpl");
    const nextSort =
      input.sortOrder ??
      (templatesRef.current.length ? Math.max(...templatesRef.current.map((t) => t.sortOrder ?? 0)) + 1 : 0);
    const created: TransactionTemplate = { id: tempId, ...input, sortOrder: nextSort };
    const next = [...templatesRef.current, created];
    templatesRef.current = next;
    setTransactionTemplates(next);
    if (remote) {
      enqueueRemote("template.create", `Create template "${input.name}"`, { ...input, sortOrder: nextSort }, {
        idempotencyKey,
        tempId,
        dependencyKey: tempId,
        onSuccess: (res) => {
          const confirmedId = (res as { template?: { id?: string } })?.template?.id;
          if (confirmedId && confirmedId !== tempId) {
            mutationQueueRef.current?.registerAlias(tempId, confirmedId);
            const patched = templatesRef.current.map((t) => (t.id === tempId ? { ...t, id: confirmedId } : t));
            templatesRef.current = patched;
            setTransactionTemplates(patched);
          }
        },
        rollback: () => {
          const reverted = templatesRef.current.filter((t) => t.id !== tempId);
          templatesRef.current = reverted;
          setTransactionTemplates(reverted);
        },
      });
    } else {
      showToast("Quick template created.");
    }
  };

  const handleUpdateTemplate = async (id: string, patch: Partial<TransactionTemplate>) => {
    optimisticPatchItem(
      templatesRef,
      setTransactionTemplates,
      id,
      patch,
      { action: "template.update", label: "Update template" },
      "Quick template updated.",
    );
  };

  const handleDuplicateTemplate = async (tpl: TransactionTemplate) => {
    const copy: Omit<TransactionTemplate, "id"> = {
      profileId: tpl.profileId,
      name: `${tpl.name} (Copy)`,
      kind: tpl.kind,
      transactionType: tpl.transactionType ?? tpl.kind,
      accountId: tpl.accountId,
      destinationAccountId: tpl.destinationAccountId ?? null,
      categoryName: tpl.categoryName,
      subcategoryName: tpl.subcategoryName ?? null,
      amount: tpl.amount ?? null,
      currency: tpl.currency,
      payee: tpl.payee ?? null,
      description: tpl.description,
      paymentMethod: tpl.paymentMethod ?? null,
      tags: tpl.tags ?? [],
      icon: tpl.icon ?? "bookmark",
      sortOrder: templatesRef.current.length,
      isFavorite: tpl.isFavorite ?? false,
      isArchived: false,
    };
    await handleCreateTemplate(copy);
  };

  const handleDeleteTemplate = async (id: string) => {
    optimisticRemoveItem(
      templatesRef,
      setTransactionTemplates,
      id,
      { action: "template.delete", label: "Delete template" },
      "Template deleted.",
    );
  };

  const handleMoveTemplateOrder = async (id: string, delta: -1 | 1) => {
    const sorted = [...templatesRef.current].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const idx = sorted.findIndex((t) => t.id === id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return;
    const prevList = templatesRef.current;
    const [moved] = sorted.splice(idx, 1);
    sorted.splice(targetIdx, 0, moved);
    const reordered = sorted.map((t, index) => ({ ...t, sortOrder: index }));
    templatesRef.current = reordered;
    setTransactionTemplates(reordered);
    if (remote) {
      const pair = [reordered[idx], reordered[targetIdx]];
      for (const item of pair) {
        enqueueRemote(
          "template.update",
          "Reorder templates",
          { id: item.id, sortOrder: item.sortOrder },
          {
            waitForKeys: [item.id],
            rollback: () => {
              templatesRef.current = prevList;
              setTransactionTemplates(prevList);
            },
          },
        );
      }
    }
  };

  // AI Command Execution Handler (only runs on explicit owner confirmation)
  const handleExecuteAiProposal = async (proposal: ProposedAiAction): Promise<string> => {
    if (proposal.isDestructiveBlocked || proposal.needsClarification) {
      throw new Error("This action requires manual review or clarification before execution.");
    }
    if (proposal.actionId) {
      if (executedAiActionIdsRef.current.has(proposal.actionId)) {
        throw new Error("Duplicate execution prevented: this action was already saved.");
      }
      executedAiActionIdsRef.current.add(proposal.actionId);
    }

    const f = proposal.fields;
    const targetProfileId =
      f.profileId && profiles.some((p) => p.id === f.profileId)
        ? f.profileId
        : selectedProfileId !== "all"
          ? selectedProfileId
          : profiles[0]?.id ?? "prof-personal";
    const occurredAt = f.date ? `${f.date.slice(0, 10)}T12:00:00.000Z` : new Date().toISOString();
    const profileAccounts = accounts.filter((a) => a.profileId === targetProfileId && !a.isArchived);
    const fallbackAccount =
      (f.accountId ? accounts.find((a) => a.id === f.accountId) : undefined) ??
      profileAccounts[0] ??
      accounts[0];

    switch (proposal.destination) {
      case "transaction_income":
      case "transaction_expense": {
        if (!fallbackAccount || !f.amount) throw new Error("Account and positive amount are required.");
        const mode: "income" | "expense" = proposal.destination === "transaction_income" ? "income" : "expense";
        const cat = categories.find(
          (c) =>
            c.kind === mode &&
            c.name.toLowerCase() === (f.categoryName ?? "").toLowerCase(),
        );
        await handleUnifiedSubmit({
          mode,
          profileId: fallbackAccount.profileId,
          accountId: fallbackAccount.id,
          categoryId: cat?.id ?? null,
          categoryName: f.categoryName ?? (mode === "income" ? "Other Income" : "Other Expense"),
          subcategoryName: f.subcategoryName ?? undefined,
          amount: f.amount,
          currency: f.currency ?? fallbackAccount.currency,
          occurredAt,
          payee: f.description || f.categoryName || "AI Entry",
          description: f.description || proposal.summary,
          paymentMethod: fallbackAccount.type === "cash" ? "cash" : "bank_transfer",
          note: f.note ?? "Logged via AI Finance Assistant",
          status: "cleared",
          tags: ["ai-assisted"],
          splits: [],
        });
        return `Saved ${mode} of ${(f.currency ?? fallbackAccount.currency)} ${f.amount.toLocaleString()} in ${fallbackAccount.name}.`;
      }

      case "transfer": {
        const src = (f.accountId ? accounts.find((a) => a.id === f.accountId) : undefined) ?? fallbackAccount;
        const dst =
          (f.destinationAccountId ? accounts.find((a) => a.id === f.destinationAccountId) : undefined) ??
          accounts.find((a) => a.id !== src?.id && !a.isArchived);
        if (!src || !dst || src.id === dst.id || !f.amount) {
          throw new Error("Two distinct accounts and a positive amount are required for transfers.");
        }
        await handleUnifiedSubmit({
          mode: "transfer",
          profileId: src.profileId,
          accountId: src.id,
          sourceProfileId: src.profileId,
          destinationProfileId: dst.profileId,
          sourceAccountId: src.id,
          destinationAccountId: dst.id,
          amount: f.amount,
          destinationAmount: f.amount,
          exchangeRate: 1,
          fee: 0,
          purpose: src.profileId !== dst.profileId ? "owner_contribution" : "own_account",
          categoryName: "Transfer",
          currency: f.currency ?? src.currency,
          occurredAt,
          payee: dst.name,
          description: f.description || `Transfer from ${src.name} to ${dst.name}`,
          paymentMethod: "bank_transfer",
          note: f.note ?? "Logged via AI Finance Assistant",
          status: "cleared",
          tags: ["ai-assisted"],
          splits: [],
        });
        return `Transferred ${src.currency} ${f.amount.toLocaleString()} from ${src.name} to ${dst.name}.`;
      }

      case "debt_loan_create": {
        const amt = f.amount ?? 0;
        if (amt <= 0) throw new Error("Amount is required for debt or loan entry.");
        const pName = (f.personName || "Counterparty").trim();
        let person = people.find((x) => x.name.toLowerCase() === pName.toLowerCase());
        if (!person) {
          if (remote) {
            const res = await postRemote("person.create", { name: pName, relationship: "friend" });
            person = res?.person;
          } else {
            person = { id: uid("per"), name: pName, relationship: "friend" };
            setPeople((prev) => [...prev, person!]);
          }
        }
        const direction = f.loanOrDebtDirection === "borrowed" ? "debt" : "loan";
        const personId = person?.id ?? people[0]?.id ?? "";
        const descText = f.description || `${direction === "loan" ? "Loan to" : "Debt from"} ${pName}`;
        if (remote) {
          await postRemote(direction === "debt" ? "debt.create" : "loan.create", {
            profileId: targetProfileId,
            personId,
            accountId: fallbackAccount?.id ?? null,
            description: descText,
            principal: amt,
            interestRatePct: 0,
            currency: f.currency ?? reportingCurrency,
            issueDate: occurredAt.slice(0, 10),
            repaymentSchedule: "monthly",
            notes: "Created via AI Finance Assistant",
          });
          await notifyRealtimeChange("obligation.create");
        } else {
          const item = {
            id: uid(direction === "debt" ? "debt" : "loan"),
            profileId: targetProfileId,
            personId,
            accountId: fallbackAccount?.id ?? null,
            description: descText,
            principal: amt,
            outstanding: amt,
            interestRatePct: 0,
            currency: f.currency ?? reportingCurrency,
            issueDate: occurredAt.slice(0, 10),
            dueDate: null,
            repaymentSchedule: "monthly",
            status: "open" as const,
            notes: "Created via AI Finance Assistant",
          };
          if (direction === "debt") setDebts((prev) => [item, ...prev]);
          else setLoans((prev) => [item, ...prev]);
        }
        return `Recorded ${direction === "loan" ? "loan to" : "debt from"} ${pName}.`;
      }

      case "debt_loan_payment": {
        const amt = f.amount ?? 0;
        if (amt <= 0) throw new Error("Repayment amount is required.");
        const pName = (f.personName ?? "").toLowerCase();
        const targetPerson = people.find((x) => x.name.toLowerCase().includes(pName));
        const matchingLoan = loans.find(
          (l) => l.status !== "settled" && (!targetPerson || l.personId === targetPerson.id),
        );
        const matchingDebt = !matchingLoan
          ? debts.find((d) => d.status !== "settled" && (!targetPerson || d.personId === targetPerson.id))
          : undefined;
        if (!matchingLoan && !matchingDebt) {
          throw new Error("No open debt or loan found for that contact. Open Debts & Loans to link manually.");
        }
        if (matchingLoan) {
          if (remote) {
            await postRemote("loan.pay", {
              loanId: matchingLoan.id,
              accountId: fallbackAccount?.id ?? null,
              amount: amt,
              occurredAt,
              note: "Recorded via AI Finance Assistant",
            });
            await loadData();
            await notifyRealtimeChange("loan.pay");
          } else {
            const app = computePaymentApplication(matchingLoan.outstanding, amt);
            setLoans((prev) =>
              prev.map((l) =>
                l.id === matchingLoan.id ? { ...l, outstanding: app.nextOutstanding, status: app.nextStatus } : l,
              ),
            );
            setLoanPayments((prev) => [
              { id: uid("lp"), loanId: matchingLoan.id, accountId: fallbackAccount?.id ?? null, amount: amt, interestAmount: 0, occurredAt },
              ...prev,
            ]);
          }
          return `Recorded loan repayment of ${amt.toLocaleString()} against ${matchingLoan.description}.`;
        }
        if (remote) {
          await postRemote("debt.pay", {
            debtId: matchingDebt!.id,
            accountId: fallbackAccount?.id ?? null,
            amount: amt,
            occurredAt,
            note: "Recorded via AI Finance Assistant",
          });
          await loadData();
          await notifyRealtimeChange("debt.pay");
        } else {
          const app = computePaymentApplication(matchingDebt!.outstanding, amt);
          setDebts((prev) =>
            prev.map((d) =>
              d.id === matchingDebt!.id ? { ...d, outstanding: app.nextOutstanding, status: app.nextStatus } : d,
            ),
          );
          setDebtPayments((prev) => [
            { id: uid("dp"), debtId: matchingDebt!.id, accountId: fallbackAccount?.id ?? null, amount: amt, interestAmount: 0, occurredAt },
            ...prev,
          ]);
        }
        return `Recorded debt repayment of ${amt.toLocaleString()} against ${matchingDebt!.description}.`;
      }

      case "fixed_deposit_create": {
        const principal = f.amount ?? 100000;
        const rate = f.annualInterestRate ?? 8;
        const tenure = f.tenureMonths ?? 12;
        const startIso = occurredAt.slice(0, 10);
        const maturityDate = new Date(Date.now() + tenure * 30 * 86_400_000).toISOString().slice(0, 10);
        const fdPayload = {
          profileId: targetProfileId,
          linkedAccountId: fallbackAccount?.id ?? null,
          bankName: f.bankName || "Commercial Bank",
          depositName: f.description || `${tenure}M Fixed Deposit`,
          principalAmount: principal,
          currency: f.currency ?? reportingCurrency,
          annualInterestRate: rate,
          startDate: startIso,
          maturityDate,
          tenureMonths: tenure,
          calculationMethod: "compound_monthly" as const,
          compoundingFrequency: "monthly" as const,
          interestPaymentFrequency: "maturity" as unknown as "monthly",
          isRecurring: false,
          notes: "Created via AI Finance Assistant",
        };
        if (remote) {
          await postRemote("fixedDeposit.create", {
            ...fdPayload,
            interestPaymentFrequency: "monthly",
          });
          await notifyRealtimeChange("fixedDeposit.create");
        } else {
          setFixedDeposits((prev) => [
            {
              id: uid("fd"),
              ...fdPayload,
              interestPaymentFrequency: "monthly",
              status: "active",
            },
            ...prev,
          ]);
        }
        return `Created ${tenure}-month fixed deposit of ${principal.toLocaleString()} at ${rate}% p.a.`;
      }

      case "account_create": {
        const accNameNew = f.accountNameNew || "New Owner Account";
        const typeVal = (f.accountTypeNew as AccountType) || "bank";
        const payload = {
          profileId: targetProfileId,
          name: accNameNew,
          type: typeVal,
          currency: f.currency ?? reportingCurrency,
          openingBalance: f.amount ?? 0,
          balance: f.amount ?? 0,
          includeInNetWorth: true,
        };
        if (remote) {
          await postRemote("account.create", payload);
          await notifyRealtimeChange("account.create");
        } else {
          recomputeLocalAccounts(
            [...accounts, { id: uid("acc"), ...payload, icon: typeVal, color: "#13845B" }],
            transactions,
            refunds,
            transfers,
          );
        }
        return `Created account "${accNameNew}".`;
      }

      case "category_create": {
        const catNameNew = f.categoryName || f.description || "Custom Category";
        const catKind = f.categoryKind ?? "expense";
        const catInput = {
          profileId: targetProfileId,
          name: catNameNew,
          kind: catKind,
          icon: "folder",
          color: "#13845B",
        };
        if (remote) {
          await postRemote("category.create", catInput);
          await notifyRealtimeChange("category.create");
        } else {
          setCategories((prev) => [...prev, { id: uid("cat"), ...catInput }]);
        }
        return `Created ${catKind} category "${catNameNew}".`;
      }

      case "budget_create": {
        const amt = f.amount ?? 25000;
        const catName = f.categoryName || "Groceries";
        const matchedCat = categories.find((c) => c.name.toLowerCase() === catName.toLowerCase());
        if (remote) {
          await postRemote("budget.create", {
            profileId: targetProfileId,
            categoryId: matchedCat?.id ?? null,
            name: `${catName} Budget`,
            amount: amt,
            currency: f.currency ?? reportingCurrency,
            period: "monthly",
          });
          await notifyRealtimeChange("budget.create");
        } else {
          setBudgets((prev) => [
            ...prev,
            {
              id: uid("bud"),
              profileId: targetProfileId,
              categoryId: matchedCat?.id ?? null,
              name: `${catName} Budget`,
              amount: amt,
              currency: f.currency ?? reportingCurrency,
              period: "monthly",
              rolloverEnabled: false,
              alertThresholdPct: 80,
              startsOn: occurredAt.slice(0, 10),
              isActive: true,
            },
          ]);
        }
        return `Created monthly budget of ${amt.toLocaleString()} for ${catName}.`;
      }

      case "bill_create": {
        const amt = f.amount ?? 0;
        const billName = f.description || f.categoryName || "Recurring Bill";
        if (remote) {
          await postRemote("bill.create", {
            profileId: targetProfileId,
            accountId: fallbackAccount?.id ?? null,
            name: billName,
            amount: amt,
            currency: f.currency ?? reportingCurrency,
            frequency: "monthly",
            dueDate: occurredAt,
            category: f.categoryName || "Bills & Utilities",
          });
          await notifyRealtimeChange("bill.create");
        } else {
          setBills((prev) => [
            ...prev,
            {
              id: uid("bill"),
              profileId: targetProfileId,
              accountId: fallbackAccount?.id ?? null,
              name: billName,
              amount: amt,
              currency: f.currency ?? reportingCurrency,
              frequency: "monthly",
              dueDate: occurredAt,
              category: f.categoryName || "Bills & Utilities",
              status: "upcoming",
            },
          ]);
        }
        return `Added bill "${billName}".`;
      }

      case "person_create": {
        const pName = f.personName || "New Contact";
        if (remote) {
          await postRemote("person.create", { name: pName, relationship: "friend" });
          await notifyRealtimeChange("person.create");
        } else {
          setPeople((prev) => [...prev, { id: uid("per"), name: pName, relationship: "friend" }]);
        }
        return `Added contact "${pName}" to People & Contacts.`;
      }

      case "savings_goal_create": {
        const targetAmount = f.amount ?? 100000;
        const goalName = f.description || "Savings Goal";
        if (remote) {
          await postRemote("savingsGoal.create", {
            profileId: targetProfileId,
            name: goalName,
            targetAmount,
            currentAmount: 0,
            currency: f.currency ?? reportingCurrency,
          });
          await notifyRealtimeChange("savingsGoal.create");
        } else {
          setSavingsGoals((prev) => [
            ...prev,
            {
              id: uid("goal"),
              profileId: targetProfileId,
              name: goalName,
              isSinkingFund: false,
              targetAmount,
              currentAmount: 0,
              currency: f.currency ?? reportingCurrency,
              color: "#13845B",
            },
          ]);
        }
        return `Created savings goal "${goalName}".`;
      }

      case "investment_create": {
        const symbol = f.symbol || "HOLDING";
        const price = f.amount ?? 1000;
        if (remote) {
          await postRemote("investment.create", {
            profileId: targetProfileId,
            symbol,
            name: f.description || symbol,
            assetType: "stock",
            quantity: 1,
            averageCost: price,
            currentPrice: price,
            currency: f.currency ?? reportingCurrency,
          });
          await notifyRealtimeChange("investment.create");
        } else {
          setInvestments((prev) => [
            ...prev,
            {
              id: uid("inv"),
              profileId: targetProfileId,
              symbol,
              name: f.description || symbol,
              assetType: "stock",
              quantity: 1,
              averageCost: price,
              currentPrice: price,
              currency: f.currency ?? reportingCurrency,
            },
          ]);
        }
        return `Added investment holding "${symbol}".`;
      }

      case "profile_create": {
        const pName = f.profileNameNew || f.description || "Custom Profile";
        const pType = f.profileTypeNew ?? "business";
        const nextProf: FinanceProfile = {
          id: uid("prof"),
          name: pName,
          type: pType,
          description: "",
          baseCurrency: f.currency ?? reportingCurrency,
          icon: pType === "personal" ? "wallet" : "briefcase-business",
          color: pType === "personal" ? "#111318" : "#626A75",
          sortOrder: profiles.length,
        };
        if (remote) {
          await postRemote("profile.create", {
            name: nextProf.name,
            type: nextProf.type,
            baseCurrency: nextProf.baseCurrency,
            icon: nextProf.icon,
            color: nextProf.color,
          });
          await notifyRealtimeChange("profile.create");
        } else {
          setProfiles((prev) => [...prev, nextProf]);
        }
        return `Created ${pType} profile "${pName}".`;
      }

      case "subscription_create": {
        const subName = f.description || "Subscription";
        const amt = f.amount ?? 0;
        const cycle = f.frequency ?? "monthly";
        if (remote) {
          await postRemote("subscription.create", {
            profileId: targetProfileId,
            name: subName,
            amount: amt,
            currency: f.currency ?? reportingCurrency,
            billingCycle: cycle,
            nextRenewalDate: occurredAt,
            isActive: true,
          });
          await notifyRealtimeChange("subscription.create");
        } else {
          setSubscriptions((prev) => [
            ...prev,
            {
              id: uid("sub"),
              profileId: targetProfileId,
              name: subName,
              amount: amt,
              currency: f.currency ?? reportingCurrency,
              billingCycle: cycle,
              nextRenewalDate: occurredAt,
              isActive: true,
            },
          ]);
        }
        return `Added ${cycle} subscription "${subName}".`;
      }

      case "recurring_create": {
        if (!fallbackAccount) throw new Error("An active account is required to schedule recurring payments.");
        const recDesc = f.description || "Recurring Payment";
        const amt = f.amount ?? 0;
        const freq = f.frequency ?? "monthly";
        const kindRec = f.categoryKind ?? "expense";
        if (remote) {
          await postRemote("recurring.create", {
            profileId: targetProfileId,
            accountId: fallbackAccount.id,
            kind: kindRec,
            amount: amt,
            currency: f.currency ?? fallbackAccount.currency,
            description: recDesc,
            frequency: freq,
            intervalCount: 1,
            nextRunAt: occurredAt,
            autoPost: false,
            isActive: true,
          });
          await notifyRealtimeChange("recurring.create");
        } else {
          setRecurringTransactions((prev) => [
            ...prev,
            {
              id: uid("rec"),
              profileId: targetProfileId,
              accountId: fallbackAccount.id,
              kind: kindRec,
              amount: amt,
              currency: f.currency ?? fallbackAccount.currency,
              description: recDesc,
              frequency: freq,
              intervalCount: 1,
              nextRunAt: occurredAt,
              autoPost: false,
              isActive: true,
            },
          ]);
        }
        return `Scheduled ${freq} recurring ${kindRec} "${recDesc}".`;
      }

      case "shopping_item_add": {
        const list = shoppingLists[0];
        const listId = list?.id ?? uid("shoplist");
        const itemName = f.description || "Shopping Item";
        const itemCurrency = f.currency ?? reportingCurrency;
        if (!list) {
          setShoppingLists([{ id: listId, profileId: targetProfileId, name: "General Shopping", currency: itemCurrency }]);
        }
        if (remote && list) {
          await postRemote("shoppingItem.add", {
            listId: list.id,
            name: itemName,
            estimatedPrice: f.amount ?? 0,
            quantity: 1,
          });
          await loadData();
          await notifyRealtimeChange("shoppingItem.add");
        } else {
          setShoppingListItems((prev) => [
            ...prev,
            {
              id: uid("shopitem"),
              listId,
              name: itemName,
              estimatedPrice: f.amount ?? 0,
              quantity: 1,
              isPurchased: false,
            },
          ]);
        }
        return `Added "${itemName}" to Shopping List.`;
      }

      case "template_create": {
        if (!fallbackAccount) throw new Error("An active account is required to create a quick template.");
        const tplName = f.templateName || `${f.categoryName || "Quick"} Template`;
        await handleCreateTemplate({
          profileId: targetProfileId,
          accountId: fallbackAccount.id,
          name: tplName,
          categoryName: f.categoryName || "Uncategorised",
          kind: f.categoryKind ?? "expense",
          amount: f.amount ?? null,
          currency: f.currency ?? fallbackAccount.currency,
          description: tplName,
          icon: "receipt",
        });
        return `Created quick template "${tplName}".`;
      }

      case "fixed_deposit_rate_update": {
        const targetFd =
          (f.fixedDepositId ? fixedDeposits.find((x) => x.id === f.fixedDepositId) : undefined) ??
          fixedDeposits.find((x) => !x.isArchived && x.status === "active");
        const newRate = f.annualInterestRate;
        if (!targetFd || newRate == null) {
          throw new Error("Fixed deposit and new interest rate (%) are required.");
        }
        const effDate = f.date ? f.date.slice(0, 10) : new Date().toISOString().slice(0, 10);
        if (remote) {
          await postRemote("fixedDeposit.changeRate", {
            fixedDepositId: targetFd.id,
            newRate,
            effectiveDate: effDate,
            notes: "Updated via AI Command Assistant",
          });
          await loadData();
          await notifyRealtimeChange("fixedDeposit.changeRate");
        } else {
          setFixedDepositRateHistory((prev) => [
            ...prev,
            {
              id: uid("fdrh"),
              fixedDepositId: targetFd.id,
              previousRate: targetFd.annualInterestRate,
              newRate,
              effectiveDate: effDate,
              notes: "Updated via AI Command Assistant",
            },
          ]);
          setFixedDeposits((prev) =>
            prev.map((x) => (x.id === targetFd.id ? { ...x, annualInterestRate: newRate } : x)),
          );
        }
        return `Updated "${targetFd.depositName}" rate to ${newRate}% effective ${effDate}.`;
      }

      case "transaction_update": {
        const txId = f.targetId;
        const targetTx = txId ? transactions.find((t) => t.id === txId) : undefined;
        if (!targetTx) throw new Error("Transaction not found to update.");
        const nextKind = (f.categoryKind as "income" | "expense" | undefined) ?? targetTx.kind;
        if (remote) {
          await postRemote("transaction.update", {
            transactionId: targetTx.id,
            accountId: f.accountId ?? targetTx.accountId,
            categoryName: f.categoryName ?? targetTx.category,
            kind: nextKind,
            amount: f.amount ?? targetTx.amount,
            description: f.description ?? targetTx.description,
            payee: f.payee !== undefined ? f.payee : targetTx.payee,
            note: f.note !== undefined ? f.note : targetTx.note,
            occurredAt: f.date ? `${f.date.slice(0, 10)}T12:00:00.000Z` : targetTx.occurredAt,
          });
          await loadData();
          await notifyRealtimeChange("transaction.update");
        } else {
          const updated = transactions.map((t) =>
            t.id === targetTx.id
              ? {
                  ...t,
                  accountId: f.accountId ?? t.accountId,
                  category: f.categoryName ?? t.category,
                  kind: nextKind,
                  amount: f.amount ?? t.amount,
                  description: f.description ?? t.description,
                  occurredAt: f.date ? `${f.date.slice(0, 10)}T12:00:00.000Z` : t.occurredAt,
                }
              : t,
          );
          recomputeLocalAccounts(accounts, updated, refunds, transfers);
        }
        return `Updated transaction "${f.description ?? targetTx.description}".`;
      }

      case "transaction_delete": {
        const txId = f.targetId;
        const targetTx = txId ? transactions.find((t) => t.id === txId) : undefined;
        if (!targetTx) throw new Error("Transaction not found to delete.");
        if (remote) {
          await postRemote("transaction.delete", { transactionId: targetTx.id });
          await loadData();
          await notifyRealtimeChange("transaction.delete");
        } else {
          const updated = transactions.map((t) =>
            t.id === targetTx.id ? { ...t, isDeleted: true, deletedAt: new Date().toISOString() } : t,
          );
          recomputeLocalAccounts(accounts, updated, refunds, transfers);
        }
        return `Moved transaction "${targetTx.description}" to Recycle Bin.`;
      }

      case "account_update": {
        const accTarget =
          accounts.find((a) => a.id === (f.targetId ?? f.accountId)) ??
          accounts.find((a) => f.accountName && a.name.toLowerCase() === f.accountName.toLowerCase());
        if (!accTarget) throw new Error("Account not found to update.");
        const nextName = f.newName || f.accountNameNew || accTarget.name;
        if (remote) {
          await postRemote("account.update", {
            accountId: accTarget.id,
            name: nextName,
            ...(f.accountTypeNew ? { type: f.accountTypeNew } : {}),
            ...(f.amount !== undefined ? { openingBalance: f.amount } : {}),
            ...(f.bankName !== undefined ? { bankName: f.bankName } : {}),
          });
          await loadData();
          await notifyRealtimeChange("account.update");
        } else {
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === accTarget.id
                ? { ...a, name: nextName, openingBalance: f.amount ?? a.openingBalance }
                : a,
            ),
          );
        }
        return `Updated account "${nextName}".`;
      }

      case "account_delete": {
        const accTarget =
          accounts.find((a) => a.id === (f.targetId ?? f.accountId)) ??
          accounts.find((a) => f.accountName && a.name.toLowerCase() === f.accountName.toLowerCase());
        if (!accTarget) throw new Error("Account not found to delete.");
        if (remote) {
          await postRemote("account.delete", { accountId: accTarget.id });
          await loadData();
          await notifyRealtimeChange("account.delete");
        } else {
          setAccounts((prev) => prev.filter((a) => a.id !== accTarget.id));
        }
        return `Deleted account "${accTarget.name}".`;
      }

      case "category_update": {
        const catTarget =
          categories.find((c) => c.id === f.targetId) ??
          categories.find((c) => f.categoryName && c.name.toLowerCase() === f.categoryName.toLowerCase());
        if (!catTarget) throw new Error("Category not found to update.");
        const nextName = f.newName || f.categoryName || catTarget.name;
        if (remote) {
          await postRemote("category.update", {
            categoryId: catTarget.id,
            name: nextName,
          });
          await loadData();
          await notifyRealtimeChange("category.update");
        } else {
          setCategories((prev) => prev.map((c) => (c.id === catTarget.id ? { ...c, name: nextName } : c)));
        }
        return `Renamed category "${catTarget.name}" to "${nextName}".`;
      }

      case "category_delete": {
        const catTarget =
          categories.find((c) => c.id === f.targetId) ??
          categories.find((c) => f.categoryName && c.name.toLowerCase() === f.categoryName.toLowerCase());
        if (!catTarget) throw new Error("Category not found to delete.");
        if (remote) {
          await postRemote("category.delete", { categoryId: catTarget.id });
          await loadData();
          await notifyRealtimeChange("category.delete");
        } else {
          setCategories((prev) => prev.filter((c) => c.id !== catTarget.id));
        }
        return `Deleted category "${catTarget.name}".`;
      }

      case "profile_update": {
        const profTarget = profiles.find((p) => p.id === (f.targetId ?? f.profileId));
        if (!profTarget) throw new Error("Financial profile not found to update.");
        const nextName = f.newName || f.profileNameNew || profTarget.name;
        if (remote) {
          await postRemote("profile.update", { profileId: profTarget.id, name: nextName });
          await loadData();
          await notifyRealtimeChange("profile.update");
        } else {
          setProfiles((prev) => prev.map((p) => (p.id === profTarget.id ? { ...p, name: nextName } : p)));
        }
        return `Updated profile "${nextName}".`;
      }

      case "profile_delete": {
        const profTarget = profiles.find((p) => p.id === (f.targetId ?? f.profileId));
        if (!profTarget) throw new Error("Financial profile not found to delete.");
        if (remote) {
          await postRemote("profile.delete", { profileId: profTarget.id });
          await loadData();
          await notifyRealtimeChange("profile.delete");
        } else {
          setProfiles((prev) => prev.filter((p) => p.id !== profTarget.id));
        }
        return `Deleted profile "${profTarget.name}".`;
      }

      case "person_update": {
        const pTarget = people.find((p) => p.id === (f.targetId ?? f.personId));
        if (!pTarget) throw new Error("Contact not found to update.");
        const nextName = f.newName || f.personName || pTarget.name;
        if (remote) {
          await postRemote("person.update", { personId: pTarget.id, name: nextName });
          await loadData();
          await notifyRealtimeChange("person.update");
        } else {
          setPeople((prev) => prev.map((p) => (p.id === pTarget.id ? { ...p, name: nextName } : p)));
        }
        return `Updated contact "${nextName}".`;
      }

      case "person_delete": {
        const pTarget = people.find((p) => p.id === (f.targetId ?? f.personId));
        if (!pTarget) throw new Error("Contact not found to delete.");
        if (remote) {
          await postRemote("person.delete", { personId: pTarget.id });
          await loadData();
          await notifyRealtimeChange("person.delete");
        } else {
          setPeople((prev) => prev.filter((p) => p.id !== pTarget.id));
        }
        return `Deleted contact "${pTarget.name}".`;
      }

      case "debt_loan_update": {
        const targetId = f.targetId;
        const loanMatch = loans.find((l) => l.id === targetId);
        const debtMatch = debts.find((d) => d.id === targetId);
        if (!loanMatch && !debtMatch) throw new Error("Debt or loan record not found.");
        if (remote) {
          await postRemote(loanMatch ? "loan.update" : "debt.update", {
            id: targetId,
            ...(f.description ? { description: f.description } : {}),
            ...(f.amount !== undefined ? { outstanding: f.amount } : {}),
            ...(f.date ? { dueDate: f.date } : {}),
          });
          await loadData();
          await notifyRealtimeChange("obligation.update");
        }
        return `Updated ${loanMatch ? "loan" : "debt"} record.`;
      }

      case "debt_loan_delete": {
        const targetId = f.targetId;
        const loanMatch = loans.find((l) => l.id === targetId);
        const debtMatch = debts.find((d) => d.id === targetId);
        if (!loanMatch && !debtMatch) throw new Error("Debt or loan record not found.");
        if (remote) {
          await postRemote(loanMatch ? "loan.delete" : "debt.delete", { id: targetId });
          await loadData();
          await notifyRealtimeChange("obligation.delete");
        } else if (loanMatch) {
          setLoans((prev) => prev.filter((l) => l.id !== targetId));
        } else {
          setDebts((prev) => prev.filter((d) => d.id !== targetId));
        }
        return `Deleted ${loanMatch ? "loan" : "debt"} record.`;
      }

      case "budget_update": {
        const bud = budgets.find((b) => b.id === f.targetId);
        if (!bud) throw new Error("Budget not found to update.");
        if (remote) {
          await postRemote("budget.update", {
            id: bud.id,
            ...(f.newName ? { name: f.newName } : {}),
            ...(f.amount !== undefined ? { amount: f.amount } : {}),
          });
          await loadData();
          await notifyRealtimeChange("budget.update");
        }
        return `Updated budget "${f.newName || bud.name}".`;
      }

      case "budget_delete": {
        const bud = budgets.find((b) => b.id === f.targetId);
        if (!bud) throw new Error("Budget not found to delete.");
        if (remote) {
          await postRemote("budget.delete", { id: bud.id });
          await loadData();
          await notifyRealtimeChange("budget.delete");
        } else {
          setBudgets((prev) => prev.filter((b) => b.id !== bud.id));
        }
        return `Deleted budget "${bud.name}".`;
      }

      case "bill_update": {
        const billTarget = bills.find((b) => b.id === f.targetId);
        if (!billTarget) throw new Error("Bill not found to update.");
        if (remote) {
          if (f.markPaid) {
            await postRemote("bill.markPaid", { billId: billTarget.id, accountId: fallbackAccount?.id ?? null });
          } else {
            await postRemote("bill.update", {
              id: billTarget.id,
              ...(f.newName ? { name: f.newName } : {}),
              ...(f.amount !== undefined ? { amount: f.amount } : {}),
              ...(f.date ? { dueDate: f.date } : {}),
            });
          }
          await loadData();
          await notifyRealtimeChange("bill.update");
        }
        return f.markPaid ? `Marked bill "${billTarget.name}" as paid.` : `Updated bill "${billTarget.name}".`;
      }

      case "bill_delete": {
        const billTarget = bills.find((b) => b.id === f.targetId);
        if (!billTarget) throw new Error("Bill not found to delete.");
        if (remote) {
          await postRemote("bill.delete", { id: billTarget.id });
          await loadData();
          await notifyRealtimeChange("bill.delete");
        } else {
          setBills((prev) => prev.filter((b) => b.id !== billTarget.id));
        }
        return `Deleted bill "${billTarget.name}".`;
      }

      case "subscription_update": {
        const subTarget = subscriptions.find((s) => s.id === f.targetId);
        if (!subTarget) throw new Error("Subscription not found.");
        if (remote) {
          await postRemote("subscription.update", {
            id: subTarget.id,
            ...(f.newName ? { name: f.newName } : {}),
            ...(f.amount !== undefined ? { amount: f.amount } : {}),
          });
          await loadData();
          await notifyRealtimeChange("subscription.update");
        }
        return `Updated subscription "${subTarget.name}".`;
      }

      case "subscription_delete": {
        const subTarget = subscriptions.find((s) => s.id === f.targetId);
        if (!subTarget) throw new Error("Subscription not found.");
        if (remote) {
          await postRemote("subscription.delete", { id: subTarget.id });
          await loadData();
          await notifyRealtimeChange("subscription.delete");
        } else {
          setSubscriptions((prev) => prev.filter((s) => s.id !== subTarget.id));
        }
        return `Deleted subscription "${subTarget.name}".`;
      }

      case "recurring_update": {
        const recTarget = recurringTransactions.find((r) => r.id === f.targetId);
        if (!recTarget) throw new Error("Recurring rule not found.");
        if (remote) {
          await postRemote("recurring.update", {
            id: recTarget.id,
            ...(f.description ? { description: f.description } : {}),
            ...(f.amount !== undefined ? { amount: f.amount } : {}),
          });
          await loadData();
          await notifyRealtimeChange("recurring.update");
        }
        return `Updated recurring rule "${recTarget.description}".`;
      }

      case "recurring_delete": {
        const recTarget = recurringTransactions.find((r) => r.id === f.targetId);
        if (!recTarget) throw new Error("Recurring rule not found.");
        if (remote) {
          await postRemote("recurring.delete", { id: recTarget.id });
          await loadData();
          await notifyRealtimeChange("recurring.delete");
        } else {
          setRecurringTransactions((prev) => prev.filter((r) => r.id !== recTarget.id));
        }
        return `Deleted recurring rule "${recTarget.description}".`;
      }

      case "savings_goal_update": {
        const goalTarget = savingsGoals.find((g) => g.id === f.targetId);
        if (!goalTarget) throw new Error("Savings goal not found.");
        if (remote) {
          await postRemote("savingsGoal.update", {
            id: goalTarget.id,
            ...(f.newName ? { name: f.newName } : {}),
            ...(f.amount !== undefined ? { targetAmount: f.amount } : {}),
          });
          await loadData();
          await notifyRealtimeChange("savingsGoal.update");
        }
        return `Updated savings goal "${goalTarget.name}".`;
      }

      case "savings_goal_delete": {
        const goalTarget = savingsGoals.find((g) => g.id === f.targetId);
        if (!goalTarget) throw new Error("Savings goal not found.");
        if (remote) {
          await postRemote("savingsGoal.delete", { id: goalTarget.id });
          await loadData();
          await notifyRealtimeChange("savingsGoal.delete");
        } else {
          setSavingsGoals((prev) => prev.filter((g) => g.id !== goalTarget.id));
        }
        return `Deleted savings goal "${goalTarget.name}".`;
      }

      case "fixed_deposit_update": {
        const fdTarget = fixedDeposits.find((fd) => fd.id === (f.targetId ?? f.fixedDepositId));
        if (!fdTarget) throw new Error("Fixed deposit not found.");
        if (remote) {
          await postRemote("fixedDeposit.update", {
            id: fdTarget.id,
            ...(f.newName ? { depositName: f.newName } : {}),
            ...(f.note !== undefined ? { notes: f.note } : {}),
          });
          await loadData();
          await notifyRealtimeChange("fixedDeposit.update");
        }
        return `Updated fixed deposit "${fdTarget.depositName}".`;
      }

      case "fixed_deposit_delete": {
        const fdTarget = fixedDeposits.find((fd) => fd.id === (f.targetId ?? f.fixedDepositId));
        if (!fdTarget) throw new Error("Fixed deposit not found.");
        if (remote) {
          await postRemote("fixedDeposit.delete", { id: fdTarget.id });
          await loadData();
          await notifyRealtimeChange("fixedDeposit.delete");
        } else {
          setFixedDeposits((prev) => prev.filter((fd) => fd.id !== fdTarget.id));
        }
        return `Deleted fixed deposit "${fdTarget.depositName}".`;
      }

      case "investment_update": {
        const invTarget = investments.find((i) => i.id === f.targetId);
        if (!invTarget) throw new Error("Investment holding not found.");
        if (remote) {
          await postRemote("investment.update", {
            id: invTarget.id,
            ...(f.newName ? { name: f.newName } : {}),
            ...(f.amount !== undefined ? { currentPrice: f.amount } : {}),
          });
          await loadData();
          await notifyRealtimeChange("investment.update");
        }
        return `Updated investment "${invTarget.symbol}".`;
      }

      case "investment_delete": {
        const invTarget = investments.find((i) => i.id === f.targetId);
        if (!invTarget) throw new Error("Investment holding not found.");
        if (remote) {
          await postRemote("investment.delete", { id: invTarget.id });
          await loadData();
          await notifyRealtimeChange("investment.delete");
        } else {
          setInvestments((prev) => prev.filter((i) => i.id !== invTarget.id));
        }
        return `Deleted investment "${invTarget.symbol}".`;
      }

      case "warranty_create": {
        const prod = f.productName || f.description || "Protected Item";
        const months = f.warrantyMonths ?? 12;
        const pDate = occurredAt.slice(0, 10);
        const dt = new Date(`${pDate}T00:00:00Z`);
        dt.setUTCMonth(dt.getUTCMonth() + months);
        const expDate = dt.toISOString().slice(0, 10);
        if (remote) {
          await postRemote("warranty.create", {
            profileId: targetProfileId,
            productName: prod,
            merchant: f.merchant ?? null,
            purchaseDate: pDate,
            purchasePrice: f.amount ?? 0,
            currency: f.currency ?? reportingCurrency,
            warrantyMonths: months,
            expiryDate: expDate,
            notes: "Added via AI Assistant",
          });
          await loadData();
          await notifyRealtimeChange("warranty.create");
        } else {
          setWarranties((prev) => [
            {
              id: uid("war"),
              profileId: targetProfileId,
              productName: prod,
              merchant: f.merchant ?? null,
              purchaseDate: pDate,
              purchasePrice: f.amount ?? 0,
              currency: f.currency ?? reportingCurrency,
              warrantyMonths: months,
              expiryDate: expDate,
            },
            ...prev,
          ]);
        }
        return `Added ${months}-month warranty for "${prod}".`;
      }

      case "warranty_update": {
        const wTarget = warranties.find((w) => w.id === f.targetId);
        if (!wTarget) throw new Error("Warranty not found to update.");
        const nextMonths = f.warrantyMonths ?? wTarget.warrantyMonths;
        let nextExpiry = wTarget.expiryDate;
        if (f.warrantyMonths !== undefined) {
          const dt = new Date(`${wTarget.purchaseDate.slice(0, 10)}T00:00:00Z`);
          dt.setUTCMonth(dt.getUTCMonth() + nextMonths);
          nextExpiry = dt.toISOString().slice(0, 10);
        }
        if (remote) {
          await postRemote("warranty.update", {
            id: wTarget.id,
            productName: f.newName || f.productName || wTarget.productName,
            warrantyMonths: nextMonths,
            expiryDate: nextExpiry,
          });
          await loadData();
          await notifyRealtimeChange("warranty.update");
        }
        return `Updated warranty "${wTarget.productName}".`;
      }

      case "warranty_delete": {
        const wTarget = warranties.find((w) => w.id === f.targetId);
        if (!wTarget) throw new Error("Warranty not found to delete.");
        if (remote) {
          await postRemote("warranty.delete", { id: wTarget.id });
          await loadData();
          await notifyRealtimeChange("warranty.delete");
        } else {
          setWarranties((prev) => prev.filter((w) => w.id !== wTarget.id));
        }
        return `Deleted warranty "${wTarget.productName}".`;
      }

      case "label_create": {
        const lblName = (f.labelName || f.description || "New Label").trim();
        if (remote) {
          await postRemote("label.create", {
            profileId: targetProfileId,
            name: lblName,
            color: "#111318",
            isProject: Boolean(f.isProject),
          });
          await loadData();
          await notifyRealtimeChange("label.create");
        } else {
          setLabels((prev) => [...prev, { id: uid("lbl"), profileId: targetProfileId, name: lblName, color: "#111318", isProject: Boolean(f.isProject) }]);
        }
        return `Created label "${lblName}".`;
      }

      case "label_update": {
        const lTarget = labels.find((l) => l.id === f.targetId);
        if (!lTarget) throw new Error("Label not found to update.");
        const nextName = f.newName || f.labelName || lTarget.name;
        if (remote) {
          await postRemote("label.update", { id: lTarget.id, name: nextName });
          await loadData();
          await notifyRealtimeChange("label.update");
        }
        return `Renamed label "${lTarget.name}" to "${nextName}".`;
      }

      case "label_delete": {
        const lTarget = labels.find((l) => l.id === f.targetId);
        if (!lTarget) throw new Error("Label not found to delete.");
        if (remote) {
          await postRemote("label.delete", { id: lTarget.id });
          await loadData();
          await notifyRealtimeChange("label.delete");
        } else {
          setLabels((prev) => prev.filter((l) => l.id !== lTarget.id));
        }
        return `Deleted label "${lTarget.name}".`;
      }

      case "template_delete": {
        const tplTarget = transactionTemplates.find((t) => t.id === f.targetId);
        if (!tplTarget) throw new Error("Quick template not found.");
        await handleDeleteTemplate(tplTarget.id);
        return `Deleted quick template "${tplTarget.name}".`;
      }

      case "subscription_toggle": {
        const subTarget = subscriptions.find((s) => s.id === f.targetId);
        if (!subTarget) throw new Error("Subscription not found.");
        const nextActive = f.isActive ?? !subTarget.isActive;
        if (remote) {
          await postRemote("subscription.update", { id: subTarget.id, isActive: nextActive });
          await loadData();
          await notifyRealtimeChange("subscription.update");
        } else {
          setSubscriptions((prev) => prev.map((s) => (s.id === subTarget.id ? { ...s, isActive: nextActive } : s)));
        }
        return `${nextActive ? "Resumed" : "Paused"} subscription "${subTarget.name}".`;
      }

      case "recurring_toggle": {
        const recTarget = recurringTransactions.find((r) => r.id === f.targetId);
        if (!recTarget) throw new Error("Recurring rule not found.");
        const nextActive = f.isActive ?? !recTarget.isActive;
        if (remote) {
          await postRemote("recurring.update", { id: recTarget.id, isActive: nextActive });
          await loadData();
          await notifyRealtimeChange("recurring.update");
        } else {
          setRecurringTransactions((prev) => prev.map((r) => (r.id === recTarget.id ? { ...r, isActive: nextActive } : r)));
        }
        return `${nextActive ? "Resumed" : "Paused"} recurring payment "${recTarget.description}".`;
      }

      case "fd_interest_credit": {
        if (!fallbackAccount || !f.amount || f.amount <= 0) {
          throw new Error("Target account and positive interest amount are required.");
        }
        if (remote) {
          await postRemote("account.recordInterest", {
            accountId: fallbackAccount.id,
            amount: f.amount,
            occurredAt,
            note: f.description || `Interest credited (${fallbackAccount.name})`,
          });
          await loadData();
          await notifyRealtimeChange("account.recordInterest");
        }
        return `Recorded ${fallbackAccount.currency} ${f.amount.toLocaleString()} interest credited to ${fallbackAccount.name}.`;
      }
    }
  };

  // AI Import Batch Commit Handler (approved rows only)
  const handleCommitAiImport = async (fileName: string, rows: AnalyzedImportRow[]) => {
    const approved = rows.filter((r) => r.selected);
    if (!approved.length) return;
    const skippedCount = rows.length - approved.length;

    const preparedTx = approved
      .filter((r) => r.suggestedType !== "transfer")
      .map((r) => {
        const kind: "income" | "expense" = r.suggestedType === "income" || r.suggestedType === "refund" ? "income" : "expense";
        return {
          externalKey: `ai-${fileName}-${r.rowIndex}-${r.date}-${r.amount}`,
          account: r.accountName || accounts[0]?.name || "Cash",
          kind,
          amount: Math.abs(r.amount),
          currency: r.currency || reportingCurrency,
          category: r.suggestedCategory || "Other",
          description: r.originalDescription,
          payee: r.payee || r.originalDescription,
          paymentMethod: "import",
          occurredAt: `${r.date.slice(0, 10)}T12:00:00.000Z`,
        };
      });

    if (remote) {
      await postRemote("import.commit", {
        profileId: approved[0].profileId || (selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId),
        fileName,
        transactions: preparedTx,
        transfers: [],
        skippedRows: skippedCount,
      });
      await notifyRealtimeChange("import.commit");
    } else {
      const batchId = uid("batch");
      const nextAccounts = [...accounts];
      const findOrMakeAcc = (name: string, profId: string, cur: string) => {
        const hit = nextAccounts.find((a) => a.name.toLowerCase() === name.toLowerCase());
        if (hit) return hit;
        const created: Account = {
          id: uid("acc"),
          profileId: profId,
          name,
          type: "bank",
          currency: cur || reportingCurrency,
          openingBalance: 0,
          balance: 0,
          icon: "bank",
          color: "#13845B",
        };
        nextAccounts.push(created);
        return created;
      };
      const createdTx: Transaction[] = approved
        .filter((r) => r.suggestedType !== "transfer")
        .map((r) => {
          const acc = findOrMakeAcc(r.accountName || "Cash", r.profileId, r.currency);
          const kind: "income" | "expense" =
            r.suggestedType === "income" || r.suggestedType === "refund" ? "income" : "expense";
          return {
            id: uid("tx"),
            profileId: r.profileId || acc.profileId,
            accountId: acc.id,
            kind,
            transactionType: r.suggestedType === "refund" ? "refund" : kind,
            status: "cleared",
            amount: Math.abs(r.amount),
            currency: r.currency || acc.currency,
            category: r.suggestedCategory || "Other",
            subcategory: r.suggestedSubcategory ?? undefined,
            description: r.originalDescription,
            payee: r.payee || r.originalDescription,
            paymentMethod: "import",
            occurredAt: `${r.date.slice(0, 10)}T12:00:00.000Z`,
            importBatchId: batchId,
          };
        });
      const mergedTx = [...createdTx, ...transactions];
      setTransactions(mergedTx);
      recomputeLocalAccounts(nextAccounts, mergedTx, refunds, transfers);
      setImportBatches((prev) => [
        {
          id: batchId,
          profileId: approved[0].profileId,
          fileName,
          sourceFormat: fileName.split(".").pop()?.toUpperCase() || "CSV",
          totalRows: rows.length,
          importedRows: createdTx.length,
          skippedRows: skippedCount,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    showToast(`Imported ${preparedTx.length} approved row(s) cleanly.`);
  };

  const handleCreateCategory = async (input: Omit<Category, "id">, idempotencyKey?: string) => {
    const tempId = uid("cat");
    const created: Category = { id: tempId, ...input };
    const next = [...categoriesRef.current, created];
    categoriesRef.current = next;
    setCategories(next);
    if (remote) {
      enqueueRemote("category.create", `Create category "${input.name}"`, { ...input }, {
        idempotencyKey,
        tempId,
        dependencyKey: tempId,
        waitForKeys: input.parentId ? [input.parentId] : undefined,
        onSuccess: (res) => {
          const confirmedId = (res as { category?: { id?: string } })?.category?.id;
          if (confirmedId && confirmedId !== tempId) {
            mutationQueueRef.current?.registerAlias(tempId, confirmedId);
            const patchedCats = categoriesRef.current.map((c) =>
              c.id === tempId ? { ...c, id: confirmedId } : c.parentId === tempId ? { ...c, parentId: confirmedId } : c,
            );
            categoriesRef.current = patchedCats;
            setCategories(patchedCats);
            const patchedTx = transactionsRef.current.map((t) =>
              t.categoryId === tempId
                ? { ...t, categoryId: confirmedId }
                : t.subcategoryId === tempId
                  ? { ...t, subcategoryId: confirmedId }
                  : t,
            );
            transactionsRef.current = patchedTx;
            setTransactions(patchedTx);
          }
        },
        rollback: () => {
          const reverted = categoriesRef.current.filter((c) => c.id !== tempId);
          categoriesRef.current = reverted;
          setCategories(reverted);
        },
      });
    } else {
      showToast("Category created.");
    }
  };

  const handleUpdateCategory = async (id: string, patch: Partial<Category>) => {
    optimisticPatchItem(categoriesRef, setCategories, id, patch, {
      action: "category.update",
      label: "Update category",
    });
  };

  const handleReorderCategories = (orderedIds: string[]) => {
    const map = new Map(orderedIds.map((id, i) => [id, i]));
    const next = categoriesRef.current.map((c) => (map.has(c.id) ? { ...c, sortOrder: map.get(c.id)! } : c));
    categoriesRef.current = next;
    setCategories(next);
  };

  const handleDeleteCategory = async (id: string, reassignToId?: string) => {
    const prevCats = categoriesRef.current;
    const prevTx = transactionsRef.current;
    try {
      const res = safeDeleteCategoryFromState(id, prevCats, prevTx, reassignToId);
      categoriesRef.current = res.categories;
      setCategories(res.categories);
      transactionsRef.current = res.transactions;
      setTransactions(res.transactions);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Cannot delete category.");
      return;
    }
    if (remote) {
      enqueueRemote(
        "category.delete",
        "Delete category",
        { categoryId: id, reassignToCategoryId: reassignToId },
        {
          waitForKeys: [id, ...(reassignToId ? [reassignToId] : [])],
          rollback: () => {
            categoriesRef.current = prevCats;
            setCategories(prevCats);
            transactionsRef.current = prevTx;
            setTransactions(prevTx);
          },
        },
      );
    } else {
      showToast("Category deleted.");
    }
  };

  const handleRollbackBatch = (batchId: string) => {
    const nextTx = transactionsRef.current.filter((t) => t.importBatchId !== batchId);
    commitLedger({ transactions: nextTx });
    setImportBatches((prev) =>
      prev.map((b) => (b.id === batchId ? { ...b, rolledBackAt: new Date().toISOString() } : b)),
    );
    showToast("Import batch rolled back.");
  };

  const handleUpdateSettings = async (patch: Partial<OwnerSettings>) => {
    setOwnerSettings((s) => ({ ...s, ...patch }));
    if (patch.sidebarMode) {
      setSidebarModeState(patch.sidebarMode);
      if (typeof window !== "undefined") window.localStorage.setItem("ea_sidebar_mode", patch.sidebarMode);
    }
    if (remote) {
      enqueueRemote("settings.update", "Update preferences", patch as Record<string, unknown>);
    }
  };

  const updateSidebarMode = async (next: SidebarVisibilityMode) => {
    setSidebarModeState(next);
    if (typeof window !== "undefined") window.localStorage.setItem("ea_sidebar_mode", next);
    setOwnerSettings((s) => ({ ...s, sidebarMode: next }));
    if (remote) {
      enqueueRemote("settings.update", "Update sidebar preference", { sidebarMode: next });
    }
  };

  // Extended Complete CRUD Handlers (optimistic UI + async DB sync)
  const handleUpdateBudget = async (id: string, patch: Partial<Budget>) => {
    optimisticPatchItem(budgetsRef, setBudgets, id, patch, { action: "budget.update", label: "Update budget" }, "Budget updated.");
  };

  const handleDeleteBudget = async (id: string) => {
    optimisticRemoveItem(budgetsRef, setBudgets, id, { action: "budget.delete", label: "Delete budget" }, "Budget removed.");
  };

  const handleUpdateBill = async (id: string, patch: Partial<Bill>) => {
    optimisticPatchItem(billsRef, setBills, id, patch, { action: "bill.update", label: "Update bill" }, "Bill updated.");
  };

  const handleDeleteBill = async (id: string) => {
    optimisticRemoveItem(billsRef, setBills, id, { action: "bill.delete", label: "Delete bill" }, "Bill deleted.");
  };

  const handleUpdateSubscription = async (id: string, patch: Partial<Subscription>) => {
    optimisticPatchItem(subscriptionsRef, setSubscriptions, id, patch, { action: "subscription.update", label: "Update subscription" }, "Subscription updated.");
  };

  const handleDeleteSubscription = async (id: string) => {
    optimisticRemoveItem(subscriptionsRef, setSubscriptions, id, { action: "subscription.delete", label: "Delete subscription" }, "Subscription removed.");
  };

  const handleUpdateRecurring = async (id: string, patch: Partial<RecurringTransaction>) => {
    optimisticPatchItem(recurringRef, setRecurringTransactions, id, patch, { action: "recurring.update", label: "Update recurring schedule" }, "Recurring schedule updated.");
  };

  const handleDeleteRecurring = async (id: string) => {
    optimisticRemoveItem(recurringRef, setRecurringTransactions, id, { action: "recurring.delete", label: "Delete recurring schedule" }, "Recurring schedule deleted.");
  };

  const handleCreateGoal = async (goal: Omit<SavingsGoal, "id">, idempotencyKey?: string) => {
    const tempId = uid("goal");
    const created: SavingsGoal = { ...goal, id: tempId };
    const next = [...savingsGoalsRef.current, created];
    savingsGoalsRef.current = next;
    setSavingsGoals(next);
    if (remote) {
      enqueueRemote("savingsGoal.create", `Create goal "${goal.name}"`, { ...goal }, {
        idempotencyKey,
        tempId,
        dependencyKey: tempId,
        onSuccess: (res) => {
          const confirmedId = (res as { savingsGoal?: { id?: string } })?.savingsGoal?.id;
          if (confirmedId && confirmedId !== tempId) {
            mutationQueueRef.current?.registerAlias(tempId, confirmedId);
            const patched = savingsGoalsRef.current.map((g) => (g.id === tempId ? { ...g, id: confirmedId } : g));
            savingsGoalsRef.current = patched;
            setSavingsGoals(patched);
          }
        },
        rollback: () => {
          const reverted = savingsGoalsRef.current.filter((g) => g.id !== tempId);
          savingsGoalsRef.current = reverted;
          setSavingsGoals(reverted);
        },
      });
    } else {
      showToast(`Saved goal "${goal.name}".`);
    }
  };

  const handleMarkBillPaid = async (b: Bill) => {
    const targetAcc = accountsRef.current.find((a) => a.id === b.accountId) ?? accountsRef.current.find((a) => a.profileId === b.profileId);
    if (!targetAcc) return;
    const prevBill = billsRef.current.find((x) => x.id === b.id);
    const nextBills = billsRef.current.map((x) => (x.id === b.id ? { ...x, status: "paid" as const } : x));
    billsRef.current = nextBills;
    setBills(nextBills);
    const tempTxId = uid("tx");
    const paidTx: Transaction = {
      id: tempTxId,
      profileId: b.profileId,
      accountId: targetAcc.id,
      kind: "expense",
      amount: b.amount,
      currency: b.currency,
      category: "Bills & Utilities",
      description: `Bill: ${b.name}`,
      payee: b.payee ?? b.name,
      occurredAt: new Date().toISOString(),
    };
    commitLedger({ transactions: [paidTx, ...transactionsRef.current] });
    if (remote) {
      enqueueRemote("bill.markPaid", `Pay bill "${b.name}"`, { billId: b.id, accountId: targetAcc.id }, {
        tempId: tempTxId,
        dependencyKey: `tx:${tempTxId}`,
        waitForKeys: [b.id, ...(targetAcc.id.startsWith("acc_") ? [`account:${targetAcc.id}`] : [])],
        onSuccess: (res) => {
          const confirmedTxId = (res as { transaction?: { id?: string } })?.transaction?.id;
          if (confirmedTxId && confirmedTxId !== tempTxId) {
            mutationQueueRef.current?.registerAlias(tempTxId, confirmedTxId);
            const patched = transactionsRef.current.map((t) => (t.id === tempTxId ? { ...t, id: confirmedTxId } : t));
            transactionsRef.current = patched;
            setTransactions(patched);
          }
        },
        rollback: () => {
          if (prevBill) {
            const restoredBills = billsRef.current.map((x) => (x.id === prevBill.id ? prevBill : x));
            billsRef.current = restoredBills;
            setBills(restoredBills);
          }
          commitLedger({ transactions: transactionsRef.current.filter((t) => t.id !== tempTxId) });
        },
      });
    } else {
      showToast(`${b.name} marked paid.`);
    }
  };

  const handlePostRecurringNow = async (r: RecurringTransaction) => {
    const tempTxId = uid("tx");
    const recTx: Transaction = {
      id: tempTxId,
      profileId: r.profileId,
      accountId: r.accountId,
      kind: r.kind,
      amount: r.amount,
      currency: r.currency,
      category: "Scheduled",
      description: r.description,
      payee: r.payee ?? "",
      isRecurringInstance: true,
      occurredAt: new Date().toISOString(),
    };
    commitLedger({ transactions: [recTx, ...transactionsRef.current] });
    if (remote) {
      enqueueRemote("recurring.postNow", `Post "${r.description}"`, { recurringId: r.id }, {
        tempId: tempTxId,
        dependencyKey: `tx:${tempTxId}`,
        waitForKeys: [r.id],
        onSuccess: (res) => {
          const confirmedTxId = (res as { transaction?: { id?: string } })?.transaction?.id;
          if (confirmedTxId && confirmedTxId !== tempTxId) {
            mutationQueueRef.current?.registerAlias(tempTxId, confirmedTxId);
            const patched = transactionsRef.current.map((t) => (t.id === tempTxId ? { ...t, id: confirmedTxId } : t));
            transactionsRef.current = patched;
            setTransactions(patched);
          }
        },
        rollback: () => {
          commitLedger({ transactions: transactionsRef.current.filter((t) => t.id !== tempTxId) });
        },
      });
    } else {
      showToast(`Posted: ${r.description}`);
    }
  };

  const handleUpdateGoal = async (id: string, patch: Partial<SavingsGoal>) => {
    optimisticPatchItem(savingsGoalsRef, setSavingsGoals, id, patch, { action: "savingsGoal.update", label: "Update goal" }, "Savings goal updated.");
  };

  const handleDeleteGoal = async (id: string) => {
    optimisticRemoveItem(savingsGoalsRef, setSavingsGoals, id, { action: "savingsGoal.delete", label: "Delete goal" }, "Savings goal deleted.");
  };

  const handleUpdateDebt = async (id: string, patch: Partial<Debt>) => {
    optimisticPatchItem(debtsRef, setDebts, id, patch, { action: "debt.update", label: "Update debt" }, "Debt updated.");
  };

  const handleDeleteDebt = async (id: string) => {
    const prevPayments = debtPayments;
    setDebtPayments((prev) => prev.filter((p) => p.debtId !== id));
    const prevIdx = debtsRef.current.findIndex((d) => d.id === id);
    const prevDebt = prevIdx >= 0 ? debtsRef.current[prevIdx] : undefined;
    const next = debtsRef.current.filter((d) => d.id !== id);
    debtsRef.current = next;
    setDebts(next);
    if (remote) {
      enqueueRemote("debt.delete", "Delete debt", { id }, {
        waitForKeys: [id],
        rollback: () => {
          if (prevDebt) {
            const copy = [...debtsRef.current];
            copy.splice(Math.min(prevIdx, copy.length), 0, prevDebt);
            debtsRef.current = copy;
            setDebts(copy);
          }
          setDebtPayments(prevPayments);
        },
      });
    } else {
      showToast("Debt record removed.");
    }
  };

  const handleUpdateLoan = async (id: string, patch: Partial<Loan>) => {
    optimisticPatchItem(loansRef, setLoans, id, patch, { action: "loan.update", label: "Update loan" }, "Loan updated.");
  };

  const handleDeleteLoan = async (id: string) => {
    const prevPayments = loanPayments;
    setLoanPayments((prev) => prev.filter((p) => p.loanId !== id));
    const prevIdx = loansRef.current.findIndex((l) => l.id === id);
    const prevLoan = prevIdx >= 0 ? loansRef.current[prevIdx] : undefined;
    const next = loansRef.current.filter((l) => l.id !== id);
    loansRef.current = next;
    setLoans(next);
    if (remote) {
      enqueueRemote("loan.delete", "Delete loan", { id }, {
        waitForKeys: [id],
        rollback: () => {
          if (prevLoan) {
            const copy = [...loansRef.current];
            copy.splice(Math.min(prevIdx, copy.length), 0, prevLoan);
            loansRef.current = copy;
            setLoans(copy);
          }
          setLoanPayments(prevPayments);
        },
      });
    } else {
      showToast("Loan record removed.");
    }
  };

  const handleUpdateInvestment = async (id: string, patch: Partial<Investment>) => {
    optimisticPatchItem(investmentsRef, setInvestments, id, patch, { action: "investment.update", label: "Update investment" }, "Investment holding updated.");
  };

  const handleDeleteInvestment = async (id: string) => {
    const prevTrades = investmentTransactions;
    setInvestmentTransactions((prev) => prev.filter((t) => t.investmentId !== id));
    const prevIdx = investmentsRef.current.findIndex((inv) => inv.id === id);
    const prevInv = prevIdx >= 0 ? investmentsRef.current[prevIdx] : undefined;
    const next = investmentsRef.current.filter((inv) => inv.id !== id);
    investmentsRef.current = next;
    setInvestments(next);
    if (remote) {
      enqueueRemote("investment.delete", "Delete investment", { id }, {
        waitForKeys: [id],
        rollback: () => {
          if (prevInv) {
            const copy = [...investmentsRef.current];
            copy.splice(Math.min(prevIdx, copy.length), 0, prevInv);
            investmentsRef.current = copy;
            setInvestments(copy);
          }
          setInvestmentTransactions(prevTrades);
        },
      });
    } else {
      showToast("Investment holding deleted.");
    }
  };

  const handleUpdateFixedDeposit = async (id: string, patch: Partial<FixedDeposit>) => {
    optimisticPatchItem(fixedDepositsRef, setFixedDeposits, id, patch, { action: "fixedDeposit.update", label: "Update fixed deposit" }, "Fixed deposit updated.");
  };

  const handleDeleteFixedDeposit = async (id: string) => {
    optimisticRemoveItem(fixedDepositsRef, setFixedDeposits, id, { action: "fixedDeposit.delete", label: "Delete fixed deposit" }, "Fixed deposit removed.");
  };

  const handleUpdateWarranty = async (id: string, patch: Partial<Warranty>) => {
    optimisticPatchItem(warrantiesRef, setWarranties, id, patch, { action: "warranty.update", label: "Update warranty" }, "Warranty updated.");
  };

  const handleDeleteWarranty = async (id: string) => {
    optimisticRemoveItem(warrantiesRef, setWarranties, id, { action: "warranty.delete", label: "Delete warranty" }, "Warranty deleted.");
  };

  const handleCreateLabel = async (input: Omit<Label, "id">) => {
    const tempId = uid("lbl");
    const created: Label = { id: tempId, ...input };
    const next = [...labelsRef.current, created];
    labelsRef.current = next;
    setLabels(next);
    if (remote) {
      enqueueRemote("label.create", `Create label "${input.name}"`, { ...input }, {
        tempId,
        dependencyKey: tempId,
        onSuccess: (res) => {
          const confirmedId = (res as { label?: { id?: string } })?.label?.id;
          if (confirmedId && confirmedId !== tempId) {
            mutationQueueRef.current?.registerAlias(tempId, confirmedId);
            const patched = labelsRef.current.map((l) => (l.id === tempId ? { ...l, id: confirmedId } : l));
            labelsRef.current = patched;
            setLabels(patched);
          }
        },
        rollback: () => {
          const reverted = labelsRef.current.filter((l) => l.id !== tempId);
          labelsRef.current = reverted;
          setLabels(reverted);
        },
      });
    } else {
      showToast("Label created.");
    }
  };

  const handleUpdateLabel = async (id: string, patch: Partial<Label>) => {
    optimisticPatchItem(labelsRef, setLabels, id, patch, { action: "label.update", label: "Update label" }, "Label updated.");
  };

  const handleDeleteLabel = async (id: string) => {
    optimisticRemoveItem(labelsRef, setLabels, id, { action: "label.delete", label: "Delete label" }, "Label deleted.");
  };

  const handleUpdateRule = async (id: string, patch: Partial<AutomaticRule>) => {
    optimisticPatchItem(rulesRef, setAutomaticRules, id, patch, { action: "rule.update", label: "Update rule" }, "Rule updated.");
  };

  const handleDeleteRule = async (id: string) => {
    optimisticRemoveItem(rulesRef, setAutomaticRules, id, { action: "rule.delete", label: "Delete rule" }, "Rule deleted.");
  };

  const handlePermanentDeleteTransaction = async (txId: string) => {
    const prevIdx = transactionsRef.current.findIndex((t) => t.id === txId);
    const prevTx = prevIdx >= 0 ? transactionsRef.current[prevIdx] : undefined;
    const nextTx = transactionsRef.current.filter((t) => t.id !== txId);
    commitLedger({ transactions: nextTx });
    if (remote) {
      enqueueRemote("transaction.permanentDelete", "Permanently delete transaction", { id: txId }, {
        waitForKeys: txId.startsWith("tx_") ? [`tx:${txId}`] : undefined,
        rollback: () => {
          if (!prevTx || transactionsRef.current.some((t) => t.id === prevTx.id)) return;
          const copy = [...transactionsRef.current];
          copy.splice(Math.min(prevIdx, copy.length), 0, prevTx);
          commitLedger({ transactions: copy });
        },
      });
    } else {
      showToast("Transaction permanently deleted.");
    }
  };

  const handleRestoreTransactionFromBin = async (txId: string) => {
    const prevTx = transactionsRef.current.find((t) => t.id === txId);
    const nextTx = transactionsRef.current.map((x) => (x.id === txId ? { ...x, isDeleted: false, deletedAt: null } : x));
    commitLedger({ transactions: nextTx });
    if (remote) {
      enqueueRemote("transaction.restore", "Restore transaction", { id: txId }, {
        waitForKeys: txId.startsWith("tx_") ? [`tx:${txId}`] : undefined,
        rollback: () => {
          if (!prevTx) return;
          commitLedger({ transactions: transactionsRef.current.map((x) => (x.id === prevTx.id ? prevTx : x)) });
        },
      });
    } else {
      showToast("Transaction restored.");
    }
  };

  const handleDeleteShoppingList = async (listId: string) => {
    const prevListIdx = shoppingListsRef.current.findIndex((l) => l.id === listId);
    const prevList = prevListIdx >= 0 ? shoppingListsRef.current[prevListIdx] : undefined;
    const prevItems = shoppingItemsRef.current.filter((item) => item.listId === listId);
    const nextLists = shoppingListsRef.current.filter((l) => l.id !== listId);
    const nextItems = shoppingItemsRef.current.filter((item) => item.listId !== listId);
    shoppingListsRef.current = nextLists;
    setShoppingLists(nextLists);
    shoppingItemsRef.current = nextItems;
    setShoppingListItems(nextItems);
    if (remote) {
      enqueueRemote("shoppingList.delete", "Delete shopping list", { id: listId }, {
        waitForKeys: [listId],
        rollback: () => {
          if (prevList && !shoppingListsRef.current.some((l) => l.id === prevList.id)) {
            const copy = [...shoppingListsRef.current];
            copy.splice(Math.min(prevListIdx, copy.length), 0, prevList);
            shoppingListsRef.current = copy;
            setShoppingLists(copy);
          }
          const restoredItems = [...shoppingItemsRef.current, ...prevItems];
          shoppingItemsRef.current = restoredItems;
          setShoppingListItems(restoredItems);
        },
      });
    } else {
      showToast("Shopping list deleted.");
    }
  };

  const handleDeleteShoppingItem = async (itemId: string) => {
    optimisticRemoveItem(shoppingItemsRef, setShoppingListItems, itemId, {
      action: "shoppingItem.delete",
      label: "Delete shopping item",
    }, "Item removed.");
  };

  const activeNavDef = ALL_NAV_ITEMS.find((item) => item.key === nav) ?? MAIN_NAV_ITEMS[0];
  const isSidebarCollapsed = sidebarMode === "collapsed" && !mobileNavOpen;
  const isSidebarHidden = sidebarMode === "hidden" && !mobileNavOpen;

  if (loading) {
    return <AppLoader />;
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex bg-[var(--canvas)] text-[var(--ink)] pb-16 lg:pb-0">
      {/* Mobile / Tablet Overlay Backdrop */}
      {mobileNavOpen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close navigation drawer"
          className="fixed inset-0 z-40 w-full h-full bg-black/60 backdrop-blur-[2px] border-0 p-0 cursor-default lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Navigation Sidebar — Primary Black #08090B Vertical Rail (Expanded | Collapsed | Hidden) */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className={`${
          mobileNavOpen
            ? "fixed inset-y-0 left-0 z-50 flex w-[240px] shadow-2xl"
            : isSidebarHidden
              ? "hidden"
              : isSidebarCollapsed
                ? "hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-[70px]"
                : "hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-[240px]"
        } shrink-0 flex-col bg-[#08090B] text-white border-r border-[#1F2329] transition-[width] duration-150`}
      >
        {/* Top Bar: Logo + App Title + Collapse / Hide Controls */}
        <div className={`h-14 px-3.5 flex items-center ${isSidebarCollapsed ? "justify-center" : "justify-between"} shrink-0 border-b border-[#1F2329]`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-mark.png"
              alt="EA Money Management logo"
              className="w-8 h-8 rounded-[8px] object-contain bg-white border border-[#272B32] p-0.5 shrink-0"
            />
            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-white tracking-tight truncate leading-tight">
                  EA Money Management
                </div>
                <div className="text-[11px] text-[#9299A3] truncate leading-tight">
                  {activeNavDef.label}
                </div>
              </div>
            )}
          </div>

          {!isSidebarCollapsed && !mobileNavOpen && (
            <div className="hidden lg:flex items-center gap-1 shrink-0">
              <button
                type="button"
                className="w-7 h-7 rounded-[8px] inline-flex items-center justify-center text-[#9299A3] hover:text-white hover:bg-[#191C22] transition-colors"
                onClick={() => void updateSidebarMode("collapsed")}
                title="Collapse sidebar to icons (Ctrl+B)"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose size={14} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className="w-7 h-7 rounded-[8px] inline-flex items-center justify-center text-[#9299A3] hover:text-white hover:bg-[#191C22] transition-colors"
                onClick={() => void updateSidebarMode("hidden")}
                title="Hide sidebar completely (Ctrl+B)"
                aria-label="Hide sidebar"
              >
                <X size={14} strokeWidth={1.6} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="w-7 h-7 rounded-[8px] inline-flex items-center justify-center text-[#9299A3] hover:text-white hover:bg-[#191C22] lg:hidden shrink-0"
            onClick={() => setMobileNavOpen(false)}
            title="Close navigation menu"
            aria-label="Close navigation menu"
          >
            <X size={15} strokeWidth={1.6} />
          </button>
        </div>

        {/* Single-Owner Financial Profile Selector Card */}
        <div className="px-2.5 py-2.5 shrink-0">
          {isSidebarCollapsed ? (
            <div className="space-y-1.5 flex flex-col items-center">
              <button
                type="button"
                className="w-9 h-8 rounded-[8px] inline-flex items-center justify-center text-[#9299A3] hover:text-white hover:bg-[#191C22] border border-[#272B32] transition-colors"
                onClick={() => void updateSidebarMode("expanded")}
                title="Expand sidebar (Ctrl+B)"
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen size={15} strokeWidth={1.6} />
              </button>
              <div
                className="relative w-9 h-9 rounded-[10px] bg-[#111318] border border-[#272B32] grid place-items-center text-white hover:border-[#3A404B] transition-colors"
                title={`Financial Profile: ${selectedProfileLabel}`}
              >
                <BriefcaseBusiness size={15} strokeWidth={1.6} className="text-white" />
                <select
                  aria-label="Financial Profile Switcher"
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full bg-[#111318] text-white"
                  value={selectedProfileId}
                  onChange={(e) => setSelectedProfileId(e.target.value)}
                >
                  <option value="all" className="bg-[#111318] text-white">All Profiles ({activeProfiles.length})</option>
                  {activeProfiles.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#111318] text-white">
                      {p.name} ({p.type})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="relative rounded-[12px] bg-[#111318] border border-[#272B32] px-2.5 py-2 flex items-center gap-2.5 hover:border-[#3B424D] transition-colors">
              <div className="w-7 h-7 rounded-[8px] bg-[#191C22] border border-[#272B32] text-white grid place-items-center shrink-0">
                <BriefcaseBusiness size={14} strokeWidth={1.6} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-medium text-[#9299A3] leading-none">
                  Profile Scope
                </div>
                <div className="text-xs font-medium text-white truncate mt-1 leading-none">
                  {selectedProfileLabel}
                </div>
              </div>
              <ChevronsUpDown size={13} strokeWidth={1.5} className="text-[#9299A3] shrink-0" />
              <select
                aria-label="Financial Profile Switcher"
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full bg-[#111318] text-white"
                value={selectedProfileId}
                onChange={(e) => setSelectedProfileId(e.target.value)}
              >
                <option value="all" className="bg-[#111318] text-white">All Profiles ({activeProfiles.length})</option>
                {activeProfiles.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#111318] text-white">
                    {p.name} ({p.type})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Main Navigation Items — Minimal White Monochrome on #08090B */}
        <nav className="flex-1 px-2 py-1.5 space-y-0.5 overflow-y-auto">
          {MAIN_NAV_ITEMS.map((item) => {
            const active = nav === item.key;
            const compact = isSidebarCollapsed;
            return (
              <button
                key={item.key}
                type="button"
                title={compact ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setNav(item.key);
                  setMobileNavOpen(false);
                }}
                className={`relative w-full flex items-center ${compact ? "justify-center px-0 py-2" : "gap-2.5 px-3 py-2"} rounded-[10px] text-[13px] transition-colors ${
                  active
                    ? "bg-[#191C22] text-white font-medium"
                    : "text-[#9299A3] font-normal hover:bg-[#191C22]/65 hover:text-white"
                }`}
              >
                {active && !compact && (
                  <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-r bg-white" aria-hidden="true" />
                )}
                <NavigationIcon navKey={item.key} size={17} active={active} />
                {!compact && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Sticky Bottom Utility Navigation + Owner Sync Dark Card */}
        <div className="shrink-0 px-2 py-2.5 border-t border-[#1F2329] bg-[#08090B] space-y-1.5">
          <button
            type="button"
            title={isSidebarCollapsed ? "AI Assistant (Ctrl+K)" : undefined}
            onClick={() => {
              setAiCommandModal({});
              setMobileNavOpen(false);
            }}
            className={`relative w-full flex items-center ${isSidebarCollapsed ? "justify-center px-0 py-2" : "justify-between px-3 py-2"} rounded-[10px] text-[13px] bg-[#14171D] border border-[#272B32] text-white font-medium hover:bg-[#1E222B] transition-colors`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Bot size={16} strokeWidth={1.7} className="shrink-0" />
              {!isSidebarCollapsed && <span className="truncate">AI Assistant</span>}
            </span>
            {!isSidebarCollapsed && (
              <span className="text-[10px] text-[#9299A3] bg-[#08090B] border border-[#272B32] px-1.5 py-0.5 rounded-[5px]">
                Ctrl+K
              </span>
            )}
          </button>

          {BOTTOM_NAV_ITEMS.map((item) => {
            const active = nav === item.key;
            const compact = isSidebarCollapsed;
            return (
              <button
                key={item.key}
                type="button"
                title={compact ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setNav(item.key);
                  setMobileNavOpen(false);
                }}
                className={`relative w-full flex items-center ${compact ? "justify-center px-0 py-2" : "gap-2.5 px-3 py-2"} rounded-[10px] text-[13px] transition-colors ${
                  active
                    ? "bg-[#191C22] text-white font-medium"
                    : "text-[#9299A3] font-normal hover:bg-[#191C22]/65 hover:text-white"
                }`}
              >
                {active && !compact && (
                  <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-r bg-white" aria-hidden="true" />
                )}
                <NavigationIcon navKey={item.key} size={17} active={active} />
                {!compact && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}

          {!isSidebarCollapsed && (
            <div className="mt-2 pt-2 border-t border-[#1F2329] space-y-1.5 px-1">
              <div
                className="rounded-[12px] bg-[#111318] border border-[#272B32] px-2.5 py-2 flex items-center justify-between gap-2"
                title={fmtMoney(summary.netWorth, reportingCurrency, ownerSettings.privacyHideAmounts)}
              >
                <div className="min-w-0">
                  <div className="text-[10px] text-[#9299A3] truncate">Net worth ({selectedProfileLabel})</div>
                  <div className="font-semibold text-white text-[13px] tabular-nums truncate">
                    {formatCompactCurrency(summary.netWorth, reportingCurrency, "en-US", ownerSettings.privacyHideAmounts)}
                  </div>
                </div>
                <div
                  className="w-7 h-7 rounded-[8px] icon-3d-dark grid place-items-center shrink-0"
                  title={remote ? "PostgreSQL Synced" : "Local Offline Mode"}
                >
                  <TrendingUp size={13} strokeWidth={1.65} />
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#9299A3] px-0.5">
                <span className="truncate">{remote ? "PostgreSQL Synced" : "Offline Local Mode"}</span>
                {remote ? (
                  <button type="button" onClick={handleSignOut} className="text-white hover:underline flex items-center gap-1 shrink-0">
                    <LogOut size={11} strokeWidth={1.6} /> Sign out
                  </button>
                ) : (
                  <Link href="/login" className="text-white hover:underline font-medium shrink-0">
                    Sign in
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area — Cool Light Canvas #EDF2F6 */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-[#FFFFFF]/90 backdrop-blur-md border-b border-[#E1E5EA] px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              className="icon-btn lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={17} strokeWidth={1.6} />
            </button>

            {sidebarMode === "hidden" && (
              <button
                type="button"
                className="hidden lg:inline-flex secondary-btn !h-8 !px-2.5 !text-xs shrink-0"
                onClick={() => void updateSidebarMode("expanded")}
                title="Show sidebar (Ctrl+B)"
                aria-label="Show sidebar"
              >
                <PanelLeftOpen size={14} strokeWidth={1.6} />
                <span>Sidebar</span>
              </button>
            )}

            <div className="relative hidden sm:block w-60 lg:w-76">
              <label htmlFor="global-ledger-search" className="sr-only">Search transactions and payees</label>
              <Search size={14} strokeWidth={1.6} className="absolute left-3 top-2.5 text-[#9299A3]" />
              <input
                id="global-ledger-search"
                aria-label="Search transactions and payees"
                className="field !h-8 !pl-8 !pr-14 !py-1 !text-xs !rounded-[10px] !bg-[#F5F6F8] !border-[#E1E5EA]"
                placeholder="Search transactions, payees..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (e.target.value.trim() && nav === "overview") setNav("transactions");
                }}
              />
              <button
                type="button"
                onClick={() => setAiCommandModal({})}
                title="Open Command Palette (Ctrl+K)"
                className="absolute right-1.5 top-1 px-1.5 py-0.5 rounded-[6px] bg-white border border-[#E1E5EA] text-[10px] font-medium text-[#626A75] hover:text-[#111318]"
              >
                Ctrl+K
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              className="icon-btn !w-8 !h-8 sm:hidden"
              onClick={() => setAiCommandModal({})}
              title="Search or AI Assistant"
              aria-label="Search or open AI Assistant"
            >
              <Search size={15} strokeWidth={1.6} />
            </button>
            {queueSnapshot.pendingCount > 0 && (
              <div
                aria-live="polite"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#F5F6F8] border border-[#E1E5EA] px-2.5 py-1 text-[11px] font-medium text-[#626A75]"
                title={queueSnapshot.inFlightLabels[0] ? `Syncing ${queueSnapshot.inFlightLabels[0]}` : "Syncing changes"}
              >
                <Loader2 size={12} className="animate-spin text-[#111318]" />
                <span>Syncing ({queueSnapshot.pendingCount})</span>
              </div>
            )}
            {queueSnapshot.pendingCount === 0 && justSynced && queueSnapshot.failed.length === 0 && (
              <div
                aria-live="polite"
                className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#F5F6F8] border border-[#E1E5EA] px-2.5 py-1 text-[11px] font-medium text-[#111318]"
              >
                <CheckCircle2 size={12} className="text-[#111318]" />
                <span>Saved</span>
              </div>
            )}
            <button
              type="button"
              className="icon-btn !w-8 !h-8"
              onClick={() => setOwnerSettings((s) => ({ ...s, privacyHideAmounts: !s.privacyHideAmounts }))}
              title={ownerSettings.privacyHideAmounts ? "Show balances" : "Hide balances"}
              aria-label={ownerSettings.privacyHideAmounts ? "Show balances" : "Hide balances"}
            >
              {ownerSettings.privacyHideAmounts ? <EyeOff size={15} strokeWidth={1.6} /> : <Eye size={15} strokeWidth={1.6} />}
            </button>

            <button
              type="button"
              className="icon-btn !w-8 !h-8"
              onClick={() => setNav("planned")}
              title="Upcoming payments & reminders"
              aria-label="Upcoming payments"
            >
              <Bell size={15} strokeWidth={1.6} />
            </button>

            <button
              type="button"
              className="secondary-btn !h-8 !px-3 !text-xs !rounded-[10px] inline-flex items-center gap-1.5"
              onClick={() => setAiCommandModal({})}
              title="Open AI Finance Assistant (Ctrl+K or /)"
              aria-label="Open AI Finance Assistant"
            >
              <Bot size={14} strokeWidth={1.65} />
              <span className="hidden sm:inline">AI Assistant</span>
            </button>

            <button
              type="button"
              className="primary-btn !h-8 !px-3.5 !text-xs !rounded-[10px]"
              onClick={() => setTxModalConfig({ mode: "expense", defaultProfileId: selectedProfileId })}
            >
              <Plus size={14} strokeWidth={1.85} /> <span className="hidden sm:inline">Add Transaction</span>
            </button>
          </div>
        </header>

        {queueSnapshot.failed.length > 0 && (
          <div
            role="alert"
            className="mx-4 lg:mx-6 mt-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-xs text-[#991B1B] flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle size={14} className="shrink-0" />
              <span className="truncate font-medium">
                Sync failed for {queueSnapshot.failed[0].label}: {queueSnapshot.failed[0].error}
                {queueSnapshot.failed.length > 1 ? ` (+${queueSnapshot.failed.length - 1} more)` : ""}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  needsDeferredRefreshRef.current = true;
                  queueSnapshot.failed[0].retry();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#991B1B] text-white px-2.5 py-1 font-medium hover:bg-[#7F1D1D]"
              >
                <RefreshCw size={12} /> Retry
              </button>
              <button
                type="button"
                onClick={() => mutationQueueRef.current?.dismissFailed(queueSnapshot.failed[0].id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#FCA5A5] px-2 py-1 font-medium hover:bg-[#FEE2E2]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto min-w-0 overflow-x-hidden">
          <motion.div
            key={nav}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
          {nav === "overview" && (
            <OverviewView
              ownerName={ownerName}
              selectedProfileId={selectedProfileId}
              selectedProfileLabel={selectedProfileLabel}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onTogglePrivacy={() => void handleUpdateSettings({ privacyHideAmounts: !ownerSettings.privacyHideAmounts })}
              profiles={profiles}
              accounts={accounts}
              transactions={transactions}
              refunds={refunds}
              transfers={transfers}
              people={people}
              debts={debts}
              loans={loans}
              budgets={budgets}
              bills={bills}
              subscriptions={subscriptions}
              savingsGoals={savingsGoals}
              investments={investments}
              fixedDeposits={fixedDeposits}
              fixedDepositContributions={fixedDepositContributions}
              fixedDepositRateHistory={fixedDepositRateHistory}
              widgets={ownerSettings.dashboardWidgets ?? DEFAULT_DASHBOARD_WIDGETS}
              onUpdateWidgets={(w: DashboardWidgetConfig[]) => void handleUpdateSettings({ dashboardWidgets: w })}
              onResetWidgets={() => void handleUpdateSettings({ dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS })}
              onSelectProfile={setSelectedProfileId}
              onNavigate={navigateToTarget}
              onQuickExpense={() => setTxModalConfig({ mode: "expense", defaultProfileId: selectedProfileId })}
              onQuickIncome={() => setTxModalConfig({ mode: "income", defaultProfileId: selectedProfileId })}
              onQuickTransfer={() => setTxModalConfig({ mode: "transfer", defaultProfileId: selectedProfileId })}
              onQuickDebt={() => {
                setDlPersonId(people[0]?.id ?? "");
                setDlProfileId(selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId);
                setDebtLoanModal({ mode: "debt" });
              }}
              onQuickRepayment={() => setNav("loans")}
              onAddAccount={() => {
                navigateToTarget("accounts");
                openAccountModal();
              }}
            />
          )}

          {nav === "transactions" && (
            <TransactionsView
              profiles={profiles}
              accounts={accounts}
              categories={categories}
              transactions={transactions}
              refunds={refunds}
              transfers={transfers}
              templates={transactionTemplates}
              visibleProfileIds={visibleProfileIds}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              query={searchQuery}
              onQueryChange={setSearchInput}
              filters={txFilters}
              onFiltersChange={(next) => {
                setTxFilters(next);
                setAnalyticsBreadcrumb(null);
              }}
              analyticsBreadcrumb={analyticsBreadcrumb}
              onReturnToAnalytics={() => setNav("reports")}
              onAddTransaction={() => setTxModalConfig({ mode: "expense", defaultProfileId: selectedProfileId })}
              onApplyTemplate={(tpl) =>
                setTxModalConfig({
                  mode: tpl.kind,
                  initialTemplate: tpl,
                  defaultProfileId: tpl.profileId,
                  defaultAccountId: tpl.accountId,
                })
              }
              onEditTransaction={(t) => setTxModalConfig({ mode: t.kind, editingTx: t })}
              onDuplicateTransaction={(t) => {
                const tempId = uid("tx");
                const clone: Transaction = { ...t, id: tempId, clonedFromId: t.id, occurredAt: new Date().toISOString() };
                commitLedger({ transactions: [clone, ...transactionsRef.current] });
                if (remote) {
                  enqueueRemote(
                    "transaction.duplicate",
                    `Duplicate "${t.description || t.category}"`,
                    { id: t.id },
                    {
                      tempId,
                      dependencyKey: `tx:${tempId}`,
                      waitForKeys: t.id.startsWith("tx_") ? [`tx:${t.id}`] : undefined,
                      onSuccess: (res) => {
                        const confirmedId = (res as { transaction?: { id?: string } })?.transaction?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patched = transactionsRef.current.map((x) =>
                            x.id === tempId ? { ...x, id: confirmedId } : x,
                          );
                          transactionsRef.current = patched;
                          setTransactions(patched);
                        }
                      },
                      rollback: () => {
                        commitLedger({ transactions: transactionsRef.current.filter((x) => x.id !== tempId) });
                      },
                    },
                  );
                } else {
                  showToast("Transaction duplicated.");
                }
              }}
              onArchiveTransaction={(txId) => {
                const prevTx = transactionsRef.current.find((x) => x.id === txId);
                if (!prevTx) return;
                const nextArchived = !prevTx.isArchived;
                const nextTx = transactionsRef.current.map((x) =>
                  x.id === txId ? { ...x, isArchived: nextArchived } : x,
                );
                transactionsRef.current = nextTx;
                setTransactions(nextTx);
                showToast(prevTx.isArchived ? "Unarchived." : "Archived.");
              }}
              onDeleteTransaction={(id) => {
                const prevTx = transactionsRef.current.find((t) => t.id === id);
                if (!prevTx) return;
                const deletedAt = new Date().toISOString();
                commitLedger({
                  transactions: transactionsRef.current.map((t) =>
                    t.id === id ? { ...t, isDeleted: true, deletedAt } : t,
                  ),
                });
                if (remote) {
                  enqueueRemote(
                    "transaction.delete",
                    `Delete "${prevTx.description || prevTx.category}"`,
                    { id },
                    {
                      waitForKeys: id.startsWith("tx_") ? [`tx:${id}`] : undefined,
                      rollback: () => {
                        commitLedger({
                          transactions: transactionsRef.current.map((t) =>
                            t.id === prevTx.id ? prevTx : t,
                          ),
                        });
                      },
                    },
                  );
                } else {
                  showToast("Moved to trash.");
                }
              }}
              onRestoreTransaction={(id) => {
                const prevTx = transactionsRef.current.find((t) => t.id === id);
                if (!prevTx) return;
                commitLedger({
                  transactions: transactionsRef.current.map((t) =>
                    t.id === id ? { ...t, isDeleted: false, deletedAt: null } : t,
                  ),
                });
                if (remote) {
                  enqueueRemote(
                    "transaction.restore",
                    `Restore "${prevTx.description || prevTx.category}"`,
                    { id },
                    {
                      waitForKeys: id.startsWith("tx_") ? [`tx:${id}`] : undefined,
                      rollback: () => {
                        commitLedger({
                          transactions: transactionsRef.current.map((t) =>
                            t.id === prevTx.id ? prevTx : t,
                          ),
                        });
                      },
                    },
                  );
                } else {
                  showToast("Restored.");
                }
              }}
              onRefundTransaction={(t) => {
                setRefundAmount(String(t.amount));
                setRefundReason("Refund");
                setRefundModalTx(t);
              }}
              onBulkReconcile={(ids) => {
                const prevMap = new Map(transactionsRef.current.filter((t) => ids.includes(t.id)).map((t) => [t.id, t]));
                const nextTx = transactionsRef.current.map((t) =>
                  ids.includes(t.id) ? { ...t, status: "reconciled" as const } : t,
                );
                transactionsRef.current = nextTx;
                setTransactions(nextTx);
                if (remote) {
                  enqueueRemote(
                    "transaction.bulkUpdate",
                    `Reconcile ${ids.length} item(s)`,
                    { transactionIds: ids, status: "reconciled" },
                    {
                      waitForKeys: ids.filter((id) => id.startsWith("tx_")).map((id) => `tx:${id}`),
                      rollback: () => {
                        const restored = transactionsRef.current.map((t) => prevMap.get(t.id) ?? t);
                        transactionsRef.current = restored;
                        setTransactions(restored);
                      },
                    },
                  );
                } else {
                  showToast(`${ids.length} reconciled.`);
                }
              }}
              onBulkUpdateCategory={(ids, categoryId) => {
                const targetCat = categoriesRef.current.find((c) => c.id === categoryId);
                if (!targetCat) return;
                const parentCat = targetCat.parentId ? categoriesRef.current.find((p) => p.id === targetCat.parentId) : null;
                const prevMap = new Map(transactionsRef.current.filter((t) => ids.includes(t.id)).map((t) => [t.id, t]));
                const nextTx = transactionsRef.current.map((t) =>
                  ids.includes(t.id)
                    ? {
                        ...t,
                        categoryId: parentCat?.id ?? targetCat.id,
                        subcategoryId: parentCat ? targetCat.id : null,
                        category: parentCat?.name ?? targetCat.name,
                        subcategory: parentCat ? targetCat.name : undefined,
                      }
                    : t,
                );
                transactionsRef.current = nextTx;
                setTransactions(nextTx);
                if (remote) {
                  enqueueRemote(
                    "transaction.bulkUpdate",
                    `Update category (${ids.length})`,
                    {
                      transactionIds: ids,
                      categoryId: parentCat?.id ?? targetCat.id,
                      subcategoryId: parentCat ? targetCat.id : null,
                    },
                    {
                      waitForKeys: ids.filter((id) => id.startsWith("tx_")).map((id) => `tx:${id}`),
                      rollback: () => {
                        const restored = transactionsRef.current.map((t) => prevMap.get(t.id) ?? t);
                        transactionsRef.current = restored;
                        setTransactions(restored);
                      },
                    },
                  );
                } else {
                  showToast(`Updated category for ${ids.length} transaction(s).`);
                }
              }}
              onBulkDelete={(ids) => {
                const deletedAt = new Date().toISOString();
                const idSet = new Set(ids);
                const prevMap = new Map(transactionsRef.current.filter((t) => idSet.has(t.id)).map((t) => [t.id, t]));
                commitLedger({
                  transactions: transactionsRef.current.map((t) =>
                    idSet.has(t.id) ? { ...t, isDeleted: true, deletedAt } : t,
                  ),
                });
                if (remote) {
                  for (const id of ids) {
                    const prevTx = prevMap.get(id);
                    enqueueRemote(
                      "transaction.delete",
                      `Delete transaction`,
                      { id },
                      {
                        waitForKeys: id.startsWith("tx_") ? [`tx:${id}`] : undefined,
                        rollback: () => {
                          if (!prevTx) return;
                          commitLedger({
                            transactions: transactionsRef.current.map((t) =>
                              t.id === prevTx.id ? prevTx : t,
                            ),
                          });
                        },
                      },
                    );
                  }
                } else {
                  showToast(`${ids.length} moved to trash.`);
                }
              }}
              onOpenImport={() => setImportModalOpen(true)}
              onOpenAiCommand={() => setAiCommandModal({})}
            />
          )}

          {nav === "planned" && (
            <PlannedPaymentsView
              bills={bills}
              subscriptions={subscriptions}
              recurringTransactions={recurringTransactions}
              profiles={profiles}
              visibleProfileIds={visibleProfileIds}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onAddBill={() => setPlannedModalMode("bill")}
              onAddSubscription={() => setPlannedModalMode("subscription")}
              onAddRecurring={() => setPlannedModalMode("recurring")}
              onMarkBillPaid={(b) => void handleMarkBillPaid(b)}
              onSkipBill={(b) => setBills((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: "skipped" } : x)))}
              onUpdateBill={(id, patch) => void handleUpdateBill(id, patch)}
              onDeleteBill={(id) => void handleDeleteBill(id)}
              onUpdateSubscription={(id, patch) => void handleUpdateSubscription(id, patch)}
              onDeleteSubscription={(id) => void handleDeleteSubscription(id)}
              onPostRecurringNow={(r) => void handlePostRecurringNow(r)}
              onToggleRecurringActive={(r) => void handleUpdateRecurring(r.id, { isActive: !r.isActive })}
              onUpdateRecurring={(id, patch) => void handleUpdateRecurring(id, patch)}
              onDeleteRecurring={(id) => void handleDeleteRecurring(id)}
            />
          )}

          {nav === "calendar" && (
            <CalendarView
              bills={bills}
              subscriptions={subscriptions}
              recurringTransactions={recurringTransactions}
              debts={debts}
              loans={loans}
              transactions={transactions}
              fixedDeposits={fixedDeposits}
              savingsGoals={savingsGoals}
              profiles={profiles}
              accounts={accounts}
              visibleProfileIds={visibleProfileIds}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onLogTransactionForDate={(dateIso, mode = "expense") =>
                setTxModalConfig({ mode, defaultDate: dateIso, defaultProfileId: selectedProfileId })
              }
              onScheduleForDate={(dateIso, kind) => {
                setPlDate(dateIso);
                setPlannedModalMode(kind);
              }}
              onMarkBillPaid={(b) => void handleMarkBillPaid(b)}
              onPostRecurringNow={(r) => void handlePostRecurringNow(r)}
              onEditTransaction={(t) => setTxModalConfig({ mode: t.kind, editingTx: t })}
              onNavigate={(target) => navigateToTarget(target)}
            />
          )}

          {nav === "loans" && (
            <DebtsLoansView
              profiles={profiles}
              accounts={accounts}
              people={people}
              debts={debts}
              debtPayments={debtPayments}
              loans={loans}
              loanPayments={loanPayments}
              visibleProfileIds={visibleProfileIds}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onAddDebt={() => {
                setDlPersonId(people[0]?.id ?? "");
                setDlProfileId(selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId);
                setDebtLoanModal({ mode: "debt" });
              }}
              onAddLoan={() => {
                setDlPersonId(people[0]?.id ?? "");
                setDlProfileId(selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId);
                setDebtLoanModal({ mode: "loan" });
              }}
              onPayDebt={(d) => {
                setPayAmount(String(d.outstanding));
                setPayAccountId(accounts[0]?.id ?? "");
                setPayNote("Debt payment");
                setPayObligationModal({ mode: "debt", record: d });
              }}
              onSettleDebt={(d) => setDebts((prev) => prev.map((x) => (x.id === d.id ? { ...x, outstanding: 0, status: "settled" } : x)))}
              onForgiveDebt={(d) => setDebts((prev) => prev.map((x) => (x.id === d.id ? { ...x, outstanding: 0, status: "forgiven" } : x)))}
              onUpdateDebt={(id, patch) => void handleUpdateDebt(id, patch)}
              onDeleteDebt={(id) => void handleDeleteDebt(id)}
              onPayLoan={(l) => {
                setPayAmount(String(l.outstanding));
                setPayAccountId(accounts[0]?.id ?? "");
                setPayNote("Loan collection");
                setPayObligationModal({ mode: "loan", record: l });
              }}
              onSettleLoan={(l) => setLoans((prev) => prev.map((x) => (x.id === l.id ? { ...x, outstanding: 0, status: "settled" } : x)))}
              onForgiveLoan={(l) => setLoans((prev) => prev.map((x) => (x.id === l.id ? { ...x, outstanding: 0, status: "forgiven" } : x)))}
              onUpdateLoan={(id, patch) => void handleUpdateLoan(id, patch)}
              onDeleteLoan={(id) => void handleDeleteLoan(id)}
              onOpenPerson={(id) => {
                setFocusedPersonId(id);
                setNav("people");
              }}
            />
          )}

          {nav === "people" && (
            <PeopleView
              people={people}
              debts={debts}
              debtPayments={debtPayments}
              loans={loans}
              loanPayments={loanPayments}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              focusedPersonId={focusedPersonId}
              onFocusPerson={setFocusedPersonId}
              onAddPerson={() => {
                setEditingPerson(null);
                setPersonName("");
                setPersonPhone("");
                setPersonEmail("");
                setPersonAddress("");
                setPersonNotes("");
                setPersonModalOpen(true);
              }}
              onEditPerson={(p) => {
                setEditingPerson(p);
                setPersonName(p.name);
                setPersonRel(p.relationship);
                setPersonPhone(p.phone ?? "");
                setPersonEmail(p.email ?? "");
                setPersonAddress(p.address ?? "");
                setPersonNotes(p.notes ?? "");
                setPersonModalOpen(true);
              }}
              onArchivePerson={(p) => setPeople((prev) => prev.map((x) => (x.id === p.id ? { ...x, isArchived: !x.isArchived } : x)))}
              onDeletePerson={(id) => {
                optimisticRemoveItem(
                  peopleRef,
                  setPeople,
                  id,
                  { action: "person.delete", label: "Remove contact", payload: { personId: id } },
                  "Contact removed.",
                );
              }}
              onRecordDebtForPerson={(personId) => {
                setDlPersonId(personId);
                setDebtLoanModal({ mode: "debt", defaultPersonId: personId });
              }}
              onRecordLoanForPerson={(personId) => {
                setDlPersonId(personId);
                setDebtLoanModal({ mode: "loan", defaultPersonId: personId });
              }}
            />
          )}

          {nav === "savings" && (
            <SavingsView
              savingsGoals={savingsGoals}
              profiles={profiles}
              accounts={accounts}
              visibleProfileIds={visibleProfileIds}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onAddGoal={() => {
                setGoalProfileId(selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId);
                setGoalName("");
                setGoalCategory("General Savings");
                setGoalLinkedAccountId("");
                setGoalTarget("250000");
                setGoalCurrent("0");
                setGoalMonthly("25000");
                setGoalTargetDate("");
                setGoalColor("#111318");
                setGoalSinking(false);
                setGoalModalOpen(true);
              }}
              onCreateGoal={(goal) => void handleCreateGoal(goal)}
              onContributeGoal={(g, amount, note) => {
                const prevGoal = savingsGoalsRef.current.find((x) => x.id === g.id);
                const next = savingsGoalsRef.current.map((x) =>
                  x.id === g.id ? { ...x, currentAmount: x.currentAmount + amount } : x,
                );
                savingsGoalsRef.current = next;
                setSavingsGoals(next);
                if (remote) {
                  enqueueRemote(
                    "savingsGoal.contribute",
                    `Contribute to "${g.name}"`,
                    { goalId: g.id, amount, ...(note ? { note } : {}) },
                    {
                      waitForKeys: [g.id],
                      rollback: () => {
                        if (!prevGoal) return;
                        const restored = savingsGoalsRef.current.map((x) => (x.id === prevGoal.id ? prevGoal : x));
                        savingsGoalsRef.current = restored;
                        setSavingsGoals(restored);
                      },
                    },
                  );
                } else {
                  showToast(`Contributed ${amount} to ${g.name}.`);
                }
              }}
              onUpdateGoal={(id, patch) => void handleUpdateGoal(id, patch)}
              onDeleteGoal={(id) => void handleDeleteGoal(id)}
            />
          )}

          {nav === "investments" && (
            <InvestmentsView
              investments={investments}
              investmentTransactions={investmentTransactions}
              fixedDeposits={fixedDeposits}
              fixedDepositContributions={fixedDepositContributions}
              fixedDepositRateHistory={fixedDepositRateHistory}
              accounts={accounts}
              visibleProfileIds={visibleProfileIds}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onAddInvestment={() => setInvestmentModalOpen(true)}
              onRecordTrade={(inv) => {
                setTradeSide("buy");
                setTradeQty("1");
                setTradePrice(String(inv.currentPrice));
                setTradeModalInvestment(inv);
              }}
              onUpdateInvestment={(id, patch) => void handleUpdateInvestment(id, patch)}
              onDeleteInvestment={(id) => void handleDeleteInvestment(id)}
              onAddFixedDeposit={(isRec) => {
                setFdIsRecurring(isRec);
                setFdBankName("");
                setFdDepositName("");
                setFdPrincipal(isRec ? "25000" : "500000");
                setFdRate("11.0");
                setFdLinkedAccId(visibleAccounts[0]?.id ?? accounts[0]?.id ?? "");
                setFdDocName("");
                setFdNotes("");
                setFdModalOpen(true);
              }}
              onChangeFdRate={(fd) => {
                setFdNewRate(String(fd.annualInterestRate));
                setFdRateEffDate(new Date().toISOString().slice(0, 10));
                setFdRateNote("");
                setFdRateChangeTarget(fd);
              }}
              onContributeFd={(fd) => {
                setFdContribAmt(String(fd.monthlyContribution ?? 25000));
                setFdContributeTarget(fd);
              }}
              onEarlyWithdrawFd={(fd) => {
                setFdPenalty("0");
                setFdWithdrawTarget(fd);
              }}
              onUpdateFixedDeposit={(id, patch) => void handleUpdateFixedDeposit(id, patch)}
              onDeleteFixedDeposit={(id) => void handleDeleteFixedDeposit(id)}
            />
          )}

          {nav === "shopping" && (
            <ShoppingListView
              lists={shoppingLists}
              items={shoppingListItems}
              visibleProfileIds={visibleProfileIds}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onAddList={(name) => {
                const profId = selectedProfileId === "all" ? profilesRef.current[0]?.id ?? "prof-personal" : selectedProfileId;
                const tempId = uid("slist");
                const next = [...shoppingListsRef.current, { id: tempId, profileId: profId, name, currency: reportingCurrency }];
                shoppingListsRef.current = next;
                setShoppingLists(next);
                if (remote) {
                  enqueueRemote(
                    "shoppingList.create",
                    `Create list "${name}"`,
                    { profileId: profId, name, currency: reportingCurrency },
                    {
                      tempId,
                      dependencyKey: tempId,
                      waitForKeys: [profId],
                      onSuccess: (res) => {
                        const confirmedId = (res as { shoppingList?: { id?: string } })?.shoppingList?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patchedLists = shoppingListsRef.current.map((l) => (l.id === tempId ? { ...l, id: confirmedId } : l));
                          shoppingListsRef.current = patchedLists;
                          setShoppingLists(patchedLists);
                          const patchedItems = shoppingItemsRef.current.map((it) => (it.listId === tempId ? { ...it, listId: confirmedId } : it));
                          shoppingItemsRef.current = patchedItems;
                          setShoppingListItems(patchedItems);
                        }
                      },
                      rollback: () => {
                        const reverted = shoppingListsRef.current.filter((l) => l.id !== tempId);
                        shoppingListsRef.current = reverted;
                        setShoppingLists(reverted);
                      },
                    },
                  );
                } else {
                  showToast("Shopping list created.");
                }
              }}
              onDeleteList={(listId) => void handleDeleteShoppingList(listId)}
              onAddItem={(listId, name, quantity, estimatedPrice) => {
                const tempId = uid("sitem");
                const next = [...shoppingItemsRef.current, { id: tempId, listId, name, quantity, estimatedPrice, isPurchased: false }];
                shoppingItemsRef.current = next;
                setShoppingListItems(next);
                if (remote) {
                  enqueueRemote(
                    "shoppingItem.add",
                    `Add "${name}"`,
                    { listId, name, quantity, estimatedPrice },
                    {
                      tempId,
                      dependencyKey: tempId,
                      waitForKeys: [listId],
                      onSuccess: (res) => {
                        const confirmedId = (res as { item?: { id?: string } })?.item?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patched = shoppingItemsRef.current.map((it) => (it.id === tempId ? { ...it, id: confirmedId } : it));
                          shoppingItemsRef.current = patched;
                          setShoppingListItems(patched);
                        }
                      },
                      rollback: () => {
                        const reverted = shoppingItemsRef.current.filter((it) => it.id !== tempId);
                        shoppingItemsRef.current = reverted;
                        setShoppingListItems(reverted);
                      },
                    },
                  );
                } else {
                  showToast("Item added.");
                }
              }}
              onDeleteItem={(itemId) => void handleDeleteShoppingItem(itemId)}
              onTogglePurchased={(item) => {
                const prevPurchased = item.isPurchased;
                const next = shoppingItemsRef.current.map((x) =>
                  x.id === item.id ? { ...x, isPurchased: !prevPurchased } : x,
                );
                shoppingItemsRef.current = next;
                setShoppingListItems(next);
                if (remote) {
                  enqueueRemote(
                    "shoppingItem.toggle",
                    `Toggle "${item.name}"`,
                    { itemId: item.id, isPurchased: !prevPurchased },
                    {
                      waitForKeys: [item.id],
                      rollback: () => {
                        const restored = shoppingItemsRef.current.map((x) =>
                          x.id === item.id ? { ...x, isPurchased: prevPurchased } : x,
                        );
                        shoppingItemsRef.current = restored;
                        setShoppingListItems(restored);
                      },
                    },
                  );
                }
              }}
              onConvertToTransaction={() => setTxModalConfig({ mode: "expense", defaultProfileId: selectedProfileId })}
            />
          )}

          {nav === "reports" && (
            <AnalyticsView
              profiles={profiles}
              accounts={accounts}
              categories={categories}
              transactions={transactions}
              refunds={refunds}
              transfers={transfers}
              budgets={budgets}
              debts={debts}
              loans={loans}
              investments={investments}
              selectedProfileId={selectedProfileId}
              reportingCurrency={reportingCurrency}
              hideAmounts={ownerSettings.privacyHideAmounts}
              onExportExcel={handleExportExcel}
              onExportPdf={handleExportPdf}
              onDrillToTransactions={(partialFilters, breadcrumbLabel) => {
                setTxFilters({ ...DEFAULT_TRANSACTION_FILTERS, ...partialFilters });
                setAnalyticsBreadcrumb(breadcrumbLabel);
                setNav("transactions");
              }}
            />
          )}

          {nav === "settings" && (
            <SettingsView
              initialTab={settingsTab}
              ownerSettings={ownerSettings}
              remote={remote}
              ownerEmail={ownerEmail}
              pendingOutboxCount={outboxItems.filter((x) => x.status === "pending").length}
              conflictOutboxCount={outboxItems.filter((x) => x.status === "conflict").length}
              selectedProfileId={selectedProfileId}
              visibleProfileIds={visibleProfileIds}
              reportingCurrency={reportingCurrency}
              profiles={profiles}
              accounts={accounts}
              accountGroups={accountGroups}
              categories={categories}
              transactions={transactions}
              refunds={refunds}
              transfers={transfers}
              budgets={budgets}
              warranties={warranties}
              people={people}
              debts={debts}
              debtPayments={debtPayments}
              loans={loans}
              loanPayments={loanPayments}
              fixedDeposits={fixedDeposits}
              fixedDepositRateHistory={fixedDepositRateHistory}
              accountInterestRateHistory={accountInterestRateHistory}
              labels={labels}
              templates={transactionTemplates}
              rules={automaticRules}
              exchangeRates={exchangeRates}
              importBatches={importBatches}
              backups={backups}
              reconciliationSessions={reconciliationSessions}
              aiContext={aiContext}
              hideAmounts={ownerSettings.privacyHideAmounts}
              focusedPersonId={focusedPersonId}
              onFocusPerson={setFocusedPersonId}
              onUpdateSettings={async (patch) => {
                await handleUpdateSettings(patch);
                showToast("Settings saved.");
              }}
              onFlushOutbox={flushOutbox}
              onSignOut={handleSignOut}
              onNavigate={navigateToTarget}
              onAddProfile={() => {
                setEditingProfile(null);
                setProfName("");
                setProfDesc("");
                setProfType("business");
                setProfCurrency(reportingCurrency);
                setProfIcon("briefcase-business");
                setProfIconBg("#EAF4F0");
                setProfileModalOpen(true);
              }}
              onEditProfile={(p) => {
                setEditingProfile(p);
                setProfName(p.name);
                setProfDesc(p.description ?? "");
                setProfType(p.type);
                setProfCurrency(p.baseCurrency);
                setProfIcon(p.icon || (p.type === "business" ? "briefcase-business" : "user-round"));
                setProfIconBg(p.iconBg || "#EAF4F0");
                setProfileModalOpen(true);
              }}
              onDeleteProfile={(profileId) => {
                if (selectedProfileId === profileId) setSelectedProfileId("all");
                optimisticRemoveItem(
                  profilesRef,
                  setProfiles,
                  profileId,
                  { action: "profile.delete", label: "Delete profile", payload: { id: profileId } },
                  "Financial profile removed.",
                );
              }}
              onSwitchProfile={(id) => {
                setSelectedProfileId(id);
                setNav("overview");
              }}
              onMoveProfileOrder={(id, delta) => {
                const sorted = [...profiles].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
                const idx = sorted.findIndex((p) => p.id === id);
                if (idx + delta < 0 || idx + delta >= sorted.length) return;
                const copy = [...sorted];
                const [item] = copy.splice(idx, 1);
                copy.splice(idx + delta, 0, item);
                setProfiles(copy.map((p, i) => ({ ...p, sortOrder: i })));
              }}
              onToggleProfileArchive={(p) => {
                setProfiles((prev) => prev.map((x) => (x.id === p.id ? { ...x, isArchived: !x.isArchived } : x)));
                showToast(p.isArchived ? "Profile restored." : "Profile archived.");
              }}
              onAddTxForProfile={(profileId) =>
                setTxModalConfig({ mode: "expense", defaultProfileId: profileId })
              }
              onAddAccount={() => openAccountModal()}
              onEditAccount={(a) => openAccountModal(a)}
              onAdjustBalance={(a) => {
                setAdjustTargetBalance(String(a.balance));
                setAdjustModalAccount(a);
              }}
              onArchiveAccount={(a) => {
                const prevAcc = accountsRef.current.find((x) => x.id === a.id);
                const nextArchived = !a.isArchived;
                const next = accountsRef.current.map((x) => (x.id === a.id ? { ...x, isArchived: nextArchived } : x));
                accountsRef.current = next;
                setAccounts(next);
                if (remote) {
                  enqueueRemote(
                    "account.update",
                    nextArchived ? `Archive "${a.name}"` : `Restore "${a.name}"`,
                    { id: a.id, isArchived: nextArchived },
                    {
                      waitForKeys: a.id.startsWith("acc_") ? [`account:${a.id}`] : undefined,
                      rollback: () => {
                        if (!prevAcc) return;
                        const restored = accountsRef.current.map((x) => (x.id === prevAcc.id ? prevAcc : x));
                        accountsRef.current = restored;
                        setAccounts(restored);
                      },
                    },
                  );
                } else {
                  showToast(a.isArchived ? "Account restored." : "Account archived.");
                }
              }}
              onToggleHideAccount={(a) => {
                const prevAcc = accountsRef.current.find((x) => x.id === a.id);
                const nextHidden = !a.hideBalance;
                const next = accountsRef.current.map((x) => (x.id === a.id ? { ...x, hideBalance: nextHidden } : x));
                accountsRef.current = next;
                setAccounts(next);
                if (remote) {
                  enqueueRemote(
                    "account.update",
                    `Toggle balance visibility "${a.name}"`,
                    { id: a.id, hideBalance: nextHidden },
                    {
                      waitForKeys: a.id.startsWith("acc_") ? [`account:${a.id}`] : undefined,
                      rollback: () => {
                        if (!prevAcc) return;
                        const restored = accountsRef.current.map((x) => (x.id === prevAcc.id ? prevAcc : x));
                        accountsRef.current = restored;
                        setAccounts(restored);
                      },
                    },
                  );
                }
              }}
              onDeleteAccount={(accId, reassignToId) => {
                const prevAcc = accountsRef.current;
                const prevTx = transactionsRef.current;
                const prevTr = transfersRef.current;
                const nextTx = reassignToId
                  ? prevTx.map((t) => (t.accountId === accId ? { ...t, accountId: reassignToId } : t))
                  : prevTx;
                const nextTr = reassignToId
                  ? prevTr.map((tr) => ({
                      ...tr,
                      sourceAccountId: tr.sourceAccountId === accId ? reassignToId : tr.sourceAccountId,
                      destinationAccountId: tr.destinationAccountId === accId ? reassignToId : tr.destinationAccountId,
                    }))
                  : prevTr;
                const nextAcc = prevAcc.filter((x) => x.id !== accId);
                commitLedger({ accounts: nextAcc, transactions: nextTx, transfers: nextTr });
                if (remote) {
                  const waitKeys: string[] = [];
                  if (accId.startsWith("acc_")) waitKeys.push(`account:${accId}`);
                  if (reassignToId?.startsWith("acc_")) waitKeys.push(`account:${reassignToId}`);
                  enqueueRemote(
                    "account.delete",
                    "Delete account",
                    { accountId: accId, reassignToAccountId: reassignToId },
                    {
                      waitForKeys: waitKeys,
                      rollback: () => {
                        commitLedger({ accounts: prevAcc, transactions: prevTx, transfers: prevTr });
                      },
                    },
                  );
                } else {
                  showToast("Account deleted safely.");
                }
              }}
              onPayCard={(cardId) => setTxModalConfig({ mode: "transfer", defaultProfileId: selectedProfileId, defaultAccountId: cardId })}
              onReconcileAccount={(a) => {
                setReconAccountId(a.id);
                setReconClosing(String(a.balance));
                setReconcileModalOpen(true);
              }}
              onAddTxForAccount={(a) =>
                setTxModalConfig({ mode: "expense", defaultProfileId: a.profileId, defaultAccountId: a.id })
              }
              onRecordAccountInterest={(a) => {
                setInterestCreditAmt("1500");
                setInterestCreditAcc(a);
              }}
              onUpdateAccountInterestRate={(a) => {
                setInterestNewRate(String(a.annualInterestRate ?? 7.5));
                setInterestEffDate(new Date().toISOString().slice(0, 10));
                setInterestRateAcc(a);
              }}
              onCreateCategory={handleCreateCategory}
              onUpdateCategory={handleUpdateCategory}
              onReorderCategories={handleReorderCategories}
              onDeleteCategory={handleDeleteCategory}
              onFilterTransactionsByCategory={(categoryName) => {
                setTxFilters({ ...DEFAULT_TRANSACTION_FILTERS, category: categoryName });
                setAnalyticsBreadcrumb(`Category: ${categoryName}`);
                setNav("transactions");
              }}
              onAddBudget={() => {
                setBudName("");
                setBudAmount("50000");
                setBudCategoryId("");
                setBudgetModalOpen(true);
              }}
              onUpdateBudget={(id, patch) => void handleUpdateBudget(id, patch)}
              onDeleteBudget={(id) => void handleDeleteBudget(id)}
              onCopyBudget={(b) => {
                setBudgets((prev) => [...prev, { ...b, id: uid("bud"), name: `${b.name} (Copy)` }]);
                showToast("Budget duplicated.");
              }}
              onAddPerson={() => {
                setEditingPerson(null);
                setPersonName("");
                setPersonPhone("");
                setPersonEmail("");
                setPersonAddress("");
                setPersonNotes("");
                setPersonModalOpen(true);
              }}
              onEditPerson={(p) => {
                setEditingPerson(p);
                setPersonName(p.name);
                setPersonRel(p.relationship);
                setPersonPhone(p.phone ?? "");
                setPersonEmail(p.email ?? "");
                setPersonAddress(p.address ?? "");
                setPersonNotes(p.notes ?? "");
                setPersonModalOpen(true);
              }}
              onArchivePerson={(p) => setPeople((prev) => prev.map((x) => (x.id === p.id ? { ...x, isArchived: !x.isArchived } : x)))}
              onDeletePerson={(id) => {
                optimisticRemoveItem(
                  peopleRef,
                  setPeople,
                  id,
                  { action: "person.delete", label: "Remove contact", payload: { personId: id } },
                  "Contact removed.",
                );
              }}
              onRecordDebtForPerson={(personId) => {
                setDlPersonId(personId);
                setDebtLoanModal({ mode: "debt", defaultPersonId: personId });
              }}
              onRecordLoanForPerson={(personId) => {
                setDlPersonId(personId);
                setDebtLoanModal({ mode: "loan", defaultPersonId: personId });
              }}
              onCreateTemplate={handleCreateTemplate}
              onUpdateTemplate={handleUpdateTemplate}
              onDuplicateTemplate={handleDuplicateTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onMoveTemplateOrder={handleMoveTemplateOrder}
              onCreateLabel={(input) => void handleCreateLabel(input)}
              onUpdateLabel={(id, patch) => void handleUpdateLabel(id, patch)}
              onDeleteLabel={(id) => void handleDeleteLabel(id)}
              onCreateRule={(input) => setAutomaticRules((prev) => [...prev, { id: uid("rule"), ...input }])}
              onUpdateRule={(id, patch) => void handleUpdateRule(id, patch)}
              onDeleteRule={(id) => void handleDeleteRule(id)}
              onApplyRuleMatches={(matches) => {
                setTransactions(applyRuleMatchesToTransactions(matches, transactions));
                showToast(`Applied rules to ${matches.length} transaction(s).`);
              }}
              onAddWarranty={() => setWarrantyModalOpen(true)}
              onUpdateWarranty={(id, patch) => void handleUpdateWarranty(id, patch)}
              onDeleteWarranty={(id) => void handleDeleteWarranty(id)}
              onRestoreTransaction={(txId) => void handleRestoreTransactionFromBin(txId)}
              onPermanentDeleteTransaction={(txId) => void handlePermanentDeleteTransaction(txId)}
              onCreateExchangeRate={(input) =>
                setExchangeRates((prev) => [{ id: uid("fx"), ...input, source: "manual", effectiveAt: new Date().toISOString() }, ...prev])
              }
              pendingAiImportFile={pendingAiImportFile}
              onClearPendingAiImportFile={() => setPendingAiImportFile(null)}
              onOpenAiCommand={() => setAiCommandModal({})}
              onOpenImport={() => setImportModalOpen(true)}
              onCommitAiImport={handleCommitAiImport}
              onRollbackBatch={handleRollbackBatch}
              onExportCsv={handleExportCsv}
              onExportExcel={handleExportExcel}
              onExportPdf={handleExportPdf}
              onExportJsonBackup={handleExportJsonBackup}
              onRestoreJsonBackup={handleRestoreJsonBackup}
              onStartReconcile={() => setReconcileModalOpen(true)}
            />
          )}
          </motion.div>
        </main>
      </div>

      {/* Unified Add / Edit Transaction Modal (Income | Expense | Transfer) */}
      {txModalConfig && (
        <UnifiedTransactionModal
          initialMode={txModalConfig.mode}
          editingTx={txModalConfig.editingTx}
          initialTemplate={txModalConfig.initialTemplate}
          defaultProfileId={txModalConfig.defaultProfileId ?? selectedProfileId}
          defaultAccountId={txModalConfig.defaultAccountId}
          defaultDate={txModalConfig.defaultDate}
          profiles={profiles}
          accounts={accounts}
          categories={categories}
          transactions={transactions}
          templates={transactionTemplates}
          transferSettings={ownerSettings.transferSettings}
          onClose={() => setTxModalConfig(null)}
          onManageCategories={() => {
            setTxModalConfig(null);
            navigateToTarget("categories");
          }}
          onSubmit={handleUnifiedSubmit}
        />
      )}

      {/* Quick Command Assistant Modal (Ctrl+K) */}
      {aiCommandModal && (
        <AiCommandModal
          initialPrompt={aiCommandModal.initialPrompt}
          context={aiContext}
          onClose={() => setAiCommandModal(null)}
          onConfirmProposal={handleExecuteAiProposal}
          onApplyTemplateId={(tplId) => {
            const tpl = transactionTemplates.find((t) => t.id === tplId);
            if (!tpl) return;
            setAiCommandModal(null);
            setTxModalConfig({
              mode: tpl.kind,
              initialTemplate: tpl,
              defaultProfileId: tpl.profileId,
              defaultAccountId: tpl.accountId,
            });
          }}
          onAttachImportFile={(file) => {
            setAiCommandModal(null);
            setPendingAiImportFile(file);
            navigateToTarget("import_export");
          }}
          onNavigateModule={navigateToTarget}
          onNavigateWithFilter={(navKey, queryStr, catStr) => {
            if (queryStr !== undefined) {
              setSearchInput(queryStr);
              setSearchQuery(queryStr);
            }
            if (catStr) {
              setTxFilters({ ...DEFAULT_TRANSACTION_FILTERS, category: catStr });
            }
            navigateToTarget(navKey);
          }}
        />
      )}

      {/* Account Create / Edit Modal with Progressive Disclosure for Optional Interest & Thresholds */}
      {accountModalOpen && (
        <ModalShell title={editingAccount ? "Edit Account" : "New Account"} onClose={() => setAccountModalOpen(false)} wide>
          <form onSubmit={handleSaveAccount} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Profile</label>
                <select className="field" value={accProfileId} onChange={(e) => setAccProfileId(e.target.value)}>
                  {activeProfiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Account Type</label>
                <select
                  className="field"
                  value={accType}
                  onChange={(e) => {
                    const nextType = e.target.value as AccountType;
                    setAccType(nextType);
                    if (!editingAccount) setAccIcon(getDefaultAccountIconName(nextType));
                  }}
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank / Checking</option>
                  <option value="savings">Savings</option>
                  <option value="fixed_deposit">Fixed Deposit Account</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="wallet">Digital Wallet</option>
                  <option value="prepaid_card">Prepaid Card</option>
                  <option value="investment">Investment / Brokerage</option>
                  <option value="crypto">Crypto</option>
                  <option value="loan_account">Loan Account</option>
                  <option value="mortgage">Mortgage</option>
                  <option value="overdraft">Overdraft</option>
                  <option value="business_account">Business Account</option>
                  <option value="external">External Account</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="label">Account Name</label>
                <input className="field" value={accName} onChange={(e) => setAccName(e.target.value)} required />
              </div>
              <div>
                <label className="label">Currency</label>
                <input className="field" value={accCurrency} onChange={(e) => setAccCurrency(e.target.value.toUpperCase())} maxLength={3} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Opening Balance</label>
                <input className="field" type="number" step="0.01" value={accOpening} onChange={(e) => setAccOpening(e.target.value)} />
              </div>
              <div>
                <label htmlFor="acc-notes-input" className="label">Short Label / Notes</label>
                <input id="acc-notes-input" className="field" value={accNotes} onChange={(e) => setAccNotes(e.target.value)} placeholder="Optional notes" />
              </div>
            </div>

            {similarAccounts.length > 0 && !editingAccount && (
              <div role="status" className="rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7] p-3 text-xs text-[#92400E] space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold">You may already have an account with this name.</div>
                    <ul className="space-y-0.5 text-[11px]">
                      {similarAccounts.slice(0, 3).map((m) => (
                        <li key={m.account.id}>
                          <strong>{m.account.name}</strong> ({m.account.type.replaceAll("_", " ")} · {m.account.currency}) — {m.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer text-[#78350F]">
                  <input
                    type="checkbox"
                    checked={similarAccReviewed}
                    onChange={(e) => setSimilarAccReviewed(e.target.checked)}
                  />
                  I reviewed the existing account(s) and want to create this account anyway
                </label>
              </div>
            )}

            <AccountCustomizationPicker
              accountName={accName}
              accountType={accType}
              icon={accIcon}
              color={accColor}
              iconBg={accIconBg}
              onChange={(next) => {
                setAccIcon(next.icon);
                setAccColor(next.color);
                setAccIconBg(next.iconBg);
              }}
            />

            {accType === "credit_card" && (
              <div className="grid grid-cols-3 gap-2">
                <div><label className="label">Credit Limit</label><input className="field" type="number" value={accLimit} onChange={(e) => setAccLimit(e.target.value)} /></div>
                <div><label className="label">Statement Day</label><input className="field" type="number" min={1} max={31} value={accStatementDay} onChange={(e) => setAccStatementDay(e.target.value)} /></div>
                <div><label className="label">Due Day</label><input className="field" type="number" min={1} max={31} value={accDueDay} onChange={(e) => setAccDueDay(e.target.value)} /></div>
              </div>
            )}

            {/* Progressive Disclosure Toggle */}
            <button
              type="button"
              onClick={() => setAccAdvancedOpen((o) => !o)}
              className="w-full flex items-center justify-between rounded-xl bg-[var(--surface-elevated)] border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors"
            >
              <span>Optional Bank Interest, Balance Alerts & Net Worth Rules</span>
              {accAdvancedOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {accAdvancedOpen && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3.5 space-y-3 text-xs text-[var(--ink)]">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="acc-bank-name" className="label">Bank / Institution (optional)</label>
                    <input id="acc-bank-name" className="field" placeholder="e.g. Commercial Bank" value={accBankName} onChange={(e) => setAccBankName(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="acc-reference" className="label">Account Reference (optional)</label>
                    <input id="acc-reference" className="field" placeholder="Last 4 digits or ref" value={accReference} onChange={(e) => setAccReference(e.target.value)} />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 font-semibold text-[var(--ink)] cursor-pointer">
                  <input type="checkbox" checked={accInterestEnabled} onChange={(e) => setAccInterestEnabled(e.target.checked)} />
                  Enable optional interest projection (estimates never alter real balance automatically)
                </label>

                {accInterestEnabled && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="label">Annual Rate (%)</label>
                      <input className="field" type="number" step="0.01" value={accAnnualRate} onChange={(e) => setAccAnnualRate(e.target.value)} />
                    </div>
                    <div>
                      <label className="label">Calc Method</label>
                      <select className="field" value={accInterestMethod} onChange={(e) => setAccInterestMethod(e.target.value as InterestCalcMethod)}>
                        <option value="daily_balance">Daily Balance</option>
                        <option value="simple">Simple</option>
                        <option value="compound_monthly">Compound Monthly</option>
                      </select>
                    </div>
                    <div>
                      <label className="label">Payout Cycle</label>
                      <select className="field" value={accInterestFreq} onChange={(e) => setAccInterestFreq(e.target.value as RecurrenceFrequency)}>
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="yearly">Yearly</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="acc-low-threshold" className="label">Low-Balance Warning Threshold</label>
                    <input id="acc-low-threshold" className="field" type="number" placeholder="Optional" value={accLowThreshold} onChange={(e) => setAccLowThreshold(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="acc-min-balance" className="label">Minimum Balance Requirement</label>
                    <input id="acc-min-balance" className="field" type="number" placeholder="Optional" value={accMinBalance} onChange={(e) => setAccMinBalance(e.target.value)} />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={accAlertsEnabled} onChange={(e) => setAccAlertsEnabled(e.target.checked)} />
                    Low-balance alerts
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={accIncludeNetWorth} onChange={(e) => setAccIncludeNetWorth(e.target.checked)} />
                    Include in Net Worth
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={accExcludeAnalytics} onChange={(e) => setAccExcludeAnalytics(e.target.checked)} />
                    Exclude from Analytics
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={accHideBalance} onChange={(e) => setAccHideBalance(e.target.checked)} />
                    Hide balance
                  </label>
                </div>
              </div>
            )}

            {accountSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {accountSubmit.error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="secondary-btn" disabled={accountSubmit.isSubmitting} onClick={() => setAccountModalOpen(false)}>Cancel</button>
              <button
                type="submit"
                className="primary-btn"
                disabled={accountSubmit.isSubmitting || (!editingAccount && similarAccounts.length > 0 && !similarAccReviewed)}
              >
                {accountSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                <span>
                  {accountSubmit.isSubmitting
                    ? editingAccount
                      ? "Saving Account..."
                      : "Creating Account..."
                    : editingAccount
                      ? "Save Changes"
                      : "Create Account"}
                </span>
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Bank Interest Record Credited Modal */}
      {interestCreditAcc && (
        <ModalShell title={`Record Actual Interest Credited — ${interestCreditAcc.name}`} onClose={() => setInterestCreditAcc(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(interestCreditAmt);
              if (!Number.isFinite(amt) || amt <= 0) return;
              const acc = interestCreditAcc;
              const tempTxId = uid("tx");
              const tx: Transaction = {
                id: tempTxId,
                profileId: acc.profileId,
                accountId: acc.id,
                kind: "income",
                transactionType: "income",
                status: "cleared",
                amount: amt,
                currency: acc.currency,
                category: "Bank Interest",
                description: `Bank interest credited (${acc.name})`,
                payee: acc.bankName ?? acc.name,
                occurredAt: new Date().toISOString(),
              };
              commitLedger({ transactions: [tx, ...transactionsRef.current] });
              setInterestCreditAcc(null);
              if (remote) {
                enqueueRemote(
                  "account.recordInterest",
                  `Credit interest (${acc.name})`,
                  { accountId: acc.id, amount: amt },
                  {
                    tempId: tempTxId,
                    dependencyKey: `tx:${tempTxId}`,
                    waitForKeys: acc.id.startsWith("acc_") ? [`account:${acc.id}`] : undefined,
                    onSuccess: (res) => {
                      const confirmedId = (res as { transaction?: { id?: string } })?.transaction?.id;
                      if (confirmedId && confirmedId !== tempTxId) {
                        mutationQueueRef.current?.registerAlias(tempTxId, confirmedId);
                        const patched = transactionsRef.current.map((t) => (t.id === tempTxId ? { ...t, id: confirmedId } : t));
                        transactionsRef.current = patched;
                        setTransactions(patched);
                      }
                    },
                    rollback: () => {
                      commitLedger({ transactions: transactionsRef.current.filter((t) => t.id !== tempTxId) });
                    },
                  },
                );
              } else {
                showToast("Bank interest credited to account ledger.");
              }
            }}
            className="space-y-3"
          >
            <p className="text-xs text-[#8B97A0]">Records actual bank interest as an income transaction so it updates your real ledger balance.</p>
            <input className="field" type="number" step="0.01" value={interestCreditAmt} onChange={(e) => setInterestCreditAmt(e.target.value)} required />
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setInterestCreditAcc(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Credit Interest</button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Bank Account Update Interest Rate Modal */}
      {interestRateAcc && (
        <ModalShell title={`Update Bank Rate — ${interestRateAcc.name}`} onClose={() => setInterestRateAcc(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const nr = Number(interestNewRate);
              if (!Number.isFinite(nr) || nr < 0) return;
              const acc = interestRateAcc;
              const histId = uid("airh");
              const prevAcc = accountsRef.current.find((a) => a.id === acc.id);
              setAccountInterestRateHistory((prev) => [{ id: histId, accountId: acc.id, previousRate: acc.annualInterestRate ?? 0, newRate: nr, effectiveDate: interestEffDate }, ...prev]);
              const nextAcc = accountsRef.current.map((a) => (a.id === acc.id ? { ...a, annualInterestRate: nr, interestEnabled: true } : a));
              accountsRef.current = nextAcc;
              setAccounts(nextAcc);
              setInterestRateAcc(null);
              if (remote) {
                enqueueRemote(
                  "account.updateInterestRate",
                  `Update rate (${acc.name})`,
                  { accountId: acc.id, newRate: nr, effectiveDate: interestEffDate },
                  {
                    waitForKeys: acc.id.startsWith("acc_") ? [`account:${acc.id}`] : undefined,
                    rollback: () => {
                      setAccountInterestRateHistory((prev) => prev.filter((h) => h.id !== histId));
                      if (prevAcc) {
                        const restored = accountsRef.current.map((a) => (a.id === prevAcc.id ? prevAcc : a));
                        accountsRef.current = restored;
                        setAccounts(restored);
                      }
                    },
                  },
                );
              } else {
                showToast("Interest rate updated with historical record preserved.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="acc-new-rate" className="label">New Annual Rate (%)</label>
              <input id="acc-new-rate" className="field" type="number" step="0.01" placeholder="e.g. 7.5" value={interestNewRate} onChange={(e) => setInterestNewRate(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="acc-rate-eff-date" className="label">Effective Date</label>
              <input id="acc-rate-eff-date" className="field" type="date" value={interestEffDate} onChange={(e) => setInterestEffDate(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setInterestRateAcc(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Rate Change</button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Financial Profile Modal with IconPicker */}
      {profileModalOpen && (
        <ModalShell title={editingProfile ? "Edit Financial Profile" : "New Financial Profile"} onClose={() => setProfileModalOpen(false)} wide>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!profName.trim() || profileSubmit.isSubmitting) return;
              const payload = {
                id: editingProfile?.id,
                name: profName.trim(),
                description: profDesc.trim() || null,
                type: profType,
                baseCurrency: profCurrency,
                icon: profIcon,
                iconBg: profIconBg,
              };
              const res = await profileSubmit.execute(async (idempotencyKey) => {
                if (editingProfile) {
                  const prevProf = profilesRef.current.find((p) => p.id === editingProfile.id);
                  const next = profilesRef.current.map((p) =>
                    p.id === editingProfile.id ? { ...p, ...payload, id: editingProfile.id } : p,
                  );
                  profilesRef.current = next;
                  setProfiles(next);
                  if (remote) {
                    enqueueRemote("profile.update", `Update profile "${payload.name}"`, payload, {
                      idempotencyKey,
                      waitForKeys: [editingProfile.id],
                      rollback: () => {
                        if (!prevProf) return;
                        const restored = profilesRef.current.map((p) => (p.id === prevProf.id ? prevProf : p));
                        profilesRef.current = restored;
                        setProfiles(restored);
                      },
                    });
                  }
                } else {
                  const tempId = uid("prof");
                  const newProf: FinanceProfile = {
                    id: tempId,
                    name: payload.name,
                    description: payload.description,
                    type: payload.type,
                    baseCurrency: payload.baseCurrency,
                    icon: payload.icon,
                    iconBg: payload.iconBg,
                    color: "#111318",
                    sortOrder: profilesRef.current.length,
                  };
                  const nextProfs = [...profilesRef.current, newProf];
                  profilesRef.current = nextProfs;
                  setProfiles(nextProfs);
                  const defaultCats = buildDefaultCategoriesForProfile(tempId);
                  const nextCats = [...categoriesRef.current, ...defaultCats];
                  categoriesRef.current = nextCats;
                  setCategories(nextCats);
                  if (remote) {
                    enqueueRemote("profile.create", `Create profile "${payload.name}"`, payload, {
                      idempotencyKey,
                      tempId,
                      dependencyKey: tempId,
                      onSuccess: (apiRes) => {
                        const confirmedId = (apiRes as { profile?: { id?: string } })?.profile?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patchedProfs = profilesRef.current.map((p) => (p.id === tempId ? { ...p, id: confirmedId } : p));
                          profilesRef.current = patchedProfs;
                          setProfiles(patchedProfs);
                          const patchedCats = categoriesRef.current.map((c) => (c.profileId === tempId ? { ...c, profileId: confirmedId } : c));
                          categoriesRef.current = patchedCats;
                          setCategories(patchedCats);
                        }
                      },
                      rollback: () => {
                        const revProfs = profilesRef.current.filter((p) => p.id !== tempId);
                        profilesRef.current = revProfs;
                        setProfiles(revProfs);
                        const revCats = categoriesRef.current.filter((c) => c.profileId !== tempId);
                        categoriesRef.current = revCats;
                        setCategories(revCats);
                      },
                    });
                  }
                }
              });
              if (res.ok) {
                setProfileModalOpen(false);
                if (!remote) showToast("Financial profile saved.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="prof-name-input" className="label">Profile Name</label>
              <input id="prof-name-input" className="field" placeholder="e.g. Business C" value={profName} onChange={(e) => setProfName(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="prof-desc-input" className="label">Description (optional)</label>
              <input id="prof-desc-input" className="field" placeholder="Purpose of this financial profile" value={profDesc} onChange={(e) => setProfDesc(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-type-select" className="label">Profile Type</label>
                <select id="prof-type-select" className="field" value={profType} onChange={(e) => setProfType(e.target.value as "personal" | "business")}>
                  <option value="personal">Personal</option>
                  <option value="business">Business</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-currency-input" className="label">Base Currency</label>
                <input id="prof-currency-input" className="field" maxLength={3} value={profCurrency} onChange={(e) => setProfCurrency(e.target.value.toUpperCase())} />
              </div>
            </div>
            <div>
              <label className="label">Profile Icon & Background</label>
              <IconPicker
                icon={profIcon}
                iconBg={profIconBg}
                allowResize={false}
                onChange={(next) => {
                  setProfIcon(next.icon);
                  setProfIconBg(next.iconBg);
                }}
              />
            </div>
            {profileSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {profileSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" disabled={profileSubmit.isSubmitting} onClick={() => setProfileModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={profileSubmit.isSubmitting}>
                {profileSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {profileSubmit.isSubmitting ? "Saving Profile..." : "Save Profile"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Fixed Deposit / Recurring Deposit Create Modal */}
      {fdModalOpen && (
        <ModalShell title={fdIsRecurring ? "New Monthly Recurring Deposit" : "New Fixed Deposit"} onClose={() => setFdModalOpen(false)} wide>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!fdBankName.trim() || !fdDepositName.trim() || fdSubmit.isSubmitting) return;
              const profId = selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId;
              const payload = {
                profileId: profId,
                linkedAccountId: fdLinkedAccId || null,
                bankName: fdBankName.trim(),
                depositName: fdDepositName.trim(),
                principalAmount: Number(fdPrincipal) || 0,
                currency: reportingCurrency,
                annualInterestRate: Number(fdRate) || 0,
                startDate: fdStartDate,
                maturityDate: fdMaturityDate,
                tenureMonths: Number(fdTenureMonths) || 12,
                calculationMethod: fdMethod,
                compoundingFrequency: "monthly" as const,
                interestPaymentFrequency: "monthly" as const,
                isRecurring: fdIsRecurring,
                monthlyContribution: fdIsRecurring ? Number(fdMonthlyContrib) || 0 : null,
                documentName: fdDocName.trim() || null,
                notes: fdNotes.trim() || null,
              };
              const res = await fdSubmit.execute(async (idempotencyKey) => {
                const tempId = uid("fd");
                const created: FixedDeposit = { id: tempId, ...payload, status: "active" };
                const next = [created, ...fixedDepositsRef.current];
                fixedDepositsRef.current = next;
                setFixedDeposits(next);
                if (remote) {
                  enqueueRemote("fixedDeposit.create", `Create deposit "${payload.depositName}"`, payload, {
                    idempotencyKey,
                    tempId,
                    dependencyKey: tempId,
                    waitForKeys: payload.linkedAccountId?.startsWith("acc_") ? [`account:${payload.linkedAccountId}`] : undefined,
                    onSuccess: (apiRes) => {
                      const confirmedId = (apiRes as { fixedDeposit?: { id?: string } })?.fixedDeposit?.id;
                      if (confirmedId && confirmedId !== tempId) {
                        mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                        const patched = fixedDepositsRef.current.map((f) => (f.id === tempId ? { ...f, id: confirmedId } : f));
                        fixedDepositsRef.current = patched;
                        setFixedDeposits(patched);
                      }
                    },
                    rollback: () => {
                      const reverted = fixedDepositsRef.current.filter((f) => f.id !== tempId);
                      fixedDepositsRef.current = reverted;
                      setFixedDeposits(reverted);
                    },
                  });
                }
              });
              if (res.ok) {
                setFdModalOpen(false);
                if (!remote) showToast("Deposit plan created.");
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="fd-bank-name" className="label">Bank / Institution</label>
                <input id="fd-bank-name" className="field" placeholder="e.g. Commercial Bank" value={fdBankName} onChange={(e) => setFdBankName(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="fd-deposit-name" className="label">Deposit Name</label>
                <input id="fd-deposit-name" className="field" placeholder="e.g. 12-Month Fixed Deposit" value={fdDepositName} onChange={(e) => setFdDepositName(e.target.value)} required />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="fd-principal" className="label">Initial Principal</label>
                <input id="fd-principal" className="field" type="number" step="0.01" placeholder="500000" value={fdPrincipal} onChange={(e) => setFdPrincipal(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="fd-rate" className="label">Annual Rate (%)</label>
                <input id="fd-rate" className="field" type="number" step="0.01" placeholder="11.0" value={fdRate} onChange={(e) => setFdRate(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="fd-tenure" className="label">Tenure (Months)</label>
                <input id="fd-tenure" className="field" type="number" placeholder="12" value={fdTenureMonths} onChange={(e) => setFdTenureMonths(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><label htmlFor="fd-start-date" className="label">Start Date</label><input id="fd-start-date" className="field" type="date" value={fdStartDate} onChange={(e) => setFdStartDate(e.target.value)} required /></div>
              <div><label htmlFor="fd-maturity-date" className="label">Maturity Date</label><input id="fd-maturity-date" className="field" type="date" value={fdMaturityDate} onChange={(e) => setFdMaturityDate(e.target.value)} required /></div>
              <div>
                <label htmlFor="fd-method" className="label">Calc Method</label>
                <select id="fd-method" className="field" value={fdMethod} onChange={(e) => setFdMethod(e.target.value as InterestCalcMethod)}>
                  <option value="compound_monthly">Compound Monthly</option>
                  <option value="compound_quarterly">Compound Quarterly</option>
                  <option value="simple">Simple Interest</option>
                </select>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
              <input type="checkbox" checked={fdIsRecurring} onChange={(e) => setFdIsRecurring(e.target.checked)} />
              Monthly Fixed Deposit / Recurring Savings Contribution Plan
            </label>
            {fdIsRecurring && (
              <div>
                <label htmlFor="fd-monthly-contrib" className="label">Monthly Contribution Amount</label>
                <input id="fd-monthly-contrib" className="field" type="number" step="0.01" placeholder="25000" value={fdMonthlyContrib} onChange={(e) => setFdMonthlyContrib(e.target.value)} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="fd-linked-acc" className="label">Linked Bank Account (optional)</label>
                <select id="fd-linked-acc" className="field" value={fdLinkedAccId} onChange={(e) => setFdLinkedAccId(e.target.value)}>
                  <option value="">None</option>
                  {accounts.filter((a) => !a.isArchived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="fd-doc-ref" className="label">Certificate / Document Ref</label>
                <input id="fd-doc-ref" className="field" placeholder="Certificate number" value={fdDocName} onChange={(e) => setFdDocName(e.target.value)} />
              </div>
            </div>
            <div>
              <label htmlFor="fd-notes" className="label">Notes (optional)</label>
              <input id="fd-notes" className="field" placeholder="Additional remarks" value={fdNotes} onChange={(e) => setFdNotes(e.target.value)} />
            </div>
            {fdSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {fdSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" disabled={fdSubmit.isSubmitting} onClick={() => setFdModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={fdSubmit.isSubmitting}>
                {fdSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {fdSubmit.isSubmitting ? "Saving Deposit..." : "Save Deposit"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Fixed Deposit Rate Change Modal */}
      {fdRateChangeTarget && (
        <ModalShell title={`Change Rate — ${fdRateChangeTarget.depositName}`} onClose={() => setFdRateChangeTarget(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const nr = Number(fdNewRate);
              if (!Number.isFinite(nr) || nr < 0) return;
              const target = fdRateChangeTarget;
              const prevFd = fixedDepositsRef.current.find((f) => f.id === target.id);
              const histId = uid("fdrh");
              setFixedDepositRateHistory((prev) => [...prev, { id: histId, fixedDepositId: target.id, previousRate: target.annualInterestRate, newRate: nr, effectiveDate: fdRateEffDate, notes: fdRateNote.trim() || null }]);
              const next = fixedDepositsRef.current.map((f) => (f.id === target.id ? { ...f, annualInterestRate: nr } : f));
              fixedDepositsRef.current = next;
              setFixedDeposits(next);
              setFdRateChangeTarget(null);
              if (remote) {
                enqueueRemote(
                  "fixedDeposit.changeRate",
                  `Change rate "${target.depositName}"`,
                  { fixedDepositId: target.id, newRate: nr, effectiveDate: fdRateEffDate, notes: fdRateNote.trim() || null },
                  {
                    waitForKeys: [target.id],
                    rollback: () => {
                      setFixedDepositRateHistory((prev) => prev.filter((r) => r.id !== histId));
                      if (prevFd) {
                        const restored = fixedDepositsRef.current.map((f) => (f.id === prevFd.id ? prevFd : f));
                        fixedDepositsRef.current = restored;
                        setFixedDeposits(restored);
                      }
                    },
                  },
                );
              } else {
                showToast("Rate change logged cleanly without altering past segments.");
              }
            }}
            className="space-y-3"
          >
            <p className="text-xs text-[#8B97A0]">Previous rate: {fdRateChangeTarget.annualInterestRate}% p.a. Historical interest before the effective date stays untouched.</p>
            <input className="field" type="number" step="0.01" value={fdNewRate} onChange={(e) => setFdNewRate(e.target.value)} required />
            <input className="field" type="date" value={fdRateEffDate} onChange={(e) => setFdRateEffDate(e.target.value)} required />
            <div>
              <label htmlFor="fd-rate-note" className="label">Rate Change Note (optional)</label>
              <input id="fd-rate-note" className="field" placeholder="Reason for rate adjustment" value={fdRateNote} onChange={(e) => setFdRateNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setFdRateChangeTarget(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Record Rate Change</button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Monthly RD Contribution Modal */}
      {fdContributeTarget && (
        <ModalShell title={`Add Contribution — ${fdContributeTarget.depositName}`} onClose={() => setFdContributeTarget(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(fdContribAmt);
              if (!Number.isFinite(amt) || amt <= 0) return;
              const target = fdContributeTarget;
              const dateIso = new Date().toISOString().slice(0, 10);
              const contribId = uid("fdc");
              setFixedDepositContributions((prev) => [{ id: contribId, fixedDepositId: target.id, linkedAccountId: target.linkedAccountId, amount: amt, contributionDate: dateIso }, ...prev]);
              setFdContributeTarget(null);
              if (remote) {
                enqueueRemote(
                  "fixedDeposit.contribute",
                  `Contribute "${target.depositName}"`,
                  { fixedDepositId: target.id, amount: amt, contributionDate: dateIso },
                  {
                    waitForKeys: [target.id],
                    rollback: () => {
                      setFixedDepositContributions((prev) => prev.filter((c) => c.id !== contribId));
                    },
                  },
                );
              } else {
                showToast("Deposit contribution logged.");
              }
            }}
            className="space-y-3"
          >
            <input className="field" type="number" step="0.01" value={fdContribAmt} onChange={(e) => setFdContribAmt(e.target.value)} required />
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setFdContributeTarget(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Log Contribution</button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Early Withdrawal Modal */}
      {fdWithdrawTarget && (
        <ModalShell title={`Early Withdrawal — ${fdWithdrawTarget.depositName}`} onClose={() => setFdWithdrawTarget(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const pen = Number(fdPenalty) || 0;
              const todayIso = new Date().toISOString().slice(0, 10);
              const target = fdWithdrawTarget;
              const prevFd = fixedDepositsRef.current.find((f) => f.id === target.id);
              const next = fixedDepositsRef.current.map((f) =>
                f.id === target.id ? { ...f, status: "closed_early" as const, earlyWithdrawnAt: todayIso, earlyWithdrawalPenalty: pen } : f,
              );
              fixedDepositsRef.current = next;
              setFixedDeposits(next);
              setFdWithdrawTarget(null);
              if (remote) {
                enqueueRemote(
                  "fixedDeposit.earlyWithdraw",
                  `Early close "${target.depositName}"`,
                  { fixedDepositId: target.id, earlyWithdrawnAt: todayIso, penalty: pen },
                  {
                    waitForKeys: [target.id],
                    rollback: () => {
                      if (!prevFd) return;
                      const restored = fixedDepositsRef.current.map((f) => (f.id === prevFd.id ? prevFd : f));
                      fixedDepositsRef.current = restored;
                      setFixedDeposits(restored);
                    },
                  },
                );
              } else {
                showToast("Fixed deposit marked closed early.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="fd-penalty-input" className="label">Early Withdrawal Penalty</label>
              <input id="fd-penalty-input" className="field" type="number" step="0.01" placeholder="0.00" value={fdPenalty} onChange={(e) => setFdPenalty(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setFdWithdrawTarget(null)}>Cancel</button>
              <button type="submit" className="danger-btn">Confirm Early Closure</button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Remaining Standard Modals (Adjust Balance, Person w/ address, Debt/Loan, Payment, Refund, Budget, Goal, Planned, Investment, Trade, Warranty, Reconcile, Import) */}
      {adjustModalAccount && (
        <ModalShell title={`Adjust Balance — ${adjustModalAccount.name}`} onClose={() => setAdjustModalAccount(null)}>
          <form onSubmit={handleAdjustBalanceSubmit} className="space-y-4">
            <input className="field" type="number" step="0.01" value={adjustTargetBalance} onChange={(e) => setAdjustTargetBalance(e.target.value)} required />
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setAdjustModalAccount(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Post Adjustment</button>
            </div>
          </form>
        </ModalShell>
      )}

      {personModalOpen && (
        <DrawerShell
          title={editingPerson ? "Edit Contact" : "Add Contact"}
          subtitle="Track debts, loans, or regular counterparties."
          onClose={() => setPersonModalOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!personName.trim() || personSubmit.isSubmitting) return;
              const res = await personSubmit.execute(async (idempotencyKey) => {
                const payload = {
                  id: editingPerson?.id,
                  name: personName.trim(),
                  relationship: personRel,
                  phone: personPhone.trim() || null,
                  email: personEmail.trim() || null,
                  address: personAddress.trim() || null,
                  notes: personNotes.trim() || null,
                };
                if (editingPerson) {
                  const prevPerson = peopleRef.current.find((p) => p.id === editingPerson.id);
                  const next = peopleRef.current.map((p) =>
                    p.id === editingPerson.id ? { ...p, ...payload, id: editingPerson.id } : p,
                  );
                  peopleRef.current = next;
                  setPeople(next);
                  if (remote) {
                    enqueueRemote("person.update", `Update contact "${payload.name}"`, payload, {
                      idempotencyKey,
                      waitForKeys: [editingPerson.id],
                      rollback: () => {
                        if (!prevPerson) return;
                        const restored = peopleRef.current.map((p) => (p.id === prevPerson.id ? prevPerson : p));
                        peopleRef.current = restored;
                        setPeople(restored);
                      },
                    });
                  }
                } else {
                  const tempId = uid("per");
                  const created: Person = { ...payload, id: tempId, createdAt: new Date().toISOString() };
                  const next = [...peopleRef.current, created];
                  peopleRef.current = next;
                  setPeople(next);
                  if (remote) {
                    enqueueRemote("person.create", `Add contact "${payload.name}"`, payload, {
                      idempotencyKey,
                      tempId,
                      dependencyKey: tempId,
                      onSuccess: (apiRes) => {
                        const confirmedId = (apiRes as { person?: { id?: string } })?.person?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patched = peopleRef.current.map((p) => (p.id === tempId ? { ...p, id: confirmedId } : p));
                          peopleRef.current = patched;
                          setPeople(patched);
                        }
                      },
                      rollback: () => {
                        const reverted = peopleRef.current.filter((p) => p.id !== tempId);
                        peopleRef.current = reverted;
                        setPeople(reverted);
                      },
                    });
                  }
                }
              });
              if (res.ok) {
                setPersonModalOpen(false);
                if (!remote) showToast("Contact saved.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="person-name-input" className="label">Full Name or Entity</label>
              <input id="person-name-input" className="field" placeholder="e.g. Nimal Jayasinghe" value={personName} onChange={(e) => setPersonName(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="person-rel-select" className="label">Relationship</label>
              <select id="person-rel-select" className="field" value={personRel} onChange={(e) => setPersonRel(e.target.value as PersonRelationship)}>
                <option value="friend">Friend</option>
                <option value="family">Family</option>
                <option value="borrower">Borrower</option>
                <option value="lender">Lender</option>
                <option value="customer">Customer</option>
                <option value="supplier">Supplier</option>
                <option value="business_contact">Business Contact</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="person-phone-input" className="label">Phone</label>
                <input id="person-phone-input" className="field" placeholder="+94 77 123 4567" value={personPhone} onChange={(e) => setPersonPhone(e.target.value)} />
              </div>
              <div>
                <label htmlFor="person-email-input" className="label">Email</label>
                <input id="person-email-input" className="field" placeholder="nimal@example.com" value={personEmail} onChange={(e) => setPersonEmail(e.target.value)} />
              </div>
            </div>
            <div>
              <label htmlFor="person-address-input" className="label">Address</label>
              <input id="person-address-input" className="field" placeholder="14 Galle Road, Colombo" value={personAddress} onChange={(e) => setPersonAddress(e.target.value)} />
            </div>
            <div>
              <label htmlFor="person-notes-input" className="label">Notes</label>
              <input id="person-notes-input" className="field" placeholder="Payment terms or context" value={personNotes} onChange={(e) => setPersonNotes(e.target.value)} />
            </div>
            {personSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {personSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
              <button type="button" className="secondary-btn" disabled={personSubmit.isSubmitting} onClick={() => setPersonModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={personSubmit.isSubmitting}>
                {personSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {personSubmit.isSubmitting ? "Saving Contact..." : "Save Contact"}
              </button>
            </div>
          </form>
        </DrawerShell>
      )}

      {debtLoanModal && (
        <ModalShell title={debtLoanModal.mode === "debt" ? "Add Debt" : "Add Loan"} onClose={() => setDebtLoanModal(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const principal = Number(dlAmount);
              if (!dlPersonId || !Number.isFinite(principal) || principal <= 0 || dlSubmit.isSubmitting) return;
              const rec = { id: uid(debtLoanModal.mode), profileId: dlProfileId, personId: dlPersonId, accountId: dlAccountId || null, description: dlDesc.trim() || "Obligation", principal, outstanding: principal, interestRatePct: Number(dlInterest) || 0, currency: reportingCurrency, issueDate: new Date().toISOString().slice(0, 10), dueDate: dlDueDate || null, repaymentSchedule: dlSchedule, status: "open" as const };
              const res = await dlSubmit.execute(async (idempotencyKey) => {
                const mode = debtLoanModal.mode;
                if (mode === "debt") {
                  const next = [rec, ...debtsRef.current];
                  debtsRef.current = next;
                  setDebts(next);
                } else {
                  const next = [rec, ...loansRef.current];
                  loansRef.current = next;
                  setLoans(next);
                }
                if (remote) {
                  enqueueRemote(
                    mode === "debt" ? "debt.create" : "loan.create",
                    `Create ${mode} "${rec.description}"`,
                    {
                      profileId: dlProfileId,
                      personId: dlPersonId,
                      accountId: dlAccountId || null,
                      description: rec.description,
                      principal,
                      interestRatePct: rec.interestRatePct,
                      currency: reportingCurrency,
                      issueDate: rec.issueDate,
                      dueDate: dlDueDate || null,
                      repaymentSchedule: dlSchedule,
                    },
                    {
                      idempotencyKey,
                      tempId: rec.id,
                      dependencyKey: rec.id,
                      waitForKeys: [dlPersonId, ...(dlAccountId?.startsWith("acc_") ? [`account:${dlAccountId}`] : [])],
                      onSuccess: (apiRes) => {
                        const confirmedId =
                          mode === "debt"
                            ? (apiRes as { debt?: { id?: string } })?.debt?.id
                            : (apiRes as { loan?: { id?: string } })?.loan?.id;
                        if (confirmedId && confirmedId !== rec.id) {
                          mutationQueueRef.current?.registerAlias(rec.id, confirmedId);
                          if (mode === "debt") {
                            const patched = debtsRef.current.map((d) => (d.id === rec.id ? { ...d, id: confirmedId } : d));
                            debtsRef.current = patched;
                            setDebts(patched);
                          } else {
                            const patched = loansRef.current.map((l) => (l.id === rec.id ? { ...l, id: confirmedId } : l));
                            loansRef.current = patched;
                            setLoans(patched);
                          }
                        }
                      },
                      rollback: () => {
                        if (mode === "debt") {
                          const rev = debtsRef.current.filter((d) => d.id !== rec.id);
                          debtsRef.current = rev;
                          setDebts(rev);
                        } else {
                          const rev = loansRef.current.filter((l) => l.id !== rec.id);
                          loansRef.current = rev;
                          setLoans(rev);
                        }
                      },
                    },
                  );
                }
              });
              if (res.ok) {
                setDebtLoanModal(null);
                if (!remote) showToast("Saved.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="dl-person-select" className="label">Counterparty</label>
              <select id="dl-person-select" className="field" value={dlPersonId} onChange={(e) => setDlPersonId(e.target.value)}>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="dl-desc-input" className="label">Description</label>
              <input id="dl-desc-input" className="field" placeholder="e.g. Working capital advance" value={dlDesc} onChange={(e) => setDlDesc(e.target.value)} required />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="dl-amount-input" className="label">Principal Amount</label>
                <input id="dl-amount-input" className="field" type="number" step="0.01" placeholder="0.00" value={dlAmount} onChange={(e) => setDlAmount(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="dl-interest-input" className="label">Interest (%)</label>
                <input id="dl-interest-input" className="field" type="number" step="0.1" placeholder="0" value={dlInterest} onChange={(e) => setDlInterest(e.target.value)} />
              </div>
              <div>
                <label htmlFor="dl-due-input" className="label">Due Date</label>
                <input id="dl-due-input" className="field" type="date" value={dlDueDate} onChange={(e) => setDlDueDate(e.target.value)} />
              </div>
            </div>
            {dlSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {dlSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" disabled={dlSubmit.isSubmitting} onClick={() => setDebtLoanModal(null)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={dlSubmit.isSubmitting}>
                {dlSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {dlSubmit.isSubmitting ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {payObligationModal && (
        <ModalShell title="Record Payment" onClose={() => setPayObligationModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(payAmount);
              if (!Number.isFinite(amt) || amt <= 0) return;
              const modal = payObligationModal;
              const app = computePaymentApplication(modal.record.outstanding, amt);
              const payId = uid(modal.mode === "debt" ? "dp" : "lp");
              const noteStr = payNote.trim();
              if (modal.mode === "debt") {
                const prevDebt = debtsRef.current.find((d) => d.id === modal.record.id);
                const next = debtsRef.current.map((d) =>
                  d.id === modal.record.id ? { ...d, outstanding: app.nextOutstanding, status: app.nextStatus } : d,
                );
                debtsRef.current = next;
                setDebts(next);
                setDebtPayments((prev) => [{ id: payId, debtId: modal.record.id, accountId: payAccountId || null, amount: amt, interestAmount: 0, occurredAt: new Date().toISOString(), note: noteStr }, ...prev]);
                setPayObligationModal(null);
                if (remote) {
                  enqueueRemote(
                    "debt.pay",
                    "Record debt payment",
                    { debtId: modal.record.id, amount: amt, accountId: payAccountId || null, ...(noteStr ? { note: noteStr } : {}) },
                    {
                      waitForKeys: [modal.record.id],
                      rollback: () => {
                        if (prevDebt) {
                          const restored = debtsRef.current.map((d) => (d.id === prevDebt.id ? prevDebt : d));
                          debtsRef.current = restored;
                          setDebts(restored);
                        }
                        setDebtPayments((prev) => prev.filter((p) => p.id !== payId));
                      },
                    },
                  );
                } else {
                  showToast("Payment recorded.");
                }
              } else {
                const prevLoan = loansRef.current.find((l) => l.id === modal.record.id);
                const next = loansRef.current.map((l) =>
                  l.id === modal.record.id ? { ...l, outstanding: app.nextOutstanding, status: app.nextStatus } : l,
                );
                loansRef.current = next;
                setLoans(next);
                setLoanPayments((prev) => [{ id: payId, loanId: modal.record.id, accountId: payAccountId || null, amount: amt, interestAmount: 0, occurredAt: new Date().toISOString(), note: noteStr }, ...prev]);
                setPayObligationModal(null);
                if (remote) {
                  enqueueRemote(
                    "loan.pay",
                    "Record loan payment",
                    { loanId: modal.record.id, amount: amt, accountId: payAccountId || null, ...(noteStr ? { note: noteStr } : {}) },
                    {
                      waitForKeys: [modal.record.id],
                      rollback: () => {
                        if (prevLoan) {
                          const restored = loansRef.current.map((l) => (l.id === prevLoan.id ? prevLoan : l));
                          loansRef.current = restored;
                          setLoans(restored);
                        }
                        setLoanPayments((prev) => prev.filter((p) => p.id !== payId));
                      },
                    },
                  );
                } else {
                  showToast("Payment recorded.");
                }
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="pay-amount-input" className="label">Payment Amount</label>
              <input id="pay-amount-input" className="field" type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="pay-note-input" className="label">Note (optional)</label>
              <input id="pay-note-input" className="field" placeholder="Payment memo" value={payNote} onChange={(e) => setPayNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setPayObligationModal(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Record Payment</button>
            </div>
          </form>
        </ModalShell>
      )}

      {refundModalTx && (
        <ModalShell title="Record Refund" onClose={() => setRefundModalTx(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(refundAmount);
              const orig = refundModalTx;
              const prior = refundsRef.current.filter((r) => r.originalTransactionId === orig.id);
              try {
                validateRefundAmount(orig, prior, amt);
              } catch (err) {
                showToast(err instanceof Error ? err.message : "Invalid refund.");
                return;
              }
              const tempRefId = uid("ref");
              const created: Refund = {
                id: tempRefId,
                profileId: orig.profileId,
                originalTransactionId: orig.id,
                accountId: orig.accountId,
                amount: amt,
                currency: orig.currency,
                reason: refundReason,
                occurredAt: new Date().toISOString(),
              };
              commitLedger({ refunds: [created, ...refundsRef.current] });
              setRefundModalTx(null);
              if (remote) {
                const waitKeys: string[] = [];
                if (orig.id.startsWith("tx_")) waitKeys.push(`tx:${orig.id}`);
                if (orig.accountId.startsWith("acc_")) waitKeys.push(`account:${orig.accountId}`);
                enqueueRemote(
                  "refund.create",
                  "Record refund",
                  {
                    originalTransactionId: orig.id,
                    accountId: orig.accountId,
                    amount: amt,
                    reason: refundReason,
                    occurredAt: created.occurredAt,
                  },
                  {
                    tempId: tempRefId,
                    dependencyKey: tempRefId,
                    waitForKeys: waitKeys,
                    onSuccess: (apiRes) => {
                      const confirmedId = (apiRes as { refund?: { id?: string } })?.refund?.id;
                      if (confirmedId && confirmedId !== tempRefId) {
                        mutationQueueRef.current?.registerAlias(tempRefId, confirmedId);
                        const patched = refundsRef.current.map((rf) => (rf.id === tempRefId ? { ...rf, id: confirmedId } : rf));
                        refundsRef.current = patched;
                        setRefunds(patched);
                      }
                    },
                    rollback: () => {
                      commitLedger({ refunds: refundsRef.current.filter((rf) => rf.id !== tempRefId) });
                    },
                  },
                );
              } else {
                showToast("Refund saved.");
              }
            }}
            className="space-y-3"
          >
            <input className="field" type="number" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} required />
            <input className="field" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setRefundModalTx(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Refund</button>
            </div>
          </form>
        </ModalShell>
      )}

      {budgetModalOpen && (
        <ModalShell title="New Budget" onClose={() => setBudgetModalOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!budName.trim() || budgetSubmit.isSubmitting) return;
              const amt = Number(budAmount) || 0;
              if (amt <= 0) {
                budgetSubmit.setError("Budget amount must be positive.");
                return;
              }
              const startsOn = new Date().toISOString().slice(0, 10);
              const res = await budgetSubmit.execute(async (idempotencyKey) => {
                const tempId = uid("bud");
                const payload = {
                  profileId: budProfileId,
                  categoryId: budCategoryId || null,
                  name: budName.trim(),
                  amount: amt,
                  currency: reportingCurrency,
                  period: budPeriod,
                  envelopeMode: budEnvelope,
                  rolloverEnabled: budRollover,
                  alertThresholdPct: 80,
                  startsOn,
                };
                const created: Budget = { id: tempId, ...payload, rolledOverAmount: 0, isActive: true };
                const next = [...budgetsRef.current, created];
                budgetsRef.current = next;
                setBudgets(next);
                if (remote) {
                  enqueueRemote("budget.create", `Create budget "${payload.name}"`, payload, {
                    idempotencyKey,
                    tempId,
                    dependencyKey: tempId,
                    waitForKeys: [budProfileId, ...(budCategoryId ? [budCategoryId] : [])],
                    onSuccess: (apiRes) => {
                      const confirmedId = (apiRes as { budget?: { id?: string } })?.budget?.id;
                      if (confirmedId && confirmedId !== tempId) {
                        mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                        const patched = budgetsRef.current.map((b) => (b.id === tempId ? { ...b, id: confirmedId } : b));
                        budgetsRef.current = patched;
                        setBudgets(patched);
                      }
                    },
                    rollback: () => {
                      const reverted = budgetsRef.current.filter((b) => b.id !== tempId);
                      budgetsRef.current = reverted;
                      setBudgets(reverted);
                    },
                  });
                }
              });
              if (res.ok) {
                setBudgetModalOpen(false);
                if (!remote) showToast("Budget saved.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="bud-name-input" className="label">Budget Name</label>
              <input id="bud-name-input" className="field" placeholder="e.g. Monthly Groceries" value={budName} onChange={(e) => setBudName(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="bud-amount-input" className="label">Allocated Limit</label>
              <input id="bud-amount-input" className="field" type="number" value={budAmount} onChange={(e) => setBudAmount(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="bud-period-select" className="label">Period</label>
              <select id="bud-period-select" className="field" value={budPeriod} onChange={(e) => setBudPeriod(e.target.value as BudgetPeriod)}>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            {budgetSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {budgetSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" disabled={budgetSubmit.isSubmitting} onClick={() => setBudgetModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={budgetSubmit.isSubmitting}>
                {budgetSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {budgetSubmit.isSubmitting ? "Saving Budget..." : "Save Budget"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {goalModalOpen && (
        <ModalShell title="New Savings Goal" onClose={() => setGoalModalOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!goalName.trim() || goalSubmit.isSubmitting) return;
              const res = await goalSubmit.execute(async (idempotencyKey) => {
                await handleCreateGoal(
                  {
                    profileId: goalProfileId,
                    linkedAccountId: goalLinkedAccountId || null,
                    name: goalName.trim(),
                    goalCategory,
                    isSinkingFund: goalSinking,
                    targetAmount: Math.max(1, Number(goalTarget) || 0),
                    currentAmount: Math.max(0, Number(goalCurrent) || 0),
                    monthlyTarget: goalMonthly ? Math.max(0, Number(goalMonthly)) : null,
                    currency: reportingCurrency,
                    targetDate: goalTargetDate || null,
                    color: goalColor,
                  },
                  idempotencyKey,
                );
              });
              if (res.ok) setGoalModalOpen(false);
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="goal-name-input" className="label">Goal Name</label>
              <input id="goal-name-input" className="field" placeholder="e.g. Emergency Reserve" value={goalName} onChange={(e) => setGoalName(e.target.value)} required />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-profile-select" className="label">Financial Profile</label>
                <select id="goal-profile-select" className="field" value={goalProfileId} onChange={(e) => setGoalProfileId(e.target.value)}>
                  {profiles.filter((p) => !p.isArchived).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="goal-category-select" className="label">Goal Category</label>
                <select id="goal-category-select" className="field" value={goalCategory} onChange={(e) => setGoalCategory(e.target.value)}>
                  {GOAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-target-input" className="label">Target Amount</label>
                <input id="goal-target-input" className="field tabular-nums" type="number" step="0.01" min="1" placeholder="250000" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="goal-current-input" className="label">Starting Saved Balance</label>
                <input id="goal-current-input" className="field tabular-nums" type="number" step="0.01" min="0" placeholder="0" value={goalCurrent} onChange={(e) => setGoalCurrent(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-monthly-input" className="label">Monthly Target (Optional)</label>
                <input id="goal-monthly-input" className="field tabular-nums" type="number" step="0.01" min="0" placeholder="25000" value={goalMonthly} onChange={(e) => setGoalMonthly(e.target.value)} />
              </div>
              <div>
                <label htmlFor="goal-date-input" className="label">Target Date (Optional)</label>
                <input id="goal-date-input" className="field" type="date" value={goalTargetDate} onChange={(e) => setGoalTargetDate(e.target.value)} />
              </div>
            </div>

            <div>
              <label htmlFor="goal-account-select" className="label">Linked Account (Optional)</label>
              <select id="goal-account-select" className="field" value={goalLinkedAccountId} onChange={(e) => setGoalLinkedAccountId(e.target.value)}>
                <option value="">No linked account</option>
                {accounts.filter((a) => !a.isArchived && a.profileId === goalProfileId).map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                <input type="checkbox" checked={goalSinking} onChange={(e) => setGoalSinking(e.target.checked)} />
                <span>Treat as Sinking Fund</span>
              </label>

              <div className="flex items-center gap-1.5">
                {GOAL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select accent color ${c}`}
                    onClick={() => setGoalColor(c)}
                    className={`w-6 h-6 rounded-full border-2 ${goalColor === c ? "border-white scale-110" : "border-transparent"}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {goalSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {goalSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="secondary-btn" disabled={goalSubmit.isSubmitting} onClick={() => setGoalModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={goalSubmit.isSubmitting}>
                {goalSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {goalSubmit.isSubmitting ? "Saving Goal..." : "Save Goal"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {plannedModalMode && (
        <ModalShell title={`New ${plannedModalMode}`} onClose={() => setPlannedModalMode(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!plName.trim() || plannedSubmit.isSubmitting) return;
              const profId = selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId;
              const amt = Number(plAmount) || 0;
              if (amt <= 0) {
                plannedSubmit.setError("Amount must be positive.");
                return;
              }
              const res = await plannedSubmit.execute(async (idempotencyKey) => {
                const mode = plannedModalMode;
                if (mode === "bill") {
                  const tempId = uid("bill");
                  const created: Bill = { id: tempId, profileId: profId, name: plName.trim(), payee: plPayee.trim() || null, amount: amt, currency: reportingCurrency, dueDate: plDate, frequency: plFreq, status: "upcoming" };
                  const next = [...billsRef.current, created];
                  billsRef.current = next;
                  setBills(next);
                  if (remote) {
                    enqueueRemote("bill.create", `Create bill "${created.name}"`, { profileId: profId, name: plName.trim(), payee: plPayee.trim() || undefined, amount: amt, currency: reportingCurrency, dueDate: plDate, frequency: plFreq }, {
                      idempotencyKey,
                      tempId,
                      dependencyKey: tempId,
                      onSuccess: (apiRes) => {
                        const confirmedId = (apiRes as { bill?: { id?: string } })?.bill?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patched = billsRef.current.map((b) => (b.id === tempId ? { ...b, id: confirmedId } : b));
                          billsRef.current = patched;
                          setBills(patched);
                        }
                      },
                      rollback: () => {
                        const reverted = billsRef.current.filter((b) => b.id !== tempId);
                        billsRef.current = reverted;
                        setBills(reverted);
                      },
                    });
                  }
                } else if (mode === "subscription") {
                  const tempId = uid("sub");
                  const created: Subscription = { id: tempId, profileId: profId, name: plName.trim(), vendor: plPayee.trim() || null, amount: amt, currency: reportingCurrency, billingCycle: plFreq, nextRenewalDate: plDate, isActive: true };
                  const next = [...subscriptionsRef.current, created];
                  subscriptionsRef.current = next;
                  setSubscriptions(next);
                  if (remote) {
                    enqueueRemote("subscription.create", `Create subscription "${created.name}"`, { profileId: profId, name: plName.trim(), vendor: plPayee.trim() || undefined, amount: amt, currency: reportingCurrency, billingCycle: plFreq, nextRenewalDate: plDate }, {
                      idempotencyKey,
                      tempId,
                      dependencyKey: tempId,
                      onSuccess: (apiRes) => {
                        const confirmedId = (apiRes as { subscription?: { id?: string } })?.subscription?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patched = subscriptionsRef.current.map((s) => (s.id === tempId ? { ...s, id: confirmedId } : s));
                          subscriptionsRef.current = patched;
                          setSubscriptions(patched);
                        }
                      },
                      rollback: () => {
                        const reverted = subscriptionsRef.current.filter((s) => s.id !== tempId);
                        subscriptionsRef.current = reverted;
                        setSubscriptions(reverted);
                      },
                    });
                  }
                } else {
                  const tempId = uid("rec");
                  const accId = accountsRef.current[0]?.id ?? "";
                  const created: RecurringTransaction = { id: tempId, profileId: profId, accountId: accId, kind: plKind, amount: amt, currency: reportingCurrency, description: plName.trim(), payee: plPayee.trim() || null, frequency: plFreq, intervalCount: 1, nextRunAt: plDate, autoPost: false, isActive: true };
                  const next = [...recurringRef.current, created];
                  recurringRef.current = next;
                  setRecurringTransactions(next);
                  if (remote) {
                    enqueueRemote("recurring.create", `Create recurring "${created.description}"`, { profileId: profId, accountId: accId, kind: plKind, amount: amt, currency: reportingCurrency, description: plName.trim(), payee: plPayee.trim() || null, frequency: plFreq, nextRunAt: new Date(plDate).toISOString(), autoPost: false }, {
                      idempotencyKey,
                      tempId,
                      dependencyKey: tempId,
                      waitForKeys: accId.startsWith("acc_") ? [`account:${accId}`] : undefined,
                      onSuccess: (apiRes) => {
                        const confirmedId = (apiRes as { recurringTransaction?: { id?: string }; recurring?: { id?: string } })?.recurringTransaction?.id ?? (apiRes as { recurring?: { id?: string } })?.recurring?.id;
                        if (confirmedId && confirmedId !== tempId) {
                          mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                          const patched = recurringRef.current.map((r) => (r.id === tempId ? { ...r, id: confirmedId } : r));
                          recurringRef.current = patched;
                          setRecurringTransactions(patched);
                        }
                      },
                      rollback: () => {
                        const reverted = recurringRef.current.filter((r) => r.id !== tempId);
                        recurringRef.current = reverted;
                        setRecurringTransactions(reverted);
                      },
                    });
                  }
                }
              });
              if (res.ok) {
                setPlannedModalMode(null);
                if (!remote) showToast("Planned item saved.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="pl-name-input" className="label">Item Name</label>
              <input id="pl-name-input" className="field" placeholder="e.g. Fiber Internet" value={plName} onChange={(e) => setPlName(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="pl-amount-input" className="label">Amount</label>
              <input id="pl-amount-input" className="field" type="number" step="0.01" value={plAmount} onChange={(e) => setPlAmount(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="pl-date-input" className="label">Due / Next Date</label>
              <input id="pl-date-input" className="field" type="date" value={plDate} onChange={(e) => setPlDate(e.target.value)} required />
            </div>
            {plannedSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {plannedSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" disabled={plannedSubmit.isSubmitting} onClick={() => setPlannedModalMode(null)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={plannedSubmit.isSubmitting}>
                {plannedSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {plannedSubmit.isSubmitting ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {investmentModalOpen && (
        <ModalShell title="Add Investment Holding" onClose={() => setInvestmentModalOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!invSymbol.trim() || !invName.trim() || invSubmit.isSubmitting) return;
              const profId = selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId;
              const payload = { profileId: profId, symbol: invSymbol.trim().toUpperCase(), name: invName.trim(), assetType: invType, quantity: Number(invQty) || 0, averageCost: Number(invCost) || 0, currentPrice: Number(invPrice) || 0, currency: invCurrency.toUpperCase() };
              const res = await invSubmit.execute(async (idempotencyKey) => {
                const tempId = uid("inv");
                const next = [...investmentsRef.current, { id: tempId, ...payload }];
                investmentsRef.current = next;
                setInvestments(next);
                if (remote) {
                  enqueueRemote("investment.create", `Add holding ${payload.symbol}`, payload, {
                    idempotencyKey,
                    tempId,
                    dependencyKey: tempId,
                    onSuccess: (apiRes) => {
                      const confirmedId = (apiRes as { investment?: { id?: string } })?.investment?.id;
                      if (confirmedId && confirmedId !== tempId) {
                        mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                        const patched = investmentsRef.current.map((inv) => (inv.id === tempId ? { ...inv, id: confirmedId } : inv));
                        investmentsRef.current = patched;
                        setInvestments(patched);
                      }
                    },
                    rollback: () => {
                      const reverted = investmentsRef.current.filter((inv) => inv.id !== tempId);
                      investmentsRef.current = reverted;
                      setInvestments(reverted);
                    },
                  });
                }
              });
              if (res.ok) {
                setInvestmentModalOpen(false);
                if (!remote) showToast("Investment added.");
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="inv-symbol-input" className="label">Symbol</label>
                <input id="inv-symbol-input" className="field" placeholder="VOO" value={invSymbol} onChange={(e) => setInvSymbol(e.target.value)} required />
              </div>
              <div className="col-span-2">
                <label htmlFor="inv-name-input" className="label">Asset Name</label>
                <input id="inv-name-input" className="field" placeholder="Vanguard S&P 500 ETF" value={invName} onChange={(e) => setInvName(e.target.value)} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="inv-type-select" className="label">Asset Type</label>
                <select id="inv-type-select" className="field" value={invType} onChange={(e) => setInvType(e.target.value as InvestmentAssetType)}>
                  <option value="stock">Stock</option>
                  <option value="etf">ETF</option>
                  <option value="mutual_fund">Mutual Fund</option>
                  <option value="crypto">Crypto</option>
                  <option value="gold">Gold</option>
                  <option value="bond">Bond</option>
                  <option value="fixed_deposit">Fixed Deposit</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="inv-currency-input" className="label">Currency</label>
                <input id="inv-currency-input" className="field" value={invCurrency} onChange={(e) => setInvCurrency(e.target.value)} maxLength={3} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="inv-qty-input" className="label">Quantity</label>
                <input id="inv-qty-input" className="field" type="number" step="0.0001" placeholder="10" value={invQty} onChange={(e) => setInvQty(e.target.value)} />
              </div>
              <div>
                <label htmlFor="inv-cost-input" className="label">Avg Cost</label>
                <input id="inv-cost-input" className="field" type="number" step="0.01" placeholder="0.00" value={invCost} onChange={(e) => setInvCost(e.target.value)} />
              </div>
              <div>
                <label htmlFor="inv-price-input" className="label">Current Price</label>
                <input id="inv-price-input" className="field" type="number" step="0.01" placeholder="0.00" value={invPrice} onChange={(e) => setInvPrice(e.target.value)} />
              </div>
            </div>
            {invSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {invSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" disabled={invSubmit.isSubmitting} onClick={() => setInvestmentModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={invSubmit.isSubmitting}>
                {invSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {invSubmit.isSubmitting ? "Saving Holding..." : "Save Holding"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {tradeModalInvestment && (
        <ModalShell title={`Log Trade — ${tradeModalInvestment.symbol}`} onClose={() => setTradeModalInvestment(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const qty = Number(tradeQty);
              const price = Number(tradePrice);
              const fee = Number(tradeFee) || 0;
              if (!Number.isFinite(qty) || qty <= 0) return;
              const inv = tradeModalInvestment;
              const prevInv = investmentsRef.current.find((x) => x.id === inv.id);
              const nextQty = tradeSide === "buy" ? inv.quantity + qty : Math.max(0, inv.quantity - qty);
              const nextAvg = tradeSide === "buy" && nextQty > 0 ? (inv.quantity * inv.averageCost + qty * price) / nextQty : inv.averageCost;
              const realized = tradeSide === "sell" ? (price - inv.averageCost) * qty - fee : 0;
              const tradeDate = new Date().toISOString();
              const itxId = uid("itx");
              const nextInv = investmentsRef.current.map((x) =>
                x.id === inv.id ? { ...x, quantity: nextQty, averageCost: nextAvg, currentPrice: price } : x,
              );
              investmentsRef.current = nextInv;
              setInvestments(nextInv);
              setInvestmentTransactions((prev) => [{ id: itxId, investmentId: inv.id, side: tradeSide, quantity: qty, unitPrice: price, fee, realizedPnl: realized, tradeDate }, ...prev]);
              setTradeModalInvestment(null);
              if (remote) {
                enqueueRemote(
                  "investment.trade",
                  `Log ${tradeSide} ${inv.symbol}`,
                  { investmentId: inv.id, side: tradeSide, quantity: qty, unitPrice: price, fee, tradeDate },
                  {
                    waitForKeys: [inv.id],
                    rollback: () => {
                      if (prevInv) {
                        const restored = investmentsRef.current.map((x) => (x.id === prevInv.id ? prevInv : x));
                        investmentsRef.current = restored;
                        setInvestments(restored);
                      }
                      setInvestmentTransactions((prev) => prev.filter((t) => t.id !== itxId));
                    },
                  },
                );
              } else {
                showToast("Trade recorded.");
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-4 gap-2">
              <select className="field" value={tradeSide} onChange={(e) => setTradeSide(e.target.value as "buy" | "sell")}>
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
              <input className="field" type="number" step="0.0001" value={tradeQty} onChange={(e) => setTradeQty(e.target.value)} required />
              <input className="field" type="number" step="0.01" value={tradePrice} onChange={(e) => setTradePrice(e.target.value)} required />
              <input className="field" type="number" step="0.01" value={tradeFee} onChange={(e) => setTradeFee(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setTradeModalInvestment(null)}>Cancel</button>
              <button type="submit" className="primary-btn">Save Trade</button>
            </div>
          </form>
        </ModalShell>
      )}

      {warrantyModalOpen && (
        <ModalShell title="Add Warranty Record" onClose={() => setWarrantyModalOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!warProduct.trim() || warSubmit.isSubmitting) return;
              const profId = selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId;
              const months = Number(warMonths) || 12;
              const exp = new Date(warPurchaseDate);
              exp.setMonth(exp.getMonth() + months);
              const expStr = exp.toISOString().slice(0, 10);
              const res = await warSubmit.execute(async (idempotencyKey) => {
                const tempId = uid("war");
                const payload = { profileId: profId, productName: warProduct.trim(), merchant: warMerchant.trim() || null, purchaseDate: warPurchaseDate, purchasePrice: Number(warPrice) || 0, currency: reportingCurrency, warrantyMonths: months, expiryDate: expStr, invoiceReference: warInvoice.trim() || null };
                const next = [...warrantiesRef.current, { id: tempId, ...payload }];
                warrantiesRef.current = next;
                setWarranties(next);
                if (remote) {
                  enqueueRemote("warranty.create", `Save warranty "${payload.productName}"`, payload, {
                    idempotencyKey,
                    tempId,
                    dependencyKey: tempId,
                    onSuccess: (apiRes) => {
                      const confirmedId = (apiRes as { warranty?: { id?: string } })?.warranty?.id;
                      if (confirmedId && confirmedId !== tempId) {
                        mutationQueueRef.current?.registerAlias(tempId, confirmedId);
                        const patched = warrantiesRef.current.map((w) => (w.id === tempId ? { ...w, id: confirmedId } : w));
                        warrantiesRef.current = patched;
                        setWarranties(patched);
                      }
                    },
                    rollback: () => {
                      const reverted = warrantiesRef.current.filter((w) => w.id !== tempId);
                      warrantiesRef.current = reverted;
                      setWarranties(reverted);
                    },
                  });
                }
              });
              if (res.ok) {
                setWarrantyModalOpen(false);
                if (!remote) showToast("Warranty record saved.");
              }
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="war-product-input" className="label">Product / Document Name</label>
              <input id="war-product-input" className="field" placeholder="e.g. MacBook Pro 14" value={warProduct} onChange={(e) => setWarProduct(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="war-merchant-input" className="label">Merchant / Issuer</label>
              <input id="war-merchant-input" className="field" placeholder="Store or vendor" value={warMerchant} onChange={(e) => setWarMerchant(e.target.value)} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="war-date-input" className="label">Purchase Date</label>
                <input id="war-date-input" className="field" type="date" value={warPurchaseDate} onChange={(e) => setWarPurchaseDate(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="war-price-input" className="label">Price</label>
                <input id="war-price-input" className="field" type="number" placeholder="0" value={warPrice} onChange={(e) => setWarPrice(e.target.value)} />
              </div>
              <div>
                <label htmlFor="war-months-input" className="label">Months</label>
                <input id="war-months-input" className="field" type="number" placeholder="12" value={warMonths} onChange={(e) => setWarMonths(e.target.value)} />
              </div>
            </div>
            {warSubmit.error && (
              <div role="alert" className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                {warSubmit.error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" disabled={warSubmit.isSubmitting} onClick={() => setWarrantyModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={warSubmit.isSubmitting}>
                {warSubmit.isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {warSubmit.isSubmitting ? "Saving Warranty..." : "Save Warranty"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {reconcileModalOpen && (
        <ModalShell title="Reconcile Account Statement" onClose={() => setReconcileModalOpen(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const acc = accounts.find((a) => a.id === reconAccountId);
              const closing = Number(reconClosing);
              if (!acc || !Number.isFinite(closing)) return;
              const diff = fromCents(toCents(closing) - toCents(acc.balance));
              setReconciliationSessions((prev) => [{ id: uid("rec"), profileId: acc.profileId, accountId: acc.id, statementClosingBalance: closing, ledgerBalance: acc.balance, difference: diff, status: diff === 0 ? "balanced" : "discrepancy", createdAt: new Date().toISOString() }, ...prev]);
              setReconcileModalOpen(false);
              showToast("Reconciliation check recorded.");
            }}
            className="space-y-3"
          >
            <select className="field" value={reconAccountId} onChange={(e) => setReconAccountId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} (Ledger: {a.balance})</option>)}
            </select>
            <input className="field" type="number" step="0.01" value={reconClosing} onChange={(e) => setReconClosing(e.target.value)} required />
            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setReconcileModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn">Verify</button>
            </div>
          </form>
        </ModalShell>
      )}

      {importModalOpen && (
        <ModalShell title="Guided Import (CSV / Excel / Wallet)" onClose={() => setImportModalOpen(false)} wide>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select className="field" value={importProfileId} onChange={(e) => setImportProfileId(e.target.value)}>
                {activeProfiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input
                type="file"
                accept=".csv,.xlsx,.txt"
                className="field"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFileUpload(f);
                }}
              />
            </div>

            {importHeaders.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-[#1C252C] border border-[#253038] rounded-xl p-3">
                {(["date", "amount", "account", "category"] as const).map((fieldKey) => (
                  <div key={fieldKey}>
                    <label className="label capitalize">{fieldKey}</label>
                    <select
                      className="field !py-1 !text-xs"
                      value={importMapping[fieldKey] ?? ""}
                      onChange={(e) => {
                        const nextMap = { ...importMapping, [fieldKey]: e.target.value || undefined };
                        setImportMapping(nextMap);
                        refreshImportPreview(importRawText, nextMap);
                      }}
                    >
                      <option value="">Auto</option>
                      {importHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            )}

            {importPreview && (
              <div className="rounded-xl bg-[#F5F6F8] border border-[#E1E5EA] p-3 text-xs text-[#111318] flex flex-wrap gap-4">
                <span>Source: <strong>{importPreview.source}</strong></span>
                <span>Transactions: <strong>{importPreview.transactions.length}</strong></span>
                <span>Transfers: <strong>{importPreview.transfers.length}</strong></span>
                <span>Duplicates skipped: <strong>{importPreview.duplicateCount}</strong></span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" className="secondary-btn" onClick={() => setImportModalOpen(false)}>Cancel</button>
              <button type="button" className="primary-btn" disabled={!importPreview} onClick={handleCommitImport}>Commit Import</button>
            </div>
          </div>
        </ModalShell>
      )}

      {toast && (
        <div className="fixed bottom-16 lg:bottom-5 right-5 z-50 rounded-[10px] bg-[#08090B] border border-[#272B32] text-white text-xs font-medium px-4 py-2.5 shadow-xl">
          {toast}
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-[#E1E5EA] grid grid-cols-5 items-center px-1"
      >
        {(
          [
            { key: "overview", label: "Home" },
            { key: "transactions", label: "Ledger" },
            { key: "planned", label: "Planned" },
            { key: "reports", label: "Reports" },
            { key: "settings", label: "Settings" },
          ] as Array<{ key: NavKey; label: string }>
        ).map((tab) => {
          const active = nav === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setNav(tab.key)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium ${
                active ? "text-[#08090B] font-semibold" : "text-[#626A75]"
              }`}
            >
              <NavigationIcon navKey={tab.key} size={17} active={active} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
    </MotionConfig>
  );
}

const sharedQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function FinanceApp({ initialNav = "overview" }: { initialNav?: NavKey }) {
  return (
    <QueryClientProvider client={sharedQueryClient}>
      <FinanceAppShell initialNav={initialNav} />
    </QueryClientProvider>
  );
}

export default FinanceApp;
