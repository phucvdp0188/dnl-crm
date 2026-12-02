import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { tabHienThi } from '../../src/lib/dieu-huong';
import { api } from '../../src/lib/he-thong';
import { useMe } from '../../src/lib/hooks';
import { lay } from '../../src/lib/loi-api';
import { useTheme } from '../../src/ui/theme';

export default function TabsLayout() {
  const me = useMe();
  const { c } = useTheme();
  const hien = tabHienThi(me);
  // Số thông báo chưa đọc cho huy hiệu; lỗi thì không hiện huy hiệu, không chặn màn hình.
  const dem = useQuery({
    queryKey: ['thong-bao', 'dem'],
    queryFn: () => lay(api.GET('/v1/notifications', { params: { query: { limit: 1 } } })),
    refetchInterval: 60_000,
  });
  const chuaDoc = dem.data?.chua_doc ?? 0;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.card },
        headerTintColor: c.ink,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line },
        tabBarActiveTintColor: c.pri,
        tabBarInactiveTintColor: c.ink,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 13, paddingBottom: 12 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Việc của tôi', tabBarLabel: 'Việc', href: hien.viec ? '/' : null }}
      />
      <Tabs.Screen
        name="co-hoi"
        options={{ title: 'Cơ hội', href: hien['co-hoi'] ? '/co-hoi' : null }}
      />
      <Tabs.Screen name="khach" options={{ title: 'Khách', href: hien.khach ? '/khach' : null }} />
      <Tabs.Screen
        name="thong-bao"
        options={{
          title: 'Thông báo',
          tabBarBadge: chuaDoc > 0 ? (chuaDoc > 99 ? '99+' : chuaDoc) : undefined,
        }}
      />
      <Tabs.Screen name="toi" options={{ title: 'Tôi' }} />
    </Tabs>
  );
}
