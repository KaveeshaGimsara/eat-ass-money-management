import type { AutomaticRule, Transaction } from "./types";

/**
 * Safe arithmetic expression evaluator for the quick transaction amount calculator.
 * Supports digits, decimal points, whitespace, +, -, *, /, and parentheses without eval().
 */
export function evaluateAmountExpression(raw: string): number | null {
  const expr = raw.replace(/,/g, "").trim();
  if (!expr) return null;
  if (!/^[0-9+\-*/().\s]+$/.test(expr)) return null;

  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ("+-*/()".includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    let numStr = "";
    while (i < expr.length && /[0-9.]/.test(expr[i])) {
      numStr += expr[i];
      i++;
    }
    if (!/^\d*(\.\d+)?$/.test(numStr) || numStr === ".") return null;
    tokens.push(numStr);
  }

  let pos = 0;
  function parseExpr(): number {
    let left = parseTerm();
    while (tokens[pos] === "+" || tokens[pos] === "-") {
      const op = tokens[pos++];
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (tokens[pos] === "*" || tokens[pos] === "/") {
      const op = tokens[pos++];
      const right = parseFactor();
      if (op === "/" && right === 0) throw new Error("Division by zero");
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number {
    const tok = tokens[pos];
    if (tok === "+") {
      pos++;
      return parseFactor();
    }
    if (tok === "-") {
      pos++;
      return -parseFactor();
    }
    if (tok === "(") {
      pos++;
      const val = parseExpr();
      if (tokens[pos] !== ")") throw new Error("Mismatched parenthesis");
      pos++;
      return val;
    }
    if (!tok) throw new Error("Unexpected end");
    pos++;
    return Number(tok);
  }

  try {
    const val = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(val)) return null;
    return Math.round(val * 100) / 100;
  } catch {
    return null;
  }
}

export function doesRuleMatchTransaction(rule: AutomaticRule, tx: Transaction): boolean {
  if (!rule.isActive || tx.isDeleted) return false;
  if (rule.profileId !== tx.profileId) return false;
  if (rule.matchKind && rule.matchKind !== tx.kind) return false;
  if (rule.matchAccountId && rule.matchAccountId !== tx.accountId) return false;
  if (rule.minAmount != null && tx.amount < rule.minAmount) return false;
  if (rule.maxAmount != null && tx.amount > rule.maxAmount) return false;

  if (rule.matchPayee) {
    const p = (tx.payee || "").toLowerCase();
    if (!p.includes(rule.matchPayee.toLowerCase())) return false;
  }
  if (rule.matchKeyword) {
    const kw = rule.matchKeyword.toLowerCase();
    const hay = `${tx.description} ${tx.note || ""} ${tx.payee || ""}`.toLowerCase();
    if (!hay.includes(kw)) return false;
  }
  return Boolean(
    rule.matchPayee ||
      rule.matchKeyword ||
      rule.matchAccountId ||
      rule.minAmount != null ||
      rule.maxAmount != null,
  );
}

export interface RuleMatchPreview {
  transactionId: string;
  ruleId: string;
  ruleName: string;
  currentCategory: string;
  nextCategory?: string;
  nextLabel?: string;
}

export function previewAutomaticRules(
  rules: AutomaticRule[],
  transactions: Transaction[],
): RuleMatchPreview[] {
  const matches: RuleMatchPreview[] = [];
  for (const tx of transactions) {
    for (const rule of rules) {
      if (!doesRuleMatchTransaction(rule, tx)) continue;
      const categoryChanges = rule.assignCategoryName && rule.assignCategoryName !== tx.category;
      const labelChanges = rule.assignLabel && !(tx.tags ?? []).includes(rule.assignLabel);
      if (categoryChanges || labelChanges) {
        matches.push({
          transactionId: tx.id,
          ruleId: rule.id,
          ruleName: rule.name,
          currentCategory: tx.category,
          nextCategory: categoryChanges ? rule.assignCategoryName ?? undefined : undefined,
          nextLabel: labelChanges ? rule.assignLabel ?? undefined : undefined,
        });
        break;
      }
    }
  }
  return matches;
}

export function applyRuleMatchesToTransactions(
  matches: RuleMatchPreview[],
  transactions: Transaction[],
): Transaction[] {
  const map = new Map(matches.map((m) => [m.transactionId, m]));
  return transactions.map((tx) => {
    const m = map.get(tx.id);
    if (!m) return tx;
    return {
      ...tx,
      category: m.nextCategory ?? tx.category,
      tags: m.nextLabel ? [...new Set([...(tx.tags ?? []), m.nextLabel])] : tx.tags,
    };
  });
}
