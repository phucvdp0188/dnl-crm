import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { manHinhGoc } from '../src/lib/dieu-huong';
import { phien } from '../src/lib/he-thong';
import { usePhien } from '../src/lib/hooks';
import { LoiApi } from '../src/lib/loi-api';
import { khoiDongCache } from '../src/lib/cache-native';
import { khoiDongHangDoi } from '../src/lib/hang-doi-native';
import { datSanSangDieuHuongPush, khoiDongNhanPush, push } from '../src/lib/push-native';
import { boc } from '../src/lib/theo-doi-native';
import { useTheme } from '../src/ui/theme';

function taoQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // 401/403/404 không tự thử lại; lỗi mạng và 5xx thử thêm một lần.
        retry: (lan, loi) =>
          !(loi instanceof LoiApi && loi.status >= 400 && loi.status < 500) && lan < 1,
      },
    },
  });
}

function RootLayout() {
  const [qc] = useState(taoQueryClient);
  const { c } = useTheme();
  const ph = usePhien();
  const m = manHinhGoc(ph);
  const nguoi = ph.trang_thai === 'da_dang_nhap' ? ph.me.id : null;

  useEffect(() => {
    void phien.khoiDong();
    // Đăng xuất hay hết phiên thì bỏ hết dữ liệu đã tải, không để người sau thấy.
    return phien.theoDoi(() => {
      if (phien.doc().trang_thai === 'khach') qc.clear();
    });
  }, [qc]);

  // Hàng đợi ghi: nạp, gửi phần còn chờ, thử lại theo lịch; gửi xong thì làm mới dữ liệu.
  useEffect(() => khoiDongHangDoi(qc), [qc]);
  // Cache đọc offline: nạp lúc vào app, ghi khi dữ liệu đổi, xóa khi đăng xuất.
  useEffect(() => khoiDongCache(qc), [qc]);

  // Đã vào app (nhân viên, không còn bị buộc đổi mật khẩu): đăng ký push. Từ chối quyền vẫn dùng bình thường.
  useEffect(() => {
    if (m === 'tabs') void push.dangKy();
  }, [m]);

  // Nhận push, chạm thông báo thì mở màn đích; chỉ điều hướng khi đã vào app (không qua màn đăng nhập).
  useEffect(() => khoiDongNhanPush(qc), [qc]);
  useEffect(() => datSanSangDieuHuongPush(m === 'tabs', nguoi), [m, nguoi]);

  return (
    <QueryClientProvider client={qc}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.card },
          headerTintColor: c.ink,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Protected guard={m === 'tai' || m === 'loi_khoi_dong'}>
          <Stack.Screen name="khoi-dong" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={m === 'dang_nhap'}>
          <Stack.Screen name="dang-nhap" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={m === 'doi_mat_khau'}>
          <Stack.Screen
            name="doi-mat-khau"
            options={{ title: 'Đổi mật khẩu', headerBackVisible: false }}
          />
        </Stack.Protected>
        <Stack.Protected guard={m === 'chi_nhan_vien'}>
          <Stack.Screen name="chi-nhan-vien" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={m === 'tabs'}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="viec/[id]" options={{ title: 'Công việc' }} />
          <Stack.Screen name="co-hoi/[id]" options={{ title: 'Cơ hội' }} />
          <Stack.Screen name="khach/[id]" options={{ title: 'Khách hàng' }} />
          <Stack.Screen name="dong-bo" options={{ title: 'Chờ đồng bộ' }} />
        </Stack.Protected>
      </Stack>
    </QueryClientProvider>
  );
}

export default boc(RootLayout);
