CREATE TYPE "public"."bank_tx_status" AS ENUM('MATCHED', 'UNMATCHED', 'IGNORED');--> statement-breakpoint
CREATE TYPE "public"."empty_trip_status" AS ENUM('OPEN', 'BOOKED', 'CANCELLED', 'EXPIRED');--> statement-breakpoint
CREATE TABLE "ai_sessions" (
	"zalo_user_id" text PRIMARY KEY NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_order_id" uuid,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" text DEFAULT '0' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sepay_id" text NOT NULL,
	"gateway" text,
	"account_number" text,
	"amount" integer NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"reference_code" text,
	"transaction_at" timestamp with time zone NOT NULL,
	"status" "bank_tx_status" NOT NULL,
	"order_id" uuid,
	"note" text,
	"handled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_transactions_sepayId_unique" UNIQUE("sepay_id")
);
--> statement-breakpoint
CREATE TABLE "empty_trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"origin_zone_id" uuid NOT NULL,
	"destination_zone_id" uuid NOT NULL,
	"depart_from" timestamp with time zone NOT NULL,
	"depart_to" timestamp with time zone NOT NULL,
	"price" integer NOT NULL,
	"reference_price" integer NOT NULL,
	"status" "empty_trip_status" DEFAULT 'OPEN' NOT NULL,
	"order_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "empty_trip_id" uuid;--> statement-breakpoint
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_trips" ADD CONSTRAINT "empty_trips_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_trips" ADD CONSTRAINT "empty_trips_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_trips" ADD CONSTRAINT "empty_trips_origin_zone_id_zones_id_fk" FOREIGN KEY ("origin_zone_id") REFERENCES "public"."zones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_trips" ADD CONSTRAINT "empty_trips_destination_zone_id_zones_id_fk" FOREIGN KEY ("destination_zone_id") REFERENCES "public"."zones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_transactions_status" ON "bank_transactions" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "empty_trips_status_depart" ON "empty_trips" USING btree ("status","depart_from");--> statement-breakpoint
CREATE INDEX "empty_trips_driver" ON "empty_trips" USING btree ("driver_id");--> statement-breakpoint
-- Khoá REST API công khai của Supabase cho bảng mới (app kết nối thẳng Postgres).
ALTER TABLE "empty_trips" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bank_transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_sessions" ENABLE ROW LEVEL SECURITY;
