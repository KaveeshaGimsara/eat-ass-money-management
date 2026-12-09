# Vercel Deployment Guide

Follow these steps to deploy your own independent instance of **EA Money Management** on Vercel paired with your own Neon PostgreSQL database.

---

## 1. Prerequisites

1. A [GitHub](https://github.com/) account.
2. A clean fork or clone of `https://github.com/KaveeshaGimsara/eat-ass-money-management`.
3. A [Neon PostgreSQL](https://neon.tech/) project created exclusively for your own deployment.
4. A [Vercel](https://vercel.com/) account.

---

## 2. Security Rules Before Deploying

- **Never reuse someone else's `DATABASE_URL` or `BETTER_AUTH_SECRET`.**
- **Separate environments:** Use distinct databases and secrets for local development vs. production.
- **Disable automatic production migrations on untrusted preview PRs:** Run migrations explicitly from your trusted machine or protected release workflow before deploying breaking schema updates.
- **Origin consistency (prevents sign-in "Failed to fetch"):** Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to your exact deployed `https://` domain (for example `https://finance.yourdomain.com`). Never leave `http://localhost:3000` in Production environment variables.

---

## 3. Configure Vercel Project

1. Sign in to [https://vercel.com/](https://vercel.com/) and click **Add New → Project**.
2. Import your GitHub repository (`eat-ass-money-management`).
3. Confirm Next.js framework preset settings:
   - **Framework Preset:** Next.js
   - **Install Command:** `npm ci`
   - **Build Command:** `npm run build`
   - **Output Directory:** `.next` (default)
4. Expand **Environment Variables** and add for **Production**:
   - `DATABASE_URL` — your Neon pooled PostgreSQL URI
   - `DIRECT_URL` — your Neon direct PostgreSQL URI
   - `BETTER_AUTH_SECRET` — generate a fresh 32+ byte secret (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)
   - `BETTER_AUTH_URL` — your production URL (`https://...`)
   - `NEXT_PUBLIC_APP_URL` — same production URL (`https://...`)
   - `SETUP_TOKEN` — a temporary high-entropy secret for first-run `/setup` (you will remove it right after owner creation)
   - `DEFAULT_CURRENCY` — optional, e.g. `USD` or `LKR`
   - `OWNER_TIMEZONE` — optional, e.g. `UTC` or `Asia/Colombo`
   - `GEMINI_API_KEY` — optional, for Ass AI

---

## 4. Apply Migrations & Deploy

From your local terminal pointing to your production Neon database URL (using `.env.production` never committed to Git, or one-off shell environment variables):

```bash
npm ci
npm run db:migrate
```

Trigger the Vercel deployment from the Vercel dashboard.

---

## 5. Secure First-Run Owner Setup

Once deployed cleanly to `https://your-instance`:

1. Visit `https://your-instance/setup` right away (do not leave an uninitialized deployment unattended).
2. Submit your `SETUP_TOKEN`, owner name, owner email, strong password, currency, and timezone.
3. Verify you are redirected to `/login` or signed in cleanly, and verify your database's `/api/setup` now permanently rejects additional registration attempts (`409 Conflict`).
4. In Vercel **Project Settings → Environment Variables**, delete `SETUP_TOKEN` and optionally set `OWNER_EMAIL=your-email@example.com`, then trigger a quick redeploy so even login links to `/setup` stay hidden.

*(Alternative: instead of `/setup`, set `OWNER_EMAIL` in Vercel and run `npm run owner:bootstrap` once from a trusted terminal with your production `DATABASE_URL`.)*

---

## 6. Post-Deployment Verification Checklist

- [ ] Sign in via desktop browser and refresh the page to verify session cookie persistence (`HTTPS` same-origin).
- [ ] Sign out and test incorrect password handling (confirms safe error state without leaks).
- [ ] Create one test account and transaction, then test **Quick Add** (`/quick/expense`) on Android Chrome and optionally install the PWA via **Add to Home screen**.
- [ ] Confirm `GET /api/finance` returns `401 Unauthorized` when signed out.
