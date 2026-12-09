import { fromCents, toCents } from "./ledger";
import type {
  Account,
  AccountInterestRateChange,
  FixedDeposit,
  FixedDepositContribution,
  FixedDepositRateChange,
} from "./types";

const MS_PER_DAY = 86_400_000;

function toUtcMs(dateStr: string): number {
  const iso = dateStr.slice(0, 10);
  return new Date(`${iso}T00:00:00.000Z`).getTime();
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = toUtcMs(startIso);
  const e = toUtcMs(endIso);
  if (e <= s) return 0;
  return Math.round((e - s) / MS_PER_DAY);
}

export interface RateSegment {
  startDate: string;
  endDate: string;
  annualRatePct: number;
  days: number;
  interestEarned: number;
}

export interface FixedDepositSummary {
  totalPrincipalContributed: number;
  currentApplicableRate: number;
  interestEarnedToDate: number;
  monthlyInterestEstimate: number;
  totalMaturityValueEstimate: number;
  daysRemaining: number;
  segments: RateSegment[];
}

/**
 * Computes piecewise interest for a Fixed Deposit or Monthly Recurring Deposit.
 * When a bank rate change is logged with an `effectiveDate`, historical segments before
 * `effectiveDate` keep their historical rate cleanly — never retroactively overwritten.
 */
export function computeFixedDepositSummary(
  fd: FixedDeposit,
  rateHistory: FixedDepositRateChange[] = [],
  contributions: FixedDepositContribution[] = [],
  asOfDate = new Date().toISOString().slice(0, 10),
): FixedDepositSummary {
  const fdContribs = contributions.filter((c) => c.fixedDepositId === fd.id);
  const totalPrincipalContributed = fromCents(
    toCents(fd.principalAmount) + fdContribs.reduce((s, c) => s + toCents(c.amount), 0),
  );

  // Build ordered rate timeline starting on fd.startDate
  const changes = rateHistory
    .filter((r) => r.fixedDepositId === fd.id)
    .slice()
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  // Initial rate before any change is either the earliest change's previousRate or fd.annualInterestRate
  const initialRate = changes.length > 0 ? changes[0].previousRate : fd.annualInterestRate;

  const endCap = fd.earlyWithdrawnAt && fd.earlyWithdrawnAt < asOfDate ? fd.earlyWithdrawnAt : asOfDate;
  const accruedUntil = endCap > fd.maturityDate ? fd.maturityDate : endCap;

  const segments: RateSegment[] = [];
  if (accruedUntil > fd.startDate) {
    let cursor = fd.startDate;
    let activeRate = initialRate;

    for (const ch of changes) {
      if (ch.effectiveDate <= fd.startDate) {
        activeRate = ch.newRate;
        continue;
      }
      if (ch.effectiveDate >= accruedUntil) break;
      const days = diffDaysInclusive(cursor, ch.effectiveDate);
      if (days > 0) {
        const interest =
          fd.calculationMethod === "simple"
            ? totalPrincipalContributed * (activeRate / 100) * (days / 365)
            : totalPrincipalContributed * (Math.pow(1 + activeRate / 100 / 12, days / 30.4375) - 1);
        segments.push({
          startDate: cursor,
          endDate: ch.effectiveDate,
          annualRatePct: activeRate,
          days,
          interestEarned: Math.round(interest * 100) / 100,
        });
      }
      cursor = ch.effectiveDate;
      activeRate = ch.newRate;
    }

    const tailDays = diffDaysInclusive(cursor, accruedUntil);
    if (tailDays > 0) {
      const interest =
        fd.calculationMethod === "simple"
          ? totalPrincipalContributed * (activeRate / 100) * (tailDays / 365)
          : totalPrincipalContributed * (Math.pow(1 + activeRate / 100 / 12, tailDays / 30.4375) - 1);
      segments.push({
        startDate: cursor,
        endDate: accruedUntil,
        annualRatePct: activeRate,
        days: tailDays,
        interestEarned: Math.round(interest * 100) / 100,
      });
    }
  }

  // Determine current effective rate as of `asOfDate`
  let currentApplicableRate = initialRate;
  for (const ch of changes) {
    if (ch.effectiveDate <= asOfDate) {
      currentApplicableRate = ch.newRate;
    }
  }

  const interestEarnedToDate = Math.round(segments.reduce((s, x) => s + x.interestEarned, 0) * 100) / 100;
  const monthlyInterestEstimate = Math.round(((totalPrincipalContributed * (currentApplicableRate / 100)) / 12) * 100) / 100;

  // Estimate remaining interest until maturityDate
  const remainingStart = accruedUntil > fd.startDate ? accruedUntil : fd.startDate;
  const remainingDays = Math.max(0, diffDaysInclusive(remainingStart, fd.maturityDate));
  const futureMonths = fd.isRecurring ? Math.max(0, Math.round(remainingDays / 30.4375)) : 0;
  const futureRecurringPrincipal = futureMonths * (fd.monthlyContribution ?? 0);
  const averageFuturePrincipal = totalPrincipalContributed + futureRecurringPrincipal / 2;

  const remainingInterest =
    remainingDays > 0 && fd.status === "active"
      ? fd.calculationMethod === "simple"
        ? averageFuturePrincipal * (currentApplicableRate / 100) * (remainingDays / 365)
        : averageFuturePrincipal * (Math.pow(1 + currentApplicableRate / 100 / 12, remainingDays / 30.4375) - 1)
      : 0;

  const totalMaturityValueEstimate =
    Math.round((totalPrincipalContributed + futureRecurringPrincipal + interestEarnedToDate + remainingInterest) * 100) /
    100;

  return {
    totalPrincipalContributed,
    currentApplicableRate,
    interestEarnedToDate,
    monthlyInterestEstimate,
    totalMaturityValueEstimate,
    daysRemaining: fd.status === "active" ? diffDaysInclusive(asOfDate, fd.maturityDate) : 0,
    segments,
  };
}

export interface BankInterestProjection {
  interestEnabled: boolean;
  effectiveAnnualRate: number;
  estimatedMonthlyInterest: number;
  estimatedYearlyInterest: number;
  meetsMinimumBalance: boolean;
}

/**
 * Estimates bank savings/checking interest WITHOUT mutating real ledger balance.
 * Actual bank interest only affects the balance when recorded via an explicit credited transaction.
 */
export function computeBankAccountInterestProjection(
  account: Pick<Account, "id" | "balance" | "interestEnabled" | "annualInterestRate" | "minimumBalance" | "interestCalcMethod">,
  rateHistory: AccountInterestRateChange[] = [],
  asOfDate = new Date().toISOString().slice(0, 10),
): BankInterestProjection {
  if (!account.interestEnabled) {
    return {
      interestEnabled: false,
      effectiveAnnualRate: 0,
      estimatedMonthlyInterest: 0,
      estimatedYearlyInterest: 0,
      meetsMinimumBalance: true,
    };
  }

  let effectiveRate = account.annualInterestRate ?? 0;
  const history = rateHistory
    .filter((r) => r.accountId === account.id && r.effectiveDate <= asOfDate)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  if (history.length > 0) {
    effectiveRate = history[history.length - 1].newRate;
  }

  const meetsMinimumBalance =
    account.minimumBalance == null || account.balance >= account.minimumBalance;

  if (account.balance <= 0 || effectiveRate <= 0 || !meetsMinimumBalance) {
    return {
      interestEnabled: true,
      effectiveAnnualRate: effectiveRate,
      estimatedMonthlyInterest: 0,
      estimatedYearlyInterest: 0,
      meetsMinimumBalance,
    };
  }

  const annualFactor =
    account.interestCalcMethod === "compound_monthly" || account.interestCalcMethod === "daily_balance"
      ? Math.pow(1 + effectiveRate / 100 / 12, 12) - 1
      : effectiveRate / 100;

  const estimatedYearlyInterest = Math.round(account.balance * annualFactor * 100) / 100;
  const estimatedMonthlyInterest = Math.round(((account.balance * (effectiveRate / 100)) / 12) * 100) / 100;

  return {
    interestEnabled: true,
    effectiveAnnualRate: effectiveRate,
    estimatedMonthlyInterest,
    estimatedYearlyInterest,
    meetsMinimumBalance,
  };
}
