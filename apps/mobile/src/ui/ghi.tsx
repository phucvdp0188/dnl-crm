/** Thành phần giao diện cho thao tác ghi: dải chờ đồng bộ, chip chọn, ô nhập, thông báo kết quả. */
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { thongDiepKetQua, tomTatChoDongBo } from '../lib/cho-dong-bo';
import type { KetQuaDau } from '../lib/hang-doi';
import { canhBao } from '../lib/canh-bao-chung';
import { useCanhBao, useHangDoi } from '../lib/hooks';
import { useTheme } from './theme';

/** Thay đổi chưa gửi đã bị bỏ ngoài ý muốn (hết phiên, mất khóa): hiện cho tới khi người dùng đã đọc. */
export function DaiCanhBao() {
  const { c, s, f } = useTheme();
  const ds = useCanhBao();
  if (ds.length === 0) return null;
  return (
    <View
      testID="dai-canh-bao"
      style={{ borderColor: c.bad, borderWidth: 1, borderRadius: 10, padding: s.md, gap: s.sm }}
    >
      {ds.map((x) => (
        <Text key={x} style={{ color: c.bad, fontSize: f.md }}>
          {x}
        </Text>
      ))}
      <Pressable accessibilityRole="button" onPress={() => canhBao.boTatCa()}>
        <Text style={{ color: c.pri, fontSize: f.md, fontWeight: '600' }}>Đã hiểu</Text>
      </Pressable>
    </View>
  );
}

/** Dải ở đầu màn hình khi còn thay đổi chưa lên máy chủ; chạm để xem chi tiết. */
export function DaiDongBo() {
  const { cuaToi, dangGui } = useHangDoi();
  const chu = tomTatChoDongBo(cuaToi);
  const can_xem = cuaToi.some((m) => m.trang_thai !== 'cho');
  return (
    <>
      <DaiCanhBao />
      {chu ? <DaiChiTiet chu={chu} can_xem={can_xem} dangGui={dangGui} /> : null}
    </>
  );
}

function DaiChiTiet({
  chu,
  can_xem,
  dangGui,
}: {
  chu: string;
  can_xem: boolean;
  dangGui: boolean;
}) {
  const { c, s, f } = useTheme();
  return (
    <Pressable
      testID="dai-dong-bo"
      accessibilityRole="button"
      onPress={() => router.push('/dong-bo')}
      style={{
        backgroundColor: c.card,
        borderColor: can_xem ? c.bad : c.warn,
        borderWidth: 1,
        borderRadius: 10,
        padding: s.md,
      }}
    >
      <Text style={{ color: can_xem ? c.bad : c.warn, fontSize: f.md, fontWeight: '600' }}>
        {dangGui ? 'Đang đồng bộ… ' : ''}
        {chu}
      </Text>
      <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.sm }}>Chạm để xem chi tiết</Text>
    </Pressable>
  );
}

export function Chip({
  chu,
  chon,
  onPress,
  testID,
  tat,
}: {
  chu: string;
  chon?: boolean;
  onPress: () => void;
  testID?: string;
  tat?: boolean;
}) {
  const { c, f } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={tat}
      onPress={onPress}
      style={{
        borderColor: c.pri,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: chon ? c.pri : 'transparent',
        opacity: tat ? 0.5 : 1,
      }}
    >
      <Text style={{ color: chon ? '#FFFFFF' : c.pri, fontSize: f.md }}>{chu}</Text>
    </Pressable>
  );
}

export function HangChip({ children }: { children: ReactNode }) {
  const { s } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s.sm }}>{children}</View>;
}

export function OVan({
  nhan,
  gia_tri,
  onChange,
  nhieuDong,
  placeholder,
  testID,
}: {
  nhan: string;
  gia_tri: string;
  onChange: (v: string) => void;
  nhieuDong?: boolean;
  placeholder?: string;
  testID?: string;
}) {
  const { c, s, f } = useTheme();
  return (
    <View style={{ gap: s.xs }}>
      <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.sm }}>{nhan}</Text>
      <TextInput
        testID={testID}
        value={gia_tri}
        onChangeText={onChange}
        multiline={nhieuDong}
        placeholder={placeholder}
        placeholderTextColor={c.line}
        style={{
          color: c.ink,
          borderColor: c.line,
          borderWidth: 1,
          borderRadius: 8,
          padding: s.md,
          fontSize: f.md,
          minHeight: nhieuDong ? 80 : undefined,
          textAlignVertical: nhieuDong ? 'top' : 'center',
        }}
      />
    </View>
  );
}

/** Kết quả lần gửi đầu: câu báo hiện dưới nút. */
export function useKetQuaGhi() {
  const [tb, setTb] = useState<{ chu: string; loi: boolean } | null>(null);
  return { tb, dat: (kq: KetQuaDau) => setTb(thongDiepKetQua(kq)), xoa: () => setTb(null) };
}

export function KetQuaGhi({ tb }: { tb: { chu: string; loi: boolean } | null }) {
  const { c, f } = useTheme();
  if (!tb) return null;
  return (
    <Text testID="ket-qua-ghi" style={{ color: tb.loi ? c.bad : c.warn, fontSize: f.md }}>
      {tb.chu}
    </Text>
  );
}
