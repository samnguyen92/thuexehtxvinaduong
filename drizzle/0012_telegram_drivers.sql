ALTER TABLE "driver_requests" ALTER COLUMN "zalo_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "telegram_user_id" text;--> statement-breakpoint
ALTER TABLE "drivers" ADD COLUMN "telegram_user_id" text;--> statement-breakpoint
ALTER TABLE "drivers" ADD COLUMN "telegram_name" text;--> statement-breakpoint
ALTER TABLE "telegram_groups" ADD COLUMN "kind" text DEFAULT 'STAFF' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "driver_requests_order_telegram" ON "driver_requests" USING btree ("order_id","telegram_user_id");--> statement-breakpoint
CREATE INDEX "driver_requests_telegram" ON "driver_requests" USING btree ("telegram_user_id","status");--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_telegramUserId_unique" UNIQUE("telegram_user_id");