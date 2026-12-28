'use client';

import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ChonKhach, ChonNhanVien } from '../../components/chon';
import { Form, Gap, Nhom, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonNhieuNhanVien } from './chon-nhieu';
import { ChonKhoanNo } from './khoan-no';
import { kiemTao, loaiPhieu, thanhBodyTao, type LoaiKy, type NhapViecMoi } from './quy-tac';

const LOAI_KY = [
  { ma: 'thang', nhan: 'Tháng' },
  { ma: 'quy', nhan: 'Quý' },
  { ma: 'nam', nhan: 'Năm' },
  { ma: 'ngay', nhan: 'Theo lần (ngày)' },
];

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
  const coQuyen = useQuyen();
  const lapPhieu = coQuyen('BC_LAP');
  const [v, setV] = useState<NhapViecMoi>({
    mau_id: '',
    tieu_de: '',
    khach_hang_id: khachHangId,
    du_an_id: duAnId ?? '',
    nguoi_thuc_hien: me.id,
    nguoi_giam_sat: '',
    nguoi_phoi_hop: [],
    han_xu_ly: '',
    uu_tien: '',
    danh_muc: '',
    loai_bc: '',
    loai_ky: '',
    ky_gia_tri: '',
    ky_quy: '1',
    checklist: '',
    ghi_chu: '',
  });
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const [khoanNo, setKhoanNo] = useState<S['TaskDebtRef'][]>([]);
  // Đã tự nhập hạn thì ô khoản nợ không đè.
  const hanTay = useRef(false);
  const dat = (k: keyof NhapViecMoi) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));

  const mau = useQuery({
    queryKey: ['task-templates'],
    queryFn: () => lay(api.GET('/v1/task-templates')),
  });
  const mauSuVu = (mau.data?.rows ?? []).filter((m) => m.chu_ky === 'su_vu' && m.kich_hoat);
  const mauChon = mauSuVu.find((m) => m.id === v.mau_id);
  const cacLoaiBc = [...new Set((mau.data?.rows ?? []).flatMap((m) => m.loai_bc ?? []))];

  const duAn = useQuery({
    queryKey: ['projects', 'chon', v.khach_hang_id],
    queryFn: () =>
      lay(
        api.GET('/v1/projects', {
          params: { query: { khach_hang_id: v.khach_hang_id || undefined, limit: 100 } },
        }),
      ),
    enabled: !duAnId && coQuyen('DA_XEM'),
  });

  const m = useGhi(
    (body: S['TaskCreate'], khoa) =>
      lay(api.POST('/v1/tasks', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Form
      nut="Tạo công việc"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemTao(v, lapPhieu);
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        const body = thanhBodyTao(v, lapPhieu, !!mauChon?.loai_bc);
        m.mutate(khoanNo.length ? { ...body, khoan_no: khoanNo } : body);
      }}
    >
      <Nhom ten="Nội dung" cot={3}>
        {mauSuVu.length ? (
          <OChon
            ten="Mẫu việc sự vụ"
            trong="— Không dùng mẫu —"
            luaChon={mauSuVu.map((x) => ({ ma: x.id, nhan: x.ten_viec }))}
            value={v.mau_id}
            onChange={(e) => {
              const chon = mauSuVu.find((x) => x.id === e.target.value);
              setV((x) => ({ ...x, mau_id: e.target.value, loai_bc: chon?.loai_bc ?? '' }));
            }}
            goiY="Ô để trống bên dưới sẽ điền theo mẫu."
          />
        ) : null}
        <O ten="Tiêu đề" hai required={!v.mau_id} value={v.tieu_de} onChange={dat('tieu_de')} />
        {khachHangId ? null : (
          <ChonKhach
            giaTri={v.khach_hang_id}
            doi={(id) => setV((x) => ({ ...x, khach_hang_id: id, du_an_id: '' }))}
          />
        )}
        {duAnId || !coQuyen('DA_XEM') ? null : (
          <OChon
            ten="Dự án"
            trong="— Không —"
            luaChon={(duAn.data?.rows ?? []).map((p) => ({
              ma: p.id,
              nhan: `${p.code} · ${p.ten_da ?? ''}`,
            }))}
            value={v.du_an_id}
            onChange={(e) => {
              const p = duAn.data?.rows.find((x) => x.id === e.target.value);
              setV((x) => ({
                ...x,
                du_an_id: e.target.value,
                khach_hang_id: p?.khach_hang_id ?? x.khach_hang_id,
              }));
            }}
          />
        )}
      </Nhom>
      <Nhom ten="Phân công">
        <ChonNhanVien
          ten="Người thực hiện"
          giaTri={v.nguoi_thuc_hien}
          doi={(id) => setV((x) => ({ ...x, nguoi_thuc_hien: id }))}
        />
        <ChonNhanVien
          ten="Người giám sát"
          trong="— Không —"
          giaTri={v.nguoi_giam_sat}
          doi={(id) => setV((x) => ({ ...x, nguoi_giam_sat: id }))}
        />
        <ChonNhieuNhanVien
          ten="Phối hợp"
          giaTri={v.nguoi_phoi_hop}
          doi={(ids) => setV((x) => ({ ...x, nguoi_phoi_hop: ids }))}
        />
      </Nhom>
      <Nhom ten="Thời hạn" cot={3}>
        <O
          ten="Hạn xử lý"
          type="date"
          value={v.han_xu_ly}
          onChange={(e) => {
            hanTay.current = !!e.target.value;
            dat('han_xu_ly')(e);
          }}
        />
        <OChon
          ten="Ưu tiên"
          trong="— Mặc định —"
          luaChon={luaChon('UU_TIEN')}
          value={v.uu_tien}
          onChange={dat('uu_tien')}
        />
        <O ten="Danh mục" value={v.danh_muc} onChange={dat('danh_muc')} />
      </Nhom>
      <ChonKhoanNo
        khachHangId={v.khach_hang_id}
        ten={[v.tieu_de, mauChon?.ten_viec]}
        chon={khoanNo}
        doi={setKhoanNo}
        goiYHan={(han) => {
          if (!hanTay.current) setV((x) => ({ ...x, han_xu_ly: han }));
        }}
      />
      <Gap
        ten="Kỳ và phiếu báo cáo"
        ghiChu="Mở khi việc có lập phiếu"
        mo={!!loaiPhieu(v, lapPhieu) || !!v.loai_bc || !!v.loai_ky}
      >
        {lapPhieu ? (
          <>
            <O
              ten="Loại phiếu báo cáo"
              list="loai-bc-viec"
              value={v.loai_bc}
              onChange={dat('loai_bc')}
              goiY="Để trống thì không lập phiếu."
            />
            <datalist id="loai-bc-viec">
              {cacLoaiBc.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </>
        ) : null}
        <OChon
          ten="Loại kỳ"
          trong="— Không —"
          required={!!loaiPhieu(v, lapPhieu)}
          luaChon={LOAI_KY}
          value={v.loai_ky}
          onChange={(e) =>
            setV((x) => ({ ...x, loai_ky: e.target.value as LoaiKy, ky_gia_tri: '' }))
          }
        />
        {v.loai_ky === 'thang' ? (
          <O ten="Tháng của kỳ" type="month" value={v.ky_gia_tri} onChange={dat('ky_gia_tri')} />
        ) : null}
        {v.loai_ky === 'ngay' ? (
          <O ten="Ngày của kỳ" type="date" value={v.ky_gia_tri} onChange={dat('ky_gia_tri')} />
        ) : null}
        {v.loai_ky === 'quy' ? (
          <OChon
            ten="Quý"
            luaChon={['1', '2', '3', '4'].map((q) => ({ ma: q, nhan: `Quý ${q}` }))}
            value={v.ky_quy}
            onChange={dat('ky_quy')}
          />
        ) : null}
        {v.loai_ky === 'quy' || v.loai_ky === 'nam' ? (
          <O
            ten="Năm của kỳ"
            inputMode="numeric"
            maxLength={4}
            value={v.ky_gia_tri}
            onChange={dat('ky_gia_tri')}
          />
        ) : null}
      </Gap>
      <Gap ten="Đầu mục kiểm tra và ghi chú" mo={!!v.checklist || !!v.ghi_chu}>
        <OVan
          nua
          ten="Đầu mục kiểm tra (mỗi dòng một mục)"
          value={v.checklist}
          onChange={dat('checklist')}
        />
        <OVan nua ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
      </Gap>
    </Form>
  );
}
