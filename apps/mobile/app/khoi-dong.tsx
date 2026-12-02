import { Text, View } from 'react-native';
import { phien } from '../src/lib/he-thong';
import { usePhien } from '../src/lib/hooks';
import { MAT_KET_NOI } from '../src/lib/loi-api';
import { ManHinhNen, NutChu, TrangThaiTai } from '../src/ui/khung';
import { useTheme } from '../src/ui/theme';

export default function KhoiDong() {
  const p = usePhien();
  const { c, s, f } = useTheme();
  if (p.trang_thai !== 'loi_khoi_dong') {
    return (
      <ManHinhNen>
        <TrangThaiTai chu="Đang mở phiên đăng nhập…" />
      </ManHinhNen>
    );
  }
  return (
    <ManHinhNen>
      <View style={{ flex: 1, justifyContent: 'center', padding: s.xxl, gap: s.lg }}>
        <Text style={{ color: c.ink, fontSize: f.lg, textAlign: 'center' }}>{MAT_KET_NOI}</Text>
        <NutChu testID="nut-thu-lai" nhan="Thử lại" onPress={() => void phien.khoiDong()} />
      </View>
    </ManHinhNen>
  );
}
