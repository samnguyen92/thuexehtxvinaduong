-- Supabase tự mở REST API (PostgREST) cho schema public bằng anon key.
-- Bật Row Level Security mà KHÔNG tạo policy nào => anon/authenticated không đọc/ghi được gì qua API đó.
-- Ứng dụng kết nối bằng role chủ sở hữu bảng (postgres) nên không bị ảnh hưởng.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
