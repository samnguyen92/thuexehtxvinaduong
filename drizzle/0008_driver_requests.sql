CREATE TABLE "driver_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"zalo_user_id" text NOT NULL,
	"driver_id" uuid,
	"info" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "driver_requests_order_zalo" ON "driver_requests" USING btree ("order_id","zalo_user_id");--> statement-breakpoint
CREATE INDEX "driver_requests_zalo" ON "driver_requests" USING btree ("zalo_user_id","status");--> statement-breakpoint
-- Khoá REST API công khai của Supabase cho bảng mới (app kết nối thẳng Postgres).
ALTER TABLE "driver_requests" ENABLE ROW LEVEL SECURITY;
