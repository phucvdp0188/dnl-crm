import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { phien } from '../src/lib/he-thong';
import { LoiApi } from '../src/lib/loi-api';
import { kiemDangNhap, thongBaoKhoa } from '../src/lib/mat-khau';
import { TEN_UNG_DUNG } from '../src/lib/ung-dung';
import { DaiCanhBao } from '../src/ui/ghi';
import { ManHinhNen, NutChu } from '../src/ui/khung';
import { useTheme } from '../src/ui/theme';

export default function DangNhap() {
  const { c, s, f } = useTheme();
  const [ten, setTen] = useState('');
  const [mk, setMk] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [dangLam, setDangLam] = useState(false);

  async function gui() {
    const l = kiemDangNhap(ten, mk);
    if (l) return setLoi(l);
    setLoi(null);
    setDangLam(true);
    try {
      await phien.dangNhap(ten.trim(), mk);
    } catch (e) {
      setLoi(
        e instanceof LoiApi && e.status === 429
          ? thongBaoKhoa(e.thuLaiSau)
          : e instanceof LoiApi
            ? e.message
            : 'Đã xảy ra lỗi. Vui lòng thử lại.',
      );
      setDangLam(false);
    }
    // Thành công: phiên đổi, màn hình tự chuyển, component này bị gỡ.
  }

  const o = {
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: 8,
    padding: s.md,
    fontSize: f.lg,
    color: c.ink,
    backgroundColor: c.card,
  } as const;

  return (
    <ManHinhNen>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            padding: s.xxl,
            gap: s.lg,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ gap: s.xs, marginBottom: s.lg }}>
            <Text style={{ color: c.pri, fontSize: f.xxl, fontWeight: '700' }}>{TEN_UNG_DUNG}</Text>
            <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>
              Đăng nhập bằng tài khoản nhân viên.
            </Text>
          </View>
          <DaiCanhBao />
          <TextInput
            testID="ten-dang-nhap"
            style={o}
            placeholder="Tên đăng nhập"
            placeholderTextColor={c.line}
            autoCapitalize="none"
            autoCorrect={false}
            value={ten}
            onChangeText={setTen}
          />
          <TextInput
            testID="mat-khau"
            style={o}
            placeholder="Mật khẩu"
            placeholderTextColor={c.line}
            secureTextEntry
            autoCapitalize="none"
            value={mk}
            onChangeText={setMk}
            onSubmitEditing={() => void gui()}
          />
          {loi ? (
            <Text testID="loi-dang-nhap" style={{ color: c.bad, fontSize: f.md }}>
              {loi}
            </Text>
          ) : null}
          <NutChu
            testID="nut-dang-nhap"
            nhan="Đăng nhập"
            onPress={() => void gui()}
            dangLam={dangLam}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </ManHinhNen>
  );
}
