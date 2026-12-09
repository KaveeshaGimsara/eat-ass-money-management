# AGENTS.md — Mandatory Engineering, Security & Release Rules

## Project Mission
Maintain **EA Money Management** (full original project name: *Eat Ass Money Management*) as a secure, self-hosted, single-owner personal finance management application.

Every installation belongs strictly to one owner with an independent database, owner account, authentication secret, application URL, and optional AI API key. Never convert this codebase into a multi-user SaaS platform or shared multi-tenant database.

## Non-Negotiable Data Isolation Rules
- Never publish private financial records, balances, transactions, debts, loans, or receipts.
- Never publish owner credentials, email addresses, passwords, hashes, or session tokens.
- Never publish database URLs (`DATABASE_URL`, `DIRECT_URL`), connection strings, or Neon credentials.
- Never publish AI provider keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`) or production secrets (`BETTER_AUTH_SECRET`, `SETUP_TOKEN`).
- Never include real user data in automated tests, seed data, documentation, or screenshots.
- Never run automated tests or development experiments against a live production database.
- Never copy private environment files (`.env`, `.env.local`, `.env.*.local`) into tracked Git files or the public repository.
- Never embed private deployment URLs in public code or public documentation.
- Never include sensitive data in AI prompts unless explicitly initiated and authorized by the owner.
- Never print secret values, tokens, passwords, or full connection strings in logs or reports.

## Repository Rules
- Always verify `git remote -v` and current workspace identity (private vs public) before committing or pushing.
- Stop all release operations immediately when repository identity or remote destination is uncertain.
- Never change repository visibility without explicit owner approval.
- Never mirror private Git history (`git push --mirror`), private branches, or private tags to the public repository.
- Never publish unsanitized Git patches or raw personal migration/import scripts.
- Synchronize shared code strictly via curated, secret-scanned, allowlisted exports or reviewed public PRs.

## Database Rules
- Preserve existing financial data; never reset or truncate live production databases.
- Never run destructive migrations without explicit owner approval, backup verification, and a rollback plan.
- Preserve double-entry/ledger transaction integrity, atomic internal transfers, and exact decimal/integer-cent monetary calculations.
- Preserve debt, loan, and partial repayment histories.
- Enforce server-side and client-side idempotency keys to prevent duplicate records.

## Application Security Rules
- Maintain strict single-owner authentication (`OWNER_EMAIL` allowlist, disabled public sign-up, blocked multi-user routes).
- Validate session and profile ownership on every protected API endpoint and Server Component page.
- Never bypass authorization checks, rate limiters, CORS origin validation, or CSRF protections.
- Never expose server-side secrets through `NEXT_PUBLIC_*` environment variables or client bundles.
- Never cache authenticated API responses, `/login`, `/setup`, or private financial HTML in Service Worker caches.
- Keep Ass AI integration completely optional, server-side only, data-minimized, and confirmation-gated before writes.

## Development Rules
- Read existing architecture and docs (`docs/ARCHITECTURE.md`) before modifying core modules.
- Preserve existing working features, design tokens, optimistic UI responsiveness, minimalist skeleton loading, and duplicate guards.
- Run `npm run typecheck`, `npm test`, and `npm run build` before finalizing changes.
- Document significant architectural, schema, and configuration changes cleanly.

## Public Release Gate
Before any public publication or push to the public repository:
1. Verify the exact approved public remote destination (`KaveeshaGimsara/eat-ass-money-management`).
2. Inspect every staged/exported file against the public allowlist.
3. Run `npm run release:check` (secret scan, private-endpoint scan, personal-data check, artifact check).
4. Verify zero `.env*` secrets, database exports, CSVs, source maps, or `.next` artifacts are staged.
5. Verify clean public Git commit history with no inherited private commits.
6. Verify fresh installation & migrations against an isolated empty PostgreSQL database.
7. Obtain explicit owner approval before the initial public push.

If any check fails, abort publication immediately and report the failing file path and classification without exposing sensitive values.
