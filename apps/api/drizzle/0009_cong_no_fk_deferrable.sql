-- Khóa ngoại mới của S7-CN (`sales.bac_thang`, `fin.hoa_don_thang`, `fin.cong_no`, `fin.doi_chieu`,
-- `fin.nhac_no`, `fin.gia_han_tt`(+ bảng con), `fin.rui_ro_no`(+ bảng con),
-- `fin.phan_bo_thanh_toan.cong_no_id`) do Drizzle tạo ở `0008` nên không có DEFERRABLE.
-- Chạy lại khối của `0003_fk_deferrable.sql` để ETL vẫn nạp được một lượt
-- (`SET CONSTRAINTS ALL DEFERRED`). Test `pilot-schema.int.test.ts` kiểm.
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
