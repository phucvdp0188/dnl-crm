#!/usr/bin/env bash
# Sao lưu Postgres (staging và production): pg_dump -> gpg (AES256) -> file .dump.gpg.
#
# Chạy bằng systemd timer mỗi ngày (ops/staging/dnl-backup.timer) hoặc bằng tay:
#   sudo systemctl start dnl-backup.service
#   /opt/dnl-crm/ops/staging/backup-postgres.sh
#
# Giữ bao nhiêu bản:
#   - BACKUP_KEEP (mặc định 7) bản hằng ngày;
#   - BACKUP_KEEP_THANG (mặc định 0 = tắt) bản hằng tháng: bản đầu tiên thành công của mỗi tháng, ở BACKUP_DIR/thang.
# Production theo ADR-002: 30 + 12, đẩy sang object storage ở VÙNG KHÁC, và thử khôi phục mỗi tháng có ghi biên bản
# (ops/production/khoi-phuc-thu.sh). Khi bật bản tháng, đích xa chia `ngay/` và `thang/`; xóa bản quá hạn ở đó bằng
# lifecycle rule của bucket, script không xóa gì ở đích xa.
#
# Mất passphrase là mất bản sao lưu: giữ một bản copy của BACKUP_PASSPHRASE_FILE
# ở nơi khác với máy này (trình quản lý mật khẩu).

set -euo pipefail
umask 077

THU_MUC_GOC="${THU_MUC_GOC:-/opt/dnl-crm}"
COMPOSE_FILE="${COMPOSE_FILE:-$THU_MUC_GOC/compose.staging.yaml}"
ENV_FILE="${ENV_FILE:-$THU_MUC_GOC/.env.staging}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Không thấy $ENV_FILE" >&2
  exit 1
fi

# Đọc cấu hình từ .env.staging mà không để lộ ra tiến trình con khác.
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

# Ghi kết quả (ok/loi) vào database để màn Sức khỏe hệ thống thấy và job hằng ngày báo Admin. Đặt trước các
# bước kiểm để lỗi cấu hình cũng được ghi. Ghi không được thì chỉ cảnh báo, không đổi kết quả sao lưu.
ghi_ket_qua() {
  local rc=$? kq=ok
  [[ $rc -eq 0 ]] || kq=loi
  docker compose -f "$COMPOSE_FILE" exec -T api node dist/cli.js sao-luu:ghi db "$kq" </dev/null ||
    echo "Không ghi được trạng thái sao lưu vào database" >&2
  exit "$rc"
}
trap ghi_ket_qua EXIT

BACKUP_DIR="${BACKUP_DIR:-/var/backups/dnl}"
BACKUP_KEEP="${BACKUP_KEEP:-7}"
BACKUP_KEEP_THANG="${BACKUP_KEEP_THANG:-0}"
BACKUP_PASSPHRASE_FILE="${BACKUP_PASSPHRASE_FILE:-/etc/dnl/backup.pass}"
POSTGRES_USER="${POSTGRES_USER:?thiếu POSTGRES_USER trong $ENV_FILE}"
POSTGRES_DB="${POSTGRES_DB:?thiếu POSTGRES_DB trong $ENV_FILE}"

if [[ ! -r "$BACKUP_PASSPHRASE_FILE" ]]; then
  echo "Không đọc được $BACKUP_PASSPHRASE_FILE" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

NHAN="$(date +%Y%m%d-%H%M)"
DICH="$BACKUP_DIR/${POSTGRES_DB}-${NHAN}.dump.gpg"
TAM="$DICH.dang-ghi"

echo "[$(date --iso-8601=seconds)] Bắt đầu sao lưu $POSTGRES_DB -> $DICH"

# pg_dump chạy trong container postgres (không publish cổng ra ngoài).
# -Fc: định dạng custom, nén sẵn, khôi phục bằng pg_restore được chọn từng bảng.
# `set -o pipefail` ở trên làm lỗi của pg_dump không bị gpg che mất.
docker compose -f "$COMPOSE_FILE" exec -T \
  -e PGPASSWORD="$POSTGRES_PASSWORD" \
  postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-privileges |
  gpg --symmetric --cipher-algo AES256 --batch --yes --quiet \
    --passphrase-file "$BACKUP_PASSPHRASE_FILE" \
    --output "$TAM"

# Chỉ đổi tên khi đã ghi xong, để không bao giờ giữ lại một bản dump dở.
mv "$TAM" "$DICH"
chmod 600 "$DICH"
echo "[$(date --iso-8601=seconds)] Xong: $DICH ($(du -h "$DICH" | cut -f1))"

# Bản hằng tháng: nếu tháng này chưa có thì giữ thêm bản vừa tạo.
THU_MUC_THANG="$BACKUP_DIR/thang"
if ((BACKUP_KEEP_THANG > 0)); then
  mkdir -p "$THU_MUC_THANG"
  chmod 700 "$THU_MUC_THANG"
  if ! compgen -G "$THU_MUC_THANG/${POSTGRES_DB}-${NHAN:0:6}*.dump.gpg" >/dev/null; then
    cp -p "$DICH" "$THU_MUC_THANG/"
    echo "[$(date --iso-8601=seconds)] Giữ bản của tháng ${NHAN:0:6}"
  fi
fi

# Dọn bản cũ trong một thư mục: giữ $2 bản mới nhất theo tên (tên mang ngày giờ).
don_ban_cu() {
  local f
  while IFS= read -r f; do
    echo "[$(date --iso-8601=seconds)] Xóa bản cũ: $f"
    rm -f -- "$f"
  done < <(printf '%s\n' "$1"/"${POSTGRES_DB}"-*.dump.gpg | sort -r | tail -n +"$(($2 + 1))")
}

don_ban_cu "$BACKUP_DIR" "$BACKUP_KEEP"
if ((BACKUP_KEEP_THANG > 0)); then
  don_ban_cu "$THU_MUC_THANG" "$BACKUP_KEEP_THANG"
fi

# Đẩy sang object storage ở vùng khác (xem docs/runbook-staging.md mục 10, docs/runbook-production.md mục 4).
if [[ -n "${BACKUP_RCLONE_REMOTE:-}" ]]; then
  echo "[$(date --iso-8601=seconds)] Đẩy sang $BACKUP_RCLONE_REMOTE"
  if ((BACKUP_KEEP_THANG > 0)); then
    rclone copy "$DICH" "$BACKUP_RCLONE_REMOTE/ngay" --no-traverse
    # Cả thư mục, để lần đẩy tháng bị lỗi được bù ở lần sau (tệp đã có thì bỏ qua).
    rclone copy "$THU_MUC_THANG" "$BACKUP_RCLONE_REMOTE/thang" --ignore-existing
  else
    rclone copy "$DICH" "$BACKUP_RCLONE_REMOTE" --no-traverse
  fi
fi

echo "[$(date --iso-8601=seconds)] Hiện giữ $(ls -1 "$BACKUP_DIR"/"${POSTGRES_DB}"-*.dump.gpg 2>/dev/null | wc -l) bản (giới hạn $BACKUP_KEEP)."
