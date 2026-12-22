'use client';

import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { Form, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { docTien, luaChon } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { CACH_TINH_GIA } from './quy-tac';

/** Tạo hợp đồng không qua đơn hay báo giá (`POST /v1/contracts`). Hợp đồng mới ở trạng thái Nháp. */
export function FormTaoHopDong({ xong }: { xong: (h: S['Contract']) => void }) {
  const [khach, setKhach] = useState('');
  const [v, setV] = useState({
    loai_hd: 'dich_vu_ke_toan',
    mau_vb: '',
    ngay_ky: '',
    tu_ngay: '',
    den_ngay: '',
    gia_tri: '',
    cach_tinh_gia: 'tron_goi',
    xet_rang: '',
    ghi_chu: '',
  });
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['ContractCreate'], khoa) =>
      lay(api.POST('/v1/contracts', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Form
      nut="Tạo hợp đồng"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        if (!khach) return setLoiWeb(new Error('Chọn khách hàng.'));
        if (v.tu_ngay && v.den_ngay && v.den_ngay < v.tu_ngay) {
          return setLoiWeb(new Error('Ngày kết thúc phải sau ngày bắt đầu.'));
        }
        setLoiWeb(null);
        const gia = docTien(v.gia_tri);
        m.mutate({
          khach_hang_id: khach,
          loai_hd: v.loai_hd as S['ContractCreate']['loai_hd'],
          cach_tinh_gia: v.cach_tinh_gia as S['ContractCreate']['cach_tinh_gia'],
          ...(v.mau_vb ? { mau_vb: v.mau_vb } : {}),
          ...(v.ngay_ky ? { ngay_ky: v.ngay_ky } : {}),
          ...(v.tu_ngay ? { tu_ngay: v.tu_ngay } : {}),
          ...(v.den_ngay ? { den_ngay: v.den_ngay } : {}),
          ...(gia !== null ? { gia_tri: gia } : {}),
          ...(v.xet_rang.trim() ? { xet_rang: v.xet_rang.trim() } : {}),
          ...(v.ghi_chu.trim() ? { ghi_chu: v.ghi_chu.trim() } : {}),
        });
      }}
    >
      <ChonKhach required giaTri={khach} doi={setKhach} />
      <OChon
        ten="Loại hợp đồng"
        luaChon={luaChon('LOAI_HD')}
        value={v.loai_hd}
        onChange={dat('loai_hd')}
      />
      <OChon
        ten="Mẫu văn bản"
        trong="—"
        luaChon={luaChon('MAU_VB_HOP_DONG')}
        value={v.mau_vb}
        onChange={dat('mau_vb')}
      />
      <O ten="Ngày ký" type="date" value={v.ngay_ky} onChange={dat('ngay_ky')} />
      <O ten="Từ ngày" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Đến ngày" type="date" value={v.den_ngay} onChange={dat('den_ngay')} />
      <O ten="Giá trị (₫)" inputMode="numeric" value={v.gia_tri} onChange={dat('gia_tri')} />
      <OChon
        ten="Cách tính giá"
        luaChon={CACH_TINH_GIA}
        value={v.cach_tinh_gia}
        onChange={dat('cach_tinh_gia')}
      />
      <OVan ten="Xét rằng" value={v.xet_rang} onChange={dat('xet_rang')} />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}
