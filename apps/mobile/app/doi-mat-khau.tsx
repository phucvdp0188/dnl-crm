import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput } from 'react-native';
import { phien } from '../src/lib/he-thong';
import { LoiApi } from '../src/lib/loi-api';
import { kiemDoiMatKhau } from '../src/lib/mat-khau';
import { ManHinhNen, NutChu } from '../src/ui/khung';
import { useTheme } from '../src/ui/theme';

/** Bắt buộc ở lần đăng nhập đầu hoặc sau khi được đặt lại mật khẩu (`must_change_password`). */
export default function DoiMatKhau() {
  const { c, s, f } = useTheme();
  const [cu, setCu] = useState('');
  const [moi, setMoi] = useState('');
  const [nhapLai, setNhapLai] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [dangLam, setDangLam] = useState(false);

  async function gui() {
    const l = kiemDoiMatKhau(cu, moi, nhapLai);
    if (l) return setLoi(l);
    setLoi(null);
    setDangLam(true);
    try {
      await phien.doiMatKhau(cu, moi);
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.message : 'Đã xảy ra lỗi. Vui lòng thử lại.');
      setDangLam(false);
    }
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
          contentContainerStyle={{ padding: s.xxl, gap: s.lg }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={{ color: c.ink, fontSize: f.md }}>
            Bạn cần đặt mật khẩu mới trước khi dùng ứng dụng. Mật khẩu tối thiểu 8 ký tự.
          </Text>
          <TextInput
            testID="mat-khau-cu"
            style={o}
            placeholder="Mật khẩu hiện tại"
            placeholderTextColor={c.line}
            secureTextEntry
            autoCapitalize="none"
            value={cu}
            onChangeText={setCu}
          />
          <TextInput
            testID="mat-khau-moi"
            style={o}
            placeholder="Mật khẩu mới"
            placeholderTextColor={c.line}
            secureTextEntry
            autoCapitalize="none"
            value={moi}
            onChangeText={setMoi}
          />
          <TextInput
            testID="nhap-lai-mat-khau"
            style={o}
            placeholder="Nhập lại mật khẩu mới"
            placeholderTextColor={c.line}
            secureTextEntry
            autoCapitalize="none"
            value={nhapLai}
            onChangeText={setNhapLai}
            onSubmitEditing={() => void gui()}
          />
          {loi ? (
            <Text testID="loi-doi-mat-khau" style={{ color: c.bad, fontSize: f.md }}>
              {loi}
            </Text>
          ) : null}
          <NutChu
            testID="nut-doi-mat-khau"
            nhan="Đổi mật khẩu"
            onPress={() => void gui()}
            dangLam={dangLam}
          />
          <NutChu nhan="Đăng xuất" phu onPress={() => void phien.dangXuat()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ManHinhNen>
  );
}
