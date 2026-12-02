import { Text, View } from 'react-native';
import { phien } from '../src/lib/he-thong';
import { ManHinhNen, NutChu } from '../src/ui/khung';
import { useTheme } from '../src/ui/theme';

/** v1 chỉ cho nhân viên (`actor_type = staff`); khách hàng, nhà cung cấp dùng cổng riêng ở P7. */
export default function ChiNhanVien() {
  const { c, s, f } = useTheme();
  return (
    <ManHinhNen>
      <View style={{ flex: 1, justifyContent: 'center', padding: s.xxl, gap: s.lg }}>
        <Text style={{ color: c.ink, fontSize: f.xl, fontWeight: '600', textAlign: 'center' }}>
          Ứng dụng chỉ dành cho nhân viên
        </Text>
        <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md, textAlign: 'center' }}>
          Tài khoản này không dùng được trên ứng dụng di động. Vui lòng đăng xuất và dùng tài khoản
          nhân viên.
        </Text>
        <NutChu testID="nut-dang-xuat" nhan="Đăng xuất" onPress={() => void phien.dangXuat()} />
      </View>
    </ManHinhNen>
  );
}
