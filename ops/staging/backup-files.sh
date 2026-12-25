#!/usr/bin/env bash
# Sao lưu tệp đính kèm (kho R2) sang nơi khác: nhà cung cấp hoặc tài khoản khác, mã hóa bằng `rclone crypt`.
#
# Chạy bằng systemd timer mỗi ngày (ops/staging/dnl-backup-files.timer) hoặc bằng tay:
#   sudo systemctl start dnl-backup-files.service
#
# Chỉ `copy` (không bao giờ `sync`) và `--immutable`: kho gốc không ghi đè, không xóa (ADR-003), nên bản sao
# cũng chỉ thêm. Tệp bị xóa hay đổi ở kho gốc không làm mất bản đã sao. Cách cấu hình và khôi phục:
# docs/runbook-staging.md mục 9.1.
#
# Chưa đặt BACKUP_FILES_SOURCE hoặc BACKUP_FILES_REMOTE thì không làm gì (staging mặc định).

set -euo pipefail
umask 077

THU_MUC_GOC="${THU_MUC_GOC:-/opt/dnl-crm}"
COMPOSE_FILE="${COMPOSE_FILE:-$THU_MUC_GOC/compose.staging.yaml}"
ENV_FILE="${ENV_FILE:-$THU_MUC_GOC/.env.staging}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Không thấy $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${BACKUP_FILES_SOURCE:-}" || -z "${BACKUP_FILES_REMOTE:-}" ]]; then
  echo "Chưa đặt BACKUP_FILES_SOURCE / BACKUP_FILES_REMOTE, bỏ qua sao lưu tệp."
  exit 0
fi

# Ghi kết quả vào database để màn Sức khỏe hệ thống thấy và job hằng ngày báo Admin.
ghi_ket_qua() {
  local rc=$? kq=ok
  [[ $rc -eq 0 ]] || kq=loi
  docker compose -f "$COMPOSE_FILE" exec -T api node dist/cli.js sao-luu:ghi tep "$kq" </dev/null ||
    echo "Không ghi được trạng thái sao lưu vào database" >&2
  exit "$rc"
}
trap ghi_ket_qua EXIT

echo "[$(date --iso-8601=seconds)] Bắt đầu sao lưu tệp -> $BACKUP_FILES_REMOTE"
# --metadata: giữ Content-Type, Content-Disposition để khôi phục xong tải về vẫn đúng.
rclone copy "$BACKUP_FILES_SOURCE" "$BACKUP_FILES_REMOTE" --immutable --metadata --stats-one-line -v
echo "[$(date --iso-8601=seconds)] Xong sao lưu tệp."
