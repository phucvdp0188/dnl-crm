-- audit_log chỉ ghi thêm (ADR-004 mục 7): chặn UPDATE, DELETE, TRUNCATE.
CREATE FUNCTION "sys"."audit_log_reject_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'sys.audit_log chỉ được ghi thêm (thao tác %)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "audit_log_no_update_delete"
  BEFORE UPDATE OR DELETE ON "sys"."audit_log"
  FOR EACH ROW EXECUTE FUNCTION "sys"."audit_log_reject_change"();
--> statement-breakpoint
CREATE TRIGGER "audit_log_no_truncate"
  BEFORE TRUNCATE ON "sys"."audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "sys"."audit_log_reject_change"();
