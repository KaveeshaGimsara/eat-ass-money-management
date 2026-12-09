DROP INDEX "transaction_templates_profile_idx";--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD COLUMN "destination_account_id" uuid;--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD COLUMN "subcategory_name" text;--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD COLUMN "transaction_type" "transaction_type" DEFAULT 'expense' NOT NULL;--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD COLUMN "tags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD COLUMN "icon" text DEFAULT 'bookmark' NOT NULL;--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD COLUMN "is_archived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transaction_templates" ADD CONSTRAINT "transaction_templates_destination_account_id_accounts_id_fk" FOREIGN KEY ("destination_account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transaction_templates_profile_idx" ON "transaction_templates" USING btree ("profile_id","sort_order");