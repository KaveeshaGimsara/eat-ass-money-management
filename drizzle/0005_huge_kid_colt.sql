CREATE INDEX "ledger_profile_account_idx" ON "ledger_entries" USING btree ("profile_id","account_id");--> statement-breakpoint
CREATE INDEX "transactions_active_profile_date_idx" ON "transactions" USING btree ("profile_id","is_deleted","occurred_at");--> statement-breakpoint
CREATE INDEX "transactions_profile_idem_idx" ON "transactions" USING btree ("profile_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "transfers_active_src_idx" ON "transfers" USING btree ("source_profile_id","is_deleted","occurred_at");