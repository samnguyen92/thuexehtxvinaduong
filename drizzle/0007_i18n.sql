ALTER TABLE "orders" ADD COLUMN "locale" text DEFAULT 'vi' NOT NULL;--> statement-breakpoint
ALTER TABLE "zones" ADD COLUMN "name_en" text;--> statement-breakpoint
UPDATE "zones" SET "name_en" = CASE "code"
  WHEN 'HCM' THEN 'Ho Chi Minh City'
  WHEN 'CAN_GIO' THEN 'Can Gio'
  WHEN 'VUNG_TAU' THEN 'Vung Tau'
  WHEN 'PHAN_THIET' THEN 'Phan Thiet – Mui Ne'
  WHEN 'PHAN_THIET_MUI_NE' THEN 'Phan Thiet – Mui Ne'
  WHEN 'DA_LAT' THEN 'Da Lat'
  WHEN 'CAN_THO' THEN 'Can Tho'
  WHEN 'TRA_VINH' THEN 'Tra Vinh'
  ELSE NULL END
WHERE "name_en" IS NULL;
