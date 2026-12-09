<p align="center">
  <img src="public/logo-mark.png" alt="EA Money Management Logo" width="84" />
</p>

# EA Money Management

**Full Project Name:** Eat Ass Money Management  
**Tagline:** Self-hosted, single-owner personal & business money management with optimistic UI, mobile PWA quick entry, and optional Ass AI.

> **Your finances. Your data. Your control.**

## Overview

EA Money Management is a modern, self-hosted personal finance management application designed to help individuals take control of their financial life.

EA Money Management combines expense tracking, income management, account organization, financial profiles, debt management, budgeting, investment tracking, and intelligent financial assistance in a clean, privacy-focused interface.

Unlike centralized financial management platforms, EA allows you to deploy your own independent instance, connect your own PostgreSQL database, and maintain full ownership over your financial records.

Every deployed instance serves **one owner** with strict server-side owner verification, zero public user registration, and multi-profile ledger separation (`Personal`, `Business A`, `Business B`, etc.) belonging exclusively to that same owner.

---

## Website & Deployment

- **Public GitHub Repository:** [https://github.com/KaveeshaGimsara/eat-ass-money-management](https://github.com/KaveeshaGimsara/eat-ass-money-management)
- **Public Demo:** *Not currently available.* Self-host your own private instance locally or on Vercel using an independent Neon PostgreSQL database.
- **Documentation Hub:** See [docs/INSTALLATION.md](docs/INSTALLATION.md), [docs/VERCEL_DEPLOYMENT.md](docs/VERCEL_DEPLOYMENT.md), [docs/GEMINI_SETUP.md](docs/GEMINI_SETUP.md), [docs/BACKUP_AND_RESTORE.md](docs/BACKUP_AND_RESTORE.md), and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **License:** [MIT License](LICENSE)

### Deploy Your Own Instance

You can deploy your own isolated instance to Vercel and connect your own Neon PostgreSQL project:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FKaveeshaGimsara%2Feat-ass-money-management&env=DATABASE_URL,DIRECT_URL,BETTER_AUTH_SECRET,BETTER_AUTH_URL,NEXT_PUBLIC_APP_URL,SETUP_TOKEN&project-name=ea-money-management)

> Follow [docs/VERCEL_DEPLOYMENT.md](docs/VERCEL_DEPLOYMENT.md) to configure `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, database migrations, and one-time owner initialization before using production authentication.

---

## Implemented Features

All features listed below reflect verified modules implemented in the current `v1.0.0` codebase.

### Financial Management
- **Customizable Overview Dashboard:** Drag-and-drop card ordering, show/hide toggles, card sizing presets, net worth, assets, liabilities, net cash flow, compact `K`/`M`/`B` tooltips, and privacy balance masking.
- **Transactions & Optimistic Ledger:** Fast `Income`, `Expense`, and `Transfer` entry, paginated ledger queries, debounced search, active/archived/trash tabs, bulk reconcile/delete, idempotency protection, and instant rollback on server failure.
- **Internal & Cross-Profile Transfers:** Atomic source-debit and destination-credit ledger postings excluded from ordinary income/expense totals.
- **Financial Profiles:** Multiple profiles owned by the same user (`Personal`, `Business`, etc.) with custom icons, colors, and base currencies.
- **Accounts & Wallets:** Cash, bank accounts, savings wallets, cards, custom icons, low-balance alerts, balance adjustments, and reconciliation records.
- **Categories & Subcategories:** Hierarchical categories, Lucide icons, safe deletion with category reassignment, and deterministic rule auto-categorization.
- **Quick Templates:** Reusable presets that prefill accounts, categories, and amounts without saving prematurely.

### Debt & Contact Management
- **Debts & Loans Ledger:** Track money lent (receivables) and money borrowed (payables), partial repayments, full settlements, overdue indicators, and complete payment timelines.
- **People & Contacts:** Strictly personal counterparty ledger records with zero external user logins.

### Financial Planning & Investments
- **Budgets & Envelopes:** Daily, weekly, monthly, quarterly, and yearly budget tracking with rollover options.
- **Savings Goals & Sinking Funds:** Target amounts, linked accounts, and contribution tracking.
- **Planned Payments & Calendar:** Upcoming bills, subscriptions, recurring schedules, and a monthly calendar agenda.
- **Shopping Lists:** Estimated purchase checklists with one-click conversion into expense entries.
- **Fixed Deposits & Investments:** Deposit interest calculations, rate change history, early withdrawal handling, and investment holdings/valuation updates.

### Reports, Utilities & Mobile PWA
- **Reports & Analytics:** Cash-flow trends, period comparisons, category spending breakdowns, profile P&L tables, CSV/JSON/Excel (`.xlsx`) & PDF exports.
- **Warranties & Documents:** Receipt and warranty metadata tracking with attachment storage hooks.
- **Ass AI Assistant (`Ctrl+K` / `/`):** Optional natural-language command parser across financial modules. Works completely offline via deterministic local parsing when no AI key is provided, or optionally enhances parsing via server-side Google Gemini (`GEMINI_API_KEY`).
- **Mobile Quick Entry & Installable PWA:** Dedicated fast mobile routes (`/quick`, `/quick/expense`, `/quick/income`, `/quick/transfer`, `/quick/lend`, `/quick/borrow`, `/quick/repayment`, `/quick/balance`, `/quick/ai`), Web App Manifest shortcuts, network-only auth handling, and offline IndexedDB mutation queue support.

### Roadmap (Planned)
- Multi-currency automated FX feed synchronization.
- Automated Playwright end-to-end browser CI matrix across mobile viewports.

---

## Technology Stack

- **Framework:** Next.js 15.5 (App Router, React 19, TypeScript 5.9)
- **Styling & UI:** Tailwind CSS 3.4, Lucide React icons, Recharts visualizations
- **State & Optimistic Cache:** TanStack Query v5 + centralized mutation queue & IndexedDB queue
- **Database & ORM:** PostgreSQL (Neon serverless / `postgres` driver) with Drizzle ORM & Drizzle Kit migrations
- **Authentication:** Better Auth (`v1.3`) with single-owner email allowlist and credential hashing
- **Validation & Exports:** Zod, `xlsx`, `jspdf`
- **Optional AI:** Server-side Google Gemini REST API (`GEMINI_API_KEY`) or OpenAI fallback (`OPENAI_API_KEY`)

---

## Privacy & Security Architecture

- **Strict Single-Owner Access:** Public sign-up is disabled. Authentication uses `OWNER_EMAIL` (or the sole provisioned `auth_user` record initialized via `/setup` or `npm run owner:bootstrap`). Every protected API endpoint validates the authenticated session on the server.
- **Token-Protected First-Run Setup:** `/setup` requires a high-entropy server-side `SETUP_TOKEN`, uses a PostgreSQL advisory lock to prevent race conditions, and permanently locks once the first owner account exists.
- **Your Database, Your Secrets:** Connection strings (`DATABASE_URL`, `DIRECT_URL`), session secrets (`BETTER_AUTH_SECRET`), and AI keys (`GEMINI_API_KEY`) remain strictly server-side and are never prefixed with `NEXT_PUBLIC_`.
- **Safe AI Integration:** Ass AI is disabled by default unless configured, never ships API keys to client bundles, enforces user consent, avoids sending full raw ledger exports to external LLMs, and requires explicit owner preview confirmation before financial writes.
- **Zero Telemetry:** No analytics, advertising trackers, or remote reporting to the project author.

See [SECURITY.md](SECURITY.md) for vulnerability reporting instructions.

---

## Quick Start & Complete Installation Guide

Full step-by-step screenshots-free onboarding and edge-case details live in [docs/INSTALLATION.md](docs/INSTALLATION.md).

### 1. Prerequisites
- **Node.js `22.x`** ([https://nodejs.org/](https://nodejs.org/)) — matching [`.nvmrc`](.nvmrc)
- **Git** ([https://git-scm.com/downloads](https://git-scm.com/downloads))
- **PostgreSQL Database** — [Neon](https://neon.tech/) serverless Postgres (recommended) or local PostgreSQL 16+

### 2. Clone & Install Dependencies

```bash
git clone https://github.com/KaveeshaGimsara/eat-ass-money-management.git
cd eat-ass-money-management
npm ci
```

### 3. Configure Environment Variables

**macOS / Linux:**
```bash
cp .env.example .env.local
```

**Windows PowerShell:**
```powershell
Copy-Item .env.example .env.local
```

Generate a cryptographically random `BETTER_AUTH_SECRET` and optional one-time `SETUP_TOKEN`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Edit `.env.local` with your own values:
- `DATABASE_URL` / `DIRECT_URL`: your Neon or PostgreSQL connection string
- `BETTER_AUTH_SECRET`: your generated 32+ byte secret
- `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`: `http://localhost:3000` locally (or your production `https://` origin on Vercel)
- `SETUP_TOKEN`: random secret used once on `/setup` to create your owner account (optional if using CLI `npm run owner:bootstrap`)
- `DEFAULT_CURRENCY` & `OWNER_TIMEZONE`: e.g. `USD` / `UTC`, `LKR` / `Asia/Colombo`, `EUR` / `Europe/Berlin`

### 4. Apply Database Migrations

```bash
npm run db:migrate
```

### 5. Create Your Single Owner Account

Choose either option:
- **Option A — Web First-Run Wizard:** Start the app (`npm run dev`), open `http://localhost:3000/setup`, enter your `SETUP_TOKEN`, name, email, strong password, default currency, and timezone. Afterward, remove `SETUP_TOKEN` from production env.
- **Option B — CLI Bootstrap:** Set `OWNER_EMAIL`, `OWNER_NAME`, and `OWNER_PASSWORD` (or respond to interactive prompt) and run:
  ```bash
  npm run owner:bootstrap
  ```

### 6. Start the Application

```bash
npm run dev
```

Open `http://localhost:3000`, sign in with your owner credentials, create your first Financial Profile and Account, and start recording transactions.

---

## Optional Guides

- **Ass AI / Google Gemini Setup:** [docs/GEMINI_SETUP.md](docs/GEMINI_SETUP.md)
- **Vercel Production Deployment:** [docs/VERCEL_DEPLOYMENT.md](docs/VERCEL_DEPLOYMENT.md)
- **Mobile PWA & Android Home Screen Quick Add:** Open **Settings → Mobile & Quick Actions** inside the app after signing in.
- **Backup, Export & Restore:** [docs/BACKUP_AND_RESTORE.md](docs/BACKUP_AND_RESTORE.md)
- **Safely Updating Your Instance:** [docs/UPDATING.md](docs/UPDATING.md)
- **Repository Sync & Isolation Policy:** [docs/SYNC_POLICY.md](docs/SYNC_POLICY.md)

---

## Troubleshooting & FAQ

- **"Failed to fetch" on Sign-In:** Ensure `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` match the exact browser origin (`http://localhost:3000` locally or your `https://` Vercel domain in production), and refresh/clear stale browser service workers if upgrading from an older local build.
- **Can multiple users register on my instance?** No. EA Money Management enforces a single-owner architecture (`OWNER_EMAIL` + disabled public sign-up).
- **Does the app work without a `GEMINI_API_KEY`?** Yes. All financial tracking, reporting, quick add, and deterministic local AI command parsing work without any Gemini or OpenAI API key.
- **What happens if I lose my owner password?** Run `OWNER_EMAIL=you@example.com npm run owner:bootstrap` directly with server/database access to rotate your password securely.

---

## Support EA Money Management

EA Money Management is an independent project built to make personal financial management more accessible, customizable, and privacy-focused.

If this project helps you manage your finances, consider supporting its continued development. Your support helps maintain the application, improve existing features, and build new tools for the community.

Support is entirely optional. All core application features remain usable without donations.

### Ko-fi

[![Support me on Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20Development-72a4f2?logo=ko-fi&logoColor=white)](https://ko-fi.com/W6L3274F5O)

### Cryptocurrency Donations

#### BNB Smart Chain — BNB / BSC Network
```text
0x180c393626c0a83d2eC81Ab0CeB9a0Fd12803288
```

#### Bitcoin — BTC Network
```text
bc1q8sw2762qhn9vvj7z3pxj4d44z0gjfucxxlm5qx
```

#### Ethereum — Ethereum Mainnet
```text
0x180c393626c0a83d2eC81Ab0CeB9a0Fd12803288
```

> **Warning:** Please verify the recipient address and select the correct blockchain network before sending. Cryptocurrency transactions are generally irreversible.

---

## Contributing & Attribution

- Read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening pull requests.
- Read [SUPPORT.md](SUPPORT.md) before opening bug reports (never attach real bank statements or `.env` files).
- Developed and maintained by **Kaveesha Gimsara**.
- Released under the [MIT License](LICENSE).
