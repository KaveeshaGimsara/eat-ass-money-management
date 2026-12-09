# Backup, Export & Disaster Recovery

Protecting your financial ledger requires understanding the difference between **report exports** and **full database backups**.

---

## Report Exports vs. Full Database Backups

| Method | Format | Best For | Restores Entire App? |
|---|---|---|---|
| **Transaction / Report Export** | CSV, Excel (`.xlsx`), PDF | Spreadsheet analysis, tax filing, monthly archives | Partial (transactions & summaries only) |
| **App JSON Snapshot** | JSON (via Settings → Data Management → Backup & Restore) | Portable financial profiles, accounts, transactions, budgets, debts | Application ledger records |
| **PostgreSQL Database Backup** | `pg_dump` / Neon Point-in-Time Restore | Complete disaster recovery including Better Auth user credentials & schema state | **Yes (100% full recovery)** |

---

## Automated PostgreSQL Backup (`pg_dump`)

Store backups outside the repository (encrypted cloud storage or an external encrypted volume—never commit backups to Git):

```bash
pg_dump "$DIRECT_URL" --format=custom --no-owner --file="ea-backup-$(date +%F).dump"
```

### Restoring to a Clean Database

```bash
pg_restore --clean --if-exists --no-owner --dbname="$NEW_DIRECT_URL" "ea-backup-YYYY-MM-DD.dump"
```

If you use **Neon PostgreSQL**, Neon also supports instant point-in-time branches and restore checkpoints inside the Neon Console. Take a Neon branch or manual snapshot before running major version upgrades.
