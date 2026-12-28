'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach, ChonLienHe, ChonNguoiGioiThieu, ChonNhanVien } from '../../components/chon';
import { Form, Nhom, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  bodySua,
  bodyTao,
  LA_CO,
  nhanTheoLoai,
  truongAn,
  tuKhach,
  type NhapKhach,
} from './quy-tac';

export function FormKhach({ k, xong }: { k?: S['Customer']; xong: (k: S['Customer']) => void }) {
  const coQuyen = useQuyen();
  const [goc] = useState(() => tuKhach(k));
  const [version] = useState(k?.version ?? 0);
  const [v, setV] = useState(goc);
  const dat = (ten: keyof NhapKhach) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [ten]: e.target.value }));
  const chon = (ten: keyof NhapKhach) => (id: string) => setV((x) => ({ ...x, [ten]: id }));
  const gui = useGhi(
    (body: S['CustomerInput'], khoa) =>
      k
        ? lay(
            api.PATCH('/v1/customers/{id}', {
              params: { path: { id: k.id }, header: { 'If-Match': `"${version}"` } },
              body,
            }),
          )
        : lay(api.POST('/v1/customers', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  // Tên khách đã gửi; ngoài phạm vi thì chỉ giữ được lựa chọn đang có.
  const khGui = useQuery({
    queryKey: ['customers', k?.kh_gui_id],
    queryFn: () => lay(api.GET('/v1/customers/{id}', { params: { path: { id: k!.kh_gui_id! } } })),
    enabled: !!k?.kh_gui_id,
    retry: false,
  });
  const an = truongAn(v);
  const nhan = nhanTheoLoai(v.loai_kh);
  const chuT = (ten: keyof NhapKhach, chu: string, p: Record<string, unknown> = {}) =>
    an.has(ten) ? null : <O ten={chu} value={v[ten]} onChange={dat(ten)} {...p} />;
  const chonDs = (
    ten: keyof NhapKhach,
    chu: string,
    ds: { ma: string; nhan: string }[],
    p: { trong?: string; goiY?: string } = {},
  ) =>
    an.has(ten) ? null : (
      <OChon ten={chu} trong="—" luaChon={ds} value={v[ten]} onChange={dat(ten)} {...p} />
    );

  return (
    <Form
      nut="Lưu"
      dangGui={gui.isPending}
      loi={gui.error}
      onGui={() => gui.mutate(k ? bodySua(v, goc) : bodyTao(v))}
    >
      <Nhom ten="Thông tin doanh nghiệp">
        {chonDs('loai_kh', 'Loại khách', luaChon('LOAI_KH'))}
        {chuT('ten_dn', nhan.ten, { required: true })}
        {chuT('mst', 'Mã số thuế')}
        {chuT('ma_dinh_danh', 'Mã định danh')}
        {chuT('cccd', 'Số CCCD', { inputMode: 'numeric' })}
        {chuT('ngay_cap_cccd', 'Ngày cấp CCCD', { type: 'date' })}
        {chuT('noi_cap_cccd', 'Nơi cấp CCCD')}
        {chuT('ten_dn_du_kien', 'Tên doanh nghiệp / hộ kinh doanh dự kiến thành lập')}
        {chonDs('loai_hinh', 'Loại hình', luaChon('LOAI_HINH'))}
        {chonDs('linh_vuc', 'Lĩnh vực', luaChon('LINH_VUC'))}
      </Nhom>
      <Nhom ten="Thuế và lao động">
        {chonDs('co_xnk', 'Có xuất nhập khẩu', LA_CO)}
        {chuT('phu_thu_xnk', 'Phụ thu XNK (%)', { type: 'number', min: 0, max: 100, step: 'any' })}
        {chonDs('thue_vat', 'Thuế VAT', luaChon('VAT'))}
        {chonDs('ky_ke_khai_thue', 'Kỳ kê khai thuế', luaChon('KY_KE_KHAI'))}
        {chonDs('co_lao_dong', 'Có lao động', LA_CO)}
        {chonDs('dong_kpcd', 'Đóng kinh phí công đoàn', LA_CO, {
          trong: 'Theo mặc định (có khi có lao động)',
        })}
        {chonDs('han_nop_bh', 'Hạn nộp BHXH & KPCĐ', [
          { ma: 'ngay_20', nhan: 'Ngày 20 tháng sau' },
          { ma: 'ngay_30', nhan: 'Ngày 30 tháng sau' },
        ])}
      </Nhom>
      <Nhom ten="Địa chỉ và liên hệ">
        {chuT('dia_chi', nhan.dia_chi)}
        {chuT('nguoi_dai_dien', nhan.dai_dien)}
        {chuT('chuc_vu_ndd', 'Chức vụ')}
        {chuT('sdt', 'Số điện thoại', { inputMode: 'tel' })}
        {chuT('email', 'Email', { type: 'email' })}
        <OChon
          ten="Từ chối tin quảng bá ZNS"
          goiY="Chọn Có thì chiến dịch ZNS không gửi cho khách này."
          luaChon={LA_CO}
          value={v.zns_tu_choi}
          onChange={dat('zns_tu_choi')}
        />
      </Nhom>
      <Nhom ten="Quan hệ với công ty">
        {chuT('ngay_bat_dau', 'Ngày bắt đầu', { type: 'date' })}
        {chonDs('tinh_trang', 'Tình trạng doanh nghiệp', luaChon('TINH_TRANG_DN'))}
        {chonDs('trang_thai', 'Trạng thái hợp tác', luaChon('TT_KH'))}
        {chonDs('nguon_khach', 'Nguồn khách', luaChon('NGUON_KH'))}
        <ChonNguoiGioiThieu giaTri={v.ngt_code} doi={chon('ngt_code')} />
        <OChon
          ten="Là đối tác gửi dịch vụ"
          luaChon={LA_CO}
          value={v.la_doi_tac_gui}
          onChange={dat('la_doi_tac_gui')}
        />
        {chuT('dau_moi_dt', 'Đầu mối gửi yêu cầu (tên – SĐT – email)')}
        <ChonKhach
          ten="Khách do đối tác gửi"
          giaTri={v.kh_gui_id}
          nhanHienTai={khGui.data?.khach_hang.ten_dn}
          doi={chon('kh_gui_id')}
        />
        {!k && coQuyen('CO_HOI') ? (
          <ChonLienHe giaTri={v.lien_he_id} doi={chon('lien_he_id')} />
        ) : null}
      </Nhom>
      <Nhom ten="Phân công" cot={3}>
        <ChonNhanVien ten="NV phụ trách" giaTri={v.nv_phu_trach} doi={chon('nv_phu_trach')} />
        <ChonNhanVien ten="Trưởng nhóm" giaTri={v.truong_nhom} doi={chon('truong_nhom')} />
        <ChonNhanVien ten="NV pháp lý" giaTri={v.nv_phap_ly} doi={chon('nv_phap_ly')} />
      </Nhom>
      <Nhom ten="Tài liệu và ghi chú">
        {chuT('giay_phep_kd', 'Giấy phép kinh doanh (link)', { type: 'url' })}
        {chuT('thu_muc_drive', 'Thư mục Drive (link)', { type: 'url' })}
        <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
      </Nhom>
    </Form>
  );
}
