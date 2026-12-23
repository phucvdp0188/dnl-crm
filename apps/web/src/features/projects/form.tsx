'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach, ChonNhanVien } from '../../components/chon';
import { Form, Nhom, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonNhieuNhanVien } from '../tasks/chon-nhieu';
import { OCamKet } from './o-cam-ket';
import { kiemTao, thanhBodyTao, type NhapDuAnMoi } from './quy-tac';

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
  const coQuyen = useQuyen();
  const mau = useQuery({
    queryKey: ['project-templates'],
    queryFn: () => lay(api.GET('/v1/project-templates')),
  });
  const loai = [...new Set((mau.data?.rows ?? []).map((r) => r.loai_da).filter(Boolean))].map(
    (x) => ({ ma: x!, nhan: x! }),
  );
  const [v, setV] = useState<NhapDuAnMoi>({
    khach_hang_id: khachHangId,
    loai_da: '',
    ten_da: '',
    quan_ly_da: me.id,
    thanh_vien: [],
    ngay_bat_dau: '',
    han_hoan_thanh: '',
    gia_tri: '',
    dt_ly_do: '',
    bao_gia_id: baoGiaId ?? '',
    don_hang_id: donHangId ?? '',
    ngay_nhan_hs: '',
    phu_trach_hs: '',
    ck_so: '',
    ck_don_vi: '',
    ck_nguon: '',
    mo_ta: '',
    sinh_viec: true,
  });
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof NhapDuAnMoi) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  // Chọn báo giá, đơn chỉ khi form không mở sẵn từ một báo giá, đơn.
  const chonChungTu = !donHangId && !baoGiaId && coQuyen('HD_XEM') && !!v.khach_hang_id;
  const baoGia = useQuery({
    queryKey: ['quotes', 'chon', v.khach_hang_id],
    queryFn: () =>
      lay(
        api.GET('/v1/quotes', {
          params: { query: { khach_hang_id: v.khach_hang_id, limit: 100 } },
        }),
      ),
    enabled: chonChungTu,
  });
  const don = useQuery({
    queryKey: ['orders', 'chon', v.khach_hang_id],
    queryFn: () =>
      lay(
        api.GET('/v1/orders', {
          params: { query: { khach_hang_id: v.khach_hang_id, limit: 100 } },
        }),
      ),
    enabled: chonChungTu,
  });
  const m = useGhi(
    (body: S['ProjectCreate'], khoa) =>
      lay(api.POST('/v1/projects', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Form
      nut="Tạo dự án"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error ?? mau.error}
      onGui={() => {
        const l = kiemTao(v);
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate(thanhBodyTao(v));
      }}
    >
      <Nhom ten="Thông tin">
        {khachHangId ? null : (
          <ChonKhach
            required
            giaTri={v.khach_hang_id}
            doi={(id) =>
              setV((x) => ({ ...x, khach_hang_id: id, bao_gia_id: '', don_hang_id: '' }))
            }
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
          rong
          value={v.ten_da}
          onChange={dat('ten_da')}
        />
      </Nhom>
      <Nhom ten="Phân công">
        <ChonNhanVien
          ten="Quản lý dự án"
          required
          giaTri={v.quan_ly_da}
          doi={(id) => setV((x) => ({ ...x, quan_ly_da: id }))}
        />
        <ChonNhieuNhanVien
          ten="Thành viên"
          giaTri={v.thanh_vien}
          doi={(ids) => setV((x) => ({ ...x, thanh_vien: ids }))}
        />
      </Nhom>
      <Nhom ten="Thời gian và doanh thu">
        <O ten="Bắt đầu" type="date" value={v.ngay_bat_dau} onChange={dat('ngay_bat_dau')} />
        <O
          ten="Hạn hoàn thành"
          type="date"
          value={v.han_hoan_thanh}
          onChange={dat('han_hoan_thanh')}
        />
        {chonChungTu ? (
          <>
            <OChon
              ten="Báo giá gắn kèm"
              trong="— Không —"
              luaChon={(baoGia.data?.rows ?? []).map((r) => ({ ma: r.id, nhan: r.code }))}
              value={v.bao_gia_id}
              onChange={dat('bao_gia_id')}
            />
            <OChon
              ten="Đơn hàng gắn kèm"
              trong="— Không —"
              luaChon={(don.data?.rows ?? []).map((r) => ({ ma: r.id, nhan: r.code }))}
              value={v.don_hang_id}
              onChange={dat('don_hang_id')}
            />
          </>
        ) : null}
        <O
          ten="Doanh thu (₫)"
          tien
          inputMode="numeric"
          value={v.gia_tri}
          onChange={dat('gia_tri')}
        />
        {v.gia_tri && !v.bao_gia_id && !v.don_hang_id ? (
          <O ten="Lý do nhập doanh thu" value={v.dt_ly_do} onChange={dat('dt_ly_do')} />
        ) : null}
      </Nhom>
      <Nhom ten="Cam kết hồ sơ">
        <OCamKet v={v} dat={(sua) => setV((x) => ({ ...x, ...sua }))} />
      </Nhom>
      <Nhom ten="Mô tả">
        <label className="rong">
          <input
            type="checkbox"
            checked={v.sinh_viec}
            onChange={(e) => setV((x) => ({ ...x, sinh_viec: e.target.checked }))}
          />
          Sinh công việc theo mẫu của loại dự án
        </label>
        <OVan ten="Mô tả" value={v.mo_ta} onChange={dat('mo_ta')} />
      </Nhom>
    </Form>
  );
}
