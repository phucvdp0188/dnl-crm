import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { hoacGach, ngay, nhan, thoiDiem } from '../../src/lib/dinh-dang';
import { lay } from '../../src/lib/loi-api';
import { ChiTiet, Dong, Muc, Nhan, The, TieuDeThe } from '../../src/ui/khung';
import { mauCongViec } from '../../src/ui/mau';
import { useTheme } from '../../src/ui/theme';

/** Chi tiết công việc, chỉ đọc (đổi trạng thái, tick checklist làm ở S6b). */
export default function ChiTietViec() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, f } = useTheme();
  const q = useQuery({
    queryKey: ['viec', id],
    queryFn: () => lay(api.GET('/v1/tasks/{id}', { params: { path: { id } } })),
  });
  const t = q.data;
  return (
    <ChiTiet q={q} testID="chi-tiet-viec">
      {t ? (
        <>
          <The>
            <TieuDeThe chu={hoacGach(t.tieu_de)} />
            <Nhan chu={nhan('TT_CV', t.trang_thai)} mau={mauCongViec(t.trang_thai, t.qua_han)} />
            <Dong nhan="Mã" gia_tri={t.code} />
            <Dong nhan="Khách hàng" gia_tri={hoacGach(t.ten_khach_hang)} />
            <Dong nhan="Danh mục" gia_tri={hoacGach(t.danh_muc)} />
            <Dong nhan="Ưu tiên" gia_tri={nhan('UU_TIEN', t.uu_tien)} />
            <Dong nhan="Tiến độ" gia_tri={`${t.tien_do ?? 0}%`} />
            <Dong
              nhan="Hạn xử lý"
              gia_tri={`${ngay(t.han_xu_ly)}${t.qua_han ? ' (quá hạn)' : ''}`}
            />
            <Dong nhan="Bắt đầu" gia_tri={ngay(t.bat_dau)} />
            <Dong nhan="Người thực hiện" gia_tri={hoacGach(t.ten_nguoi_thuc_hien)} />
            <Dong nhan="Người giao" gia_tri={hoacGach(t.ten_nguoi_giao)} />
            <Dong nhan="Giám sát" gia_tri={hoacGach(t.ten_nguoi_giam_sat)} />
            <Dong nhan="Phối hợp" gia_tri={hoacGach(t.ten_nguoi_phoi_hop.join(', '))} />
          </The>
          {t.ghi_chu ? (
            <Muc tieu_de="Ghi chú">
              <Text style={{ color: c.ink, fontSize: f.md }}>{t.ghi_chu}</Text>
            </Muc>
          ) : null}
          <Muc
            tieu_de={`Checklist (${t.checklist.filter((x) => x.xong).length}/${t.checklist.length})`}
          >
            {t.checklist.length === 0 ? (
              <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>
                Không có checklist.
              </Text>
            ) : (
              t.checklist.map((x) => (
                <The key={x.id}>
                  <Text style={{ color: c.ink, fontSize: f.md }}>
                    {x.xong ? '☑' : '☐'} {x.noi_dung}
                  </Text>
                  {x.xong && x.luc ? (
                    <Text style={{ color: c.ink, opacity: 0.6, fontSize: f.sm }}>
                      {hoacGach(x.ten_nguoi_tick)} · {thoiDiem(x.luc)}
                    </Text>
                  ) : null}
                </The>
              ))
            )}
          </Muc>
        </>
      ) : null}
    </ChiTiet>
  );
}
