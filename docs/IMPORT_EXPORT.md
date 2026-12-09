# Import, Export, Backups & Reconciliation

## 1. Guided CSV / Excel / Wallet Import (`src/lib/importers.ts`)

1. **File Ingestion:** Upload `.csv`, `.xlsx` (converted cleanly via SheetJS), or `.txt` delimited exports. `parseDelimited` auto-detects `;` and `,` delimiters and quoted fields.
2. **Column Mapping (`ColumnMapping`):** Auto-detects `Date`, `Amount`, `Account`, `Category`, `Currency`, `Description`, and `Payee` headers while allowing the owner to interactively override any column in the Guided Import Modal before committing.
3. **Wallet by BudgetBakers Auto-Pairing:** Recognizes native Wallet CSV columns (`account`, `transfer`, `ref_currency_amount`) and pairs debit/credit rows into internal `ImportedTransfer` entries, surfacing `unresolvedTransfers` cleanly for review instead of fabricating fake expenses.
4. **Deduplication & Deterministic Fingerprinting:** Every row receives a deterministic `externalKey`; duplicate rows inside the file or against existing records are skipped and counted (`duplicateCount`).
5. **Atomic Batch Commit & Rollback:** Commits tag imported transactions and transfers with `importBatchId` so the owner can roll back an entire batch in one click (`import.rollback`).

## 2. Human-Readable Exports

- **CSV:** Exports filtered transactions (`Date`, `Kind`, `Account`, `Category`, `Subcategory`, `Amount`, `Currency`, `Payee`, `Description`).
- **Excel (`.xlsx`):** Generates multi-sheet workbooks (`Transactions` and `Debts & Loans`) via `xlsx`.
- **PDF Report:** Generates printable executive summaries via `jspdf` displaying Net Worth, Assets vs Liabilities, Income vs Net Expenses, and recent activity.

## 3. Full-Fidelity JSON Backup & Restore (`3.0-single-owner`)

Implemented in [`src/lib/finance/backup.ts`](../src/lib/finance/backup.ts):
- Exports every domain entity (`ownerSettings`, `profiles`, `accountGroups`, `accounts`, `categories`, `transactions`, `refunds`, `transfers`, `people`, `debts`, `debtPayments`, `loans`, `loanPayments`, `budgets`, `bills`, `subscriptions`, `recurringTransactions`, `savingsGoals`, `investments`, `investmentTransactions`, `labels`, `automaticRules`, `transactionTemplates`, `shoppingLists`, `shoppingListItems`, `warranties`) alongside an FNV-1a checksum.
- `validateBackupPayload` validates schema integrity, split sums, profile references, and transfer pairs before writing anything in `backup.restore`.

## 4. Statement Reconciliation

- Owners enter the bank statement closing balance for any account; `reconciliation.create` computes the live `ledger_entries` balance, persists a `reconciliation_sessions` audit record marked either `balanced` or `discrepancy` with exact variance, and pairs cleanly with the Balance Adjustment workflow.
