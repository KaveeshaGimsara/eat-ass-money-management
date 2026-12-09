# Private & Public Repository Synchronization Policy

This repository maintains a strict boundary between shared open-source application code and any owner-specific private deployment.

---

## Architecture Overview

1. **Public Upstream (`eat-ass-money-management`)**
   - Contains generic application source code, Drizzle migrations, UI design system, tests with synthetic fixtures, public documentation, security scanners, and CI workflows.
   - Contains **zero** real financial records, owner emails, passwords, secrets, `.env.local` files, private database URLs, or private deployment domains.
   - Has a clean, independent Git commit history rooted at the initial public release.

2. **Private Instance (Owner Private Repository / Production Deployment)**
   - Pulls reviewed, versioned source code from the public upstream or merges explicitly sanitized feature diffs.
   - Holds sensitive runtime configuration strictly in deployment environment secret stores (Vercel Environment Variables, `.env.local` never committed to Git) and an independent Neon PostgreSQL database.

---

## Standard Development & Release Workflow

1. **Implement** shared features or bug fixes on a clean development branch using synthetic test data only.
2. **Verify locally:**
   ```bash
   npm run release:check
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```
3. **Export / Diff Audit:** Run `npm run release:export-public` when cutting a sanitized export and verify with:
   ```bash
   cd ../eat-ass-money-management-public
   npm run release:check -- --public
   ```
4. **Pull Request & CI:** Open a pull request against the public repository's `main` branch. Untrusted PRs never have access to production secrets or private deployment hooks.
5. **Tag Release:** Merge approved commits and publish a semantic release tag (`vX.Y.Z`).
6. **Sync Downstream:** Merge/cherry-pick reviewed releases into the private repository, test against a private staging database branch, and deploy to private production only after verification.

---

## Prohibited Operations

- **NEVER** run `git push --mirror` between private and public repositories.
- **NEVER** push or transplant private repository commit history (`git log`) into the public repository.
- **NEVER** create GitHub Actions workflows that automatically push every private commit to the public repository or grant public PR workflows access to private credentials (`pull_request_target` with checkout of PR head is prohibited).
- **NEVER** copy `.env.local`, database dumps, CSV exports, or personal wallet scripts into public commits.
