ALTER TABLE "drivers" ADD COLUMN "pin_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "drivers" ADD COLUMN "pin_locked_until" timestamp with time zone;