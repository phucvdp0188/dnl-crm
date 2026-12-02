import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { nhomTheoGiaiDoan } from '../../src/lib/co-hoi';
import { ngay, nhan, tien } from '../../src/lib/dinh-dang';
import { lay } from '../../src/lib/loi-api';
import { DanhSach, PhuDe, The, TieuDeMuc, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

/** Cơ hội theo giai đoạn (chỉ đọc). Mặc định chỉ cơ hội của mình. */
export default function CoHoi() {
  const router = useRouter();
  const { c, s, f } = useTheme();
  const [cuaToi, setCuaToi] = useState(true);
  const q = useQuery({
    queryKey: ['co-hoi', { cuaToi }],
    queryFn: () =>
      lay(api.GET('/v1/leads', { params: { query: { cua_toi: cuaToi ? 'true' : 'false' } } })),
  });
  const muc = q.data ? nhomTheoGiaiDoan(q.data.rows, q.data.giai_doan, q.data.tong) : [];

  return (
    <DanhSach
      testID="danh-sach-co-hoi"
      q={q}
      rows={muc}
      keyOf={(m) => m.khoa}
      rong={cuaToi ? 'Bạn chưa có cơ hội nào.' : 'Chưa có cơ hội nào.'}
      dau={
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Text style={{ color: c.ink, fontSize: f.md }}>Chỉ cơ hội của tôi</Text>
          <Switch testID="chi-cua-toi" value={cuaToi} onValueChange={setCuaToi} />
        </View>
      }
      renderItem={(m) =>
        m.kieu === 'dau' ? (
          <View style={{ paddingTop: s.md }}>
            <TieuDeMuc chu={`${nhan('GD_CH', m.giai_doan)} · ${m.so} · ${tien(m.gia_tri)}`} />
          </View>
        ) : (
          <The
            testID="the-co-hoi"
            onPress={() => router.push({ pathname: '/co-hoi/[id]', params: { id: m.co_hoi.id } })}
          >
            <TieuDeThe chu={m.co_hoi.ten_ch ?? m.co_hoi.code} />
            <PhuDe chu={m.co_hoi.ten_dn ?? m.co_hoi.ten_lien_he ?? '—'} />
            <Text style={{ color: c.ink, fontSize: f.md }}>
              {tien(m.co_hoi.gia_tri_du_kien)} · Chốt dự kiến {ngay(m.co_hoi.ngay_du_kien_chot)}
            </Text>
            {m.co_hoi.qua_hen_tiep ? (
              <Text style={{ color: c.bad, fontSize: f.md }}>
                Quá hẹn tiếp ({ngay(m.co_hoi.ngay_hen_tiep)})
              </Text>
            ) : null}
          </The>
        )
      }
    />
  );
}
