#!/usr/bin/env bash
# Thử khôi phục một bản sao lưu: giải mã, nạp vào database tạm, so số dòng với database đang chạy, xóa database tạm.
# Không sửa database đang chạy (chỉ đọc), api và web vẫn chạy.
#
#   sudo /opt/dnl-crm/ops/production/khoi-phuc-thu.sh              # bản mới nhất trong BACKUP_DIR
#   sudo /opt/dnl-crm/ops/production/khoi-phuc-thu.sh <file.gpg>   # ví dụ bản vừa tải từ đích xa
#
# Số lệch chỉ hợp lệ khi có người ghi sau lúc sao lưu. Thoát khác 0 nghĩa là bản sao lưu không khôi phục được.

set -euo pipefail
umask 077

THU_MUC_GOC="${THU_MUC_GOC:-/opt/dnl-crm}"
COMPOSE_FILE="${COMPOSE_FILE:-$THU_MUC_GOC/compose.production.yaml}"
ENV_FILE="${ENV_FILE:-$THU_MUC_GOC/.env.production}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Không thấy $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

BACKUP_DIR="${BACKUP_DIR:-/var/backups/dnl}"
BACKUP_PASSPHRASE_FILE="${BACKUP_PASSPHRASE_FILE:-/etc/dnl/backup.pass}"
POSTGRES_USER="${POSTGRES_USER:?thiếu POSTGRES_USER trong $ENV_FILE}"
POSTGRES_DB="${POSTGRES_DB:?thiếu POSTGRES_DB trong $ENV_FILE}"
DB_TAM="${POSTGRES_DB}_khoi_phuc_thu"

FILE="${1:-}"
if [[ -z "$FILE" ]]; then
  FILE="$(printf '%s\n' "$BACKUP_DIR"/"${POSTGRES_DB}"-*.dump.gpg | sort -r | head -n 1)"
fi
if [[ ! -r "$FILE" ]]; then
  echo "Không đọc được bản sao lưu: $FILE" >&2
  exit 1
fi

trong_pg() {
  docker compose -f "$COMPOSE_FILE" exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" postgres "$@"
}
lenh_sql() {
  trong_pg psql -U "$POSTGRES_USER" -v ON_ERROR_STOP=1 "$@" </dev/null
}

# Database tạm đã có (lần trước bị ngắt) thì dừng, để người vận hành xem rồi mới xóa.
lenh_sql -d postgres -c "create database $DB_TAM owner $POSTGRES_USER;" >/dev/null
trap 'lenh_sql -d postgres -c "drop database $DB_TAM;" >/dev/null || echo "Chưa xóa được $DB_TAM" >&2' EXIT

echo "Nạp $FILE vào $DB_TAM"
gpg --batch --quiet --passphrase-file "$BACKUP_PASSPHRASE_FILE" --decrypt "$FILE" |
  trong_pg pg_restore -U "$POSTGRES_USER" -d "$DB_TAM" --no-owner --no-privileges --exit-on-error

DEM="select (select count(*) from information_schema.tables where table_schema in ('crm','sales','ops','fin','hr','sys')) as bang,
  (select count(*) from sys.users) as nguoi_dung, (select count(*) from crm.khach_hang) as khach,
  (select count(*) from sales.don_hang) as don, (select count(*) from fin.thanh_toan) as thanh_toan,
  (select count(*) from sys.audit_log) as nhat_ky;"
for db in "$POSTGRES_DB" "$DB_TAM"; do
  echo "== $db"
  lenh_sql -d "$db" -c "$DEM"
done
echo "Khôi phục thử XONG: $FILE"
