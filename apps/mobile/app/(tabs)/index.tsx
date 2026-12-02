import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { useDanhSachCursor } from '../../src/lib/hooks';
import { lay } from '../../src/lib/loi-api';
import { hoacGach, ngay } from '../../src/lib/dinh-dang';
import { nhan } from '../../src/lib/dinh-dang';
import { DanhSach, Nhan, PhuDe, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';
import { mauCongViec } from '../../src/ui/mau';

/** Việc của tôi: việc chưa đóng được giao cho mình (`cua_toi=true`). */
export default function ViecCuaToi() {
  const router = useRouter();
  const { c, f } = useTheme();
  const { q, rows } = useDanhSachCursor(['viec', 'cua-toi'], (cursor) =>
    lay(api.GET('/v1/tasks', { params: { query: { cua_toi: 'true', limit: 30, cursor } } })),
  );
  return (
    <DanhSach
      testID="danh-sach-viec"
      q={q}
      rows={rows}
      keyOf={(t) => t.id}
      rong="Không có việc nào đang chờ bạn."
      renderItem={(t) => (
        <The
          testID="the-viec"
          onPress={() => router.push({ pathname: '/viec/[id]', params: { id: t.id } })}
        >
          <TieuDeThe chu={hoacGach(t.tieu_de)} />
          <PhuDe chu={t.ten_khach_hang ?? 'Không gắn khách hàng'} />
          <Text style={{ color: t.qua_han ? c.bad : c.ink, fontSize: f.md }}>
            Hạn: {ngay(t.han_xu_ly)}
            {t.qua_han ? ' · Quá hạn' : ''}
          </Text>
          <Nhan chu={nhan('TT_CV', t.trang_thai)} mau={mauCongViec(t.trang_thai, t.qua_han)} />
        </The>
      )}
    />
  );
}
