import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { useDanhSachCursor, useTreHoan } from '../../src/lib/hooks';
import { hoacGach, nhan } from '../../src/lib/dinh-dang';
import { lay } from '../../src/lib/loi-api';
import { DanhSach, Nhan, PhuDe, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

/** Khách hàng trong phạm vi (chỉ đọc), tìm theo tên, MST, SĐT. */
export default function Khach() {
  const router = useRouter();
  const { c, s, f } = useTheme();
  const [tim, setTim] = useState('');
  const tu = useTreHoan(tim.trim());
  const { q, rows } = useDanhSachCursor(['khach', { q: tu }], (cursor) =>
    lay(
      api.GET('/v1/customers', {
        params: { query: { q: tu || undefined, limit: 30, cursor } },
      }),
    ),
  );
  return (
    <DanhSach
      testID="danh-sach-khach"
      q={q}
      rows={rows}
      keyOf={(k) => k.id}
      rong={
        tu ? 'Không tìm thấy khách hàng phù hợp.' : 'Chưa có khách hàng nào trong phạm vi của bạn.'
      }
      dau={
        <TextInput
          testID="tim-khach"
          value={tim}
          onChangeText={setTim}
          placeholder="Tìm tên, MST hoặc số điện thoại"
          placeholderTextColor={c.line}
          autoCapitalize="none"
          autoCorrect={false}
          style={{
            borderColor: c.line,
            borderWidth: 1,
            borderRadius: 8,
            padding: s.md,
            marginBottom: s.md,
            fontSize: f.md,
            color: c.ink,
            backgroundColor: c.card,
          }}
        />
      }
      renderItem={(k) => (
        <The
          testID="the-khach"
          onPress={() => router.push({ pathname: '/khach/[id]', params: { id: k.id } })}
        >
          <TieuDeThe chu={hoacGach(k.ten_dn)} />
          <PhuDe chu={`${k.code} · MST ${hoacGach(k.mst)}`} />
          <Text style={{ color: c.ink, fontSize: f.md }}>
            Phụ trách: {hoacGach(k.ten_nv_phu_trach)}
          </Text>
          <Text style={{ color: k.viec_qua_han > 0 ? c.bad : c.ink, fontSize: f.md }}>
            Việc mở: {k.viec_mo}
            {k.viec_qua_han > 0 ? ` · Quá hạn: ${k.viec_qua_han}` : ''}
          </Text>
          <Nhan chu={nhan('TT_KH', k.trang_thai)} />
        </The>
      )}
    />
  );
}
