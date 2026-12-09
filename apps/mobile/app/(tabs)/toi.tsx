import Constants from 'expo-constants';
import { Alert, ScrollView } from 'react-native';
import { API_URL, phien } from '../../src/lib/he-thong';
import { hangDoi } from '../../src/lib/hang-doi-native';
import { useHangDoi, useMe } from '../../src/lib/hooks';
import { push } from '../../src/lib/push-native';
import { DaiDongBo } from '../../src/ui/ghi';
import { Dong, NutChu, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

const MANG: Record<string, string> = {
  tat_ca: 'Tất cả',
  ke_toan: 'Kế toán',
  phap_ly: 'Pháp lý',
};

/**
 * Đăng xuất khi còn thay đổi chưa gửi sẽ làm mất chúng (hàng đợi là của phiên này): hỏi lại trước.
 * Hủy token push (tối đa 3 giây, lỗi bị nuốt) rồi mới đăng xuất, nên mất mạng không chặn đăng xuất. */
async function dangXuat() {
  await push.huy();
  await hangDoi.xoaCuaToi();
  await phien.dangXuat();
}

function xacNhanDangXuat(so_muc: number) {
  if (so_muc === 0) return void dangXuat();
  Alert.alert(
    'Còn thay đổi chưa gửi',
    `Có ${so_muc} thay đổi chưa lên máy chủ. Đăng xuất sẽ xóa chúng khỏi máy.`,
    [
      { text: 'Ở lại', style: 'cancel' },
      { text: 'Đăng xuất và xóa', style: 'destructive', onPress: () => void dangXuat() },
    ],
  );
}

export default function Toi() {
  const me = useMe();
  const { cuaToi } = useHangDoi();
  const { s } = useTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: s.lg, gap: s.lg }}>
      <DaiDongBo />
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
      <NutChu
        testID="nut-dang-xuat"
        nhan="Đăng xuất"
        onPress={() => xacNhanDangXuat(cuaToi.length)}
        phu
      />
    </ScrollView>
  );
}
