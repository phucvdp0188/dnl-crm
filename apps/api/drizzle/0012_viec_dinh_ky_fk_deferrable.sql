-- Khóa ngoại mới của S7-M2 (`0011`: bảng `ops.*` của ADR-008, `fin.no_thue`, `fin.no_bao_hiem`,
-- `ops.cong_viec.mau_cong_viec_id`, `bao_cao_id`) do Drizzle tạo nên không có DEFERRABLE.
-- Chạy lại khối của `0003_fk_deferrable.sql` để ETL vẫn nạp được một lượt: việc ↔ phiếu trỏ vòng nhau.
-- Các bảng `sys.*` mới chỉ trỏ `sys.users` (nạp trước) nên không cần hoãn.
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
