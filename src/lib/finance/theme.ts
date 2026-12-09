export type SemanticTone =
  | "emerald"
  | "mint"
  | "blue"
  | "purple"
  | "orange"
  | "coral"
  | "teal"
  | "slate";

export interface ToneStyle {
  tone: SemanticTone;
  label: string;
  cardBg: string;
  cardBorder: string;
  iconBg: string;
  iconFg: string;
  pillBg: string;
  pillFg: string;
  barFill: string;
}

/**
 * Balanced pastel + saturated semantic color system inspired by modern SaaS finance dashboards.
 * Predominantly white/subtle-tinted card surfaces paired with purposeful icon & chart accents.
 */
export const TONE_STYLES: Record<SemanticTone, ToneStyle> = {
  emerald: {
    tone: "emerald",
    label: "Emerald Green",
    cardBg: "#F7FCF9",
    cardBorder: "#D9EFE3",
    iconBg: "#DCF5E8",
    iconFg: "#13845B",
    pillBg: "#EAF7F0",
    pillFg: "#0D6F4B",
    barFill: "#16A34A",
  },
  mint: {
    tone: "mint",
    label: "Mint Green",
    cardBg: "#F7FCF5",
    cardBorder: "#DCF0D6",
    iconBg: "#DFF7D8",
    iconFg: "#15803D",
    pillBg: "#ECFAE8",
    pillFg: "#15803D",
    barFill: "#22C55E",
  },
  blue: {
    tone: "blue",
    label: "Sky Blue",
    cardBg: "#F5F9FF",
    cardBorder: "#DBE8FA",
    iconBg: "#E0EEFF",
    iconFg: "#2563EB",
    pillBg: "#EBF3FF",
    pillFg: "#1D4ED8",
    barFill: "#3B82F6",
  },
  purple: {
    tone: "purple",
    label: "Soft Purple",
    cardBg: "#F8F6FF",
    cardBorder: "#E5DDFB",
    iconBg: "#EDE7FE",
    iconFg: "#7C3AED",
    pillBg: "#F3EFFE",
    pillFg: "#6D28D9",
    barFill: "#8B5CF6",
  },
  orange: {
    tone: "orange",
    label: "Warm Orange",
    cardBg: "#FFF9F4",
    cardBorder: "#F7E3D1",
    iconBg: "#FFECD9",
    iconFg: "#EA580C",
    pillBg: "#FFF2E5",
    pillFg: "#C2410C",
    barFill: "#F97316",
  },
  coral: {
    tone: "coral",
    label: "Coral",
    cardBg: "#FFF6F7",
    cardBorder: "#F8DDE1",
    iconBg: "#FFE4E8",
    iconFg: "#E11D48",
    pillBg: "#FFF0F2",
    pillFg: "#BE123C",
    barFill: "#F43F5E",
  },
  teal: {
    tone: "teal",
    label: "Teal",
    cardBg: "#F4FBFB",
    cardBorder: "#D4EEEC",
    iconBg: "#D7F5F2",
    iconFg: "#0D9488",
    pillBg: "#E8F9F7",
    pillFg: "#0F766E",
    barFill: "#14B8A6",
  },
  slate: {
    tone: "slate",
    label: "Neutral Grey",
    cardBg: "#FFFFFF",
    cardBorder: "#E2E7E2",
    iconBg: "#EFF2F0",
    iconFg: "#525B56",
    pillBg: "#F2F5F2",
    pillFg: "#4F5752",
    barFill: "#64748B",
  },
};

export const CHART_COLORS = {
  income: "#08090B",
  incomeDark: "#111318",
  incomeSoft: "#E5EAF0",
  expense: "#626A75",
  expenseSoft: "#F5F6F8",
  netWorth: "#3B424D",
  netWorthSoft: "#EDF2F6",
  investment: "#272B32",
  investmentSoft: "#E5EAF0",
  savings: "#9299A3",
  savingsSoft: "#F5F6F8",
  liability: "#7C2D12",
  transfer: "#4B5563",
  ink: "#111318",
  muted: "#626A75",
  grid: "#E1E5EA",
};

export const CHART_SERIES_PALETTE = [
  "#08090B",
  "#3B424D",
  "#626A75",
  "#9299A3",
  "#B5BDC8",
  "#272B32",
  "#CBD5E1",
];

export const NAV_TONE_MAP: Record<string, SemanticTone> = {
  overview: "emerald",
  transactions: "blue",
  planned: "orange",
  calendar: "purple",
  loans: "coral",
  people: "blue",
  savings: "teal",
  investments: "orange",
  shopping: "coral",
  reports: "purple",
  settings: "slate",
};

export const KPI_CARD_TONE_MAP: Record<string, SemanticTone> = {
  total_assets: "emerald",
  total_liabilities: "orange",
  net_worth: "blue",
  total_income: "mint",
  total_expenses: "coral",
  net_cash_flow: "purple",
  savings_rate: "teal",
};

export function getCategoryVisualTone(categoryName: string, kind?: string): ToneStyle {
  const n = categoryName.toLowerCase();
  if (n.includes("salary") || n.includes("wage") || n.includes("bonus") || n.includes("commission") || n.includes("freelance") || n.includes("revenue") || (kind === "income" && !n.includes("invest"))) {
    return TONE_STYLES.emerald;
  }
  if (n.includes("grocer")) return TONE_STYLES.mint;
  if (n.includes("invest") || n.includes("dividend") || n.includes("capital") || n.includes("electronic") || n.includes("computer") || n.includes("mobile") || n.includes("tech") || n.includes("internet") || n.includes("online")) {
    return TONE_STYLES.blue;
  }
  if (n.includes("educat") || n.includes("book") || n.includes("tuition") || n.includes("school") || n.includes("entertain") || n.includes("movie") || n.includes("game") || n.includes("adjust") || n.includes("subscription")) {
    return TONE_STYLES.purple;
  }
  if (n.includes("food") || n.includes("drink") || n.includes("restaurant") || n.includes("cafe") || n.includes("coffee") || n.includes("bakery") || n.includes("snack") || n.includes("bill") || n.includes("utility") || n.includes("rent") || n.includes("housing")) {
    return TONE_STYLES.orange;
  }
  if (n.includes("health") || n.includes("medical") || n.includes("hospital") || n.includes("pharmacy") || n.includes("shop") || n.includes("cloth") || n.includes("shoe") || n.includes("debt")) {
    return TONE_STYLES.coral;
  }
  if (n.includes("transport") || n.includes("fuel") || n.includes("taxi") || n.includes("bus") || n.includes("saving") || n.includes("travel")) {
    return TONE_STYLES.teal;
  }
  return kind === "income" ? TONE_STYLES.emerald : TONE_STYLES.blue;
}

export function isGenericCategoryIcon(icon?: string | null): boolean {
  if (!icon) return true;
  const trimmed = icon.trim().toLowerCase();
  return !trimmed || trimmed === "circle" || trimmed === "circle-dot" || trimmed === "tag";
}

export function getCategoryIconNameFallback(categoryName: string): string {
  const n = categoryName.toLowerCase();
  if (n.includes("loan") || n.includes("debt") || n.includes("borrow") || n.includes("lent")) return "hand-coins";
  if (n.includes("refund")) return "rotate-ccw";
  if (n.includes("transfer")) return "arrow-left-right";
  if (n.includes("wage") || n.includes("invoice") || n.includes("salary") || n.includes("payroll")) return "wallet";
  if (n.includes("business") || n.includes("freelance") || n.includes("revenue")) return "briefcase";
  if (n.includes("fixed deposit") || n.includes("bank interest") || n.includes("deposit")) return "landmark";
  if (n.includes("grocer") || n.includes("supermarket") || n.includes("mart")) return "shopping-basket";
  if (n.includes("food") || n.includes("drink") || n.includes("restaurant") || n.includes("cafe") || n.includes("coffee") || n.includes("dining")) return "utensils";
  if (n.includes("electronic") || n.includes("laptop") || n.includes("computer") || n.includes("tech")) return "laptop";
  if (n.includes("internet") || n.includes("wifi") || n.includes("broadband") || n.includes("fiber")) return "wifi";
  if (n.includes("mobile") || n.includes("phone")) return "smartphone";
  if (n.includes("software") || n.includes("subscription") || n.includes("saas") || n.includes("cloud")) return "repeat";
  if (n.includes("bus") || n.includes("train")) return "bus";
  if (n.includes("transport") || n.includes("fuel") || n.includes("car") || n.includes("taxi") || n.includes("uber") || n.includes("pickme")) return "car";
  if (n.includes("health") || n.includes("medical") || n.includes("pharmacy") || n.includes("hospital") || n.includes("doctor")) return "heart-pulse";
  if (n.includes("invest") || n.includes("dividend") || n.includes("stock") || n.includes("etf") || n.includes("crypto")) return "chart-no-axes-combined";
  if (n.includes("tuition") || n.includes("book")) return "book-open";
  if (n.includes("educat") || n.includes("school") || n.includes("university") || n.includes("course") || n.includes("exam")) return "graduation-cap";
  if (n.includes("entertain") || n.includes("game") || n.includes("movie") || n.includes("music")) return "gamepad-2";
  if (n.includes("cloth") || n.includes("shirt") || n.includes("apparel")) return "shirt";
  if (n.includes("saving") || n.includes("emergency") || n.includes("sinking")) return "piggy-bank";
  if (n.includes("shop") || n.includes("accessor")) return "shopping-bag";
  if (n.includes("people") || n.includes("contact")) return "users";
  if (n.includes("adjust")) return "layers";
  if (n.includes("bill") || n.includes("rent") || n.includes("utilit") || n.includes("electric") || n.includes("water") || n.includes("gas")) return "receipt";
  return "tag";
}

/**
 * Icon resolution priority:
 * 1. Assigned subcategory icon (custom non-generic icon, else semantic subcategory fallback)
 * 2. Parent category icon (custom non-generic icon, else semantic category fallback)
 * 3. Appropriate transaction-type icon
 * 4. Generic receipt icon as final fallback
 */
export function resolveTransactionIconName(input: {
  subcategoryIcon?: string | null;
  categoryIcon?: string | null;
  subcategory?: string | null;
  parentCategory?: string | null;
  category?: string | null;
  transactionType?: string | null;
  kind?: string | null;
}): string {
  // 1. Subcategory icon
  if (!isGenericCategoryIcon(input.subcategoryIcon)) {
    return input.subcategoryIcon!.trim();
  }
  if (input.subcategory) {
    const subFallback = getCategoryIconNameFallback(input.subcategory);
    if (subFallback !== "tag") return subFallback;
  }

  // 2. Parent / direct category icon
  if (!isGenericCategoryIcon(input.categoryIcon)) {
    return input.categoryIcon!.trim();
  }
  for (const label of [input.category, input.parentCategory]) {
    if (!label) continue;
    const catFallback = getCategoryIconNameFallback(label);
    if (catFallback !== "tag") return catFallback;
  }

  // 3. Transaction-type icon
  const txType = (input.transactionType || input.kind || "").toLowerCase();
  if (txType === "transfer") return "arrow-left-right";
  if (txType === "refund") return "rotate-ccw";
  if (txType === "debt_payment" || txType === "debt_collection") return "hand-coins";
  if (txType === "investment_buy" || txType === "investment_sell") return "chart-no-axes-combined";
  if (txType === "adjustment") return "layers";
  if (txType === "income") return "arrow-down-left";
  if (txType === "expense") return "arrow-up-right";

  // 4. Generic final fallback
  return "receipt";
}

export interface AccountIconOption {
  icon: string;
  label: string;
}

export const ACCOUNT_ICON_OPTIONS: AccountIconOption[] = [
  { icon: "landmark", label: "Commercial Bank" },
  { icon: "piggy-bank", label: "Savings Account" },
  { icon: "wallet", label: "Cash Wallet" },
  { icon: "banknote", label: "Cash Reserves" },
  { icon: "credit-card", label: "Credit / Debit Card" },
  { icon: "lock", label: "Fixed Deposit" },
  { icon: "smartphone", label: "Digital Wallet" },
  { icon: "chart-no-axes-combined", label: "Investment Account" },
  { icon: "shield-check", label: "Emergency Fund" },
  { icon: "briefcase-business", label: "Business Account" },
  { icon: "coins", label: "Crypto / Multi-Currency" },
  { icon: "building-2", label: "Institution" },
  { icon: "globe", label: "Online / Global" },
  { icon: "home", label: "Mortgage / Property" },
  { icon: "layers", label: "Custom Account" },
];

export const ACCOUNT_COLOR_PALETTE: Array<{ label: string; hex: string }> = [
  { label: "Obsidian Black", hex: "#111318" },
  { label: "Slate Charcoal", hex: "#475569" },
  { label: "Forest Green", hex: "#166534" },
  { label: "Deep Navy", hex: "#1E40AF" },
  { label: "Ocean Teal", hex: "#0F766E" },
  { label: "Indigo", hex: "#3730A3" },
  { label: "Warm Amber", hex: "#B45309" },
  { label: "Burgundy", hex: "#991B1B" },
  { label: "Pure White", hex: "#FFFFFF" },
];

export const ACCOUNT_BG_PALETTE: Array<{ label: string; hex: string | null }> = [
  { label: "Default", hex: null },
  { label: "Cool Grey", hex: "#E5EAF0" },
  { label: "Crisp White", hex: "#FFFFFF" },
  { label: "Dark Onyx", hex: "#111318" },
  { label: "Pale Mint", hex: "#DCFCE7" },
  { label: "Pale Blue", hex: "#DBEAFE" },
  { label: "Soft Slate", hex: "#F1F5F9" },
  { label: "Pale Amber", hex: "#FEF3C7" },
  { label: "Pale Rose", hex: "#FEE2E2" },
];

function isDarkHex(hex?: string | null): boolean {
  if (!hex) return false;
  const clean = hex.trim().replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

export function getDefaultAccountIconName(accountType: string): string {
  const map: Record<string, string> = {
    cash: "wallet",
    bank: "landmark",
    savings: "piggy-bank",
    credit_card: "credit-card",
    prepaid_card: "credit-card",
    wallet: "smartphone",
    business_account: "briefcase-business",
    investment: "chart-no-axes-combined",
    fixed_deposit: "lock",
    crypto: "coins",
    loan_account: "hand-coins",
    mortgage: "home",
    overdraft: "receipt",
    external: "globe",
    other: "layers",
  };
  return map[accountType] ?? "landmark";
}

export function resolveAccountVisual(account: {
  type: string;
  icon?: string | null;
  color?: string | null;
  iconBg?: string | null;
}): { icon: string; fg: string; bg: string; isDarkBg: boolean } {
  const customIcon = account.icon && account.icon !== account.type && account.icon !== "circle"
    ? account.icon
    : account.icon && account.icon !== "circle" && !["cash", "bank", "savings", "credit_card", "business_account", "fixed_deposit", "prepaid_card", "loan_account"].includes(account.icon)
      ? account.icon
      : undefined;
  const icon = customIcon || getDefaultAccountIconName(account.type);

  const defaultDarkTypes = new Set(["cash", "bank", "credit_card", "business_account"]);
  const hasCustomBg = Boolean(account.iconBg && account.iconBg.trim());
  const bg = hasCustomBg
    ? account.iconBg!.trim()
    : defaultDarkTypes.has(account.type)
      ? "#111318"
      : "#E5EAF0";

  const darkBg = isDarkHex(bg);
  let fg = account.color && account.color.trim() && account.color !== "#13845B"
    ? account.color.trim()
    : darkBg
      ? "#FFFFFF"
      : "#111318";

  // Guarantee accessible contrast: never allow dark-on-dark or white-on-light icon
  if (darkBg && isDarkHex(fg)) fg = "#FFFFFF";
  if (!darkBg && !isDarkHex(fg)) fg = "#111318";

  return { icon, fg, bg, isDarkBg: darkBg };
}

export function getProfileTone(type: "personal" | "business", index: number): ToneStyle {
  if (type === "personal") return TONE_STYLES.purple;
  const businessCycle: SemanticTone[] = ["mint", "blue", "teal", "orange"];
  return TONE_STYLES[businessCycle[index % businessCycle.length]];
}

export function getAccountTone(accountType: string): ToneStyle {
  if (accountType === "cash") return TONE_STYLES.emerald;
  if (accountType === "savings") return TONE_STYLES.teal;
  if (accountType === "credit_card") return TONE_STYLES.coral;
  if (accountType === "business_account") return TONE_STYLES.orange;
  if (accountType === "investment" || accountType === "fixed_deposit") return TONE_STYLES.purple;
  return TONE_STYLES.blue;
}

/** Black & White Monochrome Design Tokens matching visual references */
export const FINTECH_TOKENS = {
  canvas: "var(--canvas)",
  charcoal: "var(--surface)",
  charcoalElevated: "var(--surface-elevated)",
  borderDark: "var(--line)",
  whiteSheet: "var(--surface)",
  darkInset: "var(--dark-card)",
  lime: "#08090B",
  limeHover: "#191C22",
  limeInk: "#FFFFFF",
  textPrimary: "#111318",
  textMuted: "#626A75",
  textOnWhite: "#111318",
  darkTooltipBg: "#111318",
  darkTooltipBorder: "#272B32",
  darkGrid: "#E1E5EA",
};

/** Monochrome 3D Icon Surface System (charcoal/black & white bevels + subtle greyscale hierarchy) */
export const ICON_COLOR_TOKENS: Record<SemanticTone | "yellow", { fg: string; bg: string }> = {
  emerald: { fg: "#FFFFFF", bg: "#111318" },
  mint: { fg: "#FFFFFF", bg: "#111318" },
  blue: { fg: "#FFFFFF", bg: "#191C22" },
  purple: { fg: "#FFFFFF", bg: "#111318" },
  orange: { fg: "#FFFFFF", bg: "#191C22" },
  coral: { fg: "#111318", bg: "#E5EAF0" },
  teal: { fg: "#FFFFFF", bg: "#111318" },
  yellow: { fg: "#111318", bg: "#E5EAF0" },
  slate: { fg: "#111318", bg: "#F5F6F8" },
};

export const DARK_TONE_STYLES: Record<SemanticTone, { iconBg: string; iconFg: string; pillBg: string; pillFg: string; barFill: string }> = {
  emerald: { iconBg: "#111318", iconFg: "#FFFFFF", pillBg: "#EAF4EE", pillFg: "#166534", barFill: "#08090B" },
  mint: { iconBg: "#111318", iconFg: "#FFFFFF", pillBg: "#EAF4EE", pillFg: "#166534", barFill: "#111318" },
  blue: { iconBg: "#191C22", iconFg: "#FFFFFF", pillBg: "#E5EAF0", pillFg: "#111318", barFill: "#3B424D" },
  purple: { iconBg: "#111318", iconFg: "#FFFFFF", pillBg: "#E5EAF0", pillFg: "#111318", barFill: "#272B32" },
  orange: { iconBg: "#191C22", iconFg: "#FFFFFF", pillBg: "#F5F6F8", pillFg: "#626A75", barFill: "#626A75" },
  coral: { iconBg: "#E5EAF0", iconFg: "#111318", pillBg: "#FBECEE", pillFg: "#991B1B", barFill: "#9299A3" },
  teal: { iconBg: "#111318", iconFg: "#FFFFFF", pillBg: "#E5EAF0", pillFg: "#111318", barFill: "#4B5563" },
  slate: { iconBg: "#F5F6F8", iconFg: "#111318", pillBg: "#F5F6F8", pillFg: "#626A75", barFill: "#626A75" },
};

export function getCategorySemanticColors(categoryName: string, kind?: string): { fg: string; bg: string } {
  const tone = getCategoryVisualTone(categoryName, kind).tone;
  return ICON_COLOR_TOKENS[tone];
}
