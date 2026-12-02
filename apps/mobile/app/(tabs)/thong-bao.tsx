import { Text } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { useDanhSachCursor } from '../../src/lib/hooks';
import { thoiDiem } from '../../src/lib/dinh-dang';
import { lay } from '../../src/lib/loi-api';
import { DanhSach, PhuDe, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

/** Thông báo của tôi (chỉ đọc; đánh dấu đã đọc là thao tác ghi, làm ở S6b). */
export default function ThongBao() {
  const { c, f } = useTheme();
  const { q, rows } = useDanhSachCursor(['thong-bao', 'ds'], (cursor) =>
    lay(api.GET('/v1/notifications', { params: { query: { limit: 30, cursor } } })),
  );
  return (
    <DanhSach
      testID="danh-sach-thong-bao"
      q={q}
      rows={rows}
      keyOf={(t) => t.id}
      rong="Bạn chưa có thông báo nào."
      renderItem={(t) => (
        <The testID="the-thong-bao" style={t.da_doc ? { opacity: 0.7 } : { borderColor: c.pri }}>
          <TieuDeThe chu={t.da_doc ? t.tieu_de : `● ${t.tieu_de}`} />
          {t.noi_dung ? <Text style={{ color: c.ink, fontSize: f.md }}>{t.noi_dung}</Text> : null}
          <PhuDe
            chu={`${thoiDiem(t.created_at)}${t.ten_nguoi_gui ? ` · ${t.ten_nguoi_gui}` : ''}`}
          />
        </The>
      )}
    />
  );
}
