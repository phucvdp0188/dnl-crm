'use client';

import { useState } from 'react';
import { ChonKhach, ChonNhanVien } from '../../components/chon';
import { Form, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { hoacNull, luaChon } from '../../lib/dinh-dang';
import { useGhi, useMe } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

export function FormViec({
  khachHangId = '',
  duAnId,
  xong,
}: {
  khachHangId?: string;
  duAnId?: string;
  xong: (v: S['Task']) => void;
}) {
  const me = useMe();
  const [v, setV] = useState({
    tieu_de: '',
    khach_hang_id: khachHangId,
    nguoi_thuc_hien: me.id,
    han_xu_ly: '',
    uu_tien: 'trung_binh',
    checklist: '',
    ghi_chu: '',
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['TaskCreate'], khoa) =>
      lay(api.POST('/v1/tasks', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Form
      nut="Tạo công việc"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => {
        const checklist = v.checklist
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
        m.mutate({
          tieu_de: v.tieu_de,
          nguoi_thuc_hien: v.nguoi_thuc_hien || null,
          han_xu_ly: v.han_xu_ly || null,
          uu_tien: v.uu_tien as S['TaskCreate']['uu_tien'],
          ghi_chu: hoacNull(v.ghi_chu),
          ...(v.khach_hang_id ? { khach_hang_id: v.khach_hang_id } : {}),
          ...(duAnId ? { du_an_id: duAnId } : {}),
          ...(checklist.length ? { checklist } : {}),
        });
      }}
    >
      <O ten="Tiêu đề" required value={v.tieu_de} onChange={dat('tieu_de')} />
      {khachHangId ? null : (
        <ChonKhach
          giaTri={v.khach_hang_id}
          doi={(id) => setV((x) => ({ ...x, khach_hang_id: id }))}
        />
      )}
      <ChonNhanVien
        ten="Người thực hiện"
        giaTri={v.nguoi_thuc_hien}
        doi={(id) => setV((x) => ({ ...x, nguoi_thuc_hien: id }))}
      />
      <O ten="Hạn xử lý" type="date" value={v.han_xu_ly} onChange={dat('han_xu_ly')} />
      <OChon
        ten="Ưu tiên"
        luaChon={luaChon('UU_TIEN')}
        value={v.uu_tien}
        onChange={dat('uu_tien')}
      />
      <OVan
        ten="Đầu mục kiểm tra (mỗi dòng một mục)"
        value={v.checklist}
        onChange={dat('checklist')}
      />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}
