-- Khóa ngoại giữa các bảng nghiệp vụ được phép hoãn kiểm tra tới cuối transaction.
-- Mặc định vẫn kiểm tra ngay (INITIALLY IMMEDIATE); ETL (`tools/migrate load`) dùng
-- `SET CONSTRAINTS ALL DEFERRED` để nạp một lượt dù có vòng CoHoi ↔ DonHang ↔ DuAn.
-- Drizzle không theo dõi thuộc tính DEFERRABLE: nếu migration sau tạo lại FK thì phải chạy lại khối này
-- (test `pilot-schema.int.test.ts` sẽ báo).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT n.nspname AS sch, c.relname AS tbl, con.conname AS fk
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.contype = 'f'
      AND NOT con.condeferrable
      AND (
        n.nspname IN ('crm', 'sales', 'fin', 'ops')
        OR (n.nspname = 'sys' AND c.relname IN ('users', 'danh_muc', 'cai_dat'))
      )
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',
      r.sch, r.tbl, r.fk
    );
  END LOOP;
END $$;
