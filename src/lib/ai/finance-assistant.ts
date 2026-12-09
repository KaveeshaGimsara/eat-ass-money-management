import { z } from "zod";
import { toLocalDateKey } from "@/lib/finance/formatters";
import { parseDelimited } from "@/lib/importers";

export type AiDestinationRoute =
  | "transaction_income"
  | "transaction_expense"
  | "transaction_update"
  | "transaction_delete"
  | "transfer"
  | "debt_loan_create"
  | "debt_loan_update"
  | "debt_loan_delete"
  | "debt_loan_payment"
  | "fixed_deposit_create"
  | "fixed_deposit_rate_update"
  | "fixed_deposit_update"
  | "fixed_deposit_delete"
  | "fd_interest_credit"
  | "account_create"
  | "account_update"
  | "account_delete"
  | "profile_create"
  | "profile_update"
  | "profile_delete"
  | "category_create"
  | "category_update"
  | "category_delete"
  | "budget_create"
  | "budget_update"
  | "budget_delete"
  | "bill_create"
  | "bill_update"
  | "bill_delete"
  | "subscription_create"
  | "subscription_update"
  | "subscription_delete"
  | "subscription_toggle"
  | "recurring_create"
  | "recurring_update"
  | "recurring_delete"
  | "recurring_toggle"
  | "person_create"
  | "person_update"
  | "person_delete"
  | "savings_goal_create"
  | "savings_goal_update"
  | "savings_goal_delete"
  | "investment_create"
  | "investment_update"
  | "investment_delete"
  | "warranty_create"
  | "warranty_update"
  | "warranty_delete"
  | "label_create"
  | "label_update"
  | "label_delete"
  | "shopping_item_add"
  | "template_create"
  | "template_delete";

export interface AiFinancialSummarySnapshot {
  currency: string;
  netWorth: number;
  income: number;
  expenses: number;
  cashFlow: number;
  accountCount: number;
  openDebtsTotal: number;
  openLoansTotal: number;
  topCategories?: Array<{ name: string; amount: number }>;
}

export interface AiPeriodMetrics {
  thisMonthIncome: number;
  thisMonthExpenses: number;
  lastMonthIncome: number;
  lastMonthExpenses: number;
  thisYearIncome: number;
  thisYearExpenses: number;
  thisYearSaved: number;
  thisMonthTopCategories?: Array<{ name: string; amount: number }>;
}

export interface AiConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AiContextSummary {
  activeProfileId?: string;
  profiles: Array<{ id: string; name: string; type: "personal" | "business"; baseCurrency: string }>;
  accounts: Array<{ id: string; profileId: string; name: string; bankName?: string | null; type: string; currency: string; balance?: number }>;
  categories: Array<{ id: string; profileId: string; name: string; kind: "income" | "expense"; parentId?: string | null }>;
  people: Array<{ id: string; name: string; relationship: string }>;
  financialSummary?: AiFinancialSummarySnapshot;
  periodMetrics?: AiPeriodMetrics;
  profileSummaries?: Array<{
    id: string;
    name: string;
    type: string;
    currency: string;
    netBalance: number;
    income: number;
    expenses: number;
  }>;
  budgets?: Array<{
    id: string;
    name: string;
    categoryName?: string;
    amount: number;
    currency: string;
    period: string;
  }>;
  upcomingBills?: Array<{
    id: string;
    name: string;
    amount: number;
    currency: string;
    dueDate: string;
    status: string;
  }>;
  subscriptions?: Array<{
    id: string;
    name: string;
    amount: number;
    currency: string;
    billingCycle: string;
    nextRenewalDate: string;
    isActive: boolean;
  }>;
  recurringTransactions?: Array<{
    id: string;
    description: string;
    amount: number;
    currency: string;
    frequency: string;
    kind: string;
  }>;
  fixedDeposits?: Array<{
    id: string;
    name: string;
    bankName: string;
    principal: number;
    rate: number;
    currency: string;
    maturityDate: string;
    estimatedInterest: number;
  }>;
  savingsGoals?: Array<{
    id: string;
    name: string;
    targetAmount: number;
    currentAmount: number;
    currency: string;
  }>;
  investments?: Array<{
    id: string;
    symbol: string;
    name: string;
    quantity: number;
    currentPrice: number;
    currency: string;
  }>;
  warranties?: Array<{
    id: string;
    productName: string;
    merchant?: string | null;
    purchasePrice: number;
    currency: string;
    expiryDate: string;
  }>;
  labels?: Array<{
    id: string;
    name: string;
    isProject: boolean;
  }>;
  obligations?: Array<{
    id?: string;
    personId?: string;
    personName: string;
    description?: string;
    direction: "debt" | "loan";
    outstanding: number;
    currency: string;
    dueDate?: string | null;
    status: string;
  }>;
  recentTransactions?: Array<{
    id: string;
    date: string;
    kind: "income" | "expense";
    amount: number;
    currency: string;
    category: string;
    description: string;
    profileName: string;
    accountName: string;
  }>;
  templates?: Array<{
    id: string;
    name: string;
    categoryName: string;
    amount?: number | null;
    kind: "income" | "expense";
  }>;
}

export const proposedAiActionSchema = z.object({
  actionId: z.string().optional(),
  destination: z.enum([
    "transaction_income",
    "transaction_expense",
    "transaction_update",
    "transaction_delete",
    "transfer",
    "debt_loan_create",
    "debt_loan_update",
    "debt_loan_delete",
    "debt_loan_payment",
    "fixed_deposit_create",
    "fixed_deposit_rate_update",
    "fixed_deposit_update",
    "fixed_deposit_delete",
    "fd_interest_credit",
    "account_create",
    "account_update",
    "account_delete",
    "profile_create",
    "profile_update",
    "profile_delete",
    "category_create",
    "category_update",
    "category_delete",
    "budget_create",
    "budget_update",
    "budget_delete",
    "bill_create",
    "bill_update",
    "bill_delete",
    "subscription_create",
    "subscription_update",
    "subscription_delete",
    "subscription_toggle",
    "recurring_create",
    "recurring_update",
    "recurring_delete",
    "recurring_toggle",
    "person_create",
    "person_update",
    "person_delete",
    "savings_goal_create",
    "savings_goal_update",
    "savings_goal_delete",
    "investment_create",
    "investment_update",
    "investment_delete",
    "warranty_create",
    "warranty_update",
    "warranty_delete",
    "label_create",
    "label_update",
    "label_delete",
    "shopping_item_add",
    "template_create",
    "template_delete",
  ]),
  summary: z.string(),
  targetModuleNav: z.string(),
  confidence: z.enum(["high", "medium", "low"]),
  needsClarification: z.boolean().default(false),
  isDestructiveBlocked: z.boolean().optional(),
  clarificationQuestion: z.string().optional(),
  clarificationOptions: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
  missingFields: z.array(z.string()).default([]),
  fields: z.object({
    targetId: z.string().optional(),
    targetLabel: z.string().optional(),
    newName: z.string().optional(),
    entityKind: z.string().optional(),
    operationKind: z.enum(["create", "update", "delete"]).optional(),
    amount: z.number().optional(),
    currency: z.string().optional(),
    date: z.string().optional(),
    profileId: z.string().optional(),
    profileName: z.string().optional(),
    accountId: z.string().optional(),
    accountName: z.string().optional(),
    destinationAccountId: z.string().optional(),
    destinationAccountName: z.string().optional(),
    categoryName: z.string().optional(),
    subcategoryName: z.string().optional(),
    personId: z.string().optional(),
    personName: z.string().optional(),
    loanOrDebtDirection: z.enum(["lent", "borrowed"]).optional(),
    annualInterestRate: z.number().optional(),
    tenureMonths: z.number().optional(),
    bankName: z.string().optional(),
    fixedDepositId: z.string().optional(),
    fixedDepositName: z.string().optional(),
    accountNameNew: z.string().optional(),
    accountTypeNew: z.string().optional(),
    profileNameNew: z.string().optional(),
    profileTypeNew: z.enum(["personal", "business"]).optional(),
    categoryKind: z.enum(["income", "expense"]).optional(),
    frequency: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly"]).optional(),
    templateName: z.string().optional(),
    description: z.string().optional(),
    payee: z.string().optional(),
    note: z.string().optional(),
    symbol: z.string().optional(),
    productName: z.string().optional(),
    merchant: z.string().optional(),
    warrantyMonths: z.number().optional(),
    labelName: z.string().optional(),
    isProject: z.boolean().optional(),
    markPaid: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }),
});

export type ProposedAiAction = z.infer<typeof proposedAiActionSchema>;

export interface AiSuggestedTemplateMatch {
  id: string;
  name: string;
  categoryName: string;
  amount: number | null;
  kind: "income" | "expense";
}

export interface AiCommandResponse {
  provider: "local-parser" | "openai" | "gemini";
  kind: "action" | "answer";
  proposal?: ProposedAiAction;
  answer?: string;
  model?: string;
  matchingTemplates?: AiSuggestedTemplateMatch[];
  suggestedTemplatePattern?: {
    name: string;
    categoryName: string;
    amount: number;
    kind: "income" | "expense";
    occurrences: number;
  };
  navigateFilter?: {
    nav: string;
    label: string;
    query?: string;
    category?: string;
  };
}

function extractAmountAndCurrency(raw: string, fallbackCurrency = "LKR"): { amount?: number; currency: string } {
  const m = raw.match(/(?:(LKR|USD|EUR|GBP|SGD|Rs\.?)\s*)?(\d[\d,]*(?:\.\d+)?)\s*(LKR|USD|EUR|GBP|SGD)?/i);
  if (!m) return { currency: fallbackCurrency };
  const amount = Number(m[2].replace(/,/g, ""));
  const rawCur = (m[1] || m[3] || fallbackCurrency).toUpperCase();
  const currency = rawCur.startsWith("RS") ? "LKR" : rawCur;
  return { amount: Number.isFinite(amount) && amount > 0 ? amount : undefined, currency };
}

function resolveDateString(raw: string): string {
  const low = raw.toLowerCase();
  if (low.includes("yesterday") || low.includes("ඊයේ") || low.includes("iye")) {
    return toLocalDateKey(new Date(Date.now() - 86_400_000));
  }
  const isoMatch = raw.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  return toLocalDateKey();
}

function isoDateIfExplicit(raw: string): string | undefined {
  const low = raw.toLowerCase();
  if (low.includes("yesterday") || low.includes("ඊයේ") || low.includes("iye")) {
    return toLocalDateKey(new Date(Date.now() - 86_400_000));
  }
  if (low.includes("today") || low.includes("අද") || /\bada\b/.test(low)) {
    return toLocalDateKey();
  }
  return raw.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
}

function findMatchingProfile(raw: string, ctx: AiContextSummary) {
  const low = raw.toLowerCase();
  for (const p of ctx.profiles) {
    if (low.includes(p.name.toLowerCase())) return p;
  }
  if (ctx.activeProfileId && ctx.activeProfileId !== "all") {
    return ctx.profiles.find((p) => p.id === ctx.activeProfileId) ?? ctx.profiles[0];
  }
  return ctx.profiles[0];
}

function findMatchingAccounts(raw: string, ctx: AiContextSummary, profileId?: string): Array<AiContextSummary["accounts"][number]> {
  const low = raw.toLowerCase();
  const scoped = profileId ? ctx.accounts.filter((a) => a.profileId === profileId) : ctx.accounts;
  const pool = scoped.length ? scoped : ctx.accounts;

  // Exact name or bankName match first
  const exact = pool.filter(
    (a) =>
      low.includes(a.name.toLowerCase()) ||
      (a.bankName ? low.includes(a.bankName.toLowerCase()) : false),
  );
  if (exact.length) return exact;

  // Common bank shorthand aliases (e.g. Commercial Bank <-> COM, People's Bank <-> PB)
  if (/\b(commercial\s+bank|combank|com\s+bank)\b/i.test(low)) {
    const com = pool.filter(
      (a) =>
        a.name.toLowerCase() === "com" ||
        a.name.toLowerCase().includes("commercial") ||
        (a.bankName ?? "").toLowerCase().includes("commercial"),
    );
    if (com.length) return com;
  }
  if (/\b(people'?s?\s+bank|pb\s+bank)\b/i.test(low)) {
    const pb = pool.filter(
      (a) =>
        a.name.toLowerCase() === "pb" ||
        a.name.toLowerCase().includes("people") ||
        (a.bankName ?? "").toLowerCase().includes("people"),
    );
    if (pb.length) return pb;
  }

  // Keyword type match ("cash", "bank", "savings", "card") + Sinhala/Singlish
  if (low.includes("cash") || low.includes("කෑෂ්") || low.includes("අතේ")) {
    return pool.filter((a) => a.type === "cash" || a.name.toLowerCase().includes("cash"));
  }
  if (low.includes("savings")) return pool.filter((a) => a.type === "savings" || a.name.toLowerCase().includes("saving"));
  if (low.includes("credit card") || low.includes("card")) return pool.filter((a) => a.type === "credit_card");
  if (low.includes("bank") || low.includes("බැංකු")) {
    return ctx.accounts.filter((a) => a.type === "bank" || a.type === "business_account" || a.name.toLowerCase().includes("bank"));
  }
  return [];
}

function guessCategoryFromText(
  raw: string,
  kind: "income" | "expense",
  categories: AiContextSummary["categories"],
): { categoryName: string; subcategoryName?: string; confidence: "high" | "medium" | "low" } {
  const low = raw.toLowerCase();

  // Keyword rules aligned with 13-group taxonomy
  const MAP: Array<{ kw: string[]; kind: "income" | "expense"; cat: string; sub?: string }> = [
    { kw: ["salary", "payroll", "paycheck", "පඩි", "වැටුප්", "padiya"], kind: "income", cat: "Salary" },
    { kw: ["freelance", "retainer", "client income", "revenue", "invoice"], kind: "income", cat: "Business Revenue" },
    { kw: ["dividend", "interest earned", "පොලී"], kind: "income", cat: "Bank Interest" },
    { kw: ["amazon", "online shop", "daraz"], kind: "expense", cat: "Shopping", sub: "Online Shopping" },
    { kw: ["dialog", "mobitel", "airtel", "mobile bill", "phone bill"], kind: "expense", cat: "Housing & Utilities", sub: "Mobile Bills" },
    { kw: ["internet", "fiber", "slt", "wifi", "ඉන්ටර්නෙට්"], kind: "expense", cat: "Housing & Utilities", sub: "Internet" },
    { kw: ["grocer", "supermarket", "keells", "cargills", "arpico", "බඩු"], kind: "expense", cat: "Food & Drinks", sub: "Groceries" },
    { kw: ["book", "bookstore", "textbook", "පොත්"], kind: "expense", cat: "Education", sub: "Books" },
    { kw: ["tuition", "course", "class", "පන්ති"], kind: "expense", cat: "Education", sub: "Tuition" },
    { kw: ["lunch", "dinner", "cafe", "coffee", "restaurant", "food", "කෑම", "තේ", "kema"], kind: "expense", cat: "Food & Drinks", sub: "Restaurants" },
    { kw: ["bus", "train", "බස්", "දුම්රිය"], kind: "expense", cat: "Transportation & Vehicle", sub: "Public Transit" },
    { kw: ["fuel", "petrol", "diesel", "තෙල්"], kind: "expense", cat: "Transportation & Vehicle", sub: "Fuel" },
    { kw: ["uber", "pickme", "taxi", "cab", "tuk"], kind: "expense", cat: "Transportation & Vehicle", sub: "Taxi & Ride Hailing" },
    { kw: ["doctor", "hospital", "pharmacy", "medicine", "health", "බෙහෙත්"], kind: "expense", cat: "Health & Personal Care", sub: "Medicine & Pharmacy" },
    { kw: ["electricity", "water", "utility", "bill", "විදුලි", "බිල්"], kind: "expense", cat: "Housing & Utilities", sub: "Electricity" },
    { kw: ["rent", "කුලී"], kind: "expense", cat: "Housing & Utilities", sub: "Rent" },
    { kw: ["cloth", "shirt", "shoes"], kind: "expense", cat: "Shopping", sub: "Clothing" },
    { kw: ["laptop", "electronics", "phone", "computer", "accessories"], kind: "expense", cat: "Shopping", sub: "Electronics & Tech" },
    { kw: ["software", "subscription", "saas", "cloud", "netflix", "spotify"], kind: "expense", cat: "Business & Work", sub: "Software Subscriptions" },
  ];

  for (const rule of MAP) {
    if (rule.kind === kind && rule.kw.some((k) => low.includes(k))) {
      return { categoryName: rule.sub ?? rule.cat, subcategoryName: rule.sub ? rule.cat : undefined, confidence: "high" };
    }
  }

  for (const cat of categories) {
    if (cat.kind === kind && low.includes(cat.name.toLowerCase())) {
      return { categoryName: cat.name, confidence: "high" };
    }
  }

  return { categoryName: kind === "income" ? "Other Income" : "Uncategorised", confidence: "low" };
}

function matchNamedCandidates<T extends { id: string }>(
  items: T[],
  labelOf: (item: T) => string,
  rawText: string,
  resolvedTargetId?: string,
): { exact?: T; candidates: T[] } {
  if (resolvedTargetId) {
    const picked = items.find((i) => i.id === resolvedTargetId);
    if (picked) return { exact: picked, candidates: [picked] };
  }
  const low = rawText.toLowerCase();
  const exactMatches = items.filter((item) => {
    const lbl = labelOf(item).trim().toLowerCase();
    return lbl.length >= 2 && (low.includes(lbl) || low.includes(item.id.toLowerCase()));
  });
  if (exactMatches.length === 1) return { exact: exactMatches[0], candidates: exactMatches };
  if (exactMatches.length > 1) {
    // Prefer longest exact label match if one clearly dominates
    const sorted = [...exactMatches].sort((a, b) => labelOf(b).length - labelOf(a).length);
    if (labelOf(sorted[0]).length > labelOf(sorted[1]).length) {
      return { exact: sorted[0], candidates: [sorted[0]] };
    }
    return { candidates: sorted.slice(0, 6) };
  }
  return { candidates: [] };
}

function matchTransactionCandidates(
  rawText: string,
  ctx: AiContextSummary,
  resolvedTargetId?: string,
) {
  const txs = ctx.recentTransactions ?? [];
  if (resolvedTargetId) {
    const picked = txs.find((t) => t.id === resolvedTargetId);
    if (picked) return { exact: picked, candidates: [picked] };
  }
  const low = rawText.toLowerCase();
  if (/\b(last|latest|most recent|newest)\b/i.test(low) && txs.length > 0) {
    return { exact: txs[0], candidates: [txs[0]] };
  }

  // Filter by ID, amount, account, category, description tokens
  const idMatch = txs.find((t) => low.includes(t.id.toLowerCase()));
  if (idMatch) return { exact: idMatch, candidates: [idMatch] };

  const numMatches = Array.from(rawText.matchAll(/\b(\d[\d,]*(?:\.\d+)?)\b/g)).map((m) =>
    Number(m[1].replace(/,/g, "")),
  );
  const stopWords = new Set([
    "delete", "remove", "edit", "update", "change", "modify", "set", "transaction", "tx",
    "expense", "income", "entry", "record", "from", "to", "for", "with", "amount", "the", "my",
    "category", "account", "description", "note", "payee", "date", "lkr", "usd",
  ]);
  const tokens = low
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w) && !/^\d+$/.test(w));

  const scored = txs
    .map((t) => {
      let score = 0;
      const hay = `${t.description} ${t.category} ${t.accountName} ${t.profileName} ${t.date}`.toLowerCase();
      if (numMatches.includes(t.amount)) score += 3;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      return { t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (!scored.length) return { candidates: [] };
  if (scored.length === 1 || scored[0].score > scored[1].score + 1) {
    return { exact: scored[0].t, candidates: [scored[0].t] };
  }
  return { candidates: scored.slice(0, 6).map((x) => x.t) };
}

/**
 * Deterministic natural-language parser supporting all prompt examples and full CRUD routing destinations.
 * Never fabricates missing data; flags ambiguity when multiple candidates match and blocks bulk wipes.
 */
export function parseFinancialCommandLocally(
  rawInstruction: string,
  ctx: AiContextSummary,
  resolvedAccountId?: string,
  resolvedDestAccountId?: string,
  resolvedTargetId?: string,
): ProposedAiAction {
  const text = rawInstruction.trim();
  const low = text.toLowerCase();
  const prof = findMatchingProfile(text, ctx);
  const { amount, currency } = extractAmountAndCurrency(text, prof?.baseCurrency ?? "LKR");
  const date = resolveDateString(text);
  const effectiveTargetId = resolvedTargetId ?? resolvedAccountId;

  // 0. Guard bulk/mass destructive instructions (individual deletions are allowed with confirmation)
  if (
    /\b(wipe|purge|destroy)\b/i.test(low) ||
    /\b(delete|erase|remove|drop)\s+(all|every|everything|entire)\b/i.test(low) ||
    /\bdrop\s+table\b/i.test(low)
  ) {
    return {
      destination: "transaction_expense",
      targetModuleNav: "transactions",
      confidence: "low",
      summary: "Bulk destructive wipes require manual review in the ledger or Recycle Bin.",
      needsClarification: true,
      isDestructiveBlocked: true,
      clarificationQuestion:
        "Bulk deletions cannot be triggered directly from natural-language commands. Specify one specific record to delete, or use the Recycle Bin.",
      missingFields: ["manualConfirmation"],
      fields: { description: text },
    };
  }

  // 0a-2: Pause or resume subscription / recurring payment
  if (/^\s*(pause|resume|enable|disable)\b/i.test(low)) {
    const nextActive = /^\s*(resume|enable)\b/i.test(low);
    if (ctx.subscriptions?.length) {
      const subMatch = matchNamedCandidates(ctx.subscriptions, (sub) => sub.name, text, effectiveTargetId);
      if (subMatch.exact) {
        return {
          destination: "subscription_toggle",
          targetModuleNav: "planned",
          confidence: "high",
          summary: `${nextActive ? "Resume" : "Pause"} subscription "${subMatch.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: {
            targetId: subMatch.exact.id,
            targetLabel: subMatch.exact.name,
            isActive: nextActive,
            operationKind: "update",
          },
        };
      }
    }
    if (ctx.recurringTransactions?.length) {
      const recMatch = matchNamedCandidates(ctx.recurringTransactions, (r) => r.description, text, effectiveTargetId);
      if (recMatch.exact) {
        return {
          destination: "recurring_toggle",
          targetModuleNav: "planned",
          confidence: "high",
          summary: `${nextActive ? "Resume" : "Pause"} recurring rule "${recMatch.exact.description}"`,
          needsClarification: false,
          missingFields: [],
          fields: {
            targetId: recMatch.exact.id,
            targetLabel: recMatch.exact.description,
            isActive: nextActive,
            operationKind: "update",
          },
        };
      }
    }
  }

  // 0a-3: Record actual FD / bank interest credited
  if (/(record|credit|log|add)\s+.*?\b(fd|fixed\s+deposit|bank|savings)?\s*interest\b/i.test(low) && !/\bupdate\b|\bchange\b|\bset\b|\bcreate\s+(?:a\s+)?(?:new\s+)?(?:fixed\s+deposit|fd)\b/i.test(low)) {
    const matchedAccounts = resolvedAccountId
      ? ctx.accounts.filter((a) => a.id === resolvedAccountId)
      : findMatchingAccounts(text, ctx, prof?.id);
    const targetAcc = matchedAccounts[0] ?? ctx.accounts.find((a) => a.type === "bank" || a.type === "savings") ?? ctx.accounts[0];
    return {
      destination: "fd_interest_credit",
      targetModuleNav: "accounts",
      confidence: amount && targetAcc ? "high" : "medium",
      summary: `Record ${currency} ${amount ?? "?"} interest credited to ${targetAcc?.name ?? "account"}`,
      needsClarification: matchedAccounts.length > 1 && !resolvedAccountId,
      clarificationQuestion: matchedAccounts.length > 1 && !resolvedAccountId ? "Which account received this interest?" : undefined,
      clarificationOptions: matchedAccounts.length > 1 && !resolvedAccountId ? matchedAccounts.map((a) => ({ id: a.id, label: `${a.name} (${a.currency})` })) : undefined,
      missingFields: [...(!amount ? ["amount"] : []), ...(!targetAcc ? ["account"] : [])],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        accountId: targetAcc?.id,
        accountName: targetAcc?.name,
        amount,
        currency: targetAcc?.currency ?? currency,
        date,
        description: text,
      },
    };
  }

  // 0a. Warranty & Label creation
  if (/(add|create|log)\s+(?:.*?\b)?warranty\b/i.test(low)) {
    const monthsMatch = text.match(/(\d+)\s*(?:month|months|mos|m)\b/i);
    const warrantyMonths = monthsMatch ? Number(monthsMatch[1]) : 12;
    const priceText = monthsMatch ? text.replace(monthsMatch[0], " ") : text;
    const priceExtract = extractAmountAndCurrency(priceText, prof?.baseCurrency ?? "LKR");
    const prodMatch = text.match(/for\s+([^,0-9]+?)(?:\s+(?:at|from|worth|price|\d)|$)/i);
    const productName = prodMatch?.[1]?.trim() || "Protected Item";
    return {
      destination: "warranty_create",
      targetModuleNav: "settings",
      confidence: productName !== "Protected Item" ? "high" : "medium",
      summary: `Add ${warrantyMonths}-month warranty for "${productName}"${priceExtract.amount ? ` (${priceExtract.currency} ${priceExtract.amount})` : ""}`,
      needsClarification: false,
      missingFields: [],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount: priceExtract.amount ?? 0,
        currency: priceExtract.currency,
        date,
        productName,
        warrantyMonths,
        description: text,
      },
    };
  }

  if (/(add|create)\s+(a\s+)?(new\s+)?(label|tag|project)\b/i.test(low)) {
    const named = text.match(/(?:label|tag|project)\s+(?:named|called)?\s*["']?([^"'.]+)["']?/i);
    const labelName = named?.[1]?.trim() || "";
    const isProject = low.includes("project");
    return {
      destination: "label_create",
      targetModuleNav: "settings",
      confidence: labelName ? "high" : "medium",
      summary: `Create ${isProject ? "project " : ""}label "${labelName || "New Label"}"`,
      needsClarification: false,
      missingFields: labelName ? [] : ["labelName"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        labelName,
        isProject,
        description: text,
      },
    };
  }

  // 0a-edit/delete: Targeted DELETE actions (single identified entity, always requires Confirm & Delete)
  const isDeleteVerb = /^\s*(?:please\s+|can\s+you\s+)?(delete|remove)\b/i.test(low) || /\b(delete|remove)\s+(?:the\s+|this\s+)?(transaction|category|account|profile|budget|bill|subscription|recurring|person|contact|loan|debt|warranty|label|goal|investment|template|fixed\s+deposit|\bfd\b)\b/i.test(low);
  if (isDeleteVerb) {
    if (/\bcategory\b/i.test(low)) {
      const match = matchNamedCandidates(ctx.categories, (c) => c.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "category_delete",
          targetModuleNav: "categories",
          confidence: "high",
          summary: `Delete category "${match.exact.name}" (${match.exact.kind})`,
          needsClarification: false,
          missingFields: [],
          fields: {
            targetId: match.exact.id,
            targetLabel: match.exact.name,
            categoryName: match.exact.name,
            categoryKind: match.exact.kind,
            profileId: match.exact.profileId,
            operationKind: "delete",
          },
        };
      }
      return {
        destination: "category_delete",
        targetModuleNav: "categories",
        confidence: "low",
        summary: "Select category to delete",
        needsClarification: true,
        clarificationQuestion: match.candidates.length
          ? "Multiple categories matched. Which category should be deleted?"
          : "Which category would you like to delete?",
        clarificationOptions: (match.candidates.length ? match.candidates : ctx.categories.slice(0, 8)).map((c) => ({
          id: c.id,
          label: `${c.name} (${c.kind})`,
        })),
        missingFields: ["category"],
        fields: { description: text, operationKind: "delete" },
      };
    }

    if (/\baccount\b/i.test(low)) {
      const match = matchNamedCandidates(ctx.accounts, (a) => a.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "account_delete",
          targetModuleNav: "accounts",
          confidence: "high",
          summary: `Delete account "${match.exact.name}" (${match.exact.currency})`,
          needsClarification: false,
          missingFields: [],
          fields: {
            targetId: match.exact.id,
            accountId: match.exact.id,
            accountName: match.exact.name,
            targetLabel: match.exact.name,
            profileId: match.exact.profileId,
            operationKind: "delete",
          },
        };
      }
      return {
        destination: "account_delete",
        targetModuleNav: "accounts",
        confidence: "low",
        summary: "Select account to delete",
        needsClarification: true,
        clarificationQuestion: "Which account would you like to delete?",
        clarificationOptions: (match.candidates.length ? match.candidates : ctx.accounts).map((a) => ({
          id: a.id,
          label: `${a.name} (${a.currency})`,
        })),
        missingFields: ["account"],
        fields: { description: text, operationKind: "delete" },
      };
    }

    if (/\bprofile\b/i.test(low)) {
      const match = matchNamedCandidates(ctx.profiles, (p) => p.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "profile_delete",
          targetModuleNav: "settings",
          confidence: "high",
          summary: `Delete financial profile "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, profileId: match.exact.id, profileName: match.exact.name, targetLabel: match.exact.name, operationKind: "delete" },
        };
      }
    }

    if (/\bbudget\b/i.test(low) && ctx.budgets?.length) {
      const match = matchNamedCandidates(ctx.budgets, (b) => b.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "budget_delete",
          targetModuleNav: "budgets",
          confidence: "high",
          summary: `Delete budget "${match.exact.name}" (${match.exact.currency} ${match.exact.amount})`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.name, amount: match.exact.amount, currency: match.exact.currency, operationKind: "delete" },
        };
      }
    }

    if (/\bwarranty\b/i.test(low) && ctx.warranties?.length) {
      const match = matchNamedCandidates(ctx.warranties, (w) => w.productName, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "warranty_delete",
          targetModuleNav: "settings",
          confidence: "high",
          summary: `Delete warranty "${match.exact.productName}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.productName, productName: match.exact.productName, operationKind: "delete" },
        };
      }
    }

    if (/\b(label|tag)\b/i.test(low) && ctx.labels?.length) {
      const match = matchNamedCandidates(ctx.labels, (l) => l.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "label_delete",
          targetModuleNav: "settings",
          confidence: "high",
          summary: `Delete label "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.name, labelName: match.exact.name, operationKind: "delete" },
        };
      }
    }

    if (/\b(bill)\b/i.test(low) && ctx.upcomingBills?.length) {
      const match = matchNamedCandidates(ctx.upcomingBills, (b) => b.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "bill_delete",
          targetModuleNav: "planned",
          confidence: "high",
          summary: `Delete bill "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.name, operationKind: "delete" },
        };
      }
    }

    if (/\b(subscription)\b/i.test(low) && ctx.subscriptions?.length) {
      const match = matchNamedCandidates(ctx.subscriptions, (s) => s.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "subscription_delete",
          targetModuleNav: "planned",
          confidence: "high",
          summary: `Delete subscription "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.name, operationKind: "delete" },
        };
      }
    }

    if (/\b(fixed\s+deposit|\bfd\b)\b/i.test(low) && ctx.fixedDeposits?.length) {
      const match = matchNamedCandidates(ctx.fixedDeposits, (f) => `${f.name} ${f.bankName}`, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "fixed_deposit_delete",
          targetModuleNav: "investments",
          confidence: "high",
          summary: `Delete fixed deposit "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.name, operationKind: "delete" },
        };
      }
    }

    if (/\b(savings\s+goal|goal)\b/i.test(low) && ctx.savingsGoals?.length) {
      const match = matchNamedCandidates(ctx.savingsGoals, (g) => g.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "savings_goal_delete",
          targetModuleNav: "savings",
          confidence: "high",
          summary: `Delete savings goal "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.name, operationKind: "delete" },
        };
      }
    }

    if (/\b(person|contact)\b/i.test(low)) {
      const match = matchNamedCandidates(ctx.people, (p) => p.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "person_delete",
          targetModuleNav: "people",
          confidence: "high",
          summary: `Delete contact "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, personId: match.exact.id, personName: match.exact.name, targetLabel: match.exact.name, operationKind: "delete" },
        };
      }
    }

    if (/\b(loan|debt)\b/i.test(low) && ctx.obligations?.length) {
      const obsWithId = ctx.obligations.filter((o): o is typeof o & { id: string } => Boolean(o.id));
      const match = matchNamedCandidates(obsWithId, (o) => `${o.personName} ${o.description ?? ""}`, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "debt_loan_delete",
          targetModuleNav: "loans",
          confidence: "high",
          summary: `Delete ${match.exact.direction} involving ${match.exact.personName} (${match.exact.currency} ${match.exact.outstanding})`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, personName: match.exact.personName, entityKind: match.exact.direction, targetLabel: match.exact.personName, operationKind: "delete" },
        };
      }
    }

    if (/\btemplate\b/i.test(low) && ctx.templates?.length) {
      const match = matchNamedCandidates(ctx.templates, (t) => t.name, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "template_delete",
          targetModuleNav: "settings",
          confidence: "high",
          summary: `Delete quick template "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, targetLabel: match.exact.name, templateName: match.exact.name, operationKind: "delete" },
        };
      }
    }

    // Default delete -> Transaction deletion (soft delete to Recycle Bin)
    const txMatch = matchTransactionCandidates(text, ctx, effectiveTargetId);
    if (txMatch.exact) {
      return {
        destination: "transaction_delete",
        targetModuleNav: "transactions",
        confidence: "high",
        summary: `Delete transaction "${txMatch.exact.description}" (${txMatch.exact.currency} ${txMatch.exact.amount} on ${txMatch.exact.date})`,
        needsClarification: false,
        missingFields: [],
        fields: {
          targetId: txMatch.exact.id,
          targetLabel: txMatch.exact.description,
          amount: txMatch.exact.amount,
          currency: txMatch.exact.currency,
          date: txMatch.exact.date,
          categoryName: txMatch.exact.category,
          accountName: txMatch.exact.accountName,
          description: txMatch.exact.description,
          operationKind: "delete",
        },
      };
    }
    return {
      destination: "transaction_delete",
      targetModuleNav: "transactions",
      confidence: "low",
      summary: "Select the transaction to delete",
      needsClarification: true,
      clarificationQuestion: txMatch.candidates.length
        ? "Multiple recent transactions matched. Select the exact transaction to delete:"
        : "I couldn't uniquely identify that record. Pick a recent transaction or specify its description/amount:",
      clarificationOptions: (txMatch.candidates.length ? txMatch.candidates : (ctx.recentTransactions ?? []).slice(0, 6)).map((t) => ({
        id: t.id,
        label: `${t.date} · ${t.description} (${t.currency} ${t.amount})`,
      })),
      missingFields: ["targetTransaction"],
      fields: { description: text, operationKind: "delete" },
    };
  }

  // 0b-edit: Targeted EDIT / UPDATE actions (excluding FD rate update handled separately below)
  const isEditVerb =
    /\b(edit|modify|rename|update|change|mark\s+.+\s+paid)\b/i.test(low) &&
    !/(fd|fixed\s+deposit).*?(rate|interest)/i.test(low);
  if (isEditVerb) {
    const renameMatch = text.match(/\bto\s+["']?([^"']+)["']?$/i);
    const extractedNewName = renameMatch?.[1]?.trim();

    if (/\bcategory\b/i.test(low)) {
      const match = matchNamedCandidates(ctx.categories, (c) => c.name, text.replace(/\bto\s+.*$/i, ""), effectiveTargetId);
      if (match.exact) {
        return {
          destination: "category_update",
          targetModuleNav: "categories",
          confidence: extractedNewName ? "high" : "medium",
          summary: `Update category "${match.exact.name}"${extractedNewName ? ` → "${extractedNewName}"` : ""}`,
          needsClarification: false,
          missingFields: extractedNewName ? [] : ["newName"],
          fields: {
            targetId: match.exact.id,
            targetLabel: match.exact.name,
            categoryName: extractedNewName || match.exact.name,
            newName: extractedNewName,
            categoryKind: match.exact.kind,
            profileId: match.exact.profileId,
            operationKind: "update",
          },
        };
      }
    }

    if (/\baccount\b/i.test(low)) {
      const match = matchNamedCandidates(ctx.accounts, (a) => a.name, text.replace(/\bto\s+.*$/i, ""), effectiveTargetId);
      if (match.exact) {
        return {
          destination: "account_update",
          targetModuleNav: "accounts",
          confidence: "high",
          summary: `Update account "${match.exact.name}"${extractedNewName && !amount ? ` → "${extractedNewName}"` : ""}`,
          needsClarification: false,
          missingFields: [],
          fields: {
            targetId: match.exact.id,
            accountId: match.exact.id,
            accountName: match.exact.name,
            targetLabel: match.exact.name,
            newName: !amount ? extractedNewName : undefined,
            amount,
            profileId: match.exact.profileId,
            operationKind: "update",
          },
        };
      }
    }

    if (/\bbudget\b/i.test(low) && ctx.budgets?.length) {
      const match = matchNamedCandidates(ctx.budgets, (b) => `${b.name} ${b.categoryName ?? ""}`, text, effectiveTargetId);
      if (match.exact) {
        return {
          destination: "budget_update",
          targetModuleNav: "budgets",
          confidence: amount ? "high" : "medium",
          summary: `Update budget "${match.exact.name}"${amount ? ` to ${match.exact.currency} ${amount}` : ""}`,
          needsClarification: false,
          missingFields: amount || extractedNewName ? [] : ["amount"],
          fields: {
            targetId: match.exact.id,
            targetLabel: match.exact.name,
            amount,
            currency: match.exact.currency,
            newName: !amount ? extractedNewName : undefined,
            operationKind: "update",
          },
        };
      }
    }

    if (/\bbill\b/i.test(low) && ctx.upcomingBills?.length) {
      const match = matchNamedCandidates(ctx.upcomingBills, (b) => b.name, text, effectiveTargetId);
      if (match.exact) {
        const markPaid = /\bpaid\b/i.test(low);
        return {
          destination: "bill_update",
          targetModuleNav: "planned",
          confidence: "high",
          summary: markPaid ? `Mark bill "${match.exact.name}" as paid` : `Update bill "${match.exact.name}"`,
          needsClarification: false,
          missingFields: [],
          fields: {
            targetId: match.exact.id,
            targetLabel: match.exact.name,
            amount: amount ?? match.exact.amount,
            date: isoDateIfExplicit(text) ?? match.exact.dueDate,
            markPaid,
            operationKind: "update",
          },
        };
      }
    }

    if (/\bwarranty\b/i.test(low) && ctx.warranties?.length) {
      const match = matchNamedCandidates(ctx.warranties, (w) => w.productName, text, effectiveTargetId);
      if (match.exact) {
        const monthsMatch = text.match(/(\d+)\s*(?:month|months|mos|m)\b/i);
        return {
          destination: "warranty_update",
          targetModuleNav: "settings",
          confidence: "high",
          summary: `Update warranty "${match.exact.productName}"`,
          needsClarification: false,
          missingFields: [],
          fields: {
            targetId: match.exact.id,
            targetLabel: match.exact.productName,
            productName: match.exact.productName,
            warrantyMonths: monthsMatch ? Number(monthsMatch[1]) : undefined,
            operationKind: "update",
          },
        };
      }
    }

    if (/\b(label|tag)\b/i.test(low) && ctx.labels?.length) {
      const match = matchNamedCandidates(ctx.labels, (l) => l.name, text.replace(/\bto\s+.*$/i, ""), effectiveTargetId);
      if (match.exact) {
        return {
          destination: "label_update",
          targetModuleNav: "settings",
          confidence: extractedNewName ? "high" : "medium",
          summary: `Rename label "${match.exact.name}"${extractedNewName ? ` → "${extractedNewName}"` : ""}`,
          needsClarification: false,
          missingFields: extractedNewName ? [] : ["newName"],
          fields: {
            targetId: match.exact.id,
            targetLabel: match.exact.name,
            newName: extractedNewName,
            labelName: extractedNewName || match.exact.name,
            operationKind: "update",
          },
        };
      }
    }

    if (/\b(person|contact)\b/i.test(low)) {
      const match = matchNamedCandidates(ctx.people, (p) => p.name, text.replace(/\bto\s+.*$/i, ""), effectiveTargetId);
      if (match.exact) {
        return {
          destination: "person_update",
          targetModuleNav: "people",
          confidence: extractedNewName ? "high" : "medium",
          summary: `Update contact "${match.exact.name}"${extractedNewName ? ` → "${extractedNewName}"` : ""}`,
          needsClarification: false,
          missingFields: [],
          fields: { targetId: match.exact.id, personId: match.exact.id, targetLabel: match.exact.name, newName: extractedNewName, personName: extractedNewName || match.exact.name, operationKind: "update" },
        };
      }
    }

    // Default edit -> Transaction update
    const txMatch = matchTransactionCandidates(text, ctx, effectiveTargetId);
    if (txMatch.exact) {
      // If prompt specifies "to <amount>" extract new amount cleanly (avoid picking old amount first)
      const explicitToAmtMatch = text.match(/\b(?:to|=)\s*(?:LKR|USD|EUR|GBP|Rs\.?)?\s*(\d[\d,]*(?:\.\d+)?)\b/i);
      const nextAmt = explicitToAmtMatch ? Number(explicitToAmtMatch[1].replace(/,/g, "")) : amount;
      const explicitCat = ctx.categories.find((c) => c.kind === txMatch.exact!.kind && low.includes(c.name.toLowerCase()));
      const explicitDesc = text.match(/\b(?:description|note|payee)\s+(?:to|=)\s+["']?([^"']+)["']?$/i)?.[1]?.trim();

      return {
        destination: "transaction_update",
        targetModuleNav: "transactions",
        confidence: "high",
        summary: `Edit transaction "${txMatch.exact.description}" (${txMatch.exact.currency} ${txMatch.exact.amount} → ${nextAmt ?? txMatch.exact.amount})`,
        needsClarification: false,
        missingFields: [],
        fields: {
          targetId: txMatch.exact.id,
          targetLabel: txMatch.exact.description,
          amount: nextAmt ?? txMatch.exact.amount,
          currency: txMatch.exact.currency,
          date: isoDateIfExplicit(text) ?? txMatch.exact.date,
          categoryName: explicitCat?.name ?? txMatch.exact.category,
          categoryKind: txMatch.exact.kind,
          description: explicitDesc ?? txMatch.exact.description,
          operationKind: "update",
        },
      };
    }

    return {
      destination: "transaction_update",
      targetModuleNav: "transactions",
      confidence: "low",
      summary: "Select the transaction to edit",
      needsClarification: true,
      clarificationQuestion: txMatch.candidates.length
        ? "Multiple transactions matched. Select the one you want to edit:"
        : "Which transaction or item would you like to edit?",
      clarificationOptions: (txMatch.candidates.length ? txMatch.candidates : (ctx.recentTransactions ?? []).slice(0, 6)).map((t) => ({
        id: t.id,
        label: `${t.date} · ${t.description} (${t.currency} ${t.amount})`,
      })),
      missingFields: ["targetTransaction"],
      fields: { amount, description: text, operationKind: "update" },
    };
  }

  // 0b. Quick Template creation ("create a quick template for it", etc.)
  if (/(create|add|save)\s+(a\s+)?(quick\s+)?template\b/i.test(low)) {
    const isIncomeTpl = /\b(salary|income|revenue)\b/i.test(low);
    const kindTpl: "income" | "expense" = isIncomeTpl ? "income" : "expense";
    const catGuess = guessCategoryFromText(text, kindTpl, ctx.categories);
    const matchedAccounts = resolvedAccountId
      ? ctx.accounts.filter((a) => a.id === resolvedAccountId)
      : findMatchingAccounts(text, ctx, prof?.id);
    const acc = matchedAccounts[0] ?? ctx.accounts.find((a) => a.profileId === prof?.id) ?? ctx.accounts[0];
    const tplNameMatch = text.match(/template\s+(?:for|named|called)?\s*["']?([a-zA-Z0-9 &_-]+)["']?/i);
    const tplName = tplNameMatch?.[1]?.trim() || `${catGuess.categoryName} Template`;
    return {
      destination: "template_create",
      targetModuleNav: "settings",
      confidence: "high",
      summary: `Create Quick Template "${tplName}" (${catGuess.categoryName}${amount ? ` · ${currency} ${amount}` : ""})`,
      needsClarification: false,
      missingFields: [],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        accountId: acc?.id,
        accountName: acc?.name,
        amount,
        currency: acc?.currency ?? currency,
        categoryName: catGuess.categoryName,
        categoryKind: kindTpl,
        templateName: tplName,
        description: text,
      },
    };
  }

  // 0c. Financial Profile creation
  if (/(add|create|open)\s+(a\s+)?(new\s+)?(business\s+|personal\s+)?profile\b/i.test(text)) {
    const named = text.match(/profile\s+(?:named|called)?\s*["']?([a-zA-Z0-9 &_-]+)["']?/i);
    const pName = named?.[1]?.trim() || "";
    const pType: "personal" | "business" = low.includes("personal") ? "personal" : "business";
    return {
      destination: "profile_create",
      targetModuleNav: "settings",
      confidence: pName ? "high" : "medium",
      summary: `Create ${pType} profile "${pName || "New Profile"}"`,
      needsClarification: false,
      missingFields: pName ? [] : ["profileName"],
      fields: {
        profileNameNew: pName,
        profileTypeNew: pType,
        currency,
        description: text,
      },
    };
  }

  // 0d. Shopping list item
  if (/(shopping\s+list|add\s+to\s+shopping|shopping\s+item)/i.test(low)) {
    const itemName = text.replace(/^(add\s+)?(to\s+)?shopping\s*(list|item)?\s*[:-]?\s*/i, "").trim() || text;
    return {
      destination: "shopping_item_add",
      targetModuleNav: "shopping",
      confidence: "high",
      summary: `Add "${itemName}" to Shopping List${amount ? ` (${currency} ${amount})` : ""}`,
      needsClarification: false,
      missingFields: [],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount,
        currency,
        description: itemName,
      },
    };
  }

  // 1a. Fixed Deposit interest rate update
  if (/(update|change|set)\s+.*?(fd|fixed\s+deposit).*?(rate|interest)/i.test(low)) {
    const rateMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const annualInterestRate = rateMatch ? Number(rateMatch[1]) : undefined;
    const fds = ctx.fixedDeposits ?? [];
    const matchedFd = fds.find(
      (f) => low.includes(f.name.toLowerCase()) || low.includes(f.bankName.toLowerCase()),
    );
    const targetFd = matchedFd ?? (fds.length === 1 ? fds[0] : undefined);
    const ambiguousFd = !matchedFd && fds.length > 1;
    const missing: string[] = [];
    if (annualInterestRate == null) missing.push("annualInterestRate");
    if (!targetFd && !ambiguousFd) missing.push("fixedDeposit");

    return {
      destination: "fixed_deposit_rate_update",
      targetModuleNav: "investments",
      confidence: ambiguousFd || missing.length ? "medium" : "high",
      summary: `Update FD${targetFd ? ` "${targetFd.name}"` : ""} rate to ${annualInterestRate ?? "?"}% effective ${date}`,
      needsClarification: ambiguousFd,
      clarificationQuestion: ambiguousFd ? "Multiple fixed deposits found. Which FD rate should be updated?" : undefined,
      clarificationOptions: ambiguousFd
        ? fds.map((f) => ({ id: f.id, label: `${f.name} (${f.bankName} · ${f.rate}%)` }))
        : undefined,
      missingFields: missing,
      fields: {
        fixedDepositId: targetFd?.id,
        fixedDepositName: targetFd?.name,
        annualInterestRate,
        date,
        profileId: prof?.id,
        profileName: prof?.name,
        description: text,
      },
    };
  }

  // 1b. Fixed Deposit creation
  if (low.includes("fixed deposit") || low.includes("recurring deposit") || /\bfd\b/.test(low)) {
    const rateMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const tenureMatch = text.match(/(\d+)\s*(?:month|months|mo)\b/i);
    const annualInterestRate = rateMatch ? Number(rateMatch[1]) : undefined;
    const tenureMonths = tenureMatch ? Number(tenureMatch[1]) : 12;
    const missingFields: string[] = [];
    if (!amount) missingFields.push("principalAmount");
    if (annualInterestRate == null) missingFields.push("annualInterestRate");

    return {
      destination: "fixed_deposit_create",
      targetModuleNav: "investments",
      confidence: missingFields.length ? "medium" : "high",
      summary: `Create Fixed Deposit of ${currency} ${amount ?? "?"} at ${annualInterestRate ?? "?"}% for ${tenureMonths} months`,
      needsClarification: false,
      missingFields,
      fields: {
        amount,
        currency,
        date,
        profileId: prof?.id,
        profileName: prof?.name,
        annualInterestRate,
        tenureMonths,
        bankName: "Bank",
        description: text,
      },
    };
  }

  // 2. Create New Account
  if (/(add|create|open)\s+(a\s+)?(new\s+)?(business\s+|bank\s+|cash\s+|savings\s+)?account\b/i.test(text)) {
    const nameMatch = text.match(/named\s+["']?([^"'.]+)["']?/i) || text.match(/called\s+["']?([^"'.]+)["']?/i);
    const accountNameNew = nameMatch ? nameMatch[1].trim() : "";
    const accountTypeNew = low.includes("business")
      ? "business_account"
      : low.includes("cash")
        ? "cash"
        : low.includes("savings")
          ? "savings"
          : "bank";
    return {
      destination: "account_create",
      targetModuleNav: "accounts",
      confidence: accountNameNew ? "high" : "medium",
      summary: `Create ${accountTypeNew.replace("_", " ")} "${accountNameNew || "New Account"}" in ${prof?.name ?? "Personal"}`,
      needsClarification: false,
      missingFields: accountNameNew ? [] : ["accountName"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        currency,
        accountNameNew,
        accountTypeNew,
        amount: amount ?? 0,
      },
    };
  }

  // 3. Create Category / Budget / Bill / Contact / Goal / Investment
  if (/(add|create)\s+(a\s+)?(new\s+)?category\b/i.test(text)) {
    const named = text.match(/category\s+(?:named|called)?\s*["']?([a-zA-Z0-9 &_-]+)["']?/i);
    const catName = named?.[1]?.trim() || "";
    return {
      destination: "category_create",
      targetModuleNav: "categories",
      confidence: catName ? "high" : "medium",
      summary: `Create ${low.includes("income") ? "income" : "expense"} category "${catName || "Custom"}"`,
      needsClarification: false,
      missingFields: catName ? [] : ["categoryName"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        categoryName: catName,
        categoryKind: low.includes("income") ? "income" : "expense",
      },
    };
  }

  if (/\bbudget\b/.test(low)) {
    const catGuess = guessCategoryFromText(text, "expense", ctx.categories);
    return {
      destination: "budget_create",
      targetModuleNav: "budgets",
      confidence: amount ? "high" : "medium",
      summary: `Create monthly budget of ${currency} ${amount ?? "?"} for ${catGuess.categoryName}`,
      needsClarification: false,
      missingFields: amount ? [] : ["amount"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount,
        currency,
        categoryName: catGuess.categoryName,
        description: text,
      },
    };
  }

  if (/\bsubscription\b/i.test(low) && !/(add|create)\s+(a\s+)?(new\s+)?category/i.test(low)) {
    const subName = text.replace(/^(add|create|log|new)\s+(a\s+)?(monthly\s+|yearly\s+)?subscription\s*(for|of)?\s*/i, "").trim() || "Subscription";
    const cycle = low.includes("year") || low.includes("annual") ? "yearly" : "monthly";
    return {
      destination: "subscription_create",
      targetModuleNav: "planned",
      confidence: amount ? "high" : "medium",
      summary: `Add ${cycle} subscription "${subName}" (${currency} ${amount ?? "?"})`,
      needsClarification: false,
      missingFields: amount ? [] : ["amount"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount,
        currency,
        date,
        frequency: cycle,
        description: subName,
      },
    };
  }

  if (/recurring\s+(payment|expense|income|transaction)/i.test(low)) {
    const isInc = /\b(salary|income|revenue)\b/i.test(low);
    const freq = low.includes("week") ? "weekly" : low.includes("year") ? "yearly" : "monthly";
    return {
      destination: "recurring_create",
      targetModuleNav: "planned",
      confidence: amount ? "high" : "medium",
      summary: `Schedule recurring ${isInc ? "income" : "expense"} (${currency} ${amount ?? "?"} ${freq})`,
      needsClarification: false,
      missingFields: amount ? [] : ["amount"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        accountId: ctx.accounts.find((a) => a.profileId === prof?.id)?.id ?? ctx.accounts[0]?.id,
        amount,
        currency,
        date,
        frequency: freq,
        categoryKind: isInc ? "income" : "expense",
        description: text,
      },
    };
  }

  if (/(recurring\s+bill|add\s+a\s+bill|\bbill\b)/i.test(low) && !low.includes("mobile bill")) {
    return {
      destination: "bill_create",
      targetModuleNav: "planned",
      confidence: amount ? "high" : "medium",
      summary: `Schedule recurring bill (${currency} ${amount ?? "?"})`,
      needsClarification: false,
      missingFields: amount ? [] : ["amount"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount,
        currency,
        date,
        description: text,
      },
    };
  }

  if (/(add|create)\s+(a\s+)?(new\s+)?(contact|person)\b/i.test(low)) {
    const named = text.match(/(?:contact|person)\s+(?:named|called)?\s*([a-zA-Z ]+)/i);
    const pName = named?.[1]?.trim() || "";
    return {
      destination: "person_create",
      targetModuleNav: "people",
      confidence: pName ? "high" : "medium",
      summary: `Add contact "${pName || "New Person"}" to People & Contacts`,
      needsClarification: false,
      missingFields: pName ? [] : ["personName"],
      fields: { personName: pName, description: text },
    };
  }

  if (/savings\s+goal/i.test(low)) {
    return {
      destination: "savings_goal_create",
      targetModuleNav: "savings",
      confidence: amount ? "high" : "medium",
      summary: `Create savings goal target of ${currency} ${amount ?? "?"}`,
      needsClarification: false,
      missingFields: amount ? [] : ["targetAmount"],
      fields: { profileId: prof?.id, profileName: prof?.name, amount, currency, description: text },
    };
  }

  if (/(stock\s+purchase|buy\s+stock|etf|crypto|mutual\s+fund|share)/i.test(low)) {
    const symMatch = text.match(/\b([A-Z]{2,5})\b/);
    return {
      destination: "investment_create",
      targetModuleNav: "investments",
      confidence: amount ? "high" : "medium",
      summary: `Log investment purchase ${symMatch?.[1] ?? ""} (${currency} ${amount ?? "?"})`,
      needsClarification: false,
      missingFields: amount ? [] : ["amount"],
      fields: { profileId: prof?.id, profileName: prof?.name, amount, currency, symbol: symMatch?.[1] ?? "ASSET", description: text },
    };
  }

  // 4. Debt / Loan Repayment & Creation
  const matchedPerson = ctx.people.find((p) => low.includes(p.name.toLowerCase()));
  const nameAfterToFrom =
    text.match(/(?:to|from)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/)?.[1] ||
    text.match(/^([A-Z][a-zA-Z]+)\s+(?:returned|repaid|paid|borrowed|lent)/)?.[1];
  const personName = matchedPerson?.name ?? nameAfterToFrom;

  if (/(returned|repaid|repayment|paid\s+back|debt\s+payment)/i.test(low)) {
    return {
      destination: "debt_loan_payment",
      targetModuleNav: "loans",
      confidence: amount && personName ? "high" : "medium",
      summary: `Record repayment of ${currency} ${amount ?? "?"} ${personName ? `involving ${personName}` : ""}`.trim(),
      needsClarification: false,
      missingFields: [...(!amount ? ["amount"] : []), ...(!personName ? ["person"] : [])],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount,
        currency,
        date,
        personId: matchedPerson?.id,
        personName,
        loanOrDebtDirection: low.includes("returned") || low.includes("received") ? "lent" : "borrowed",
        description: text,
      },
    };
  }

  if (/\b(lent|borrowed|loan\s+to|borrowed\s+from)\b/i.test(low)) {
    const isLent = low.includes("lent") || low.includes("loan to");
    return {
      destination: "debt_loan_create",
      targetModuleNav: "loans",
      confidence: amount && personName ? "high" : "medium",
      summary: isLent
        ? `Record Loan receivable: Lent ${currency} ${amount ?? "?"} to ${personName || "?"}`
        : `Record Debt payable: Borrowed ${currency} ${amount ?? "?"} from ${personName || "?"}`,
      needsClarification: false,
      missingFields: [...(!amount ? ["amount"] : []), ...(!personName ? ["person"] : [])],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount,
        currency,
        date,
        personId: matchedPerson?.id,
        personName,
        loanOrDebtDirection: isLent ? "lent" : "borrowed",
        description: text,
      },
    };
  }

  // 4b. If user says "Received X from <Contact>" and that contact has an open receivable loan, treat as loan repayment
  if (
    matchedPerson &&
    /(received|got|collected|ලැබුණා|ලැබුනා|labuna)/i.test(low) &&
    ctx.obligations?.some(
      (o) =>
        o.direction === "loan" &&
        o.outstanding > 0 &&
        (o.personId === matchedPerson.id || o.personName.toLowerCase() === matchedPerson.name.toLowerCase()),
    )
  ) {
    return {
      destination: "debt_loan_payment",
      targetModuleNav: "loans",
      confidence: amount ? "high" : "medium",
      summary: `Record loan repayment of ${currency} ${amount ?? "?"} from ${matchedPerson.name}`,
      needsClarification: false,
      missingFields: amount ? [] : ["amount"],
      fields: {
        profileId: prof?.id,
        profileName: prof?.name,
        amount,
        currency,
        date,
        personId: matchedPerson.id,
        personName: matchedPerson.name,
        loanOrDebtDirection: "lent",
        description: text,
      },
    };
  }

  // 5. Internal / Cross-Profile Transfer
  if (/\b(transfer|move\s+money|send\s+money|maru)\b/i.test(low) || low.includes("මාරු")) {
    const fromPart = text.match(/from\s+(.+?)\s+to\s+/i)?.[1] ?? text;
    const toPart = text.match(/\bto\s+(.+)$/i)?.[1] ?? "";
    const srcMatches = resolvedAccountId
      ? ctx.accounts.filter((a) => a.id === resolvedAccountId)
      : findMatchingAccounts(fromPart, ctx);
    const dstMatches = resolvedDestAccountId
      ? ctx.accounts.filter((a) => a.id === resolvedDestAccountId)
      : findMatchingAccounts(toPart, ctx).filter((a) => a.id !== srcMatches[0]?.id);

    const srcAcc = srcMatches.length === 1 ? srcMatches[0] : srcMatches[0];
    const dstAcc = dstMatches.length === 1 ? dstMatches[0] : dstMatches[0];
    const missing: string[] = [];
    if (!amount) missing.push("amount");
    if (!srcAcc) missing.push("sourceAccount");
    if (!dstAcc) missing.push("destinationAccount");

    return {
      destination: "transfer",
      targetModuleNav: "transactions",
      confidence: missing.length ? "medium" : "high",
      summary: `Transfer ${currency} ${amount ?? "?"} from ${srcAcc?.name ?? "?"} to ${dstAcc?.name ?? "?"}`,
      needsClarification: srcMatches.length > 1 && !resolvedAccountId,
      clarificationQuestion:
        srcMatches.length > 1 && !resolvedAccountId
          ? "Multiple source accounts matched. Which source account should be debited?"
          : undefined,
      clarificationOptions:
        srcMatches.length > 1 && !resolvedAccountId
          ? srcMatches.map((a) => ({ id: a.id, label: `${a.name} (${a.currency})` }))
          : undefined,
      missingFields: missing,
      fields: {
        amount,
        currency: srcAcc?.currency ?? currency,
        date,
        profileId: srcAcc?.profileId ?? prof?.id,
        profileName: prof?.name,
        accountId: srcAcc?.id,
        accountName: srcAcc?.name,
        destinationAccountId: dstAcc?.id,
        destinationAccountName: dstAcc?.name,
        description: text,
      },
    };
  }

  // 6. Income or Expense Transaction (supports English, Sinhala & Singlish keywords)
  const isIncome =
    /\b(salary|income|earned|received|dividend|revenue|bonus|freelance|labuna|aadayama)\b/i.test(low) ||
    low.includes("ලැබුණා") ||
    low.includes("ලැබුනා") ||
    low.includes("ආදායම");
  const kind: "income" | "expense" = isIncome ? "income" : "expense";
  const matchedAccounts = resolvedAccountId
    ? ctx.accounts.filter((a) => a.id === resolvedAccountId)
    : findMatchingAccounts(text, ctx, prof?.id);

  // Ambiguity check: user explicitly mentions a generic bucket like "my main bank account" and 2+ accounts match
  const ambiguous = !resolvedAccountId && matchedAccounts.length > 1;
  const selectedAcc = matchedAccounts.length === 1
    ? matchedAccounts[0]
    : matchedAccounts.length === 0
      ? ctx.accounts.find((a) => a.profileId === prof?.id) ?? ctx.accounts[0]
      : undefined;

  const catGuess = guessCategoryFromText(text, kind, ctx.categories);

  return {
    destination: isIncome ? "transaction_income" : "transaction_expense",
    targetModuleNav: "transactions",
    confidence: ambiguous ? "medium" : amount ? catGuess.confidence : "low",
    summary: `${isIncome ? "Income" : "Expense"}: ${currency} ${amount ?? "?"} (${catGuess.categoryName}) in ${prof?.name ?? "Personal"}${selectedAcc ? ` via ${selectedAcc.name}` : ""}`,
    needsClarification: ambiguous,
    clarificationQuestion: ambiguous
      ? "Multiple accounts match your description. Which account should be used?"
      : undefined,
    clarificationOptions: ambiguous
      ? matchedAccounts.map((a) => ({ id: a.id, label: `${a.name} (${a.currency})` }))
      : undefined,
    missingFields: amount ? [] : ["amount"],
    fields: {
      amount,
      currency: selectedAcc?.currency ?? currency,
      date,
      profileId: selectedAcc?.profileId ?? prof?.id,
      profileName: prof?.name,
      accountId: selectedAcc?.id,
      accountName: selectedAcc?.name,
      categoryName: catGuess.categoryName,
      subcategoryName: catGuess.subcategoryName,
      categoryKind: kind,
      description: text,
    },
  };
}

export interface AnalyzedImportRow {
  rowIndex: number;
  selected: boolean;
  originalDescription: string;
  payee: string;
  amount: number;
  currency: string;
  date: string;
  accountName: string;
  profileId: string;
  suggestedType: "income" | "expense" | "transfer" | "refund" | "debt_payment";
  suggestedCategory: string;
  suggestedSubcategory?: string;
  confidence: "high" | "medium" | "low";
  isDuplicate: boolean;
  isTransferCandidate: boolean;
  warnings: string[];
}

export interface AnalyzedImportResult {
  fileType: string;
  delimiter: string;
  headers: string[];
  totalRows: number;
  rows: AnalyzedImportRow[];
  summary: {
    readyCount: number;
    duplicateCount: number;
    transferCount: number;
    lowConfidenceCount: number;
  };
}

function parseOfxTransactions(rawText: string, defaultCurrency: string): Array<Record<string, string>> {
  const blocks = rawText.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  return blocks.map((blk) => {
    const pick = (tag: string) => {
      const m = blk.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, "i"));
      return m ? m[1].trim() : "";
    };
    const dtRaw = pick("DTPOSTED");
    const isoDate =
      dtRaw.length >= 8
        ? `${dtRaw.slice(0, 4)}-${dtRaw.slice(4, 6)}-${dtRaw.slice(6, 8)}`
        : new Date().toISOString().slice(0, 10);
    const trnAmt = pick("TRNAMT") || "0";
    const trnType = pick("TRNTYPE").toLowerCase();
    const name = pick("NAME") || pick("MEMO") || "OFX Transaction";
    const memo = pick("MEMO");
    return {
      date: isoDate,
      amount: trnAmt,
      description: memo && memo !== name ? `${name} - ${memo}` : name,
      payee: name,
      type: trnType.includes("credit") || trnType === "dep" ? "income" : trnType === "xfer" ? "transfer" : "expense",
      currency: defaultCurrency,
    };
  });
}

export function analyzeCsvRowsForImport(
  rawText: string,
  fileName: string,
  ctx: AiContextSummary,
  existingTxFingerprints: Array<{ amount: number; date: string; description: string }> = [],
): AnalyzedImportResult {
  const defaultProfile = ctx.profiles[0];
  const isOfx = fileName.toLowerCase().endsWith(".ofx") || /<OFX>/i.test(rawText) || /<STMTTRN>/i.test(rawText);
  const parsedDelimited = isOfx
    ? { headers: ["date", "amount", "description", "payee", "type", "currency"], rows: parseOfxTransactions(rawText, defaultProfile?.baseCurrency || "LKR") }
    : parseDelimited(rawText);
  const { headers, rows } = parsedDelimited;
  const delimiter = isOfx ? "OFX" : rawText.includes("\t") ? "\t" : rawText.includes(";") ? ";" : ",";
  const ext = isOfx ? "OFX" : fileName.split(".").pop()?.toUpperCase() || "CSV";
  const seenKeys = new Set<string>();
  const existingSet = new Set(
    existingTxFingerprints.map(
      (t) => `${t.date.slice(0, 10)}|${t.amount.toFixed(2)}|${t.description.trim().toLowerCase()}`,
    ),
  );

  const analyzed: AnalyzedImportRow[] = rows.map((r, idx) => {
    const rawPayee = r.payee || r.merchant || "";
    const rawDesc = r.description || r.note || r.memo || r.name || rawPayee || r.category || "Bank Entry";
    const rawAmtStr = String(r.amount || r.value || r.ref_currency_amount || "0").replace(/[^0-9.-]/g, "");
    const signedAmt = Number(rawAmtStr) || 0;
    const absAmt = Math.abs(signedAmt);
    const currency = (r.currency || defaultProfile?.baseCurrency || "LKR").toUpperCase();
    const rawDate = r.date || r.datetime || new Date().toISOString().slice(0, 10);
    const isoDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 10)
      : (() => {
          const parsed = new Date(rawDate);
          return Number.isNaN(parsed.getTime()) ? new Date().toISOString().slice(0, 10) : parsed.toISOString().slice(0, 10);
        })();
    const accountName = r.account || r.wallet || ctx.accounts[0]?.name || "Cash";
    const matchedAcc = ctx.accounts.find((a) => a.name.toLowerCase() === accountName.toLowerCase());

    const rawKind = (r.type || r.kind || "").toLowerCase();
    const isTransferFlag = String(r.transfer || "").toLowerCase() === "true" || rawKind.includes("transfer");
    const isRefundFlag = rawKind.includes("refund") || rawDesc.toLowerCase().includes("refund");
    const isDebtPay = rawKind.includes("debt") || rawDesc.toLowerCase().includes("repayment");

    let suggestedType: AnalyzedImportRow["suggestedType"] =
      signedAmt > 0 || rawKind.includes("income") ? "income" : "expense";
    if (isTransferFlag) suggestedType = "transfer";
    else if (isRefundFlag) suggestedType = "refund";
    else if (isDebtPay) suggestedType = "debt_payment";

    const catHint = guessCategoryFromText(
      `${rawDesc} ${rawPayee} ${r.category || ""}`,
      suggestedType === "income" ? "income" : "expense",
      ctx.categories,
    );
    const explicitCat = r.category?.trim();
    const suggestedCategory =
      explicitCat && explicitCat.toLowerCase() !== "uncategorised" ? explicitCat : catHint.categoryName;
    const confidence: "high" | "medium" | "low" = explicitCat
      ? "high"
      : catHint.confidence;

    const fingerprint = `${isoDate}|${absAmt.toFixed(2)}|${rawDesc.trim().toLowerCase()}`;
    const isDuplicate = seenKeys.has(fingerprint) || existingSet.has(fingerprint);
    seenKeys.add(fingerprint);

    const warnings: string[] = [];
    if (isDuplicate) warnings.push("Possible duplicate transaction");
    if (isTransferFlag) warnings.push("Transfer candidate — verify paired account before posting");
    if (confidence === "low") warnings.push("Low category confidence — review suggestion");
    if (absAmt <= 0) warnings.push("Zero or invalid amount");

    return {
      rowIndex: idx + 1,
      selected: !isDuplicate && absAmt > 0 && !isTransferFlag,
      originalDescription: rawDesc,
      payee: rawPayee,
      amount: absAmt,
      currency,
      date: isoDate,
      accountName,
      profileId: matchedAcc?.profileId ?? defaultProfile?.id ?? "prof-personal",
      suggestedType,
      suggestedCategory,
      suggestedSubcategory: catHint.subcategoryName,
      confidence,
      isDuplicate,
      isTransferCandidate: isTransferFlag,
      warnings,
    };
  });

  return {
    fileType: ext,
    delimiter,
    headers,
    totalRows: analyzed.length,
    rows: analyzed,
    summary: {
      readyCount: analyzed.filter((x) => x.selected).length,
      duplicateCount: analyzed.filter((x) => x.isDuplicate).length,
      transferCount: analyzed.filter((x) => x.isTransferCandidate).length,
      lowConfidenceCount: analyzed.filter((x) => x.confidence === "low").length,
    },
  };
}

/**
 * Determines whether a prompt is an informational/analytical question (safe read-only reply)
 * vs an imperative ledger creation/modification request.
 */
export function isConversationalFinanceQuestion(rawInstruction: string): boolean {
  const clean = rawInstruction.trim();
  const low = clean.toLowerCase();
  const hasImperativeWriteVerb =
    /\b(add|record|create|log|transfer|move|send|lent|loaned|borrow|borrowed|returned|repaid|pay|paid|spend|spent|open|save|update|change|set|edit|modify|rename|remove|delete|wipe|erase|purge|mark)\b/.test(
      low,
    );
  const startsWithQuestion =
    /^(what|how|why|when|where|who|which|explain|summarize|summary|analyze|analyse|compare|show|find|list|tell|can you|give me)\b/.test(
      low,
    );
  if (startsWithQuestion && !/\b(add|record|create|transfer|lent|borrowed|update|change|set|edit|modify|rename|remove|delete)\b/.test(low)) return true;
  if (clean.endsWith("?") && !hasImperativeWriteVerb) return true;
  return false;
}

export function buildAnalyticalResponse(
  rawInstruction: string,
  ctx: AiContextSummary,
): { answer: string; navigateFilter?: AiCommandResponse["navigateFilter"] } {
  const s = ctx.financialSummary;
  if (!s) {
    return {
      answer:
        "Ask me to record an income, expense, transfer, loan/debt repayment, fixed deposit, budget, or account—or connect your financial summary to analyze totals.",
    };
  }

  const low = rawInstruction.toLowerCase();
  const topCatText =
    s.topCategories && s.topCategories.length > 0
      ? `Top spending categories: ${s.topCategories
          .slice(0, 3)
          .map((c) => `${c.name} (${s.currency} ${Math.round(c.amount).toLocaleString()})`)
          .join(", ")}.`
      : "No category spending recorded yet in this view.";

  // 1. Compare financial profiles (e.g. "Compare Business A and Business B")
  if (
    low.includes("compare") &&
    !low.includes("month") &&
    !low.includes("year") &&
    ctx.profileSummaries &&
    ctx.profileSummaries.length >= 2
  ) {
    const mentioned = ctx.profileSummaries.filter((p) => low.includes(p.name.toLowerCase()));
    const targets = mentioned.length >= 2 ? mentioned : ctx.profileSummaries.slice(0, 3);
    const lines = targets.map(
      (p) =>
        `• ${p.name}: Balance ${p.currency} ${Math.round(p.netBalance).toLocaleString()} · Income ${p.currency} ${Math.round(p.income).toLocaleString()} · Expenses ${p.currency} ${Math.round(p.expenses).toLocaleString()} · Net ${p.currency} ${Math.round(p.income - p.expenses).toLocaleString()}`,
    );
    return {
      answer: `Profile comparison:\n${lines.join("\n")}`,
      navigateFilter: { nav: "analytics", label: "Open Reports & Analytics" },
    };
  }

  // 2. Find / search specific transactions ("Find all transactions related to internet bills" / "electronics purchases")
  if (/\b(find|search|related to|purchases)\b/i.test(low) && ctx.recentTransactions) {
    const stopWords = new Set(["find", "all", "transactions", "related", "to", "show", "my", "me", "for", "purchases", "bills", "payments"]);
    const keywords = low
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));
    const matches = ctx.recentTransactions.filter((t) => {
      const hay = `${t.description} ${t.category} ${t.accountName} ${t.profileName}`.toLowerCase();
      return keywords.length > 0 && keywords.some((k) => hay.includes(k));
    });
    const queryStr = keywords.join(" ");
    if (matches.length > 0) {
      const total = matches.reduce((sum, m) => sum + m.amount, 0);
      const preview = matches
        .slice(0, 5)
        .map((m) => `• ${m.date}: ${m.description || m.category} — ${m.currency} ${Math.round(m.amount).toLocaleString()} (${m.accountName})`)
        .join("\n");
      return {
        answer: `Found ${matches.length} matching transaction(s) totaling ${s.currency} ${Math.round(total).toLocaleString()}:\n${preview}`,
        navigateFilter: { nav: "transactions", label: "Open matching Transactions", query: queryStr },
      };
    }
    return {
      answer: `No recent transactions matched "${queryStr || rawInstruction}".`,
      navigateFilter: { nav: "transactions", label: "Search in Transactions", query: queryStr },
    };
  }

  // 3. Top / biggest expenses
  if (/(top\s+\d+|biggest|largest)\s+(expenses|spending)/i.test(low) && ctx.recentTransactions) {
    const expenses = ctx.recentTransactions
      .filter((t) => t.kind === "expense")
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);
    if (expenses.length > 0) {
      const lines = expenses
        .slice(0, 6)
        .map((e, i) => `${i + 1}. ${e.description || e.category} (${e.category}) — ${e.currency} ${Math.round(e.amount).toLocaleString()} on ${e.date}`);
      return {
        answer: `Your largest expenses:\n${lines.join("\n")}`,
        navigateFilter: { nav: "transactions", label: "View full ledger" },
      };
    }
  }

  // 4. Upcoming bills / due payments
  if (/(due|upcoming)\s*(bills|payments|next\s+week)?/i.test(low) && ctx.upcomingBills) {
    const upcoming = ctx.upcomingBills.filter((b) => b.status !== "paid" && b.status !== "skipped");
    if (upcoming.length > 0) {
      const totalDue = upcoming.reduce((sum, b) => sum + b.amount, 0);
      const lines = upcoming
        .slice(0, 5)
        .map((b) => `• ${b.name}: ${b.currency} ${Math.round(b.amount).toLocaleString()} due ${b.dueDate.slice(0, 10)}`);
      return {
        answer: `${upcoming.length} upcoming bill(s) totaling ${s.currency} ${Math.round(totalDue).toLocaleString()}:\n${lines.join("\n")}`,
        navigateFilter: { nav: "planned", label: "Open Planned Payments" },
      };
    }
    return {
      answer: "No unpaid upcoming bills scheduled right now.",
      navigateFilter: { nav: "planned", label: "Open Planned Payments" },
    };
  }

  // 5. Subscriptions cost
  if (low.includes("subscription") && ctx.subscriptions) {
    const activeSubs = ctx.subscriptions.filter((sub) => sub.isActive).sort((a, b) => b.amount - a.amount);
    if (activeSubs.length > 0) {
      const total = activeSubs.reduce((sum, sub) => sum + sub.amount, 0);
      const lines = activeSubs.slice(0, 5).map((sub) => `• ${sub.name}: ${sub.currency} ${Math.round(sub.amount).toLocaleString()} (${sub.billingCycle})`);
      return {
        answer: `Active subscriptions (${activeSubs.length}) costing ${s.currency} ${Math.round(total).toLocaleString()} per cycle:\n${lines.join("\n")}`,
        navigateFilter: { nav: "planned", label: "Manage Subscriptions" },
      };
    }
  }

  // 6. Fixed Deposit interest projections
  if ((low.includes("fixed deposit") || low.includes("interest")) && ctx.fixedDeposits) {
    const fds = ctx.fixedDeposits;
    if (fds.length > 0) {
      const totalInterest = fds.reduce((sum, f) => sum + f.estimatedInterest, 0);
      const lines = fds.slice(0, 5).map((f) => `• ${f.name} (${f.bankName} · ${f.rate}%): Est. interest ${f.currency} ${Math.round(f.estimatedInterest).toLocaleString()} (matures ${f.maturityDate})`);
      return {
        answer: `Across ${fds.length} active deposit(s), total estimated interest is ${s.currency} ${Math.round(totalInterest).toLocaleString()}:\n${lines.join("\n")}`,
        navigateFilter: { nav: "investments", label: "Open Investments & FDs" },
      };
    }
  }

  // 7. Debts & Loans
  if (low.includes("debt") || low.includes("loan") || low.includes("owe") || low.includes("lend") || low.includes("lent")) {
    const obLines = (ctx.obligations ?? [])
      .filter((o) => o.outstanding > 0)
      .slice(0, 5)
      .map((o) => `• ${o.personName} (${o.direction === "loan" ? "owes you" : "you owe"}): ${o.currency} ${Math.round(o.outstanding).toLocaleString()}`);
    return {
      answer: `Current obligations across ${ctx.people.length} contact(s): ${s.currency} ${Math.round(s.openDebtsTotal).toLocaleString()} payable debts and ${s.currency} ${Math.round(s.openLoansTotal).toLocaleString()} receivable loans.${obLines.length ? `\n${obLines.join("\n")}` : ""}`,
      navigateFilter: { nav: "loans", label: "Open Debts & Loans" },
    };
  }

  // 7b. Budgets & Overspending analysis
  if (low.includes("budget") || low.includes("overspend")) {
    const buds = ctx.budgets ?? [];
    if (buds.length > 0) {
      const catSpendMap = new Map<string, number>();
      for (const c of ctx.periodMetrics?.thisMonthTopCategories ?? s.topCategories ?? []) {
        catSpendMap.set(c.name.toLowerCase(), c.amount);
      }
      const lines = buds.slice(0, 6).map((b) => {
        const spent = catSpendMap.get((b.categoryName || b.name).toLowerCase()) ?? 0;
        const pct = b.amount > 0 ? Math.round((spent / b.amount) * 100) : 0;
        const flag = pct > 100 ? " (Over budget!)" : pct >= 80 ? " (Near limit)" : "";
        return `• ${b.name}: ${b.currency} ${Math.round(spent).toLocaleString()} / ${Math.round(b.amount).toLocaleString()} (${pct}%)${flag}`;
      });
      return {
        answer: `Budget tracking across ${buds.length} active budget(s):\n${lines.join("\n")}`,
        navigateFilter: { nav: "budgets", label: "Open Budgets & Envelopes" },
      };
    }
    return {
      answer: "No budgets are configured yet. Say \"Create a monthly budget of 20000 LKR for Food & Drinks\" to set one up.",
      navigateFilter: { nav: "budgets", label: "Open Budgets" },
    };
  }

  // 7c. Warranties & Labels & Accounts
  if (low.includes("warrant") && ctx.warranties?.length) {
    const lines = ctx.warranties.slice(0, 6).map((w) => `• ${w.productName}: ${w.currency} ${Math.round(w.purchasePrice).toLocaleString()} (expires ${w.expiryDate})`);
    return {
      answer: `${ctx.warranties.length} tracked warranty item(s):\n${lines.join("\n")}`,
      navigateFilter: { nav: "settings", label: "Open Warranties & Documents" },
    };
  }

  if (low.includes("account") && ctx.accounts.some((a) => a.balance !== undefined)) {
    const lines = ctx.accounts.map((a) => `• ${a.name} (${a.type}): ${a.currency} ${Math.round(a.balance ?? 0).toLocaleString()}`);
    return {
      answer: `Account balances across ${ctx.accounts.length} account(s):\n${lines.join("\n")}`,
      navigateFilter: { nav: "accounts", label: "Open Accounts" },
    };
  }

  // 8. Period Comparison & Monthly / Yearly Spending / Savings / Summary
  if (ctx.periodMetrics && (low.includes("this month") || low.includes("last month") || low.includes("this year"))) {
    const pm = ctx.periodMetrics;
    if (low.includes("compare") && low.includes("last month")) {
      const expDelta = pm.thisMonthExpenses - pm.lastMonthExpenses;
      const expPct = pm.lastMonthExpenses > 0 ? ((expDelta / pm.lastMonthExpenses) * 100).toFixed(1) : "N/A";
      const incDelta = pm.thisMonthIncome - pm.lastMonthIncome;
      return {
        answer: `This month vs last month (${s.currency}):\n• Expenses: ${Math.round(pm.thisMonthExpenses).toLocaleString()} vs ${Math.round(pm.lastMonthExpenses).toLocaleString()} (${expDelta >= 0 ? "+" : ""}${Math.round(expDelta).toLocaleString()}, ${expPct}%)\n• Income: ${Math.round(pm.thisMonthIncome).toLocaleString()} vs ${Math.round(pm.lastMonthIncome).toLocaleString()} (${incDelta >= 0 ? "+" : ""}${Math.round(incDelta).toLocaleString()})`,
        navigateFilter: { nav: "analytics", label: "Compare Periods in Analytics" },
      };
    }
    if (low.includes("this year") && (low.includes("save") || low.includes("savings"))) {
      const yearRate = pm.thisYearIncome > 0 ? ((pm.thisYearSaved / pm.thisYearIncome) * 100).toFixed(1) : "0.0";
      return {
        answer: `Year-to-date savings: ${s.currency} ${Math.round(pm.thisYearSaved).toLocaleString()} (${yearRate}% savings rate from ${s.currency} ${Math.round(pm.thisYearIncome).toLocaleString()} income minus ${s.currency} ${Math.round(pm.thisYearExpenses).toLocaleString()} expenses).`,
        navigateFilter: { nav: "analytics", label: "Open Yearly Analytics" },
      };
    }
    if (low.includes("this month")) {
      const monthCats = pm.thisMonthTopCategories?.slice(0, 3)
        .map((c) => `${c.name} (${s.currency} ${Math.round(c.amount).toLocaleString()})`)
        .join(", ");
      return {
        answer: `This month (${s.currency}): Net Expenses ${Math.round(pm.thisMonthExpenses).toLocaleString()}, Income ${Math.round(pm.thisMonthIncome).toLocaleString()}, Net Cash Flow ${Math.round(pm.thisMonthIncome - pm.thisMonthExpenses).toLocaleString()}.${monthCats ? ` Top this month: ${monthCats}.` : ""}`,
        navigateFilter: { nav: "transactions", label: "View Monthly Ledger" },
      };
    }
  }

  if (low.includes("highest") && (low.includes("category") || low.includes("expense")) && s.topCategories?.length) {
    const top = s.topCategories[0];
    return {
      answer: `Highest spending category: ${top.name} (${s.currency} ${Math.round(top.amount).toLocaleString()}). ${topCatText}`,
      navigateFilter: { nav: "analytics", label: "Open Category Breakdown" },
    };
  }

  if (low.includes("save") || low.includes("savings")) {
    const savingsRate = s.income > 0 ? ((s.cashFlow / s.income) * 100).toFixed(1) : "0.0";
    return {
      answer: `Net cash flow saved is ${s.currency} ${Math.round(s.cashFlow).toLocaleString()} (${savingsRate}% savings rate from ${s.currency} ${Math.round(s.income).toLocaleString()} income minus ${s.currency} ${Math.round(s.expenses).toLocaleString()} expenses).`,
      navigateFilter: { nav: "analytics", label: "Open Reports & Analytics" },
    };
  }

  if (low.includes("spend") || low.includes("category") || low.includes("expense")) {
    return {
      answer: `Net expenses are ${s.currency} ${Math.round(s.expenses).toLocaleString()} vs income of ${s.currency} ${Math.round(s.income).toLocaleString()}. ${topCatText}`,
      navigateFilter: { nav: "transactions", label: "View Expense Ledger" },
    };
  }

  return {
    answer: `Across ${ctx.profiles.length} profile(s) and ${s.accountCount} account(s): Net Worth ${s.currency} ${Math.round(s.netWorth).toLocaleString()}, Income ${s.currency} ${Math.round(s.income).toLocaleString()}, Net Expenses ${s.currency} ${Math.round(s.expenses).toLocaleString()}, Cash Flow ${s.currency} ${Math.round(s.cashFlow).toLocaleString()}. ${topCatText}`,
    navigateFilter: { nav: "analytics", label: "Open Analytics" },
  };
}

export function buildOfflineFinancialAnswer(rawInstruction: string, ctx: AiContextSummary): string {
  return buildAnalyticalResponse(rawInstruction, ctx).answer;
}

export function sanitizeAiActionProposal(
  candidate: Record<string, unknown>,
  localProposal: ProposedAiAction,
  ctx: AiContextSummary,
): ProposedAiAction | null {
  const validProfileIds = new Set(ctx.profiles.map((p) => p.id));
  const validAccountIds = new Set(ctx.accounts.map((a) => a.id));
  const validTargetIds = new Set<string>([
    ...ctx.profiles.map((p) => p.id),
    ...ctx.accounts.map((a) => a.id),
    ...ctx.categories.map((c) => c.id),
    ...ctx.people.map((p) => p.id),
    ...(ctx.recentTransactions ?? []).map((t) => t.id),
    ...(ctx.budgets ?? []).map((b) => b.id),
    ...(ctx.upcomingBills ?? []).map((b) => b.id),
    ...(ctx.subscriptions ?? []).map((s) => s.id),
    ...(ctx.recurringTransactions ?? []).map((r) => r.id),
    ...(ctx.fixedDeposits ?? []).map((f) => f.id),
    ...(ctx.savingsGoals ?? []).map((g) => g.id),
    ...(ctx.investments ?? []).map((i) => i.id),
    ...(ctx.warranties ?? []).map((w) => w.id),
    ...(ctx.labels ?? []).map((l) => l.id),
    ...(ctx.templates ?? []).map((t) => t.id),
    ...(ctx.obligations ?? []).map((o) => o.id).filter((id): id is string => Boolean(id)),
  ]);

  const rawFields = (candidate.fields && typeof candidate.fields === "object"
    ? (candidate.fields as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const sameDestination = !candidate.destination || candidate.destination === localProposal.destination;

  const safeProfileId =
    typeof rawFields.profileId === "string" && validProfileIds.has(rawFields.profileId)
      ? rawFields.profileId
      : localProposal.fields.profileId;
  const safeAccountId =
    typeof rawFields.accountId === "string" && validAccountIds.has(rawFields.accountId)
      ? rawFields.accountId
      : sameDestination
        ? localProposal.fields.accountId
        : undefined;
  const safeDestAccountId =
    typeof rawFields.destinationAccountId === "string" && validAccountIds.has(rawFields.destinationAccountId)
      ? rawFields.destinationAccountId
      : sameDestination
        ? localProposal.fields.destinationAccountId
        : undefined;
  const safeTargetId =
    typeof rawFields.targetId === "string" && validTargetIds.has(rawFields.targetId)
      ? rawFields.targetId
      : sameDestination
        ? localProposal.fields.targetId
        : undefined;

  const merged = {
    ...localProposal,
    ...candidate,
    fields: {
      ...(sameDestination ? localProposal.fields : {}),
      ...rawFields,
      profileId: safeProfileId,
      accountId: safeAccountId,
      destinationAccountId: safeDestAccountId,
      targetId: safeTargetId,
    },
  };

  const validated = proposedAiActionSchema.safeParse(merged);
  return validated.success ? validated.data : null;
}

/**
 * Matches existing Quick Templates relevant to the instruction and detects repeated transaction
 * clusters in recentTransactions to suggest creating reusable Quick Templates.
 */
export function suggestQuickTemplatesForInstruction(
  rawInstruction: string,
  ctx: AiContextSummary,
): {
  matchingTemplates: AiSuggestedTemplateMatch[];
  suggestedTemplatePattern?: AiCommandResponse["suggestedTemplatePattern"];
} {
  const low = rawInstruction.toLowerCase();
  const tokens = low
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const matchingTemplates: AiSuggestedTemplateMatch[] = (ctx.templates ?? [])
    .filter((tpl) => {
      const hay = `${tpl.name} ${tpl.categoryName}`.toLowerCase();
      return low.includes(tpl.name.toLowerCase()) || low.includes(tpl.categoryName.toLowerCase()) || tokens.some((t) => hay.includes(t));
    })
    .slice(0, 3)
    .map((tpl) => ({
      id: tpl.id,
      name: tpl.name,
      categoryName: tpl.categoryName,
      amount: tpl.amount ?? null,
      kind: tpl.kind,
    }));

  // Detect repeated transactions (>=3 occurrences with identical amount & category) not yet templated
  let suggestedTemplatePattern: AiCommandResponse["suggestedTemplatePattern"] | undefined;
  const clusterMap = new Map<string, { categoryName: string; amount: number; kind: "income" | "expense"; count: number }>();
  for (const tx of ctx.recentTransactions ?? []) {
    const key = `${tx.kind}|${tx.category.toLowerCase()}|${tx.amount.toFixed(2)}`;
    const prev = clusterMap.get(key) ?? { categoryName: tx.category, amount: tx.amount, kind: tx.kind, count: 0 };
    prev.count += 1;
    clusterMap.set(key, prev);
  }
  const existingTplKeys = new Set((ctx.templates ?? []).map((t) => `${t.kind}|${t.categoryName.toLowerCase()}|${(t.amount ?? 0).toFixed(2)}`));
  for (const [k, cluster] of clusterMap.entries()) {
    if (cluster.count >= 3 && !existingTplKeys.has(k) && tokens.some((t) => cluster.categoryName.toLowerCase().includes(t))) {
      suggestedTemplatePattern = {
        name: `${cluster.categoryName} (${Math.round(cluster.amount)})`,
        categoryName: cluster.categoryName,
        amount: cluster.amount,
        kind: cluster.kind,
        occurrences: cluster.count,
      };
      break;
    }
  }

  return { matchingTemplates, suggestedTemplatePattern };
}
