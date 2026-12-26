-- Khóa ngoại của `0039` (lương, KPI) do Drizzle tạo nên không có DEFERRABLE; chạy lại khối của `0003` để ETL nạp một lượt.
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
        n.nspname IN ('crm', 'sales', 'fin', 'ops', 'hr')
        OR (n.nspname = 'sys' AND c.relname IN ('users', 'danh_muc', 'cai_dat'))
      )
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',
      r.sch, r.tbl, r.fk
    );
  END LOOP;
END $$;
