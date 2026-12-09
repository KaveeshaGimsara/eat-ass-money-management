"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowLeftRight,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  DollarSign,
  Eye,
  EyeOff,
  FolderTree,
  HardDriveDownload,
  Info,
  Landmark,
  LayoutGrid,
  ListFilter,
  LogOut,
  Percent,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Smartphone,
  Split,
  Tag,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import type { AiContextSummary, AnalyzedImportRow } from "@/lib/ai/finance-assistant";
import { DashboardCustomizerPanel } from "@/components/ui/dashboard-customizer";
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  fmtDate,
  fmtMoney,
  PageHeading,
  StatusPill,
} from "@/components/ui/primitives";
import { AccountsView } from "@/components/views/accounts-view";
import { ImportExportBackupsView } from "@/components/views/import-export-backups-view";
import { PeopleView } from "@/components/views/people-view";
import { BudgetsView } from "@/components/views/planning-view";
import { ProfilesView } from "@/components/views/profiles-view";
import { SettingsAboutView } from "@/components/views/settings-about-view";
import { SettingsCategoriesView } from "@/components/views/settings-categories-view";
import { SettingsMobileQuickView } from "@/components/views/settings-mobile-quick-view";
import { SettingsTemplatesView } from "@/components/views/settings-templates-view";
import { WarrantiesView } from "@/components/views/shopping-warranties-view";
import { previewAutomaticRules } from "@/lib/finance/rules-engine";
import { DARK_TONE_STYLES, type SemanticTone } from "@/lib/finance/theme";
import type {
  Account,
  AccountGroup,
  AccountInterestRateChange,
  AutomaticRule,
  BackupSnapshotRecord,
  Budget,
  Category,
  DashboardWidgetConfig,
  Debt,
  DebtPayment,
  ExchangeRateEntry,
  FinanceProfile,
  FixedDeposit,
  FixedDepositRateChange,
  ImportBatchSummary,
  Label,
  Loan,
  LoanPayment,
  OwnerSettings,
  Person,
  ReconciliationSessionSummary,
  Refund,
  Transaction,
  TransactionTemplate,
  Transfer,
  TransferPreferences,
  Warranty,
} from "@/lib/finance/types";

export type SettingsTab =
  | "general"
  | "mobile_quick"
  | "about_support"
  | "dashboard"
  | "profiles"
  | "accounts"
  | "categories"
  | "budgets"
  | "transfers"
  | "currencies"
  | "people"
  | "templates"
  | "labels"
  | "rules"
  | "warranties"
  | "import_export"
  | "backup_restore"
  | "data_recovery"
  | "recycle_bin"
  | "security"
  | "notifications";

interface SettingsViewProps {
  initialTab?: SettingsTab;
  ownerSettings: OwnerSettings;
  remote: boolean;
  ownerEmail?: string;
  pendingOutboxCount: number;
  conflictOutboxCount: number;
  selectedProfileId: string;
  visibleProfileIds: string[];
  reportingCurrency: string;
  profiles: FinanceProfile[];
  accounts: Account[];
  accountGroups: AccountGroup[];
  categories: Category[];
  transactions: Transaction[];
  refunds: Refund[];
  transfers: Transfer[];
  budgets: Budget[];
  warranties: Warranty[];
  people: Person[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  fixedDeposits: FixedDeposit[];
  fixedDepositRateHistory: FixedDepositRateChange[];
  accountInterestRateHistory: AccountInterestRateChange[];
  labels: Label[];
  templates: TransactionTemplate[];
  rules: AutomaticRule[];
  exchangeRates: ExchangeRateEntry[];
  importBatches: ImportBatchSummary[];
  backups: BackupSnapshotRecord[];
  reconciliationSessions: ReconciliationSessionSummary[];
  aiContext?: AiContextSummary;
  hideAmounts?: boolean;
  focusedPersonId: string | null;
  onFocusPerson: (id: string | null) => void;
  onUpdateSettings: (patch: Partial<OwnerSettings>) => void;
  onFlushOutbox: () => void;
  onSignOut: () => void;
  onNavigate: (target: string) => void;
  // Profiles CRUD
  onAddProfile: () => void;
  onEditProfile: (p: FinanceProfile) => void;
  onDeleteProfile: (id: string) => void;
  onSwitchProfile: (id: string) => void;
  onMoveProfileOrder: (id: string, delta: -1 | 1) => void;
  onToggleProfileArchive: (p: FinanceProfile) => void;
  onAddTxForProfile: (profileId: string) => void;
  // Accounts CRUD
  onAddAccount: () => void;
  onEditAccount: (acc: Account) => void;
  onAdjustBalance: (acc: Account) => void;
  onArchiveAccount: (acc: Account) => void;
  onToggleHideAccount: (acc: Account) => void;
  onDeleteAccount: (accId: string, reassignToId?: string) => void;
  onPayCard: (cardId: string) => void;
  onReconcileAccount: (acc: Account) => void;
  onAddTxForAccount: (acc: Account) => void;
  onRecordAccountInterest: (acc: Account) => void;
  onUpdateAccountInterestRate: (acc: Account) => void;
  // Categories CRUD
  onCreateCategory: (input: Omit<Category, "id">, idempotencyKey?: string) => void | Promise<void>;
  onUpdateCategory: (id: string, patch: Partial<Category>) => void | Promise<void>;
  onReorderCategories: (orderedIds: string[]) => void;
  onDeleteCategory: (id: string, reassignToId?: string) => void;
  onFilterTransactionsByCategory?: (catName: string) => void;
  // Budgets CRUD
  onAddBudget: () => void;
  onUpdateBudget: (id: string, patch: Partial<Budget>) => void;
  onDeleteBudget: (id: string) => void;
  onCopyBudget: (b: Budget) => void;
  // People CRUD
  onAddPerson: () => void;
  onEditPerson: (p: Person) => void;
  onArchivePerson: (p: Person) => void;
  onDeletePerson: (id: string) => void;
  onRecordDebtForPerson: (personId: string) => void;
  onRecordLoanForPerson: (personId: string) => void;
  // Templates CRUD
  onCreateTemplate: (tpl: Omit<TransactionTemplate, "id">, idempotencyKey?: string) => void | Promise<void>;
  onUpdateTemplate: (id: string, patch: Partial<TransactionTemplate>) => void;
  onDuplicateTemplate: (tpl: TransactionTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onMoveTemplateOrder: (id: string, delta: -1 | 1) => void;
  // Labels CRUD
  onCreateLabel: (input: Omit<Label, "id">) => void;
  onUpdateLabel: (id: string, patch: Partial<Label>) => void;
  onDeleteLabel: (id: string) => void;
  // Rules CRUD
  onCreateRule: (input: Omit<AutomaticRule, "id">) => void;
  onUpdateRule: (id: string, patch: Partial<AutomaticRule>) => void;
  onDeleteRule: (id: string) => void;
  onApplyRuleMatches: (matches: ReturnType<typeof previewAutomaticRules>) => void;
  // Warranties CRUD
  onAddWarranty: () => void;
  onUpdateWarranty: (id: string, patch: Partial<Warranty>) => void;
  onDeleteWarranty: (id: string) => void;
  // Recycle Bin
  onRestoreTransaction: (txId: string) => void;
  onPermanentDeleteTransaction: (txId: string) => void;
  // Data Portability & FX
  onCreateExchangeRate: (input: { baseCurrency: string; quoteCurrency: string; rate: number }) => void;
  pendingAiImportFile?: File | null;
  onClearPendingAiImportFile?: () => void;
  onOpenAiCommand?: () => void;
  onOpenImport: () => void;
  onCommitAiImport?: (fileName: string, rows: AnalyzedImportRow[]) => Promise<void>;
  onRollbackBatch: (batchId: string) => void;
  onExportCsv: () => void;
  onExportExcel: () => void;
  onExportPdf: () => void;
  onExportJsonBackup: () => void;
  onRestoreJsonBackup: (file: File) => void;
  onStartReconcile: () => void;
}

export function SettingsView(props: SettingsViewProps) {
  const {
    initialTab = "general",
    ownerSettings,
    remote,
    ownerEmail,
    pendingOutboxCount,
    conflictOutboxCount,
    selectedProfileId,
    visibleProfileIds,
    reportingCurrency,
    profiles,
    accounts,
    accountGroups,
    categories,
    transactions,
    refunds,
    transfers,
    budgets,
    warranties,
    people,
    debts,
    debtPayments,
    loans,
    loanPayments,
    fixedDeposits,
    fixedDepositRateHistory,
    accountInterestRateHistory,
    labels,
    templates,
    rules,
    exchangeRates,
    importBatches,
    backups,
    reconciliationSessions,
    aiContext,
    hideAmounts = false,
    focusedPersonId,
    onFocusPerson,
    onUpdateSettings,
    onFlushOutbox,
    onSignOut,
    onNavigate,
    onAddProfile,
    onEditProfile,
    onDeleteProfile,
    onSwitchProfile,
    onMoveProfileOrder,
    onToggleProfileArchive,
    onAddTxForProfile,
    onAddAccount,
    onEditAccount,
    onAdjustBalance,
    onArchiveAccount,
    onToggleHideAccount,
    onDeleteAccount,
    onPayCard,
    onReconcileAccount,
    onAddTxForAccount,
    onRecordAccountInterest,
    onUpdateAccountInterestRate,
    onCreateCategory,
    onUpdateCategory,
    onReorderCategories,
    onDeleteCategory,
    onFilterTransactionsByCategory,
    onAddBudget,
    onUpdateBudget,
    onDeleteBudget,
    onCopyBudget,
    onAddPerson,
    onEditPerson,
    onArchivePerson,
    onDeletePerson,
    onRecordDebtForPerson,
    onRecordLoanForPerson,
    onCreateTemplate,
    onUpdateTemplate,
    onDuplicateTemplate,
    onDeleteTemplate,
    onMoveTemplateOrder,
    onCreateLabel,
    onUpdateLabel,
    onDeleteLabel,
    onCreateRule,
    onUpdateRule,
    onDeleteRule,
    onApplyRuleMatches,
    onAddWarranty,
    onUpdateWarranty,
    onDeleteWarranty,
    onRestoreTransaction,
    onPermanentDeleteTransaction,
    onCreateExchangeRate,
    pendingAiImportFile,
    onClearPendingAiImportFile,
    onOpenAiCommand,
    onOpenImport,
    onCommitAiImport,
    onRollbackBatch,
    onExportCsv,
    onExportExcel,
    onExportPdf,
    onExportJsonBackup,
    onRestoreJsonBackup,
    onStartReconcile,
  } = props;

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const activeProfileId = selectedProfileId === "all" ? profiles[0]?.id ?? "prof-personal" : selectedProfileId;

  // Label form state
  const [labelName, setLabelName] = useState("");
  const [labelColor, setLabelColor] = useState("#4CB587");
  const [labelProject, setLabelProject] = useState(false);
  const [deleteLabelTarget, setDeleteLabelTarget] = useState<Label | null>(null);

  // Rule form state
  const [ruleName, setRuleName] = useState("");
  const [rulePayee, setRulePayee] = useState("");
  const [ruleAssignCategory, setRuleAssignCategory] = useState("Groceries");
  const [deleteRuleTarget, setDeleteRuleTarget] = useState<AutomaticRule | null>(null);

  // Permanent delete confirm inside Recycle Bin
  const [permDeleteTx, setPermDeleteTx] = useState<Transaction | null>(null);

  // FX form state
  const [fxBase, setFxBase] = useState("USD");
  const [fxQuote, setFxQuote] = useState(ownerSettings.defaultCurrency || "LKR");
  const [fxRate, setFxRate] = useState("298.5");

  const ruleMatches = useMemo(() => previewAutomaticRules(rules, transactions), [rules, transactions]);
  const trashedTransactions = useMemo(
    () => transactions.filter((t) => Boolean(t.isDeleted)),
    [transactions],
  );

  const transferPrefs: TransferPreferences = ownerSettings.transferSettings ?? {
    defaultFromAccountId: accounts[0]?.id ?? null,
    defaultToAccountId: accounts[1]?.id ?? null,
    defaultCurrency: ownerSettings.defaultCurrency || "LKR",
    requireConfirmation: true,
    defaultFee: 0,
    showTransfersInMainFeed: true,
  };

  const notifPrefs = ownerSettings.notificationPreferences ?? {
    paymentReminders: true,
    budgetAlerts: true,
    lowBalanceAlerts: true,
    debtReminders: true,
    fdMaturityAlerts: true,
  };

  const uiPrefs = ownerSettings.uiPreferences ?? {
    compactDensity: false,
    numberFormat: "compact" as const,
  };

  const SETTINGS_GROUPS: Array<{
    group: string;
    items: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ size?: number }>; tone: SemanticTone }>;
  }> = [
    {
      group: "General",
      items: [
        { id: "general", label: "Preferences & Formatting", icon: Sliders, tone: "slate" },
        { id: "mobile_quick", label: "Mobile & Quick Actions", icon: Smartphone, tone: "slate" },
        { id: "dashboard", label: "Dashboard Customization", icon: LayoutGrid, tone: "purple" },
        { id: "about_support", label: "About & Support", icon: Info, tone: "slate" },
      ],
    },
    {
      group: "Financial Management",
      items: [
        { id: "profiles", label: "Financial Profiles", icon: BriefcaseBusiness, tone: "emerald" },
        { id: "accounts", label: "Accounts & Wallets", icon: Landmark, tone: "blue" },
        { id: "categories", label: "Categories & Icons", icon: FolderTree, tone: "purple" },
        { id: "budgets", label: "Budgets & Envelopes", icon: Split, tone: "orange" },
        { id: "transfers", label: "Transfer Settings", icon: ArrowLeftRight, tone: "teal" },
        { id: "currencies", label: "Currencies & Interest", icon: DollarSign, tone: "emerald" },
      ],
    },
    {
      group: "Records & Organization",
      items: [
        { id: "people", label: "People & Contacts", icon: Users, tone: "blue" },
        { id: "templates", label: "Quick Templates", icon: Bookmark, tone: "teal" },
        { id: "labels", label: "Transaction Labels", icon: Tag, tone: "purple" },
        { id: "rules", label: "Automatic Rules", icon: ListFilter, tone: "orange" },
        { id: "warranties", label: "Warranties & Documents", icon: ShieldCheck, tone: "coral" },
      ],
    },
    {
      group: "Data Management",
      items: [
        { id: "import_export", label: "Import & Export", icon: Upload, tone: "blue" },
        { id: "backup_restore", label: "Backup & Restore", icon: HardDriveDownload, tone: "emerald" },
        { id: "data_recovery", label: "Data Recovery", icon: RefreshCw, tone: "teal" },
        { id: "recycle_bin", label: `Recycle Bin (${trashedTransactions.length})`, icon: Trash2, tone: "coral" },
      ],
    },
    {
      group: "Privacy & Security",
      items: [{ id: "security", label: "Owner Auth & Privacy", icon: ShieldCheck, tone: "slate" }],
    },
    {
      group: "Notifications",
      items: [{ id: "notifications", label: "Alerts & Reminders", icon: Bell, tone: "orange" }],
    },
  ];

  return (
    <div className="space-y-5 min-w-0 max-w-full overflow-x-hidden">
      <PageHeading
        title="Settings"
        subtitle="Centralized single-owner control center for profiles, accounts, categories, budgets, templates, portability, recovery, and alerts."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0 max-w-full">
        <aside className="lg:col-span-3 card p-3 space-y-4 min-w-0 max-w-full overflow-hidden">
          {SETTINGS_GROUPS.map((grp) => (
            <div key={grp.group} className="space-y-0.5">
              <div className="px-2.5 pb-1 text-xs font-semibold text-[var(--ink-muted)]">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                const toneStyle = DARK_TONE_STYLES[item.tone];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-xs font-medium transition-colors text-left ${
                      active
                        ? "bg-[var(--brand)] text-white font-semibold"
                        : "text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span style={{ color: active ? "#FFFFFF" : "#626A75" }} className="inline-flex items-center shrink-0">
                      <Icon size={14} />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        <div className="lg:col-span-9 space-y-5 min-w-0 max-w-full">
          {tab === "about_support" && <SettingsAboutView />}

          {tab === "mobile_quick" && (
            <SettingsMobileQuickView
              ownerSettings={ownerSettings}
              profiles={profiles}
              accounts={accounts}
              categories={categories}
              templates={templates}
              pendingOutboxCount={pendingOutboxCount}
              conflictOutboxCount={conflictOutboxCount}
              onUpdateSettings={onUpdateSettings}
              onCreateTemplate={onCreateTemplate}
              onFlushOutbox={onFlushOutbox}
              onOpenTemplatesTab={() => setTab("templates")}
            />
          )}

          {/* GENERAL GROUP */}
          {tab === "general" && (
            <div className="space-y-5">
              <section className="card p-5 space-y-4">
                <h2 className="font-semibold text-[var(--ink)]">Language, Currency & Formatting</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="label">Default currency</label>
                    <select
                      className="field"
                      value={ownerSettings.defaultCurrency}
                      onChange={(e) => onUpdateSettings({ defaultCurrency: e.target.value })}
                    >
                      <option value="LKR">LKR</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                      <option value="SGD">SGD</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Locale</label>
                    <select
                      className="field"
                      value={ownerSettings.locale || "en-LK"}
                      onChange={(e) => onUpdateSettings({ locale: e.target.value })}
                    >
                      <option value="en-LK">English (Sri Lanka)</option>
                      <option value="en-US">English (US)</option>
                      <option value="en-GB">English (UK)</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Date format</label>
                    <select
                      className="field"
                      value={ownerSettings.dateFormat}
                      onChange={(e) => onUpdateSettings({ dateFormat: e.target.value })}
                    >
                      <option value="MMM dd, yyyy">MMM dd, yyyy</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Timezone</label>
                    <input
                      className="field"
                      value={ownerSettings.timezone}
                      onChange={(e) => onUpdateSettings({ timezone: e.target.value })}
                    />
                  </div>
                </div>
              </section>

              <section className="card p-5 space-y-3">
                <h2 className="font-semibold text-[var(--ink)]">Appearance & Sidebar Preferences</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="label">Sidebar Visibility</label>
                    <select
                      className="field"
                      value={ownerSettings.sidebarMode ?? "expanded"}
                      onChange={(e) =>
                        onUpdateSettings({
                          sidebarMode: e.target.value as OwnerSettings["sidebarMode"],
                        })
                      }
                    >
                      <option value="expanded">Expanded (Logo & Labels)</option>
                      <option value="collapsed">Collapsed (Icons Only)</option>
                      <option value="hidden">Hidden (Full-Width Content)</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Dashboard Number Formatting</label>
                    <select
                      className="field"
                      value={uiPrefs.numberFormat ?? "compact"}
                      onChange={(e) =>
                        onUpdateSettings({
                          uiPreferences: {
                            ...uiPrefs,
                            numberFormat: e.target.value as "compact" | "exact",
                          },
                        })
                      }
                    >
                      <option value="compact">Compact K / M / B on KPIs</option>
                      <option value="exact">Full Unabbreviated Decimals</option>
                    </select>
                  </div>
                </div>
              </section>
            </div>
          )}

          {tab === "dashboard" && (
            <section className="card p-5 space-y-4 min-w-0 max-w-full overflow-hidden">
              <div>
                <h2 className="font-semibold text-[var(--ink)]">Dashboard Card Customization</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Configure all 22 homepage cards, drag-and-drop order, sizes, layouts, and presets. Persisted to database.
                </p>
              </div>
              <DashboardCustomizerPanel
                widgets={ownerSettings.dashboardWidgets ?? []}
                profiles={profiles}
                accounts={accounts}
                onSaveWidgets={(next) => onUpdateSettings({ dashboardWidgets: next as DashboardWidgetConfig[] })}
              />
            </section>
          )}

          {/* FINANCIAL MANAGEMENT GROUP */}
          {tab === "profiles" && (
            <ProfilesView
              profiles={profiles}
              accounts={accounts}
              transactions={transactions}
              refunds={refunds}
              transfers={transfers}
              hideAmounts={hideAmounts}
              onAddProfile={onAddProfile}
              onEditProfile={onEditProfile}
              onDeleteProfile={onDeleteProfile}
              onSwitchProfile={onSwitchProfile}
              onMoveOrder={onMoveProfileOrder}
              onToggleArchive={onToggleProfileArchive}
              onAddTransactionForProfile={onAddTxForProfile}
            />
          )}

          {tab === "accounts" && (
            <AccountsView
              accounts={accounts}
              allAccounts={accounts}
              accountGroups={accountGroups}
              profiles={profiles}
              transactions={transactions}
              refunds={refunds}
              transfers={transfers}
              debts={debts}
              loans={loans}
              accountInterestRateHistory={accountInterestRateHistory}
              hideAmounts={hideAmounts}
              onAddAccount={onAddAccount}
              onEditAccount={onEditAccount}
              onAdjustBalance={onAdjustBalance}
              onArchiveAccount={onArchiveAccount}
              onToggleHideAccount={onToggleHideAccount}
              onDeleteAccount={onDeleteAccount}
              onPayCard={onPayCard}
              onReconcile={onReconcileAccount}
              onAddTransactionForAccount={onAddTxForAccount}
              onRecordAccountInterest={onRecordAccountInterest}
              onUpdateInterestRate={onUpdateAccountInterestRate}
            />
          )}

          {tab === "categories" && (
            <SettingsCategoriesView
              categories={categories}
              transactions={transactions}
              profileId={activeProfileId}
              onCreateCategory={onCreateCategory}
              onUpdateCategory={onUpdateCategory}
              onReorderCategories={onReorderCategories}
              onDeleteCategory={onDeleteCategory}
              onOpenRelatedTransactions={onFilterTransactionsByCategory}
            />
          )}

          {tab === "budgets" && (
            <BudgetsView
              embedded
              budgets={budgets}
              categories={categories}
              profiles={profiles}
              transactions={transactions}
              visibleProfileIds={visibleProfileIds}
              hideAmounts={hideAmounts}
              onAddBudget={onAddBudget}
              onUpdateBudget={onUpdateBudget}
              onDeleteBudget={onDeleteBudget}
              onCopyBudget={onCopyBudget}
            />
          )}

          {tab === "transfers" && (
            <section className="card p-5 space-y-4">
              <h2 className="font-semibold text-[var(--ink)]">Transfer Preferences</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Transfers are created inside Add Transaction → Transfer across any Personal or Business accounts atomically without distorting income or expense reports.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Default From Account</label>
                  <select
                    className="field"
                    value={transferPrefs.defaultFromAccountId ?? ""}
                    onChange={(e) =>
                      onUpdateSettings({
                        transferSettings: { ...transferPrefs, defaultFromAccountId: e.target.value || null },
                      })
                    }
                  >
                    <option value="">None</option>
                    {accounts.filter((a) => !a.isArchived).map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Default To Account</label>
                  <select
                    className="field"
                    value={transferPrefs.defaultToAccountId ?? ""}
                    onChange={(e) =>
                      onUpdateSettings({
                        transferSettings: { ...transferPrefs, defaultToAccountId: e.target.value || null },
                      })
                    }
                  >
                    <option value="">None</option>
                    {accounts.filter((a) => !a.isArchived).map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Default Transfer Currency</label>
                  <input
                    className="field"
                    maxLength={3}
                    value={transferPrefs.defaultCurrency}
                    onChange={(e) =>
                      onUpdateSettings({
                        transferSettings: { ...transferPrefs, defaultCurrency: e.target.value.toUpperCase() },
                      })
                    }
                  />
                </div>
                <div>
                  <label className="label">Default Transfer Fee</label>
                  <input
                    className="field"
                    type="number"
                    step="0.01"
                    value={transferPrefs.defaultFee}
                    onChange={(e) =>
                      onUpdateSettings({
                        transferSettings: { ...transferPrefs, defaultFee: Number(e.target.value) || 0 },
                      })
                    }
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2 text-xs pt-1">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={transferPrefs.requireConfirmation}
                    onChange={(e) =>
                      onUpdateSettings({
                        transferSettings: { ...transferPrefs, requireConfirmation: e.target.checked },
                      })
                    }
                  />
                  Require FX confirmation for cross-currency transfers
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={transferPrefs.showTransfersInMainFeed}
                    onChange={(e) =>
                      onUpdateSettings({
                        transferSettings: { ...transferPrefs, showTransfersInMainFeed: e.target.checked },
                      })
                    }
                  />
                  Include transfers in main Transactions register
                </label>
              </div>
            </section>
          )}

          {tab === "currencies" && (
            <div className="space-y-5">
              <section className="card p-5 space-y-4">
                <h2 className="font-semibold text-[var(--ink)]">Currencies & Exchange Rates</h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label htmlFor="fx-base-cur" className="label">Base Currency</label>
                    <input id="fx-base-cur" className="field" placeholder="USD" value={fxBase} onChange={(e) => setFxBase(e.target.value.toUpperCase())} />
                  </div>
                  <div>
                    <label htmlFor="fx-quote-cur" className="label">Quote Currency</label>
                    <input id="fx-quote-cur" className="field" placeholder="LKR" value={fxQuote} onChange={(e) => setFxQuote(e.target.value.toUpperCase())} />
                  </div>
                  <div>
                    <label htmlFor="fx-rate-val" className="label">Exchange Rate</label>
                    <input id="fx-rate-val" className="field" type="number" step="0.0001" value={fxRate} onChange={(e) => setFxRate(e.target.value)} />
                  </div>
                  <button
                    className="primary-btn justify-center"
                    onClick={() => {
                      const num = Number(fxRate);
                      if (!fxBase || !fxQuote || !Number.isFinite(num) || num <= 0) return;
                      onCreateExchangeRate({ baseCurrency: fxBase, quoteCurrency: fxQuote, rate: num });
                    }}
                  >
                    <Plus size={14} /> Save rate
                  </button>
                </div>
                {exchangeRates.length ? (
                  <div className="space-y-1.5">
                    {exchangeRates.map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-xs bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg px-3 py-2">
                        <span className="font-semibold text-[var(--ink)]">1 {r.baseCurrency} = {r.rate} {r.quoteCurrency}</span>
                        <span className="text-[var(--ink-muted)]">{r.source} · {fmtDate(r.effectiveAt)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState text="No custom FX entries yet." />
                )}
              </section>

              <section className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
                    <Percent size={15} className="text-[var(--income)]" /> Bank & Fixed Deposit Interest History
                  </h2>
                  <button className="secondary-btn !text-xs" onClick={() => onNavigate("investments")}>
                    Manage Deposits
                  </button>
                </div>
                <div className="space-y-1.5 text-xs">
                  {fixedDepositRateHistory.map((h) => {
                    const fd = fixedDeposits.find((f) => f.id === h.fixedDepositId);
                    return (
                      <div key={h.id} className="flex justify-between bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg px-3 py-2">
                        <span><strong>{fd?.depositName ?? "Fixed Deposit"}</strong>: {h.previousRate}% → {h.newRate}% p.a.</span>
                        <span className="text-[var(--ink-muted)]">Effective {fmtDate(h.effectiveDate)}</span>
                      </div>
                    );
                  })}
                  {accountInterestRateHistory.map((h) => {
                    const acc = accounts.find((a) => a.id === h.accountId);
                    return (
                      <div key={h.id} className="flex justify-between bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg px-3 py-2">
                        <span><strong>{acc?.name ?? "Account"}</strong>: {h.previousRate}% → {h.newRate}% p.a.</span>
                        <span className="text-[var(--ink-muted)]">Effective {fmtDate(h.effectiveDate)}</span>
                      </div>
                    );
                  })}
                  {fixedDepositRateHistory.length + accountInterestRateHistory.length === 0 && (
                    <EmptyState text="No historical interest rate changes recorded." />
                  )}
                </div>
              </section>
            </div>
          )}

          {/* RECORDS & ORGANIZATION GROUP */}
          {tab === "people" && (
            <PeopleView
              people={people}
              debts={debts}
              debtPayments={debtPayments}
              loans={loans}
              loanPayments={loanPayments}
              reportingCurrency={reportingCurrency}
              hideAmounts={hideAmounts}
              focusedPersonId={focusedPersonId}
              onFocusPerson={onFocusPerson}
              onAddPerson={onAddPerson}
              onEditPerson={onEditPerson}
              onArchivePerson={onArchivePerson}
              onDeletePerson={onDeletePerson}
              onRecordDebtForPerson={onRecordDebtForPerson}
              onRecordLoanForPerson={onRecordLoanForPerson}
            />
          )}

          {tab === "templates" && (
            <SettingsTemplatesView
              templates={templates}
              profiles={profiles}
              accounts={accounts}
              categories={categories}
              hideAmounts={hideAmounts}
              onCreateTemplate={onCreateTemplate}
              onUpdateTemplate={onUpdateTemplate}
              onDuplicateTemplate={onDuplicateTemplate}
              onDeleteTemplate={onDeleteTemplate}
              onMoveTemplateOrder={onMoveTemplateOrder}
            />
          )}

          {tab === "labels" && (
            <section className="card p-5 space-y-4">
              <div>
                <h2 className="font-semibold text-[var(--ink)]">Transaction Labels & Tags</h2>
                <p className="text-xs text-[var(--ink-muted)]">Organize expenses and business projects with reusable labels.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                <div>
                  <label htmlFor="new-label-name" className="label">Label Name</label>
                  <input id="new-label-name" className="field" placeholder="e.g. Q4 Tax" value={labelName} onChange={(e) => setLabelName(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="new-label-color" className="label">Color Tag</label>
                  <input id="new-label-color" className="field !h-[38px]" type="color" value={labelColor} onChange={(e) => setLabelColor(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-xs px-2 py-2.5">
                  <input type="checkbox" checked={labelProject} onChange={(e) => setLabelProject(e.target.checked)} />
                  Project / Business tag
                </label>
                <button
                  type="button"
                  className="primary-btn justify-center"
                  onClick={() => {
                    if (!labelName.trim()) return;
                    onCreateLabel({ profileId: activeProfileId, name: labelName.trim(), color: labelColor, isProject: labelProject, isArchived: false });
                    setLabelName("");
                  }}
                >
                  <Plus size={14} /> Add label
                </button>
              </div>
              {labels.length ? (
                <div className="divide-y divide-[#E1E5EA] border border-[var(--line)] rounded-lg">
                  {labels.map((lbl) => (
                    <div key={lbl.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-[3px] shrink-0" style={{ backgroundColor: lbl.color }} />
                        <span className="font-semibold text-[var(--ink)]">{lbl.name}</span>
                        {lbl.isProject && <StatusPill label="Project" tone="brand" />}
                        {lbl.isArchived && <StatusPill label="Archived" tone="neutral" />}
                      </div>
                      <ActionMenu
                        items={[
                          {
                            label: lbl.isArchived ? "Restore label" : "Archive label",
                            onClick: () => onUpdateLabel(lbl.id, { isArchived: !lbl.isArchived }),
                          },
                          { label: "Delete label", danger: true, onClick: () => setDeleteLabelTarget(lbl) },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState text="No custom labels created yet." />
              )}
            </section>
          )}

          {tab === "rules" && (
            <section className="card p-5 space-y-4">
              <div>
                <h2 className="font-semibold text-[var(--ink)]">Automatic Categorization Rules</h2>
                <p className="text-xs text-[var(--ink-muted)]">Deterministic payee & keyword rules to auto-assign categories.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                <div>
                  <label htmlFor="new-rule-name" className="label">Rule Name</label>
                  <input id="new-rule-name" className="field" placeholder="e.g. Fresh Market Groceries" value={ruleName} onChange={(e) => setRuleName(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="new-rule-payee" className="label">Match Payee Keyword</label>
                  <input id="new-rule-payee" className="field" placeholder="e.g. Fresh Market" value={rulePayee} onChange={(e) => setRulePayee(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="new-rule-cat" className="label">Assign Category</label>
                  <input id="new-rule-cat" className="field" placeholder="e.g. Groceries" value={ruleAssignCategory} onChange={(e) => setRuleAssignCategory(e.target.value)} />
                </div>
                <button
                  className="primary-btn justify-center"
                  onClick={() => {
                    if (!ruleName.trim() || !rulePayee.trim()) return;
                    onCreateRule({
                      profileId: activeProfileId,
                      name: ruleName.trim(),
                      matchPayee: rulePayee.trim(),
                      assignCategoryName: ruleAssignCategory.trim() || "Uncategorised",
                      isActive: true,
                    });
                    setRuleName("");
                    setRulePayee("");
                  }}
                >
                  <Plus size={14} /> Add rule
                </button>
              </div>
              {ruleMatches.length > 0 && (
                <div className="flex items-center justify-between text-xs bg-[#DCFCE7] border border-[#BBF7D0] rounded-lg px-3 py-2 text-[#166534]">
                  <span>{ruleMatches.length} transaction(s) match active rules.</span>
                  <button className="font-semibold underline" onClick={() => onApplyRuleMatches(ruleMatches)}>Apply matches</button>
                </div>
              )}
              {rules.length ? (
                <div className="divide-y divide-[#E1E5EA] border border-[var(--line)] rounded-lg">
                  {rules.map((r) => (
                    <div key={r.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-[var(--ink)]">{r.name}</span>{" "}
                        <span className="text-[var(--ink-muted)]">· Payee &quot;{r.matchPayee || r.matchKeyword}&quot; → {r.assignCategoryName}</span>
                      </div>
                      <ActionMenu
                        items={[
                          { label: r.isActive ? "Pause rule" : "Activate rule", onClick: () => onUpdateRule(r.id, { isActive: !r.isActive }) },
                          { label: "Delete rule", danger: true, onClick: () => setDeleteRuleTarget(r) },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState text="No automatic rules configured yet." />
              )}
            </section>
          )}

          {tab === "warranties" && (
            <WarrantiesView
              embedded
              warranties={warranties}
              visibleProfileIds={visibleProfileIds}
              hideAmounts={hideAmounts}
              onAddWarranty={onAddWarranty}
              onUpdateWarranty={onUpdateWarranty}
              onDeleteWarranty={onDeleteWarranty}
            />
          )}

          {/* DATA MANAGEMENT GROUP */}
          {tab === "import_export" && (
            <ImportExportBackupsView
              embedded
              mode="import_export"
              accounts={accounts}
              profiles={profiles}
              existingTransactions={transactions}
              aiContext={aiContext}
              importBatches={importBatches}
              backups={backups}
              reconciliationSessions={reconciliationSessions}
              pendingAiImportFile={pendingAiImportFile}
              onClearPendingAiImportFile={onClearPendingAiImportFile}
              onOpenAiCommand={onOpenAiCommand}
              onOpenImport={onOpenImport}
              onCommitAiImport={onCommitAiImport}
              onRollbackBatch={onRollbackBatch}
              onExportCsv={onExportCsv}
              onExportExcel={onExportExcel}
              onExportPdf={onExportPdf}
              onExportJsonBackup={onExportJsonBackup}
              onRestoreJsonBackup={onRestoreJsonBackup}
              onStartReconcile={onStartReconcile}
            />
          )}

          {tab === "backup_restore" && (
            <ImportExportBackupsView
              embedded
              mode="backup_restore"
              accounts={accounts}
              profiles={profiles}
              existingTransactions={transactions}
              aiContext={aiContext}
              importBatches={importBatches}
              backups={backups}
              reconciliationSessions={reconciliationSessions}
              pendingAiImportFile={pendingAiImportFile}
              onClearPendingAiImportFile={onClearPendingAiImportFile}
              onOpenAiCommand={onOpenAiCommand}
              onOpenImport={onOpenImport}
              onCommitAiImport={onCommitAiImport}
              onRollbackBatch={onRollbackBatch}
              onExportCsv={onExportCsv}
              onExportExcel={onExportExcel}
              onExportPdf={onExportPdf}
              onExportJsonBackup={onExportJsonBackup}
              onRestoreJsonBackup={onRestoreJsonBackup}
              onStartReconcile={onStartReconcile}
            />
          )}

          {tab === "data_recovery" && (
            <section className="card p-5 space-y-4">
              <h2 className="font-semibold text-[var(--ink)]">Data Recovery & Sync Outbox</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] p-3.5 space-y-1">
                  <div className="font-semibold text-[var(--ink)]">Offline Sync Queue</div>
                  <div className="text-[var(--ink-muted)]">{pendingOutboxCount} pending · {conflictOutboxCount} conflict(s)</div>
                  <button className="secondary-btn !mt-2 !py-1 !text-xs" onClick={onFlushOutbox}>
                    <RefreshCw size={12} /> Flush Sync Outbox
                  </button>
                </div>
                <div className="rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] p-3.5 space-y-1">
                  <div className="font-semibold text-[var(--ink)]">Statement Reconciliation</div>
                  <div className="text-[var(--ink-muted)]">{reconciliationSessions.length} historical session(s)</div>
                  <button className="secondary-btn !mt-2 !py-1 !text-xs" onClick={onStartReconcile}>
                    Start Reconciliation
                  </button>
                </div>
              </div>
            </section>
          )}

          {tab === "recycle_bin" && (
            <section className="card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-[var(--ink)]">Recycle Bin</h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Soft-deleted transactions stay recoverable here. Permanent deletion requires explicit confirmation.
                  </p>
                </div>
              </div>
              {trashedTransactions.length ? (
                <div className="divide-y divide-[#E1E5EA] border border-[var(--line)] rounded-lg">
                  {trashedTransactions.map((tx) => (
                    <div key={tx.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink)] truncate">{tx.description || tx.category}</div>
                        <div className="text-[var(--ink-muted)]">{tx.category} · {fmtDate(tx.occurredAt)}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-semibold tabular-nums">{fmtMoney(tx.amount, tx.currency, hideAmounts)}</span>
                        <button
                          type="button"
                          className="secondary-btn !py-1 !px-2 !text-xs"
                          onClick={() => onRestoreTransaction(tx.id)}
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                        <button
                          type="button"
                          className="danger-btn !py-1 !px-2 !text-xs"
                          onClick={() => setPermDeleteTx(tx)}
                        >
                          <Trash2 size={12} /> Purge
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState text="Recycle Bin is empty." />
              )}
            </section>
          )}

          {/* PRIVACY & SECURITY GROUP */}
          {tab === "security" && (
            <section className="card p-5 space-y-4">
              <h2 className="font-semibold text-[var(--ink)]">Owner Authentication, Privacy & Security</h2>
              <button
                type="button"
                className="secondary-btn justify-between w-full sm:w-auto"
                onClick={() => onUpdateSettings({ privacyHideAmounts: !ownerSettings.privacyHideAmounts })}
              >
                <span>{ownerSettings.privacyHideAmounts ? "Amounts hidden globally" : "Amounts visible globally"}</span>
                {ownerSettings.privacyHideAmounts ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>

              <div className="rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] p-3.5 text-xs space-y-1.5">
                <div>
                  <span className="text-[var(--ink-muted)]">Owner Identity: </span>
                  <span className="font-semibold text-[var(--ink)]">
                    {remote ? `Authenticated (${ownerEmail || "Owner"})` : "Offline Local IndexedDB Mode"}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)]">Access Model: </span>
                  <span className="font-semibold text-[var(--ink)]">Single-owner private ledger (registration & multi-user routes blocked)</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {remote ? (
                  <button className="danger-btn" onClick={onSignOut}>
                    <LogOut size={14} /> Sign out
                  </button>
                ) : (
                  <Link href="/login" className="primary-btn">
                    <ShieldCheck size={14} /> Owner sign in
                  </Link>
                )}
              </div>
            </section>
          )}

          {/* NOTIFICATIONS GROUP */}
          {tab === "notifications" && (
            <section className="card p-5 space-y-4">
              <h2 className="font-semibold text-[var(--ink)]">Notification & Reminder Preferences</h2>
              <div className="space-y-2.5 text-xs">
                {(
                  [
                    { key: "paymentReminders", label: "Payment & Upcoming Bill Reminders" },
                    { key: "budgetAlerts", label: "Budget Threshold Alerts" },
                    { key: "lowBalanceAlerts", label: "Low Balance & Minimum Threshold Alerts" },
                    { key: "debtReminders", label: "Debt & Loan Due Date Reminders" },
                    { key: "fdMaturityAlerts", label: "Fixed Deposit Maturity Alerts" },
                  ] as const
                ).map((item) => (
                  <label key={item.key} className="flex items-center gap-2.5 text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={notifPrefs[item.key]}
                      onChange={(e) =>
                        onUpdateSettings({
                          notificationPreferences: { ...notifPrefs, [item.key]: e.target.checked },
                        })
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
                <label className="flex items-center gap-2.5 text-[var(--ink)] pt-2 border-t border-[var(--line)]">
                  <input
                    type="checkbox"
                    checked={ownerSettings.autoBackupReminders}
                    onChange={(e) => onUpdateSettings({ autoBackupReminders: e.target.checked })}
                  />
                  <span>Show periodic backup reminders</span>
                </label>
              </div>
            </section>
          )}
        </div>
      </div>

      {deleteLabelTarget && (
        <ConfirmDialog
          title={`Delete label "${deleteLabelTarget.name}"?`}
          message="Removes the label definition cleanly without deleting tagged transactions."
          confirmLabel="Delete Label"
          onCancel={() => setDeleteLabelTarget(null)}
          onConfirm={() => {
            onDeleteLabel(deleteLabelTarget.id);
            setDeleteLabelTarget(null);
          }}
        />
      )}

      {deleteRuleTarget && (
        <ConfirmDialog
          title={`Delete rule "${deleteRuleTarget.name}"?`}
          message="Removes this automatic categorization rule."
          confirmLabel="Delete Rule"
          onCancel={() => setDeleteRuleTarget(null)}
          onConfirm={() => {
            onDeleteRule(deleteRuleTarget.id);
            setDeleteRuleTarget(null);
          }}
        />
      )}

      {permDeleteTx && (
        <ConfirmDialog
          title={`Permanently delete "${permDeleteTx.description || permDeleteTx.category}"?`}
          message="This action cannot be undone and permanently erases this trashed transaction from your ledger."
          confirmLabel="Delete Permanently"
          onCancel={() => setPermDeleteTx(null)}
          onConfirm={() => {
            onPermanentDeleteTransaction(permDeleteTx.id);
            setPermDeleteTx(null);
          }}
        />
      )}
    </div>
  );
}
