# Contributing to EA Money Management

Thank you for helping improve EA Money Management!

## Architecture Guardrails
EA Money Management is strictly a **single-owner, self-hosted** finance application. Pull requests that introduce multi-tenant SaaS registration, workspace member roles, user invitations, or telemetry collection will be rejected.

## Privacy & Safety Rules for Contributors
- **Never** upload real bank statements, CSV exports, `.env.local` files, passwords, API keys, or screenshots of real personal financial accounts to issues or pull requests.
- Use synthetic mock data only in tests and screenshots.
- Keep AI features optional—every manual ledger workflow must continue functioning cleanly without `GEMINI_API_KEY`.

## Local Development Workflow
1. Fork and clone the repository (`https://github.com/KaveeshaGimsara/eat-ass-money-management.git`).
2. Run `npm ci` and configure `.env.local` from `.env.example`.
3. Create a feature branch from `main`.
4. Implement your change cleanly without duplicating logic or breaking idempotency/atomic transfer guarantees.
5. Verify before submitting:
   ```bash
   npm run typecheck
   npm test
   npm run lint
   npm run build
   npm run release:check
   ```
6. Open a pull request describing the change, verification scope, and any schema impact.
