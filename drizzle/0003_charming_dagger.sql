ALTER TABLE "owner_settings" ADD COLUMN "sidebar_mode" text DEFAULT 'expanded' NOT NULL;--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "ui_preferences" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "notification_preferences" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "warranties" ADD COLUMN "attachment_key" text;--> statement-breakpoint
ALTER TABLE "warranties" ADD COLUMN "is_archived" boolean DEFAULT false NOT NULL;