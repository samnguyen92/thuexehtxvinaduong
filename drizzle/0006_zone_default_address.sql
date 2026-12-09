ALTER TABLE "zones" ADD COLUMN "default_address" text;--> statement-breakpoint
UPDATE "zones" SET "default_address" = 'Trung tâm ' || "name" WHERE "default_address" IS NULL;
