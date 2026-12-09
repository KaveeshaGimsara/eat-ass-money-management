# Complete CRUD, Safe Delete & Data Recovery

Every financial entity supports consistent **Create**, **View Details**, **Edit**, **Archive / Restore** (where applicable), and **Safe Delete** actions exposed through a unified contextual `<ActionMenu />` (`⋮`) and confirmation dialogs (`<ConfirmDialog />`) in [`src/components/ui/primitives.tsx`](../src/components/ui/primitives.tsx).

## Entity CRUD Matrix

| Module | Actions Supported | API Actions (`POST /api/finance`) |
|---|---|---|
| **Transactions** | Create (`Income \| Expense \| Transfer`), Inspect, Edit, Duplicate, Soft-Delete to Recycle Bin, Restore, Permanent Delete | `transaction.create`, `transaction.update`, `transaction.duplicate`, `transaction.delete`, `transaction.restore`, `transaction.permanentDelete` |
| **Accounts & Wallets** | Create, View Details, Edit, Adjust Balance, Reconcile, Record Interest, Update Rate, Archive/Restore, Safe Delete (with reassignment) | `account.create`, `account.update`, `account.updateInterestRate`, `account.recordInterest`, `account.delete` |
| **Financial Profiles** | Create, View Profile Ledger, Edit, Reorder, Archive/Restore, Safe Delete | `profile.create`, `profile.update`, `profile.delete` |
| **Categories & Icons** | Create (Parent/Sub/3rd-level), View Details + Related Transactions, Edit, Reorder, Safe Delete (dependency reassignment) | `category.create`, `category.update`, `category.delete` |
| **Budgets** | Create, Edit, Duplicate, Copy, Safe Delete | `budget.create`, `budget.update`, `budget.delete` |
| **Planned Payments** | Bills (`markPaid`, `skip`, Edit, Delete), Subscriptions (Edit, Delete), Recurring (`postNow`, pause/resume, Edit, Delete) | `bill.create/update/delete/markPaid`, `subscription.create/update/delete`, `recurring.create/update/delete/postNow` |
| **Savings Goals** | Create, Contribute, Edit Target/Details, Safe Delete | `savingsGoal.create`, `savingsGoal.contribute`, `savingsGoal.update`, `savingsGoal.delete` |
| **Debts & Loans** | Create, View Payment History, Record Payment, Settle, Forgive, Edit, Delete | `debt.create/pay/settle/forgive/update/delete`, `loan.create/pay/settle/forgive/update/delete` |
| **People & Contacts** | Create, View Full Mini-Ledger, Edit, Archive/Restore, Safe Delete | `person.create`, `person.update`, `person.delete` |
| **Investments & Fixed Deposits** | Holdings (`create`, `trade`, Edit Valuation, Delete) & FDs (`create`, View Summary, Rate Change, Contribute, Early Withdraw, Edit Metadata, Delete) | `investment.create/trade/update/delete`, `fixedDeposit.create/update/contribute/changeRate/earlyWithdraw/delete` |
| **Warranties & Docs** | Create, View Details, Edit, Attachment Upload (`/api/attachments/presign`), Archive/Restore, Safe Delete | `warranty.create`, `warranty.update`, `warranty.delete` |
| **Shopping Lists** | Create List, Delete List, Add Item, Toggle Purchased, Delete Item, Convert to Expense | `shoppingList.create`, `shoppingList.delete`, `shoppingItem.add`, `shoppingItem.toggle`, `shoppingItem.delete` |
| **Templates, Labels & Rules** | Full Create, Edit, Duplicate/Reorder (templates), Delete | `template.create/update/delete`, `label.create/update/delete`, `rule.create/update/delete` |

## Safe Deletion & Dependency Handling

1. **Accounts (`account.delete`):** Detects linked transactions, transfers, and loans and supports safe reassignment (`reassignToAccountId`) or prevents orphaned balances.
2. **Categories (`safeDeleteCategoryFromState` & `category.delete`):** Rejects silent deletion when dependent transactions reference the category unless `reassignToCategoryId` is supplied to migrate existing transactions cleanly.
3. **Destructive Confirmation (`<ConfirmDialog />`):** Deleting budgets, planned payments, goals, debts, loans, investments, fixed deposits, warranties, shopping lists, labels, rules, or emptying transactions from Recycle Bin always triggers an explicit confirmation dialog summarizing what is affected.

## Recycle Bin & Data Recovery (`Settings → Data Management`)

- **Recycle Bin (`recycle_bin`):** Standard transaction deletion sets `isDeleted = true` (`deletedAt` timestamp) so erroneous deletes can be restored cleanly via `transaction.restore`. Permanent deletion (`transaction.permanentDelete`) permanently purges only already-soft-deleted items or owner-confirmed deletions.
- **Data Recovery (`data_recovery`):** Surfaces pending/conflicted offline sync outbox items for one-click retry, reconciliation balance audit logs (`reconciliation_sessions`), and import batch rollback history (`import.rollback`).
- **Full JSON Backup (`backup.ts`):** `3.0-single-owner` exports capture all 30+ entities plus `sidebarMode`, `uiPreferences`, `notificationPreferences`, `dashboardWidgets`, and `warranties.attachmentKey`.
