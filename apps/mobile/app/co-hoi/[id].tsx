import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { hoacGach, ngay, nhan, thoiDiem, tien } from '../../src/lib/dinh-dang';
import { lay } from '../../src/lib/loi-api';
import { ChiTiet, Dong, Muc, Nhan, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

/** Chi tiết cơ hội, chỉ đọc (ghi hoạt động, đổi giai đoạn làm ở S6b). */
export default function ChiTietCoHoi() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, f } = useTheme();
  const q = useQuery({
    queryKey: ['co-hoi', 'chi-tiet', id],
    queryFn: () => lay(api.GET('/v1/leads/{id}', { params: { path: { id } } })),
  });
  const d = q.data;
  const ch = d?.co_hoi;
  return (
    <ChiTiet q={q} testID="chi-tiet-co-hoi">
      {d && ch ? (
        <>
          <The>
            <TieuDeThe chu={ch.ten_ch ?? ch.code} />
            <Nhan chu={nhan('GD_CH', ch.giai_doan)} />
            <Dong nhan="Mã" gia_tri={ch.code} />
            <Dong nhan="Khách / DN" gia_tri={hoacGach(ch.ten_dn ?? ch.ten_dn_moi)} />
            <Dong nhan="Dịch vụ" gia_tri={hoacGach(ch.ten_dich_vu.join(', '))} />
            <Dong nhan="Giá trị dự kiến" gia_tri={tien(ch.gia_tri_du_kien)} />
            <Dong nhan="Phụ trách" gia_tri={hoacGach(ch.ten_nguoi_phu_trach)} />
            <Dong nhan="Chốt dự kiến" gia_tri={ngay(ch.ngay_du_kien_chot)} />
            <Dong nhan="Hẹn tiếp" gia_tri={ngay(ch.ngay_hen_tiep)} />
            {ch.ly_do_thua ? <Dong nhan="Lý do thua" gia_tri={ch.ly_do_thua} /> : null}
          </The>
          {ch.ghi_chu ? (
            <Muc tieu_de="Ghi chú">
              <Text style={{ color: c.ink, fontSize: f.md }}>{ch.ghi_chu}</Text>
            </Muc>
          ) : null}
          {d.lien_he ? (
            <Muc tieu_de="Người liên hệ">
              <The>
                <TieuDeThe chu={hoacGach(d.lien_he.ho_ten)} />
                <Dong nhan="Điện thoại" gia_tri={hoacGach(d.lien_he.sdt)} />
                <Dong nhan="Email" gia_tri={hoacGach(d.lien_he.email)} />
                <Dong nhan="Chức danh" gia_tri={hoacGach(d.lien_he.chuc_danh)} />
              </The>
            </Muc>
          ) : null}
          <Muc tieu_de={`Hoạt động (${d.hoat_dong.length})`}>
            {d.hoat_dong.length === 0 ? (
              <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>Chưa có hoạt động.</Text>
            ) : (
              d.hoat_dong.map((h) => (
                <The key={h.id}>
                  <Text style={{ color: c.ink, fontSize: f.md, fontWeight: '600' }}>
                    {hoacGach(h.loai)} · {thoiDiem(h.thoi_gian)}
                  </Text>
                  <Text style={{ color: c.ink, fontSize: f.md }}>{hoacGach(h.noi_dung)}</Text>
                  <Text style={{ color: c.ink, opacity: 0.6, fontSize: f.sm }}>
                    {hoacGach(h.ten_nguoi_thuc_hien)}
                    {h.ngay_hen_tiep ? ` · Hẹn tiếp ${ngay(h.ngay_hen_tiep)}` : ''}
                  </Text>
                </The>
              ))
            )}
          </Muc>
          <Muc tieu_de={`Báo giá (${d.bao_gia.length})`}>
            {d.bao_gia.length === 0 ? (
              <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>Chưa có báo giá.</Text>
            ) : (
              d.bao_gia.map((b) => (
                <The key={b.id}>
                  <Text style={{ color: c.ink, fontSize: f.md, fontWeight: '600' }}>{b.code}</Text>
                  <Dong nhan="Trạng thái" gia_tri={nhan('TT_BG', b.trang_thai)} />
                  <Dong nhan="Tổng tiền" gia_tri={tien(b.tong_tien)} />
                  <Dong nhan="Ngày lập" gia_tri={ngay(b.ngay_lap)} />
                </The>
              ))
            )}
          </Muc>
        </>
      ) : null}
    </ChiTiet>
  );
}
