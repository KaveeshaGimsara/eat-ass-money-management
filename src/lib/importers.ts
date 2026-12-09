export type ImportedTransaction = {
  account: string;
  category: string;
  currency: string;
  amount: number;
  kind: "income" | "expense";
  description: string;
  payee: string;
  paymentMethod: string;
  occurredAt: string;
  transfer: boolean;
  externalKey: string;
  raw: Record<string, string>;
};

export type ImportedTransfer = {
  sourceAccount: string;
  destinationAccount: string;
  sourceAmount: number;
  destinationAmount: number;
  currency: string;
  occurredAt: string;
  note: string;
  externalKey: string;
};

export type ColumnMapping = {
  date?: string;
  amount?: string;
  account?: string;
  category?: string;
  currency?: string;
  kind?: string;
  description?: string;
  payee?: string;
  paymentMethod?: string;
};

export type ImportPreview = {
  transactions: ImportedTransaction[];
  transfers: ImportedTransfer[];
  unresolvedTransfers: ImportedTransaction[];
  accounts: string[];
  headers: string[];
  rows: number;
  source: "wallet" | "generic";
  duplicateCount: number;
  duplicateTransferCount: number;
  internalDuplicateCount: number;
};

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && line[i + 1] === '"' && quoted) {
      cell += '"';
      i++;
    } else if (c === '"') {
      quoted = !quoted;
    } else if (c === delimiter && !quoted) {
      out.push(cell);
      cell = "";
    } else {
      cell += c;
    }
  }
  out.push(cell);
  return out;
}

export function parseDelimited(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (!lines.length) return { headers: [], rows: [] };

  const first = lines[0];
  const semis = (first.match(/;/g) || []).length;
  const commas = (first.match(/,/g) || []).length;
  const delimiter = semis > commas ? ";" : ",";
  const headers = splitCsvLine(first, delimiter).map((h) => h.trim().toLowerCase());

  const rows = lines.slice(1).map((line) => {
    const vals = splitCsvLine(line, delimiter);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = (vals[i] ?? "").trim();
    });
    return row;
  });

  return { headers, rows };
}

const num = (v: string): number => {
  const n = Number(String(v ?? "").replace(/[, ]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const truthy = (v: string): boolean => ["true", "1", "yes", "y"].includes(String(v).toLowerCase());

const normalizeDate = (v: string): string => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

export function buildTransactionFingerprint(input: {
  account: string;
  currency: string;
  kind: "income" | "expense";
  amount: number;
  occurredAt: string;
  category: string;
  description?: string;
}): string {
  return [
    input.account.trim().toLowerCase(),
    input.currency.trim().toUpperCase(),
    input.kind,
    input.amount.toFixed(2),
    input.occurredAt,
    input.category.trim().toLowerCase(),
    (input.description ?? "").trim().toLowerCase(),
  ].join("|");
}

export function buildTransferFingerprint(input: {
  sourceAccount: string;
  destinationAccount: string;
  currency: string;
  sourceAmount: number;
  destinationAmount: number;
  occurredAt: string;
}): string {
  return [
    input.sourceAccount.trim().toLowerCase(),
    input.destinationAccount.trim().toLowerCase(),
    input.currency.trim().toUpperCase(),
    input.sourceAmount.toFixed(2),
    input.destinationAmount.toFixed(2),
    input.occurredAt,
  ].join("|");
}

export function previewWalletRows(rows: Record<string, string>[], headers: string[] = []): ImportPreview {
  const transactions: ImportedTransaction[] = [];
  const transferRows: ImportedTransaction[] = [];
  const accounts = new Set<string>();
  const seenKeys = new Set<string>();
  let internalDuplicateCount = 0;

  for (const r of rows) {
    const account = r.account || r.Account || "Imported account";
    accounts.add(account);
    const amount = num(r.amount ?? r.Amount ?? "0");
    const type = String(r.type ?? r.Type ?? (amount >= 0 ? "Income" : "Expenses")).toLowerCase();
    const isTransfer =
      truthy(r.transfer ?? r.Transfer ?? "") || String(r.category ?? "").toUpperCase() === "TRANSFER";
    const kind: "income" | "expense" = type.includes("income") || amount > 0 ? "income" : "expense";
    const currency = (r.currency || "LKR").toUpperCase();
    const category = r.category || "Uncategorised";
    const description = r.payee || r.merchant || r.note || r.category || "Bank Entry";
    const occurredAt = normalizeDate(r.date || r.Date || "");
    const absAmount = Math.abs(amount);
    const externalKey = buildTransactionFingerprint({
      account,
      currency,
      kind,
      amount: absAmount,
      occurredAt,
      category,
      description,
    });

    const tx: ImportedTransaction = {
      account,
      category,
      currency,
      amount: absAmount,
      kind,
      description,
      payee: r.payee || "",
      paymentMethod: r.payment_type_local || r.payment_type || "",
      occurredAt,
      transfer: isTransfer,
      externalKey,
      raw: r,
    };

    if (isTransfer) {
      transferRows.push(tx);
    } else if (seenKeys.has(externalKey)) {
      internalDuplicateCount++;
    } else {
      seenKeys.add(externalKey);
      transactions.push(tx);
    }
  }

  // Wallet exports lack an explicit transfer ID. Pair exact timestamp + amount + currency debit/credit pairs.
  // Ambiguous (>2 rows in bucket) or unpaired rows are NEVER silently turned into income/expense; they are flagged for review.
  const groups = new Map<string, ImportedTransaction[]>();
  for (const t of transferRows) {
    const key = [t.occurredAt, t.amount.toFixed(2), t.currency].join("|");
    groups.set(key, [...(groups.get(key) || []), t]);
  }

  const transfers: ImportedTransfer[] = [];
  const unresolvedTransfers: ImportedTransaction[] = [];

  for (const group of groups.values()) {
    if (group.length === 2) {
      const debit = group.find((x) => x.kind === "expense");
      const credit = group.find((x) => x.kind === "income");
      if (debit && credit && debit.account !== credit.account) {
        transfers.push({
          sourceAccount: debit.account,
          destinationAccount: credit.account,
          sourceAmount: debit.amount,
          destinationAmount: credit.amount,
          currency: debit.currency,
          occurredAt: debit.occurredAt,
          note: "Imported Wallet transfer",
          externalKey: buildTransferFingerprint({
            sourceAccount: debit.account,
            destinationAccount: credit.account,
            currency: debit.currency,
            sourceAmount: debit.amount,
            destinationAmount: credit.amount,
            occurredAt: debit.occurredAt,
          }),
        });
        continue;
      }
    }
    unresolvedTransfers.push(...group);
  }

  return {
    transactions,
    transfers,
    unresolvedTransfers,
    accounts: [...accounts],
    headers,
    rows: rows.length,
    source: "wallet",
    duplicateCount: internalDuplicateCount,
    duplicateTransferCount: 0,
    internalDuplicateCount,
  };
}

export function previewGenericRows(
  rows: Record<string, string>[],
  headers: string[] = [],
  mapping?: ColumnMapping,
): ImportPreview {
  const seenKeys = new Set<string>();
  const transactions: ImportedTransaction[] = [];
  let internalDuplicateCount = 0;

  for (const r of rows) {
    const rawKind = mapping?.kind ? r[mapping.kind] : (r.type ?? r.kind ?? "expense");
    const rawAmount = num((mapping?.amount ? r[mapping.amount] : r.amount || r.value || "0") ?? "0");
    const kind: "income" | "expense" =
      String(rawKind).toLowerCase().includes("income") || (!r.type && !r.kind && rawAmount > 0)
        ? "income"
        : "expense";
    const account = (mapping?.account ? r[mapping.account] : r.account || r.wallet) || "Cash";
    const category = (mapping?.category ? r[mapping.category] : r.category) || "Uncategorised";
    const currency = ((mapping?.currency ? r[mapping.currency] : r.currency) || "LKR").toUpperCase();
    const payee = (mapping?.payee ? r[mapping.payee] : r.payee || r.merchant) || "";
    const description =
      (mapping?.description ? r[mapping.description] : r.description || r.note || r.name) ||
      payee ||
      (category !== "Uncategorised" ? category : "Bank Entry");
    const paymentMethod =
      (mapping?.paymentMethod ? r[mapping.paymentMethod] : r.payment_method || r.paymentmethod) || "";
    const occurredAt = normalizeDate((mapping?.date ? r[mapping.date] : r.date || r.datetime) || "");
    const absAmount = Math.abs(rawAmount);
    const externalKey = buildTransactionFingerprint({
      account,
      currency,
      kind,
      amount: absAmount,
      occurredAt,
      category,
      description,
    });

    if (seenKeys.has(externalKey)) {
      internalDuplicateCount++;
      continue;
    }
    seenKeys.add(externalKey);

    transactions.push({
      account,
      category,
      currency,
      amount: absAmount,
      kind,
      description,
      payee,
      paymentMethod,
      occurredAt,
      transfer: false,
      externalKey,
      raw: r,
    });
  }

  return {
    transactions,
    transfers: [],
    unresolvedTransfers: [],
    accounts: [...new Set(transactions.map((x) => x.account))],
    headers,
    rows: rows.length,
    source: "generic",
    duplicateCount: internalDuplicateCount,
    duplicateTransferCount: 0,
    internalDuplicateCount,
  };
}

export function buildImportPreview(text: string, mapping?: ColumnMapping): ImportPreview {
  const { headers, rows } = parseDelimited(text);
  if (!rows.length) {
    throw new Error("No rows found in this file.");
  }
  const isWallet =
    !mapping &&
    headers.includes("account") &&
    headers.includes("transfer") &&
    headers.includes("ref_currency_amount");

  return isWallet ? previewWalletRows(rows, headers) : previewGenericRows(rows, headers, mapping);
}
