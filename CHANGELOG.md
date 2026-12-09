# Changelog

All notable releases of **EA Money Management** are documented here.

## [1.0.0] - 2026-12-10
### Added
- Clean open-source single-owner release preparation (`KaveeshaGimsara/eat-ass-money-management`).
- Token-protected one-time web onboarding (`/setup` and `/api/setup`) alongside CLI provisioning (`npm run owner:bootstrap`).
- Configurable currency & timezone initialization (`DEFAULT_CURRENCY`, `OWNER_TIMEZONE`).
- Mobile-first PWA (`manifest.webmanifest`, `sw.js`, 192px/512px icons) and 9 dedicated `/quick/*` routes (`/quick`, `/quick/expense`, `/quick/income`, `/quick/transfer`, `/quick/lend`, `/quick/borrow`, `/quick/repayment`, `/quick/balance`, `/quick/ai`).
- Offline IndexedDB outbox queue with idempotent synchronization when connectivity returns.
- Settings -> **Mobile & Quick Actions** and **About & Support** panels.
- Ass AI command and statement import workflows supporting English, Sinhala, and mixed natural inputs with editable preview before commits.
- Automated `release:check` pre-publication security validator, GitHub Actions CI, and comprehensive self-hosting guides.

### Security & Stability
- Same-origin auth fetch handling eliminating cross-origin `Failed to fetch` errors behind reverse proxies and on LAN/mobile devices.
- 15-day "Remember this device" session policy via Better Auth + PostgreSQL.
- Non-operating adjustment/reconciliation exclusion from operating Income/Expense analytics and timezone-safe local date grouping.
