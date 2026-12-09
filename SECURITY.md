# Security Policy

## Security Architecture Overview
EA Money Management is designed as a **single-owner, self-hosted** financial application:
- Public user registration and multi-user organization endpoints are permanently blocked (`HTTP 403`).
- Authentication checks `OWNER_EMAIL` on both sign-in and session verification (`better-auth` + PostgreSQL sessions).
- All protected pages (`/`, `/transactions`, `/analytics`, `/quick/*`) and API routes (`/api/finance/*`, `/api/ai/*`) fail closed (`401`/`503`) without a verified owner session.
- Optional AI keys (`GEMINI_API_KEY`) and database credentials (`DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `SETUP_TOKEN`) are strictly server-side and never bundled into browser JavaScript.
- Service Worker caching (`public/sw.js`) caches only public static assets and explicitly bypasses `/api/*`, `/login`, `/setup`, `POST` requests, and navigations.

## Reporting a Vulnerability
**Do not open a public GitHub issue for security vulnerabilities.**

Please report security issues privately using GitHub Security Advisories on the public repository (`https://github.com/KaveeshaGimsara/eat-ass-money-management/security/advisories/new`).

Include:
1. Affected file path or endpoint and clear reproduction steps.
2. Expected vs actual security behavior.
3. Severity assessment.

**Important:** Never attach real bank statements, `.env` files, database dumps, passwords, API keys, or personal financial records when reporting a bug or security issue.
