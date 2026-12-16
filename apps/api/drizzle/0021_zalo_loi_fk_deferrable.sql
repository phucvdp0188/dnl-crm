-- Khóa ngoại mới của S7-M3 lát d (`0020`: `crm.zalo_su_kien`, `crm.trao_doi`) do Drizzle tạo nên không có DEFERRABLE.
-- Chạy lại khối của `0003_fk_deferrable.sql` để ETL vẫn nạp được một lượt (`SET CONSTRAINTS ALL DEFERRED`).
-- `sys.bi_mat_tich_hop` không có khóa ngoại.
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
