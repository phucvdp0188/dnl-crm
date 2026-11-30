'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach, ChonNhanVien } from '../../components/chon';
import { Form, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { hoacNull } from '../../lib/dinh-dang';
import { useGhi, useMe, useNhanVien } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

export function FormDuAn({
  khachHangId = '',
  donHangId,
  baoGiaId,
  xong,
}: {
  khachHangId?: string;
  donHangId?: string;
  baoGiaId?: string;
  xong: (p: S['Project']) => void;
}) {
  const me = useMe();
  const nhanVien = useNhanVien();
  const mau = useQuery({
    queryKey: ['project-templates'],
    queryFn: () => lay(api.GET('/v1/project-templates')),
  });
  const loai = [...new Set((mau.data?.rows ?? []).map((r) => r.loai_da).filter(Boolean))].map(
    (x) => ({ ma: x!, nhan: x! }),
  );
  const [v, setV] = useState({
    khach_hang_id: khachHangId,
    loai_da: '',
    ten_da: '',
    quan_ly_da: me.id,
    han_hoan_thanh: '',
    mo_ta: '',
  });
  const [thanhVien, setThanhVien] = useState<string[]>([]);
  const [sinhViec, setSinhViec] = useState(true);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['ProjectCreate'], khoa) =>
      lay(api.POST('/v1/projects', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Form
      nut="Tạo dự án"
      dangGui={m.isPending}
      loi={m.error ?? mau.error}
      onGui={() =>
        m.mutate({
          khach_hang_id: v.khach_hang_id,
          loai_da: v.loai_da,
          ten_da: hoacNull(v.ten_da),
          quan_ly_da: v.quan_ly_da || null,
          thanh_vien: thanhVien,
          han_hoan_thanh: v.han_hoan_thanh || null,
          mo_ta: hoacNull(v.mo_ta),
          sinh_viec: sinhViec,
          ...(donHangId ? { don_hang_id: donHangId } : {}),
          ...(baoGiaId ? { bao_gia_id: baoGiaId } : {}),
        })
      }
    >
      {khachHangId ? null : (
        <ChonKhach
          required
          giaTri={v.khach_hang_id}
          doi={(id) => setV((x) => ({ ...x, khach_hang_id: id }))}
        />
      )}
      <OChon
        ten="Loại dự án"
        required
        trong="— Chọn —"
        luaChon={loai}
        value={v.loai_da}
        onChange={dat('loai_da')}
      />
      <O
        ten="Tên dự án"
        goiY="Để trống thì tự đặt tên."
        value={v.ten_da}
        onChange={dat('ten_da')}
      />
      <ChonNhanVien
        ten="Quản lý dự án"
        required
        giaTri={v.quan_ly_da}
        doi={(id) => setV((x) => ({ ...x, quan_ly_da: id }))}
      />
      <O
        ten="Hạn hoàn thành"
        type="date"
        value={v.han_hoan_thanh}
        onChange={dat('han_hoan_thanh')}
      />
      <fieldset className="rong">
        <legend>Thành viên</legend>
        <div style={{ maxHeight: 140, overflowY: 'auto' }}>
          {nhanVien.map((u) => (
            <label key={u.id} style={{ display: 'block' }}>
              <input
                type="checkbox"
                checked={thanhVien.includes(u.id)}
                onChange={(e) =>
                  setThanhVien((ds) =>
                    e.target.checked ? [...ds, u.id] : ds.filter((x) => x !== u.id),
                  )
                }
              />
              {u.ho_ten}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="rong">
        <input type="checkbox" checked={sinhViec} onChange={(e) => setSinhViec(e.target.checked)} />
        Sinh công việc theo mẫu của loại dự án
      </label>
      <OVan ten="Mô tả" value={v.mo_ta} onChange={dat('mo_ta')} />
    </Form>
  );
}
