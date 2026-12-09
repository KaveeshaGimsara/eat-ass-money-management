import { fromCents, toCents } from "./ledger";
import type { Debt, DebtLoanStatus, DebtPayment, Loan, LoanPayment, Person } from "./types";

export function effectiveDebtLoanStatus(
  record: Pick<Debt | Loan, "outstanding" | "dueDate" | "status">,
  referenceDate = new Date().toISOString().slice(0, 10),
): DebtLoanStatus {
  if (toCents(record.outstanding) <= 0) return "settled";
  if (record.dueDate && record.dueDate < referenceDate) return "overdue";
  return record.status === "partially_paid" ? "partially_paid" : "open";
}

export function computePaymentApplication(
  outstanding: number,
  paymentAmount: number,
): { nextOutstanding: number; nextStatus: DebtLoanStatus } {
  const outCents = toCents(outstanding);
  const payCents = toCents(paymentAmount);
  if (payCents <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }
  if (payCents > outCents) {
    throw new Error(`Payment (${fromCents(payCents).toFixed(2)}) exceeds remaining balance (${fromCents(outCents).toFixed(2)}).`);
  }
  const nextCents = outCents - payCents;
  return {
    nextOutstanding: fromCents(nextCents),
    nextStatus: nextCents === 0 ? "settled" : "partially_paid",
  };
}

export interface PersonPaymentActivity {
  id: string;
  kind: "debt_payment" | "loan_payment";
  recordId: string;
  description: string;
  amount: number;
  interestAmount: number;
  currency: string;
  occurredAt: string;
  note?: string | null;
  accountId?: string | null;
}

export interface PersonLedgerSummary {
  person: Person;
  totalBorrowed: number;
  totalLent: number;
  totalPaid: number;
  totalReceived: number;
  outstandingBorrowed: number;
  outstandingLent: number;
  netOutstanding: number; // positive = person owes owner; negative = owner owes person
  overdueCount: number;
  debts: Debt[];
  loans: Loan[];
  paymentHistory: PersonPaymentActivity[];
  recentActivity: PersonPaymentActivity[];
}

export function computePersonLedgerSummary(
  person: Person,
  allDebts: Debt[],
  allDebtPayments: DebtPayment[],
  allLoans: Loan[],
  allLoanPayments: LoanPayment[],
  referenceDate = new Date().toISOString().slice(0, 10),
): PersonLedgerSummary {
  const personDebts = allDebts
    .filter((d) => d.personId === person.id)
    .map((d) => ({ ...d, status: effectiveDebtLoanStatus(d, referenceDate) }));
  const personLoans = allLoans
    .filter((l) => l.personId === person.id)
    .map((l) => ({ ...l, status: effectiveDebtLoanStatus(l, referenceDate) }));

  const debtMap = new Map(personDebts.map((d) => [d.id, d]));
  const loanMap = new Map(personLoans.map((l) => [l.id, l]));

  const relevantDebtPayments = allDebtPayments.filter((p) => debtMap.has(p.debtId));
  const relevantLoanPayments = allLoanPayments.filter((p) => loanMap.has(p.loanId));

  const totalBorrowed = fromCents(personDebts.reduce((s, d) => s + toCents(d.principal), 0));
  const outstandingBorrowed = fromCents(personDebts.reduce((s, d) => s + toCents(d.outstanding), 0));
  const totalLent = fromCents(personLoans.reduce((s, l) => s + toCents(l.principal), 0));
  const outstandingLent = fromCents(personLoans.reduce((s, l) => s + toCents(l.outstanding), 0));

  const totalPaid = fromCents(relevantDebtPayments.reduce((s, p) => s + toCents(p.amount), 0));
  const totalReceived = fromCents(relevantLoanPayments.reduce((s, p) => s + toCents(p.amount), 0));
  const netOutstanding = fromCents(toCents(outstandingLent) - toCents(outstandingBorrowed));

  const overdueCount =
    personDebts.filter((d) => d.status === "overdue").length +
    personLoans.filter((l) => l.status === "overdue").length;

  const paymentHistory: PersonPaymentActivity[] = [
    ...relevantDebtPayments.map((p) => {
      const d = debtMap.get(p.debtId)!;
      return {
        id: p.id,
        kind: "debt_payment" as const,
        recordId: p.debtId,
        description: d.description || "Debt repayment",
        amount: p.amount,
        interestAmount: p.interestAmount,
        currency: d.currency,
        occurredAt: p.occurredAt,
        note: p.note,
        accountId: p.accountId,
      };
    }),
    ...relevantLoanPayments.map((p) => {
      const l = loanMap.get(p.loanId)!;
      return {
        id: p.id,
        kind: "loan_payment" as const,
        recordId: p.loanId,
        description: l.description || "Loan repayment received",
        amount: p.amount,
        interestAmount: p.interestAmount,
        currency: l.currency,
        occurredAt: p.occurredAt,
        note: p.note,
        accountId: p.accountId,
      };
    }),
  ].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  return {
    person,
    totalBorrowed,
    totalLent,
    totalPaid,
    totalReceived,
    outstandingBorrowed,
    outstandingLent,
    netOutstanding,
    overdueCount,
    debts: personDebts,
    loans: personLoans,
    paymentHistory,
    recentActivity: paymentHistory.slice(0, 5),
  };
}

export interface DebtLoanGlobalAnalytics {
  totalBorrowedPrincipal: number;
  totalLentPrincipal: number;
  totalBorrowedOutstanding: number;
  totalLentOutstanding: number;
  netPosition: number;
  overdueDebtsCount: number;
  overdueLoansCount: number;
  settledCount: number;
}

export function computeDebtLoanAnalytics(
  debts: Debt[],
  loans: Loan[],
  visibleProfileIds?: string[],
  referenceDate = new Date().toISOString().slice(0, 10),
): DebtLoanGlobalAnalytics {
  const scopedDebts = visibleProfileIds
    ? debts.filter((d) => visibleProfileIds.includes(d.profileId))
    : debts;
  const scopedLoans = visibleProfileIds
    ? loans.filter((l) => visibleProfileIds.includes(l.profileId))
    : loans;

  const evalDebts = scopedDebts.map((d) => ({ ...d, status: effectiveDebtLoanStatus(d, referenceDate) }));
  const evalLoans = scopedLoans.map((l) => ({ ...l, status: effectiveDebtLoanStatus(l, referenceDate) }));

  const totalBorrowedPrincipal = fromCents(evalDebts.reduce((s, d) => s + toCents(d.principal), 0));
  const totalBorrowedOutstanding = fromCents(evalDebts.reduce((s, d) => s + toCents(d.outstanding), 0));
  const totalLentPrincipal = fromCents(evalLoans.reduce((s, l) => s + toCents(l.principal), 0));
  const totalLentOutstanding = fromCents(evalLoans.reduce((s, l) => s + toCents(l.outstanding), 0));

  return {
    totalBorrowedPrincipal,
    totalLentPrincipal,
    totalBorrowedOutstanding,
    totalLentOutstanding,
    netPosition: fromCents(toCents(totalLentOutstanding) - toCents(totalBorrowedOutstanding)),
    overdueDebtsCount: evalDebts.filter((d) => d.status === "overdue").length,
    overdueLoansCount: evalLoans.filter((l) => l.status === "overdue").length,
    settledCount:
      evalDebts.filter((d) => d.status === "settled").length +
      evalLoans.filter((l) => l.status === "settled").length,
  };
}
