import { Text, View } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { daDocCho } from '../../src/lib/cho-dong-bo';
import { useDanhSachCursor, useGhi, useHangDoi } from '../../src/lib/hooks';
import { thoiDiem } from '../../src/lib/dinh-dang';
import { lay } from '../../src/lib/loi-api';
import { DanhSach, NutChu, PhuDe, The, TieuDeThe } from '../../src/ui/khung';
import { KetQuaGhi, useKetQuaGhi } from '../../src/ui/ghi';
import { useTheme } from '../../src/ui/theme';

/** Thông báo của tôi; chạm một thông báo chưa đọc để đánh dấu đã đọc (đi qua hàng đợi ghi, dùng được khi mất mạng). */
export default function ThongBao() {
  const { c, f, s } = useTheme();
  const { ghi } = useGhi();
  const { tb, dat } = useKetQuaGhi();
  const { cuaToi } = useHangDoi();
  const cho = daDocCho(cuaToi);
  const { q, rows } = useDanhSachCursor(['thong-bao', 'ds'], (cursor) =>
    lay(api.GET('/v1/notifications', { params: { query: { limit: 30, cursor } } })),
  );
  const chuaDoc = rows.filter((t) => !t.da_doc && !cho.tat_ca && !cho.ids.has(t.id)).length;
  return (
    <DanhSach
      testID="danh-sach-thong-bao"
      q={q}
      rows={rows}
      keyOf={(t) => t.id}
      rong="Bạn chưa có thông báo nào."
      dau={
        <View style={{ gap: s.md }}>
          <KetQuaGhi tb={tb} />
          {chuaDoc > 0 ? (
            <NutChu
              testID="nut-doc-tat-ca"
              nhan="Đánh dấu đã đọc tất cả"
              phu
              onPress={() => void ghi({ loai: 'doc_tat_ca' }).then(dat)}
            />
          ) : null}
        </View>
      }
      renderItem={(t) => {
        const da_doc = t.da_doc || cho.tat_ca || cho.ids.has(t.id);
        return (
          <The
            testID="the-thong-bao"
            onPress={
              da_doc ? undefined : () => void ghi({ loai: 'doc_thong_bao', id: t.id }).then(dat)
            }
            style={da_doc ? { opacity: 0.7 } : { borderColor: c.pri }}
          >
            <TieuDeThe chu={da_doc ? t.tieu_de : `● ${t.tieu_de}`} />
            {t.noi_dung ? <Text style={{ color: c.ink, fontSize: f.md }}>{t.noi_dung}</Text> : null}
            <PhuDe
              chu={`${thoiDiem(t.created_at)}${t.ten_nguoi_gui ? ` · ${t.ten_nguoi_gui}` : ''}`}
            />
          </The>
        );
      }}
    />
  );
}
