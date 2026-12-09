# Performance, Optimistic UI, Async Sync & Database Optimization

Implemented across [`src/lib/finance/mutation-queue.ts`](../src/lib/finance/mutation-queue.ts), [`src/lib/finance/ledger.ts`](../src/lib/finance/ledger.ts), [`src/lib/db/index.ts`](../src/lib/db/index.ts), [`src/lib/db/schema.ts`](../src/lib/db/schema.ts), [`src/lib/auth.ts`](../src/lib/auth.ts), [`src/lib/finance/realtime-bus.ts`](../src/lib/finance/realtime-bus.ts), [`src/app/api/finance/route.ts`](../src/app/api/finance/route.ts), and [`src/components/finance-app.tsx`](../src/components/finance-app.tsx).

## 1. Optimistic UI & Asynchronous Mutation Queue

- **Zero-Wait UI Updates (< 50–100 ms Target):** Every interactive financial operation (Transactions, Transfers, Accounts, Balance Adjustments, Budgets, Bills, Subscriptions, Recurring Schedules, People, Debts, Loans, Payments, Refunds, Savings Goals, Fixed Deposits, Investments, Categories, Profiles, Labels, Rules, Quick Templates, Warranties, Shopping Lists, Settings) updates React state, synchronous `useRef` mirrors, and O(A + T + R + Tr) account balances (`computeAllAccountBalances`) immediately before closing forms/modals.
- **FIFO Dependency Lanes & Temp-ID Chaining (`AsyncMutationQueue`):**
  - Independent mutations dispatch concurrently without blocking navigation or form input.
  - Dependent operations (such as creating a temporary account `acc_...` and immediately logging a transaction against it) wait on `dependencyKey` / `waitForKeys` lanes and automatically resolve temporary IDs to confirmed PostgreSQL UUIDs via `resolvePayloadTempIds`.
  - Transient network / `5xx` / `408` / `429` failures automatically retry with exponential backoff while reusing the exact `Idempotency-Key`, guaranteeing zero duplicate database records.
- **Honest Sync Status & Surgical Rollback:**
  - Header shows a discreet `Syncing (N)` badge while writes are in flight (`beforeunload` warns against closing the tab mid-sync), and shows `Saved` **only after database confirmation**.
  - On non-retriable failure or exhausted retries, surgical per-record rollback reverts only the failed change and recomputes exact account balances, surfacing a compact error banner with **Retry** and **Dismiss** controls.

## 2. Database, Auth & API Optimizations

- **Neon PostgreSQL Pooling (`src/lib/db/index.ts`):** `postgres` client with PgBouncer-compatible `prepare: false` raised from `max: 2` dev / `5` prod to `max: 8` dev / `12` prod (`idle_timeout: 30`) so parallel `GET /api/finance` table queries do not queue behind a 2-connection bottleneck.
- **Session Cookie Cache (`src/lib/auth.ts`):** Enabled Better Auth `cookieCache` (`maxAge: 300s`) so authenticated API writes avoid redundant `auth_session` database round-trips on every request.
- **Composite Indexes (`src/lib/db/schema.ts` & `drizzle/0005_huge_kid_colt.sql`):**
  - `transactions_active_profile_date_idx` on `(profile_id, is_deleted, occurred_at)`
  - `transactions_profile_idem_idx` on `(profile_id, idempotency_key)`
  - `transfers_active_src_idx` on `(source_profile_id, is_deleted, occurred_at)`
  - `ledger_profile_account_idx` on `(profile_id, account_id)`
- **Joined Ownership & Batched Label Writes (`src/app/api/finance/route.ts`):**
  - `transaction.create` verifies profile + account ownership in one `innerJoin` query and batches label lookup/inserts via `inArray` instead of N+1 loops.
  - `transfer.create` verifies both source and destination accounts in a single `innerJoin` query.
  - `GET /api/finance` queries `finance_profiles` once and invokes `ensureDefaultProfile` only when empty.
- **Self-Tab SSE & BroadcastChannel Suppression (`src/lib/finance/realtime-bus.ts`):** Propagates `x-tab-id` as `sourceTabId` on SSE and `BroadcastChannel` (`money-ledger-realtime-v1`) so the originating tab never triggers redundant 35-table full reloads after its own optimistic writes (`refetchOnWindowFocus: false` in `QueryClient`).

## 3. Observed Measurements vs. Targets

| Metric | Target | Before Optimization (Observed) | After Optimization (Observed) |
|---|---|---|---|
| **Optimistic UI state + balance update** | 50–100 ms | 1,099–2,300+ ms (blocked on DB + full `GET` waterfall) | `< 1–10 ms` synchronous apply + immediate modal close (tested `< 50 ms` budget) |
| **Neon warm `SELECT 1` ping (ap-southeast-1 pooler)** | — | 88.7–91.1 ms | 74.4–95.2 ms |
| **Neon DB internal query plan time (`transactions` / `ledger_entries`)** | Fast index-ready SQL | 0.182 ms / 0.141 ms | 0.207 ms / 0.145 ms (`EXPLAIN ANALYZE`, 190 rows) |
| **20,000-row balance + summary + search filter calculation** | Smooth large dataset | O(A × T) balance scan | Passes `< 250 ms` test gate in single-pass O(A + T + R + Tr) arithmetic |
| **Post-mutation full-ledger `GET /api/finance` reloads per CRUD click** | 0 on originating tab | 2–3 full reloads per edit/create/delete | **0** on originating tab (SSE/BroadcastChannel self-tab echo skipped) |

## 4. Direct Signed Attachment Uploads & Bundle Splitting

- **Direct Upload Presigning (`/api/attachments/presign`):** Validates MIME type (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `text/csv`) and `10 MB` size cap, streams file PUT with live XHR progress `%`, thumbnail preview, and retry-on-failure. Only lightweight metadata rows live in PostgreSQL `attachments`.
- **Code Splitting & Search Debouncing:** Heavy views (`AnalyticsView`, `InvestmentsView`, `SettingsView`) lazy-load via `next/dynamic`; `TransactionsView` uses paginated slicing (`25 / 50 / 100` rows per page) and `200 ms` debounced search.
