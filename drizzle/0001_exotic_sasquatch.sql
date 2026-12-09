CREATE TYPE "public"."fixed_deposit_status" AS ENUM('active', 'matured', 'renewed', 'closed_early');--> statement-breakpoint
CREATE TYPE "public"."interest_calc_method" AS ENUM('simple', 'compound_monthly', 'compound_quarterly', 'daily_balance');--> statement-breakpoint
ALTER TYPE "public"."investment_asset_type" ADD VALUE 'mutual_fund' BEFORE 'crypto';--> statement-breakpoint
ALTER TYPE "public"."investment_asset_type" ADD VALUE 'bond' BEFORE 'fixed_deposit';--> statement-breakpoint
CREATE TABLE "account_interest_rate_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"previous_rate" numeric(7, 4) DEFAULT '0' NOT NULL,
	"new_rate" numeric(7, 4) NOT NULL,
	"effective_date" date NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fixed_deposit_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fixed_deposit_id" uuid NOT NULL,
	"linked_account_id" uuid,
	"amount" numeric(20, 2) NOT NULL,
	"contribution_date" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fixed_deposit_rate_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fixed_deposit_id" uuid NOT NULL,
	"previous_rate" numeric(7, 4) NOT NULL,
	"new_rate" numeric(7, 4) NOT NULL,
	"effective_date" date NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fixed_deposits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"linked_account_id" uuid,
	"bank_name" text NOT NULL,
	"deposit_name" text NOT NULL,
	"principal_amount" numeric(20, 2) NOT NULL,
	"currency" text DEFAULT 'LKR' NOT NULL,
	"annual_interest_rate" numeric(7, 4) NOT NULL,
	"start_date" date NOT NULL,
	"maturity_date" date NOT NULL,
	"tenure_months" integer DEFAULT 12 NOT NULL,
	"calculation_method" "interest_calc_method" DEFAULT 'compound_monthly' NOT NULL,
	"compounding_frequency" "recurrence_frequency" DEFAULT 'monthly' NOT NULL,
	"interest_payment_frequency" "recurrence_frequency" DEFAULT 'monthly' NOT NULL,
	"is_recurring" boolean DEFAULT false NOT NULL,
	"monthly_contribution" numeric(20, 2),
	"recurring_end_date" date,
	"target_amount" numeric(20, 2),
	"early_withdrawn_at" date,
	"early_withdrawal_penalty" numeric(20, 2),
	"status" "fixed_deposit_status" DEFAULT 'active' NOT NULL,
	"document_name" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fixed_deposits_positive_principal" CHECK ("fixed_deposits"."principal_amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "statement_closing_day" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "bank_name" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "account_reference" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "opened_on" date;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "interest_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "annual_interest_rate" numeric(7, 4);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "interest_calc_method" "interest_calc_method" DEFAULT 'daily_balance';--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "interest_payment_frequency" "recurrence_frequency" DEFAULT 'monthly';--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "interest_payment_day" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "minimum_balance" numeric(20, 2);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "low_balance_threshold" numeric(20, 2);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "balance_alerts_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "include_in_net_worth" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "exclude_from_analytics" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "entity_type" text DEFAULT 'transaction' NOT NULL;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "entity_id" text;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "thumbnail_url" text;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "upload_status" text DEFAULT 'uploaded' NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "icon_fg" text DEFAULT '#13845B' NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "icon_size" integer DEFAULT 16 NOT NULL;--> statement-breakpoint
ALTER TABLE "finance_profiles" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "finance_profiles" ADD COLUMN "icon_bg" text DEFAULT '#EAF4F0' NOT NULL;--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "transfer_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "avatar_url" text;--> statement-breakpoint
ALTER TABLE "account_interest_rate_history" ADD CONSTRAINT "account_interest_rate_history_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_deposit_contributions" ADD CONSTRAINT "fixed_deposit_contributions_fixed_deposit_id_fixed_deposits_id_fk" FOREIGN KEY ("fixed_deposit_id") REFERENCES "public"."fixed_deposits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_deposit_contributions" ADD CONSTRAINT "fixed_deposit_contributions_linked_account_id_accounts_id_fk" FOREIGN KEY ("linked_account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_deposit_rate_history" ADD CONSTRAINT "fixed_deposit_rate_history_fixed_deposit_id_fixed_deposits_id_fk" FOREIGN KEY ("fixed_deposit_id") REFERENCES "public"."fixed_deposits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_deposits" ADD CONSTRAINT "fixed_deposits_profile_id_finance_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."finance_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_deposits" ADD CONSTRAINT "fixed_deposits_linked_account_id_accounts_id_fk" FOREIGN KEY ("linked_account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_interest_rate_history_acc_idx" ON "account_interest_rate_history" USING btree ("account_id","effective_date");--> statement-breakpoint
CREATE INDEX "fixed_deposit_contributions_fd_idx" ON "fixed_deposit_contributions" USING btree ("fixed_deposit_id","contribution_date");--> statement-breakpoint
CREATE INDEX "fixed_deposit_rate_history_fd_idx" ON "fixed_deposit_rate_history" USING btree ("fixed_deposit_id","effective_date");--> statement-breakpoint
CREATE INDEX "fixed_deposits_profile_idx" ON "fixed_deposits" USING btree ("profile_id","maturity_date");--> statement-breakpoint
CREATE INDEX "fixed_deposits_status_idx" ON "fixed_deposits" USING btree ("profile_id","status");--> statement-breakpoint
CREATE INDEX "accounts_profile_archived_idx" ON "accounts" USING btree ("profile_id","is_archived");--> statement-breakpoint
CREATE INDEX "categories_parent_idx" ON "categories" USING btree ("profile_id","parent_id");--> statement-breakpoint
CREATE INDEX "debts_status_idx" ON "debts" USING btree ("profile_id","status");--> statement-breakpoint
CREATE INDEX "loans_status_idx" ON "loans" USING btree ("profile_id","status");--> statement-breakpoint
CREATE INDEX "transactions_category_idx" ON "transactions" USING btree ("category_id","occurred_at");--> statement-breakpoint
CREATE INDEX "transactions_profile_status_idx" ON "transactions" USING btree ("profile_id","status");--> statement-breakpoint
CREATE INDEX "transactions_profile_type_date_idx" ON "transactions" USING btree ("profile_id","transaction_type","occurred_at");