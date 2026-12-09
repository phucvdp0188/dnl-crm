import { Alert, ScrollView, Text, View } from 'react-native';
import { moTaThaoTac } from '../src/lib/cho-dong-bo';
import { hangDoi } from '../src/lib/hang-doi-native';
import { thoiDiem } from '../src/lib/dinh-dang';
import { useHangDoi } from '../src/lib/hooks';
import { NutChu, The, TrangThaiRong } from '../src/ui/khung';
import { useTheme } from '../src/ui/theme';

/** Các thay đổi chưa lên máy chủ: đang chờ, bị từ chối, hoặc xung đột phiên bản. Không có gì bị xóa nếu người dùng không bấm Bỏ. */
export default function DongBo() {
  const { c, s, f } = useTheme();
  const { cuaToi, dangGui } = useHangDoi();
  if (cuaToi.length === 0) return <TrangThaiRong chu="Không có thay đổi nào đang chờ." />;
  return (
    <ScrollView contentContainerStyle={{ padding: s.lg, gap: s.md }}>
      <NutChu
        testID="nut-gui-lai-tat-ca"
        nhan="Gửi lại ngay"
        dangLam={dangGui}
        onPress={() => void hangDoi.xa()}
        phu
      />
      {cuaToi.map((m) => {
        const can_xem = m.trang_thai !== 'cho';
        return (
          <The key={m.id} testID="muc-dong-bo">
            <Text style={{ color: c.ink, fontSize: f.md, fontWeight: '600' }}>
              {moTaThaoTac(m.thao_tac)}
            </Text>
            <Text style={{ color: c.ink, opacity: 0.6, fontSize: f.sm }}>
              Tạo lúc {thoiDiem(new Date(m.tao_luc).toISOString())}
            </Text>
            <Text style={{ color: can_xem ? c.bad : c.warn, fontSize: f.md }}>
              {m.trang_thai === 'cho'
                ? 'Chờ gửi (sẽ tự thử lại khi có mạng).'
                : m.trang_thai === 'xung_dot'
                  ? `Xung đột: ${m.thong_diep ?? 'dữ liệu đã đổi trên máy chủ.'}`
                  : m.trang_thai === 'can_xem'
                    ? `Cần kiểm tra: ${m.thong_diep ?? 'có thể đã được ghi rồi.'}`
                    : `Bị từ chối: ${m.thong_diep ?? 'lỗi không rõ.'}`}
            </Text>
            {can_xem ? (
              <View style={{ flexDirection: 'row', gap: s.md, marginTop: s.sm }}>
                <View style={{ flex: 1 }}>
                  <NutChu
                    testID="nut-ap-lai"
                    nhan={
                      m.trang_thai === 'xung_dot'
                        ? 'Áp lại'
                        : m.trang_thai === 'can_xem'
                          ? 'Gửi lại (có thể trùng)'
                          : 'Thử lại'
                    }
                    onPress={() => void hangDoi.apLai(m.id)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <NutChu
                    testID="nut-bo"
                    nhan="Bỏ"
                    phu
                    onPress={() =>
                      Alert.alert(
                        'Bỏ thay đổi này?',
                        'Thay đổi sẽ bị xóa khỏi máy, không gửi lên.',
                        [
                          { text: 'Giữ lại', style: 'cancel' },
                          {
                            text: 'Bỏ',
                            style: 'destructive',
                            onPress: () => void hangDoi.bo(m.id),
                          },
                        ],
                      )
                    }
                  />
                </View>
              </View>
            ) : null}
          </The>
        );
      })}
    </ScrollView>
  );
}
