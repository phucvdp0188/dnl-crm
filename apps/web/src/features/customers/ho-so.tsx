'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { CacTruong, Truong } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { TenNguoiGioiThieu } from '../doi-tac/ten';

const coKhong = (v: boolean | null) => (v === null ? null : v ? 'Có' : 'Không');
const lienKet = (url: string | null | undefined) =>
  url ? (
    <a href={url} target="_blank" rel="noreferrer">
      Mở liên kết
    </a>
  ) : null;
const ngayHoacTrong = (v: string | null | undefined) => (v ? ngay(v) : null);

/** Mọi trường của hồ sơ; trường không áp cho loại khách chỉ hiện khi còn giữ giá trị. */
export function HoSoKhach({ d }: { d: S['Customer360'] }) {
  const k = d.khach_hang;
  const khGui = useQuery({
    queryKey: ['customers', k.kh_gui_id],
    queryFn: () => lay(api.GET('/v1/customers/{id}', { params: { path: { id: k.kh_gui_id! } } })),
    enabled: !!k.kh_gui_id,
    retry: false,
  });
  const caNhan = k.loai_kh === 'ca_nhan';
  return (
    <CacTruong>
      <Truong ten="Loại khách">{nhan('LOAI_KH', k.loai_kh)}</Truong>
      <Truong ten="Mã số thuế">{k.mst}</Truong>
      <Truong ten="Mã định danh">{k.ma_dinh_danh}</Truong>
      {caNhan || k.cccd ? <Truong ten="Số CCCD">{k.cccd}</Truong> : null}
      {caNhan || k.ngay_cap_cccd ? (
        <Truong ten="Ngày cấp CCCD">{ngayHoacTrong(k.ngay_cap_cccd)}</Truong>
      ) : null}
      {caNhan || k.noi_cap_cccd ? <Truong ten="Nơi cấp CCCD">{k.noi_cap_cccd}</Truong> : null}
      {caNhan || k.ten_dn_du_kien ? (
        <Truong ten="Doanh nghiệp / hộ kinh doanh dự kiến">{k.ten_dn_du_kien}</Truong>
      ) : null}
      <Truong ten="Địa chỉ">{k.dia_chi}</Truong>
      <Truong ten="Người đại diện">
        {[k.nguoi_dai_dien, k.chuc_vu_ndd].filter(Boolean).join(' · ')}
      </Truong>
      <Truong ten="Số điện thoại">{k.sdt}</Truong>
      <Truong ten="Email">{k.email}</Truong>
      <Truong ten="Tin quảng bá ZNS">{k.zns_tu_choi ? 'Khách từ chối nhận' : null}</Truong>
      <Truong ten="Loại hình">{nhan('LOAI_HINH', k.loai_hinh)}</Truong>
      <Truong ten="Lĩnh vực">{nhan('LINH_VUC', k.linh_vuc)}</Truong>
      <Truong ten="Xuất nhập khẩu">{coKhong(k.co_xnk)}</Truong>
      {k.phu_thu_xnk !== null ? <Truong ten="Phụ thu XNK">{`${k.phu_thu_xnk}%`}</Truong> : null}
      <Truong ten="Thuế VAT">{nhan('VAT', k.thue_vat)}</Truong>
      <Truong ten="Kỳ kê khai">{nhan('KY_KE_KHAI', k.ky_ke_khai_thue)}</Truong>
      <Truong ten="Có lao động">{coKhong(k.co_lao_dong)}</Truong>
      <Truong ten="Đóng KPCĐ">{coKhong(k.dong_kpcd) ?? 'Theo mặc định'}</Truong>
      <Truong ten="Hạn nộp BHXH & KPCĐ">
        {k.han_nop_bh === 'ngay_20' ? 'Ngày 20' : k.han_nop_bh === 'ngay_30' ? 'Ngày 30' : null}
      </Truong>
      <Truong ten="Ngày bắt đầu">{ngayHoacTrong(k.ngay_bat_dau)}</Truong>
      <Truong ten="Tình trạng DN">{nhan('TINH_TRANG_DN', k.tinh_trang)}</Truong>
      <Truong ten="Đổi trạng thái ngày">{ngayHoacTrong(k.ngay_doi_tt)}</Truong>
      <Truong ten="Lý do đổi trạng thái">{k.ly_do_tt}</Truong>
      <Truong ten="Nguồn khách">{nhan('NGUON_KH', k.nguon_khach)}</Truong>
      <Truong ten="Người giới thiệu">
        {k.ngt_code ? <TenNguoiGioiThieu ma={k.ngt_code} /> : null}
      </Truong>
      <Truong ten="Đối tác gửi dịch vụ">{k.la_doi_tac_gui ? 'Có' : null}</Truong>
      {k.la_doi_tac_gui || k.dau_moi_dt ? (
        <Truong ten="Đầu mối gửi yêu cầu">{k.dau_moi_dt}</Truong>
      ) : null}
      {k.kh_gui_id ? (
        <Truong ten="Khách do đối tác gửi">
          {khGui.data ? (
            <Link href={`/customers/${k.kh_gui_id}`}>{khGui.data.khach_hang.ten_dn}</Link>
          ) : khGui.error ? (
            'Khách ngoài phạm vi của bạn'
          ) : (
            '…'
          )}
        </Truong>
      ) : null}
      <Truong ten="Giấy phép kinh doanh">{lienKet(k.giay_phep_kd)}</Truong>
      <Truong ten="Thư mục Drive">{lienKet(k.thu_muc_drive)}</Truong>
      <Truong ten="NV phụ trách">{d.nv_phu_trach}</Truong>
      <Truong ten="Trưởng nhóm">{d.truong_nhom}</Truong>
      <Truong ten="NV pháp lý">{d.nv_phap_ly}</Truong>
      <Truong ten="Ghi chú">{k.ghi_chu}</Truong>
    </CacTruong>
  );
}
