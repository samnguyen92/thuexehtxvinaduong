CREATE TABLE "zalo_contacts" (
	"zalo_user_id" text PRIMARY KEY NOT NULL,
	"display_name" text,
	"followed" boolean DEFAULT false NOT NULL,
	"last_interaction_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zalo_link_codes" (
	"code" text PRIMARY KEY NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zalo_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid,
	"recipient_type" text NOT NULL,
	"recipient_id" uuid,
	"zalo_user_id" text NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "zalo_user_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "trip_reminded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "zalo_user_id" text;--> statement-breakpoint
ALTER TABLE "zalo_messages" ADD CONSTRAINT "zalo_messages_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "zalo_link_codes_target" ON "zalo_link_codes" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "zalo_messages_order" ON "zalo_messages" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE INDEX "zalo_messages_created" ON "zalo_messages" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_zaloUserId_unique" UNIQUE("zalo_user_id");--> statement-breakpoint
-- Khoá REST API công khai của Supabase cho bảng mới (app kết nối thẳng Postgres).
ALTER TABLE "zalo_contacts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "zalo_link_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "zalo_messages" ENABLE ROW LEVEL SECURITY;
