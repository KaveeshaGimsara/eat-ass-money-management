# Debts, Loans & People Mini-Ledger

## Purpose

The Debts & Loans module tracks money **borrowed by the owner** (`debts` + `debt_payments`) and money **lent by the owner** (`loans` + `loan_repayments`) against owner-managed `people` counterparties.

> **Privacy & single-owner boundary:** `people` records are plain bookkeeping contacts only. Contacts never receive logins, invitations, emails from the app, or shared access to financial data.

## People / Contacts Directory

Each `people` record stores:
- `name` & initials avatar (or optional `avatarUrl`)
- `relationship`: `borrower` | `lender` | `customer` | `supplier` | `friend` | `family` | `business_contact`
- Optional `phone`, `email`, `address`, `notes`, and `isArchived` toggle
- Real-time search across name, phone, email, and address with contextual `<ActionMenu />` controls, and `isArchived` toggle

### Per-Person Mini-Ledger Calculations

Computed in [`src/lib/finance/people-ledger.ts`](../src/lib/finance/people-ledger.ts) (`computePersonLedgerSummary` & `computeDebtLoanAnalytics`):
- **Total borrowed:** sum of `principal` across `debts` for that person.
- **Total lent:** sum of `principal` across `loans` for that person.
- **Total paid:** sum of `amount` across `debt_payments` made by the owner.
- **Total received:** sum of `amount` across `loan_repayments` received by the owner.
- **Current outstanding:** separate `outstandingBorrowed` and `outstandingLent`, plus `netOutstanding = outstandingLent - outstandingBorrowed`.
- **Overdue indicators:** any non-settled record where `dueDate < today` and status is not `settled`/`closed`/`forgiven` surfaces as `overdue`.
- **Person Detail View:** displays full contact details, archive/restore toggle, linked debts/loans, and unified chronological payment activity.

## Settlement, Forgiveness & Safe Deletion

- **Partial Payments & Full Settlement:** `debt.pay`, `debt.settle`, `loan.pay`, and `loan.settle` validate against remaining `outstanding` inside a database transaction (`computePaymentApplication`) so balances never go negative. Linked settlement movements update the selected cash/bank account when provided.
- **Forgive / Close:** Owners can forgive or close uncollectible or waived balances (`debt.forgive`, `loan.forgive`), zeroing `outstanding` and transitioning status to `forgiven` cleanly without faking cash receipts.
- **Safe Contact Deletion:** Deleting a person is blocked (`HTTP 409`) whenever any `debts` or `loans` still reference that person; archive the contact instead to preserve historical ledger integrity.
