# Complete Installation Guide

This tutorial walks through installing and running **EA Money Management** locally from scratch, even if you have never deployed a Next.js application before.

---

## Step 1 — Install Prerequisites

1. **Node.js `22.x` (LTS)** — Download from [https://nodejs.org/](https://nodejs.org/). Verify installation:
   ```bash
   node -v
   npm -v
   ```
2. **Git** — Download from [https://git-scm.com/downloads](https://git-scm.com/downloads). Verify:
   ```bash
   git --version
   ```
3. **Code Editor (Optional)** — [Visual Studio Code](https://code.visualstudio.com/).

---

## Step 2 — Clone the Public Repository

```bash
git clone https://github.com/KaveeshaGimsara/eat-ass-money-management.git
cd eat-ass-money-management
```

---

## Step 3 — Install Dependencies

This repository uses `npm` with a locked dependency tree (`package-lock.json`):

```bash
npm ci
```

---

## Step 4 — Create an Independent PostgreSQL Database

### Option A: Neon Serverless Postgres (Recommended)

1. Visit [https://neon.tech/](https://neon.tech/) and create a free account.
2. Create a new project (choose a region close to where your app runs or deploys).
3. Copy the **Pooled connection string** (`DATABASE_URL`) and the **Direct connection string** (`DIRECT_URL`).
4. Never commit connection strings to Git.

### Option B: Local PostgreSQL 16+

Install PostgreSQL locally (or run Docker `postgres:16-alpine`), create an empty database (for example `ea_money`), and set both `DATABASE_URL` and `DIRECT_URL` to your local URI:

```env
DATABASE_URL=postgresql://postgres:your_local_password@localhost:5432/ea_money
DIRECT_URL=postgresql://postgres:your_local_password@localhost:5432/ea_money
```

---

## Step 5 — Configure Environment Variables

Copy `.env.example` into `.env.local`:

- **Windows PowerShell:**
  ```powershell
  Copy-Item .env.example .env.local
  ```
- **macOS / Linux:**
  ```bash
  cp .env.example .env.local
  ```

Generate cryptographically strong secrets using Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Run it twice so `BETTER_AUTH_SECRET` and `SETUP_TOKEN` use different values.

Update `.env.local`:

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | Server-only Postgres connection URL |
| `DIRECT_URL` | Recommended | Direct Postgres URL for Drizzle migrations |
| `BETTER_AUTH_SECRET` | Yes | Random 32+ character signing key (server-only) |
| `BETTER_AUTH_URL` | Yes | `http://localhost:3000` locally; `https://` origin in prod |
| `NEXT_PUBLIC_APP_URL` | Yes | Same origin as `BETTER_AUTH_URL` |
| `SETUP_TOKEN` | First-run `/setup` | Remove once owner setup completes |
| `OWNER_EMAIL` | Recommended | Pins single-owner allowlist; required for CLI `owner:bootstrap` |
| `DEFAULT_CURRENCY` | Optional | Defaults to `USD` (`LKR`, `EUR`, `GBP`, etc.) |
| `OWNER_TIMEZONE` | Optional | Defaults to `UTC` (IANA zone like `America/New_York`, `Asia/Colombo`) |
| `GEMINI_API_KEY` | Optional | Enables optional Ass AI Gemini enhancements ([docs/GEMINI_SETUP.md](GEMINI_SETUP.md)) |

---

## Step 6 — Initialize the Database

Apply the Drizzle schema migrations to your empty database:

```bash
npm run db:migrate
```

Understanding the database scripts:
- `npm run db:migrate`: Applies existing SQL migrations in `drizzle/` safely without deleting data.
- `npm run db:generate`: Used only by developers after modifying `src/lib/db/schema.ts`.
- Never run destructive database reset scripts on a live database with financial records.

---

## Step 7 — Create Your Owner Account

### Option A: Browser First-Run Setup Wizard (`/setup`)

1. Make sure `SETUP_TOKEN` is set in `.env.local`.
2. Start the server (`npm run dev`).
3. Visit `http://localhost:3000/setup`.
4. Submit your installation `SETUP_TOKEN`, name, email, strong password (minimum 10 characters with uppercase, lowercase, and a number), default currency, and timezone.
5. After creation succeeds, `/setup` locks permanently for that database and refuses further owner registrations. Remove `SETUP_TOKEN` from `.env.local`.

### Option B: CLI Owner Bootstrap

```bash
OWNER_EMAIL=you@example.com OWNER_NAME="Your Name" npm run owner:bootstrap
```

The script prompts interactively for a password when `OWNER_PASSWORD` is omitted. You can also use `npm run owner:bootstrap` later to reset your single-owner password if you forget it.

---

## Step 8 — Start and Verify the Application

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000), sign in with your new owner account, create an account (e.g., Cash or Checking), and record your first transaction.

To run a production build locally:

```bash
npm run build
npm run start
```
