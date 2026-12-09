/** Thành phần giao diện dùng chung: trạng thái tải/rỗng/lỗi, thẻ, dòng thông tin, danh sách kéo-làm-mới. */
import type { ReactElement, ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { thoiDiem } from '../lib/dinh-dang';
import { thongDiepLoi } from '../lib/loi-api';
import { hanhDongThuLai, nenTuTaiThem } from '../lib/phan-trang';
import { DaiDongBo } from './ghi';
import { useTheme } from './theme';

export function TrangThaiTai({ chu = 'Đang tải…' }: { chu?: string }) {
  const { c, s, f } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: s.md }}>
      <ActivityIndicator color={c.pri} />
      <Text style={{ color: c.ink, fontSize: f.md }}>{chu}</Text>
    </View>
  );
}

export function NutChu({
  nhan,
  onPress,
  testID,
  phu,
  dangLam,
}: {
  nhan: string;
  onPress: () => void;
  testID?: string;
  phu?: boolean;
  dangLam?: boolean;
}) {
  const { c, s, f } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={dangLam}
      onPress={onPress}
      style={{
        backgroundColor: phu ? 'transparent' : c.pri,
        borderColor: c.pri,
        borderWidth: 1,
        borderRadius: 8,
        paddingVertical: s.md,
        paddingHorizontal: s.xl,
        alignItems: 'center',
        opacity: dangLam ? 0.6 : 1,
      }}
    >
      {dangLam ? (
        <ActivityIndicator color={phu ? c.pri : '#FFFFFF'} />
      ) : (
        <Text style={{ color: phu ? c.pri : '#FFFFFF', fontSize: f.lg, fontWeight: '600' }}>
          {nhan}
        </Text>
      )}
    </Pressable>
  );
}

export function TrangThaiRong({ chu }: { chu: string }) {
  const { c, s, f } = useTheme();
  return (
    <View testID="trang-thai-rong" style={{ padding: s.xxl, alignItems: 'center' }}>
      <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md, textAlign: 'center' }}>{chu}</Text>
    </View>
  );
}

export function TrangThaiLoi({ loi, thuLai }: { loi: unknown; thuLai: () => void }) {
  const { c, s, f } = useTheme();
  return (
    <View testID="trang-thai-loi" style={{ padding: s.xxl, gap: s.lg, alignItems: 'center' }}>
      <Text style={{ color: c.bad, fontSize: f.md, textAlign: 'center' }}>{thongDiepLoi(loi)}</Text>
      <NutChu nhan="Thử lại" onPress={thuLai} phu />
    </View>
  );
}

export function ManHinhNen({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ flex: 1, backgroundColor: c.bg }}>{children}</View>;
}

export function The({
  children,
  onPress,
  testID,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, s } = useTheme();
  const kieu: StyleProp<ViewStyle> = [
    {
      backgroundColor: c.card,
      borderColor: c.line,
      borderWidth: 1,
      borderRadius: 10,
      padding: s.lg,
      gap: s.xs,
    },
    style,
  ];
  return onPress ? (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" style={kieu}>
      {children}
    </Pressable>
  ) : (
    <View testID={testID} style={kieu}>
      {children}
    </View>
  );
}

export function Nhan({ chu, mau }: { chu: string; mau?: 'ok' | 'warn' | 'bad' | 'pri' }) {
  const { c, f } = useTheme();
  const m = c[mau ?? 'pri'];
  return (
    <Text
      style={{
        alignSelf: 'flex-start',
        color: m,
        borderColor: m,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 1,
        fontSize: f.sm,
        overflow: 'hidden',
      }}
    >
      {chu}
    </Text>
  );
}

export function TieuDeThe({ chu }: { chu: string }) {
  const { c, f } = useTheme();
  return <Text style={{ color: c.ink, fontSize: f.lg, fontWeight: '600' }}>{chu}</Text>;
}

export function PhuDe({ chu }: { chu: string }) {
  const { c, f } = useTheme();
  return <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>{chu}</Text>;
}

export function Dong({ nhan, gia_tri }: { nhan: string; gia_tri: string }) {
  const { c, s, f } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: s.md, paddingVertical: 2 }}>
      <Text style={{ color: c.ink, opacity: 0.6, fontSize: f.md, width: 120 }}>{nhan}</Text>
      <Text style={{ color: c.ink, fontSize: f.md, flex: 1 }}>{gia_tri}</Text>
    </View>
  );
}

export function Muc({ tieu_de, children }: { tieu_de: string; children: ReactNode }) {
  const { s } = useTheme();
  return (
    <View style={{ gap: s.sm }}>
      <TieuDeMuc chu={tieu_de} />
      {children}
    </View>
  );
}

export function TieuDeMuc({ chu }: { chu: string }) {
  const { c, f } = useTheme();
  return (
    <Text
      style={{
        color: c.ink,
        opacity: 0.7,
        fontSize: f.sm,
        fontWeight: '700',
        textTransform: 'uppercase',
      }}
    >
      {chu}
    </Text>
  );
}

interface TruyVan {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data?: unknown;
  dataUpdatedAt?: number;
  isRefetching: boolean;
  isFetchingNextPage?: boolean;
  isFetchNextPageError?: boolean;
  hasNextPage?: boolean;
  fetchNextPage?: () => unknown;
  refetch: () => unknown;
}

/** Danh sách có kéo-để-làm-mới, trạng thái tải/rỗng/lỗi và tải thêm. */
export function DanhSach<T>({
  q,
  rows,
  renderItem,
  keyOf,
  rong,
  dau,
  testID,
  tong,
  daTai,
}: {
  q: TruyVan;
  /** Tổng số dòng toàn tập (nếu API trả), để hiện "Đã tải X / tổng". */
  tong?: number;
  /** Số dòng dữ liệu đã tải (khi `rows` có thêm dòng tiêu đề nhóm). */
  daTai?: number;
  rows: T[];
  renderItem: (item: T) => ReactElement;
  keyOf: (item: T) => string;
  rong: string;
  dau?: ReactElement;
  testID?: string;
}) {
  const { c, s, f } = useTheme();
  const thuLai = () => void (hanhDongThuLai(q) === 'trang_ke' ? q.fetchNextPage?.() : q.refetch());
  if (q.isPending) return <TrangThaiTai />;
  if (q.isError && rows.length === 0) {
    // Giữ phần đầu (ví dụ ô tìm kiếm) để người dùng vẫn sửa được điều kiện.
    return (
      <View style={{ padding: s.lg }}>
        {dau}
        <TrangThaiLoi loi={q.error} thuLai={() => void q.refetch()} />
      </View>
    );
  }
  return (
    <FlatList
      testID={testID}
      data={rows}
      keyExtractor={keyOf}
      renderItem={({ item }) => renderItem(item)}
      contentContainerStyle={{ padding: s.lg, gap: s.md, flexGrow: 1 }}
      ListHeaderComponent={
        <View style={{ gap: s.md }}>
          <DaiDongBo />
          {/* Lỗi khi đã có dữ liệu cũ: báo ở đầu danh sách để người dùng thấy ngay. */}
          {q.isError ? (
            <View testID="dai-loi">
              <TrangThaiLoi loi={q.error} thuLai={thuLai} />
            </View>
          ) : null}
          {dau}
        </View>
      }
      ListEmptyComponent={<TrangThaiRong chu={rong} />}
      refreshControl={
        <RefreshControl
          refreshing={q.isRefetching && !q.isFetchingNextPage}
          onRefresh={() => void q.refetch()}
          tintColor={c.pri}
        />
      }
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (nenTuTaiThem(q)) void q.fetchNextPage?.();
      }}
      ListFooterComponent={
        q.isFetchingNextPage ? (
          <ActivityIndicator color={c.pri} style={{ padding: s.lg }} />
        ) : q.hasNextPage && rows.length > 0 ? (
          <View style={{ gap: s.sm, alignItems: 'center', paddingVertical: s.md }}>
            {tong !== undefined ? (
              <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.sm }}>
                Đã tải {daTai ?? rows.length} / {tong}
              </Text>
            ) : null}
            <NutChu
              testID="nut-tai-them"
              nhan="Tải thêm"
              onPress={() => void q.fetchNextPage?.()}
              phu
            />
          </View>
        ) : undefined
      }
    />
  );
}

/** Màn chi tiết cuộn được, kéo để làm mới. */
export function ChiTiet({
  q,
  children,
  testID,
}: {
  q: TruyVan;
  children: ReactNode;
  testID?: string;
}) {
  const { c, s } = useTheme();
  if (q.isPending) return <TrangThaiTai />;
  // Lỗi mà chưa có dữ liệu nào (kể cả bản đã lưu ở máy) thì mới thay cả màn hình.
  if (q.isError && q.data === undefined) {
    return <TrangThaiLoi loi={q.error} thuLai={() => void q.refetch()} />;
  }
  return (
    <ScrollView
      testID={testID}
      contentContainerStyle={{ padding: s.lg, gap: s.xl }}
      refreshControl={
        <RefreshControl
          refreshing={q.isRefetching}
          onRefresh={() => void q.refetch()}
          tintColor={c.pri}
        />
      }
    >
      {q.isError ? (
        <View testID="dai-du-lieu-cu" style={{ gap: s.sm }}>
          <Text style={{ color: c.warn, fontSize: 14 }}>
            Không cập nhật được. Đang hiện dữ liệu
            {q.dataUpdatedAt
              ? ` lúc ${thoiDiem(new Date(q.dataUpdatedAt).toISOString())}`
              : ' đã lưu'}
            .
          </Text>
          <NutChu nhan="Thử lại" onPress={() => void q.refetch()} phu />
        </View>
      ) : null}
      {children}
    </ScrollView>
  );
}
