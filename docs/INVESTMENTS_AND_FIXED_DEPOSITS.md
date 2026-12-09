# Investments, Fixed Deposits & Bank Interest Engine

Implemented across [`src/components/views/investments-view.tsx`](../src/components/views/investments-view.tsx), [`src/lib/finance/interest-engine.ts`](../src/lib/finance/interest-engine.ts), and [`src/app/api/finance/route.ts`](../src/app/api/finance/route.ts).

## A. Fixed Deposits & Monthly Recurring Deposits

- **Dedicated Module (`Investments & Deposits` sidebar section):** Tracks lump-sum Fixed Deposits (`fixed_deposits`) and Monthly Recurring Deposit plans (`isRecurring = true`, `fixed_deposit_contributions`) with linked bank account, financial profile, bank/institution, start & maturity dates, tenure, calculation method (`simple`, `compound_monthly`, `compound_quarterly`), maturity countdown reminders, document references, and early withdrawal tracking (`closed_early` + penalty).
- **Piecewise Historical Rate Changes (`fixed_deposit_rate_history`):**
  - When a bank adjusts interest rates, the owner logs `{ previousRate, newRate, effectiveDate, notes }`.
  - `computeFixedDepositSummary` calculates earned interest piecewise over each `[startDate, effectiveDate)` segment so historical rates and earned amounts before `effectiveDate` are **never** altered retroactively.
- **No False Expenses:** Funding a Fixed Deposit creates a tracked principal/contribution plan or transfer rather than counting as an operating expense.

## B. Manual Investment Portfolio

- Tracks **Stocks**, **ETFs**, **Mutual Funds**, **Cryptocurrency**, **Gold**, **Bonds**, **Fixed Deposit Accounts**, and **Other** assets (`investments` + `investment_transactions`).
- Logs Buy/Sell trades with weighted average cost recalculation, fees, realized P&L on sales, unrealized P&L at current price, and portfolio share percentages.
- Strictly manual tracking — never executes live brokerage orders.

## C. Optional Bank Account Interest (`accounts` + `account_interest_rate_history`)

- Bank & savings accounts expose optional progressive disclosure toggles: `interestEnabled`, `annualInterestRate`, `interestCalcMethod`, `interestPaymentFrequency`, `minimumBalance`, `lowBalanceThreshold`, and `balanceAlertsEnabled`.
- `computeBankAccountInterestProjection` computes `estimatedMonthlyInterest` and `estimatedYearlyInterest` purely for display; **estimated interest never alters real account balance**.
- Actual interest paid by the bank is recorded explicitly via `account.recordInterest`, creating a verifiable `income` transaction on that account.
