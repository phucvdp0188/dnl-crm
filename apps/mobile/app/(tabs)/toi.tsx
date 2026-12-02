import Constants from 'expo-constants';
import { ScrollView } from 'react-native';
import { API_URL, phien } from '../../src/lib/he-thong';
import { useMe } from '../../src/lib/hooks';
import { Dong, NutChu, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

const MANG: Record<string, string> = {
  tat_ca: 'Tất cả',
  ke_toan: 'Kế toán',
  phap_ly: 'Pháp lý',
};

export default function Toi() {
  const me = useMe();
  const { s } = useTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: s.lg, gap: s.lg }}>
      <The testID="the-toi">
        <TieuDeThe chu={me.ho_ten} />
        <Dong nhan="Tên đăng nhập" gia_tri={me.username} />
        <Dong nhan="Mã" gia_tri={me.code} />
        <Dong nhan="Vai trò" gia_tri={me.vai_tro.ten} />
        <Dong nhan="Mảng" gia_tri={MANG[me.mang] ?? me.mang} />
        <Dong nhan="Email" gia_tri={me.email ?? '—'} />
      </The>
      <The>
        <Dong nhan="Phiên bản" gia_tri={Constants.expoConfig?.version ?? '—'} />
        {__DEV__ ? <Dong nhan="Máy chủ" gia_tri={API_URL} /> : null}
      </The>
      <NutChu testID="nut-dang-xuat" nhan="Đăng xuất" onPress={() => void phien.dangXuat()} phu />
    </ScrollView>
  );
}
