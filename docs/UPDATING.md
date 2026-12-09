# Safely Updating Your Self-Hosted Instance

Follow this checklist whenever upgrading **EA Money Management** to a newer version.

---

## 1. Back Up Before Updating

Create a Neon database branch/snapshot or run `pg_dump` against your `DIRECT_URL` before pulling updates ([docs/BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md)).

Do **not** skip backups prior to schema changes.

---

## 2. Pull Verified Upstream Changes

```bash
git fetch origin
git checkout main
git pull --ff-only origin main
npm ci
```

Review `CHANGELOG.md` and release notes for breaking changes or new environment variables compared against `.env.example`.

---

## 3. Apply Pending Schema Migrations

Inspect any new SQL files under `drizzle/` and run:

```bash
npm run db:migrate
```

Never run `drizzle-kit push --force` or custom reset scripts against a database containing your financial records.

---

## 4. Verify & Restart Production

```bash
npm run lint
npm run typecheck
npm run build
```

- On self-hosted Node/Docker servers: restart the process (`npm run start`).
- On Vercel: deploy the updated commit; verify environment variables (`BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`) remain valid.
- Existing installed mobile PWAs automatically check for Service Worker asset updates when reloaded online.
