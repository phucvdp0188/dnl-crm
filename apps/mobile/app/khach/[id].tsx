import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { CongNoKhach } from '../../src/ui/cong-no-khach';
import { coQuyenCongNo } from '../../src/lib/cong-no';
import { useMe } from '../../src/lib/hooks';
import { api } from '../../src/lib/he-thong';
import { hoacGach, ngay, nhan, tien } from '../../src/lib/dinh-dang';
import { lay } from '../../src/lib/loi-api';
import { ChiTiet, Dong, Muc, Nhan, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

/** Khách 360 chỉ đọc: hồ sơ, liên hệ, dịch vụ, hợp đồng, đơn hàng, công nợ (khi có CN_XEM), dự án. */
export default function ChiTietKhach() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, f } = useTheme();
  const me = useMe();
  const q = useQuery({
    queryKey: ['khach', 'chi-tiet', id],
    queryFn: () => lay(api.GET('/v1/customers/{id}', { params: { path: { id } } })),
  });
  const d = q.data;
  const k = d?.khach_hang;
  const rong = (chu: string) => (
    <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>{chu}</Text>
  );
  return (
    <ChiTiet q={q} testID="chi-tiet-khach">
      {d && k ? (
        <>
          <The>
            <TieuDeThe chu={hoacGach(k.ten_dn)} />
            <Nhan chu={nhan('TT_KH', k.trang_thai)} />
            <Dong nhan="Mã" gia_tri={k.code} />
            <Dong nhan="MST" gia_tri={hoacGach(k.mst)} />
            <Dong nhan="Địa chỉ" gia_tri={hoacGach(k.dia_chi)} />
            <Dong nhan="Người đại diện" gia_tri={hoacGach(k.nguoi_dai_dien)} />
            <Dong nhan="Điện thoại" gia_tri={hoacGach(k.sdt)} />
            <Dong nhan="Email" gia_tri={hoacGach(k.email)} />
            <Dong nhan="Loại hình" gia_tri={nhan('LOAI_HINH', k.loai_hinh)} />
            <Dong nhan="Tình trạng" gia_tri={nhan('TINH_TRANG_DN', k.tinh_trang)} />
            <Dong nhan="Kỳ kê khai" gia_tri={nhan('KY_KE_KHAI', k.ky_ke_khai_thue)} />
          </The>
          <The>
            <Dong nhan="NV phụ trách" gia_tri={hoacGach(d.nv_phu_trach)} />
            <Dong nhan="Trưởng nhóm" gia_tri={hoacGach(d.truong_nhom)} />
            <Dong nhan="NV pháp lý" gia_tri={hoacGach(d.nv_phap_ly)} />
            <Dong nhan="Việc đang mở" gia_tri={String(d.tong_quan.viec_mo)} />
            <Dong nhan="Việc quá hạn" gia_tri={String(d.tong_quan.viec_qua_han)} />
            <Dong nhan="Hợp đồng hiệu lực" gia_tri={String(d.tong_quan.hop_dong_hieu_luc)} />
          </The>
          {k.ghi_chu ? (
            <Muc tieu_de="Ghi chú">
              <Text style={{ color: c.ink, fontSize: f.md }}>{k.ghi_chu}</Text>
            </Muc>
          ) : null}
          <Muc tieu_de={`Liên hệ (${d.lien_he.length})`}>
            {d.lien_he.length === 0
              ? rong('Chưa có người liên hệ.')
              : d.lien_he.map((l) => (
                  <The key={l.lien_he_id}>
                    <TieuDeThe chu={`${hoacGach(l.ho_ten)}${l.la_chinh ? ' (chính)' : ''}`} />
                    <Dong nhan="Điện thoại" gia_tri={hoacGach(l.sdt)} />
                    <Dong nhan="Email" gia_tri={hoacGach(l.email)} />
                    <Dong nhan="Chức danh" gia_tri={hoacGach(l.chuc_danh)} />
                  </The>
                ))}
          </Muc>
          <Muc tieu_de={`Dịch vụ (${d.dich_vu.length})`}>
            {d.dich_vu.length === 0
              ? rong('Chưa đăng ký dịch vụ.')
              : d.dich_vu.map((v) => (
                  <The key={v.id}>
                    <TieuDeThe chu={hoacGach(v.ten_dv)} />
                    <Dong nhan="Trạng thái" gia_tri={nhan('TT_DV', v.trang_thai)} />
                    <Dong nhan="Mức phí" gia_tri={tien(v.muc_phi_rieng)} />
                    <Dong nhan="Từ ngày" gia_tri={ngay(v.tu_ngay)} />
                  </The>
                ))}
          </Muc>
          <Muc tieu_de={`Hợp đồng (${d.hop_dong.length})`}>
            {d.hop_dong.length === 0
              ? rong('Chưa có hợp đồng.')
              : d.hop_dong.map((h) => (
                  <The key={h.id}>
                    <TieuDeThe chu={hoacGach(h.so_hd ?? h.code)} />
                    <Dong nhan="Trạng thái" gia_tri={nhan('TT_HD', h.trang_thai)} />
                    <Dong nhan="Giá trị" gia_tri={tien(h.gia_tri)} />
                    <Dong nhan="Hiệu lực" gia_tri={`${ngay(h.tu_ngay)} – ${ngay(h.den_ngay)}`} />
                  </The>
                ))}
          </Muc>
          <Muc tieu_de={`Đơn hàng (${d.don_hang.length})`}>
            {d.don_hang.length === 0
              ? rong('Chưa có đơn hàng.')
              : d.don_hang.map((o) => (
                  <The key={o.id}>
                    <TieuDeThe chu={o.code} />
                    <Dong nhan="Trạng thái" gia_tri={nhan('TT_DON', o.trang_thai)} />
                    <Dong nhan="Tổng tiền" gia_tri={tien(o.tong_tien)} />
                    <Dong nhan="Còn lại" gia_tri={tien(o.con_lai)} />
                  </The>
                ))}
          </Muc>
          {coQuyenCongNo(me.permissions) ? <CongNoKhach khachHangId={id} /> : null}
          <Muc tieu_de={`Dự án (${d.du_an.length})`}>
            {d.du_an.length === 0
              ? rong('Chưa có dự án.')
              : d.du_an.map((a) => (
                  <The key={a.id}>
                    <TieuDeThe chu={hoacGach(a.ten_da)} />
                    <Dong nhan="Trạng thái" gia_tri={nhan('TT_DA', a.trang_thai)} />
                    <Dong nhan="Bắt đầu" gia_tri={ngay(a.ngay_bat_dau)} />
                  </The>
                ))}
          </Muc>
        </>
      ) : null}
    </ChiTiet>
  );
}
