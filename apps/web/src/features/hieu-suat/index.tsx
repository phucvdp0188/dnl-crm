'use client';

/** Hiệu suất (menu 19, `/v1/performance`). Phạm vi và quyền do API quyết định. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import { Bang, O, OChon, SoChinh, Tai, The, ThanhLoc, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang, tenTepXuat } from '../../lib/xuat';
import type { TrangTinh } from '../../lib/xlsx';

const KY = [
  { ma: 'm0', nhan: 'Tháng này' },
  { ma: 'm1', nhan: 'Tháng trước' },
  { ma: 'q0', nhan: 'Quý này' },
  { ma: 'q1', nhan: 'Quý trước' },
  { ma: 'y0', nhan: 'Năm nay' },
  { ma: 'y1', nhan: 'Năm trước' },
  { ma: 'y3', nhan: '3 năm' },
  { ma: 'y5', nhan: '5 năm' },
  { ma: 'c', nhan: 'Tự chọn' },
];

type Ky = 'm0' | 'm1' | 'q0' | 'q1' | 'y0' | 'y1' | 'y3' | 'y5' | 'c';

const pt = (v: number | null) => (v === null ? '—' : `${v}%`);
const so = (v: number | null) => (v === null ? '—' : String(v).replace('.', ','));
const tenKy = (k: string) => `${k.slice(5)}/${k.slice(0, 4)}`;

function trangXuat(b: S['PerformanceReport']): TrangTinh[] {
  return [
    bangPhang(
      'Theo nhân viên',
      [
        'Nhân viên',
        'Xong',
        'Đúng hạn',
        'Trễ',
        'Đang mở',
        'Quá hạn',
        'Tỷ lệ đúng hạn (%)',
        'Ngày xử lý TB',
        'Khách kế toán',
        'Khách pháp lý',
        'Hóa đơn',
        'Báo cáo bị trả',
        'Báo cáo hoàn tất',
        'Đề xuất chờ duyệt',
      ],
      b.nhan_vien.map((r) => [
        r.nhan_vien.ho_ten,
        r.xong,
        r.dung_han,
        r.tre,
        r.dang_mo,
        r.qua_han,
        r.ty_le,
        r.tg_tb,
        r.khach,
        r.khach_pl,
        r.hoa_don,
        r.bc_tra_ve,
        r.bc_xong,
        r.dx_cho,
      ]),
    ),
    bangPhang(
      'Theo danh mục',
      ['Danh mục', 'Xong', 'Đúng hạn', 'Đang mở', 'Quá hạn', 'Tỷ lệ (%)', 'Ngày xử lý TB'],
      b.danh_muc.map((r) => [
        r.danh_muc,
        r.xong,
        r.dung_han,
        r.dang_mo,
        r.qua_han,
        r.ty_le,
        r.tg_tb,
      ]),
    ),
  ];
}

export function TrangHieuSuat() {
  const [ky, setKy] = useState<Ky>('m0');
  const [tu, setTu] = useState('');
  const [den, setDen] = useState('');
  const [nv, setNv] = useState('');
  const tuChon = ky === 'c';
  const q = useQuery({
    queryKey: ['performance', ky, tuChon ? tu : '', tuChon ? den : '', nv],
    queryFn: () =>
      lay(
        api.GET('/v1/performance', {
          params: {
            query: {
              ky,
              tu: (tuChon && tu) || undefined,
              den: (tuChon && den) || undefined,
              nhan_vien_id: nv || undefined,
            },
          },
        }),
      ),
    placeholderData: (cu) => cu,
  });
  const ds = q.data?.ds_nhan_vien ?? [];

  return (
    <>
      <TieuDe ten="Hiệu suất" phu="Việc hoàn thành, đúng hạn và điểm đang tắc trong kỳ.">
        {q.data ? (
          <NutXuat
            dung={async () => ({ tep: tenTepXuat('hieu-suat'), trang: trangXuat(q.data!) })}
          />
        ) : null}
      </TieuDe>
      <ThanhLoc dang={[ky !== 'm0', nv].filter(Boolean).length}>
        <OChon ten="Kỳ" luaChon={KY} value={ky} onChange={(e) => setKy(e.target.value as Ky)} />
        {tuChon ? (
          <>
            <O ten="Từ ngày" type="date" value={tu} onChange={(e) => setTu(e.target.value)} />
            <O ten="Đến ngày" type="date" value={den} onChange={(e) => setDen(e.target.value)} />
          </>
        ) : null}
        {q.data?.xem_nhom ? (
          <OChon
            ten="Nhân viên"
            trong="Cả nhóm"
            luaChon={ds.map((u) => ({ ma: u.id, nhan: u.ho_ten }))}
            value={nv}
            onChange={(e) => setNv(e.target.value)}
          />
        ) : null}
      </ThanhLoc>
      <Tai q={q}>
        {(b) => (
          <>
            <p className="mo">
              Từ {ngay(b.tu)} đến {ngay(b.den)}.
            </p>
            <SoChinh
              ds={[
                { ten: 'Việc xong', gia_tri: b.tong.xong },
                { ten: 'Đúng hạn', gia_tri: pt(b.tong.ty_le) },
                { ten: 'Đang mở', gia_tri: b.tong.dang_mo },
                {
                  ten: 'Quá hạn',
                  gia_tri: b.tong.qua_han,
                  mau: b.tong.qua_han ? 'xau' : undefined,
                },
                { ten: 'Ngày xử lý TB', gia_tri: so(b.tong.tg_tb) },
                { ten: 'Chờ bước trước', gia_tri: b.tong.cho_buoc },
              ]}
            />
            <The ten="Theo nhân viên">
              <Bang
                moTa="Hiệu suất theo nhân viên"
                rows={b.nhan_vien.map((r) => ({ ...r, id: r.nhan_vien.id }))}
                rong="Không có nhân viên nào trong phạm vi."
                cot={[
                  { ten: 'Nhân viên', o: (r) => r.nhan_vien.ho_ten },
                  { ten: 'Xong', so: true, o: (r) => r.xong },
                  { ten: 'Trễ', so: true, o: (r) => r.tre },
                  { ten: 'Đúng hạn', so: true, o: (r) => pt(r.ty_le) },
                  { ten: 'Ngày TB', so: true, o: (r) => so(r.tg_tb) },
                  { ten: 'Đang mở', so: true, o: (r) => r.dang_mo },
                  { ten: 'Quá hạn', so: true, o: (r) => r.qua_han },
                  { ten: 'Khách KT / PL', so: true, o: (r) => `${r.khach} / ${r.khach_pl}` },
                  {
                    ten: b.hoa_don_ky ? `Hóa đơn ${tenKy(b.hoa_don_ky)}` : 'Hóa đơn',
                    so: true,
                    o: (r) => r.hoa_don,
                  },
                  { ten: 'BC trả / xong', so: true, o: (r) => `${r.bc_tra_ve} / ${r.bc_xong}` },
                  { ten: 'Đề xuất chờ', so: true, o: (r) => r.dx_cho },
                ]}
              />
            </The>
            <The ten="Theo danh mục việc">
              <Bang
                moTa="Hiệu suất theo danh mục việc"
                rows={b.danh_muc.map((r) => ({ ...r, id: r.danh_muc }))}
                cot={[
                  { ten: 'Danh mục', o: (r) => r.danh_muc },
                  { ten: 'Xong', so: true, o: (r) => r.xong },
                  { ten: 'Đúng hạn', so: true, o: (r) => pt(r.ty_le) },
                  { ten: 'Ngày TB', so: true, o: (r) => so(r.tg_tb) },
                  { ten: 'Đang mở', so: true, o: (r) => r.dang_mo },
                  { ten: 'Quá hạn', so: true, o: (r) => r.qua_han },
                ]}
              />
            </The>
            <The ten="Điểm đang tắc">
              <Bang
                moTa="Báo cáo và đề xuất đang tắc"
                rows={b.diem_tac.map((d) => ({ ...d, id: `${d.loai}-${d.khoa}` }))}
                rong="Không có điểm tắc."
                cot={[
                  {
                    ten: 'Đang tắc ở',
                    o: (r) =>
                      r.loai === 'bao_cao'
                        ? `Báo cáo: ${nhan('TT_BC', r.khoa)}`
                        : `Đề xuất chờ ${r.nhan_vien?.ho_ten ?? '—'}`,
                  },
                  { ten: 'Số', so: true, o: (r) => r.so },
                  { ten: 'Ngày TB', so: true, o: (r) => so(r.tb_ngay) },
                  { ten: 'Lâu nhất (ngày)', so: true, o: (r) => r.lau_nhat },
                  { ten: 'Ví dụ', o: (r) => r.vi_du },
                ]}
              />
            </The>
            <The ten="Xu hướng 6 tháng">
              <Bang
                moTa="Việc hoàn thành và tỷ lệ đúng hạn 6 tháng"
                rows={b.xu_huong.map((x) => ({ ...x, id: x.ky }))}
                cot={[
                  { ten: 'Tháng', o: (r) => tenKy(r.ky) },
                  { ten: 'Việc xong', so: true, o: (r) => r.xong },
                  { ten: 'Đúng hạn', so: true, o: (r) => pt(r.ty_le) },
                ]}
              />
            </The>
          </>
        )}
      </Tai>
    </>
  );
}
