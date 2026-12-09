// Shared monetary formatting utilities preserving precision for ledger records
// while keeping dashboard KPI cards and chart axes compact (K / M / B).

const CURRENCY_PREFIX_CACHE = new Map<string, string>();

function getCurrencyPrefix(currency = "LKR"): string {
  const code = (currency || "LKR").trim().toUpperCase() || "LKR";
  const cached = CURRENCY_PREFIX_CACHE.get(code);
  if (cached) return cached;
  CURRENCY_PREFIX_CACHE.set(code, code);
  return code;
}

function safeFinite(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return value;
}

function stripTrailingZeroDecimals(raw: string): string {
  return raw.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
}

/**
 * Formats a plain numeric value using compact financial suffixes:
 *  - 850 -> "850"
 *  - 1,250 -> "1.25K"
 *  - 12,500 -> "12.5K"
 *  - 130,000 -> "130K"
 *  - 1,185,190 -> "1.19M"
 *  - 25,000,000 -> "25M"
 *  - 1,500,000,000 -> "1.5B"
 */
export function formatCompactNumber(amount: number | null | undefined, locale = "en-US"): string {
  const n = safeFinite(amount);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";

  if (abs < 1000) {
    const rounded = Math.round(abs * 100) / 100;
    return `${sign}${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(rounded)}`;
  }

  let scaled = abs;
  let suffix = "";
  if (abs >= 1_000_000_000) {
    scaled = abs / 1_000_000_000;
    suffix = "B";
  } else if (abs >= 1_000_000) {
    scaled = abs / 1_000_000;
    suffix = "M";
  } else {
    scaled = abs / 1_000;
    suffix = "K";
  }

  // Round to at most 2 decimals for readable KPI display (< 100 gets up to 2 decimals, >= 100 gets integer/1 decimal)
  const digits = scaled >= 100 ? 0 : 2;
  const fixed = scaled.toFixed(digits);
  return `${sign}${stripTrailingZeroDecimals(fixed)}${suffix}`;
}

export function formatCompactCurrency(
  amount: number | null | undefined,
  currency = "LKR",
  locale = "en-US",
  hide = false,
): string {
  const prefix = getCurrencyPrefix(currency);
  if (hide) return `${prefix} ••••••`;
  const n = safeFinite(amount);
  const compact = formatCompactNumber(Math.abs(n), locale);
  return n < 0 ? `-${prefix} ${compact}` : `${prefix} ${compact}`;
}

export function formatExactCurrency(
  amount: number | null | undefined,
  currency = "LKR",
  locale = "en-US",
  hide = false,
): string {
  const prefix = getCurrencyPrefix(currency);
  if (hide) return `${prefix} ••••••`;
  const n = safeFinite(amount);
  const absFormatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(n));
  return n < 0 ? `-${prefix} ${absFormatted}` : `${prefix} ${absFormatted}`;
}

export function formatCompactAxis(amount: number | null | undefined): string {
  return formatCompactNumber(amount, "en-US");
}

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Returns YYYY-MM-DD in the local timezone without UTC midnight shift. */
export function toLocalDateKey(input: Date | string | null | undefined = new Date()): string {
  if (typeof input === "string" && DATE_ONLY_PATTERN.test(input.trim())) {
    return input.trim();
  }
  const dt = input instanceof Date ? input : input ? new Date(input) : new Date();
  if (!Number.isFinite(dt.getTime())) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toLocalMonthKey(input: Date | string | null | undefined = new Date()): string {
  return toLocalDateKey(input).slice(0, 7);
}

/** Converts a YYYY-MM-DD date input to an ISO string anchored at local noon to prevent cross-timezone day shifts. */
export function localDateInputToIso(dateStr: string, preserveIso?: string | null): string {
  const trimmed = dateStr.trim();
  if (preserveIso && toLocalDateKey(preserveIso) === trimmed) {
    return preserveIso;
  }
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return new Date(`${trimmed}T12:00:00`).toISOString();
  }
  const parsed = new Date(trimmed);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString();
}
