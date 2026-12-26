'use client';

import type { paths } from '@dnl/contracts';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  Bang,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  Tai,
  TaiThem,
  The,
  TieuDe,
  TrangThai,
  LocNhanh,
  ThanhLoc,
  SoChinh,
} from '../../components/ui';
import { TheHoaDonThang } from '../cong-no/hoa-don-thang';
import { CongNoKhach } from '../cong-no/the-khach';
import { TheCksKhach } from '../gia-han-dich-vu/chu-ky-so';
import { TheDvKhach } from '../gia-han-dich-vu/dich-vu';
import { locTuThe } from '../dashboard/bo-loc';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useDanhSach, useDichVu, useMe, useNhanVien, useQuyen, useTre } from '../../lib/hooks';
import { NutGuiKhaoSat } from '../khao-sat/gui';
import { mangRieng, tabViecDinhKy } from '../viec-dinh-ky/quy-tac';
import type { S } from '../../lib/kieu';
import { TheDichVuKhach } from './dich-vu';
import { FormKhach } from './form';
import { HoSoKhach } from './ho-so';
import { TraoDoiKhach, useXemTraoDoi } from '../trao-doi';
import { TheLienHeKhach } from './lien-he';

type Loc = NonNullable<paths['/v1/customers']['get']['parameters']['query']>;
type MaLoc =
  | 'trang_thai'
  | 'tinh_trang'
  | 'linh_vuc'
  | 'ky_ke_khai_thue'
  | 'loai_kh'
  | 'nguon_khach'
  | 'nv_phu_trach'
  | 'truong_nhom'
  | 'nv_phap_ly';

const DANG_TRONG = { ma: '_trong', nhan: '(đang trống)' };

const LOC_ENUM = [
  ['tinh_trang', 'Tình trạng DN', 'TINH_TRANG_DN'],
  ['linh_vuc', 'Lĩnh vực', 'LINH_VUC'],
  ['ky_ke_khai_thue', 'Kỳ kê khai', 'KY_KE_KHAI'],
  ['loai_kh', 'Loại khách', 'LOAI_KH'],
  ['nguon_khach', 'Nguồn khách', 'NGUON_KH'],
] as const;

const LOC_NHAN_VIEN = [
  ['nv_phu_trach', 'NV phụ trách'],
  ['truong_nhom', 'Trưởng nhóm'],
  ['nv_phap_ly', 'NV pháp lý'],
] as const;

/** Ô lọc của màn này mà liên kết từ Tổng quan điền sẵn. */
const LOC_TU_URL = [
  'trang_thai',
  'tinh_trang',
  'nv_phu_trach',
  'truong_nhom',
  'nv_phap_ly',
] as const satisfies readonly MaLoc[];

export function DanhSachKhach() {
  const router = useRouter();
  const coQuyen = useQuyen();
  // Mảng Pháp lý không có nợ thuế, BHXH (API trả null): bỏ cột thay vì hiện cột trống.
  const coNoHoSo = mangRieng(useMe()) !== 'phap_ly';
  const dichVu = useDichVu();
  const nhanVien = useNhanVien();
  const [q, setQ] = useState('');
  const sp = useSearchParams();
  const [loc, setLoc] = useState<Partial<Record<MaLoc, string>>>(() =>
    Object.fromEntries(LOC_TU_URL.flatMap((ma) => (sp.get(ma) ? [[ma, sp.get(ma)!]] : []))),
  );
  // Khối "Khách tôi quản lý" của Tổng quan gắn thêm các tham số không có ô lọc ở đây.
  const the = { ...locTuThe(sp), nhom_ql: sp.get('nhom_ql') ?? undefined };
  const coLocThe = Object.values(the).some(Boolean);
  const tre = useTre(q.trim());
  const dat = (ma: MaLoc) => (giaTri: string) => setLoc((x) => ({ ...x, [ma]: giaTri }));
  const dang = Object.entries(loc).filter(([ma, v]) => ma !== 'trang_thai' && v).length;
  const ds = useDanhSach(['customers', tre, loc, the], (cursor) =>
    lay(
      api.GET('/v1/customers', {
        params: {
          query: {
            ...(the as Loc),
            ...(Object.fromEntries(Object.entries(loc).filter(([, v]) => v)) as Loc),
            q: tre || undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe ten="Khách hàng">
        {coQuyen('KH_SUA') ? (
          <NutHop nut="Thêm khách hàng" chinh>
            {(dong) => (
              <FormKhach
                xong={(k) => {
                  dong();
                  router.push(`/customers/${k.id}`);
                }}
              />
            )}
          </NutHop>
        ) : null}
      </TieuDe>
      {coLocThe ? (
        <p>
          <span className="mo">Đang lọc theo liên kết từ Tổng quan.</span>{' '}
          <Link href="/customers">Bỏ lọc này</Link>
        </p>
      ) : null}
      <LocNhanh
        ten="Trạng thái"
        luaChon={luaChon('TT_KH')}
        value={loc.trang_thai ?? ''}
        doi={dat('trang_thai')}
      />
      <ThanhLoc
        dang={dang}
        tim={<O ten="Tìm" type="search" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        {LOC_ENUM.map(([ma, ten, en]) => (
          <OChon
            key={ma}
            ten={ten}
            trong="Tất cả"
            luaChon={[...luaChon(en), DANG_TRONG]}
            value={loc[ma] ?? ''}
            onChange={(e) => dat(ma)(e.target.value)}
          />
        ))}
        {LOC_NHAN_VIEN.map(([ma, ten]) => (
          <OChon
            key={ma}
            ten={ten}
            trong="Tất cả"
            luaChon={[...nhanVien.map((u) => ({ ma: u.id, nhan: u.ho_ten })), DANG_TRONG]}
            value={loc[ma] ?? ''}
            onChange={(e) => dat(ma)(e.target.value)}
          />
        ))}
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách khách hàng"
            rows={ds.rows}
            cot={[
              { ten: 'Mã', o: (r) => r.code },
              // Gộp hai thông tin một ô để bảng vừa khung ở 1280px (tiêu đề mới dính được).
              {
                ten: 'Tên',
                o: (r) => (
                  <>
                    <Link href={`/customers/${r.id}`}>{r.ten_dn ?? r.code}</Link>
                    {r.mst ? <div className="mo">MST {r.mst}</div> : null}
                  </>
                ),
              },
              {
                ten: 'Trạng thái',
                o: (r) => (
                  <>
                    <TrangThai ma={r.trang_thai} nhan={nhan('TT_KH', r.trang_thai)} />
                    <div className="mo">{nhan('TINH_TRANG_DN', r.tinh_trang)}</div>
                  </>
                ),
              },
              {
                ten: 'Lĩnh vực / kỳ',
                o: (r) => (
                  <>
                    {nhan('LINH_VUC', r.linh_vuc)}
                    <div className="mo">{nhan('KY_KE_KHAI', r.ky_ke_khai_thue)}</div>
                  </>
                ),
              },
              {
                ten: 'Phụ trách',
                o: (r) => (
                  <>
                    {r.ten_nv_phu_trach ?? '—'}
                    {r.ten_nv_phap_ly ? (
                      <div className="mo">Pháp lý: {r.ten_nv_phap_ly}</div>
                    ) : null}
                  </>
                ),
              },
              {
                ten: 'Dịch vụ',
                o: (r) =>
                  r.dich_vu.length ? (
                    <span
                      title={r.dich_vu
                        .map((ma) => dichVu.find((d) => d.ma_dv === ma)?.ten_dv ?? ma)
                        .join(', ')}
                    >
                      {r.dich_vu.join(', ')}
                    </span>
                  ) : (
                    '—'
                  ),
              },
              // Nợ thuế, nợ BHXH nằm chung ô với công nợ để bảng vừa khung ở 1280px.
              ...(coQuyen('CN_XEM') || coNoHoSo
                ? [
                    {
                      ten: coQuyen('CN_XEM') ? 'Công nợ' : 'Nợ thuế, BHXH',
                      so: true,
                      o: (r: S['CustomerRow']) => {
                        const cn = coQuyen('CN_XEM') ? r.cong_no_con_lai : 0;
                        const thue = coNoHoSo ? r.no_thue : 0;
                        const bh = coNoHoSo ? r.no_bao_hiem : 0;
                        if (!cn && !thue && !bh) return '—';
                        return (
                          <>
                            {cn ? <strong>{tien(cn)}</strong> : null}
                            {thue ? <div className="mo">Thuế {tien(thue)}</div> : null}
                            {bh ? <div className="mo">BHXH, KPCĐ {tien(bh)}</div> : null}
                          </>
                        );
                      },
                    },
                  ]
                : []),
              {
                ten: 'Việc mở',
                so: true,
                o: (r) => (
                  <>
                    {r.viec_mo}
                    {r.viec_qua_han ? <Nhan mau="xau">{r.viec_qua_han} quá hạn</Nhan> : null}
                  </>
                ),
              },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

const TAB_KHACH = [
  { ma: 'ho-so', ten: 'Hồ sơ' },
  { ma: 'dich-vu', ten: 'Dịch vụ' },
  { ma: 'ban-hang', ten: 'Bán hàng' },
  { ma: 'du-an', ten: 'Dự án' },
  { ma: 'cong-no', ten: 'Công nợ' },
  { ma: 'trao-doi', ten: 'Trao đổi' },
] as const;

export function ChiTietKhach({ id }: { id: string }) {
  const coQuyen = useQuyen();
  // Tab nằm trên địa chỉ để tải lại hay quay lại vẫn đúng chỗ.
  const xemTraoDoi = useXemTraoDoi();
  const dsTab = TAB_KHACH.filter(
    (t) => (t.ma !== 'cong-no' || coQuyen('CN_XEM')) && (t.ma !== 'trao-doi' || xemTraoDoi),
  );
  const chon = useSearchParams().get('tab');
  const tab = dsTab.find((t) => t.ma === chon)?.ma ?? 'ho-so';
  const coChungTu = tabViecDinhKy(useMe()).some((t) => t.href === '/document-checklists');
  const q = useQuery({
    queryKey: ['customers', id],
    queryFn: () => lay(api.GET('/v1/customers/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => {
        const k = d.khach_hang;
        return (
          <>
            <TieuDe
              ten={k.ten_dn ?? k.code}
              phu={k.code}
              ve={{ href: '/customers', nhan: 'Danh sách khách hàng' }}
            >
              {coQuyen('KH_SUA') ? (
                <NutHop nut="Sửa" ten="Sửa khách hàng">
                  {(dong) => <FormKhach k={k} xong={dong} />}
                </NutHop>
              ) : null}
              {coQuyen('KH_XEM') ? (
                <NutGuiKhaoSat
                  nut="Khảo sát"
                  khach={{ id: k.id, nhan: `${k.code} · ${k.ten_dn ?? ''}` }}
                />
              ) : null}
              {coChungTu ? (
                <Link className="nut" href={`/document-checklists?khach_hang_id=${k.id}`}>
                  Chứng từ theo kỳ
                </Link>
              ) : null}
              {coQuyen('HD_SUA') ? (
                <Link className="nut chinh" href={`/quotes/new?khach_hang_id=${k.id}`}>
                  Tạo báo giá
                </Link>
              ) : null}
            </TieuDe>
            <SoChinh
              ds={[
                { ten: 'Hợp đồng hiệu lực', gia_tri: d.tong_quan.hop_dong_hieu_luc },
                { ten: 'Việc đang mở', gia_tri: d.tong_quan.viec_mo },
                {
                  ten: 'Việc quá hạn',
                  gia_tri: d.tong_quan.viec_qua_han,
                  mau: d.tong_quan.viec_qua_han ? 'xau' : undefined,
                },
              ]}
            />
            <nav className="tab" aria-label="Các mục hồ sơ khách">
              {dsTab.map((t) => (
                <Link
                  key={t.ma}
                  href={`/customers/${k.id}?tab=${t.ma}`}
                  replace
                  scroll={false}
                  aria-current={t.ma === tab ? 'page' : undefined}
                >
                  {t.ten}
                </Link>
              ))}
            </nav>
            {tab === 'ho-so' ? (
              <>
                <The ten="Hồ sơ">
                  <p>
                    <TrangThai ma={k.trang_thai} nhan={nhan('TT_KH', k.trang_thai)} />
                  </p>
                  <HoSoKhach d={d} />
                </The>
                <TheLienHeKhach khachId={k.id} rows={d.lien_he} />
              </>
            ) : null}
            {tab === 'dich-vu' ? (
              <>
                <TheDichVuKhach khachId={k.id} rows={d.dich_vu} />
                <TheCksKhach khachId={k.id} />
                <TheDvKhach khachId={k.id} />
                <TheHoaDonThang khachId={k.id} />
              </>
            ) : null}
            {tab === 'ban-hang' ? (
              <div className="hai-cot">
                <The ten="Cơ hội">
                  <Bang
                    toiDa={5}
                    moTa="Cơ hội của khách"
                    rows={d.co_hoi}
                    cot={[
                      {
                        ten: 'Tên',
                        o: (r) => <Link href={`/leads/${r.id}`}>{r.ten_ch ?? r.code}</Link>,
                      },
                      { ten: 'Giai đoạn', o: (r) => nhan('GD_CH', r.giai_doan) },
                    ]}
                  />
                </The>
                <The ten="Báo giá">
                  <Bang
                    toiDa={5}
                    moTa="Báo giá của khách"
                    rows={d.bao_gia}
                    cot={[
                      { ten: 'Mã', o: (r) => <Link href={`/quotes/${r.id}`}>{r.code}</Link> },
                      { ten: 'Trạng thái', o: (r) => nhan('TT_BG', r.trang_thai) },
                      { ten: 'Tổng tiền', so: true, o: (r) => tien(r.tong_tien) },
                    ]}
                  />
                </The>
                <The ten="Hợp đồng">
                  <Bang
                    toiDa={5}
                    moTa="Hợp đồng của khách"
                    rows={d.hop_dong}
                    cot={[
                      {
                        ten: 'Số hợp đồng',
                        o: (r) => <Link href={`/contracts/${r.id}`}>{r.so_hd ?? r.code}</Link>,
                      },
                      { ten: 'Trạng thái', o: (r) => nhan('TT_HD', r.trang_thai) },
                      { ten: 'Giá trị', so: true, o: (r) => tien(r.gia_tri) },
                    ]}
                  />
                </The>
                <The ten="Đơn hàng">
                  <Bang
                    toiDa={5}
                    moTa="Đơn hàng của khách"
                    rows={d.don_hang}
                    cot={[
                      { ten: 'Mã', o: (r) => <Link href={`/orders/${r.id}`}>{r.code}</Link> },
                      { ten: 'Trạng thái', o: (r) => nhan('TT_DON', r.trang_thai) },
                      { ten: 'Còn lại', so: true, o: (r) => tien(r.con_lai) },
                    ]}
                  />
                </The>
              </div>
            ) : null}
            {tab === 'du-an' ? (
              <The ten="Dự án">
                <Bang
                  toiDa={5}
                  moTa="Dự án của khách"
                  rows={d.du_an}
                  cot={[
                    {
                      ten: 'Tên',
                      o: (r) => <Link href={`/projects/${r.id}`}>{r.ten_da ?? r.code}</Link>,
                    },
                    { ten: 'Trạng thái', o: (r) => nhan('TT_DA', r.trang_thai) },
                    { ten: 'Hạn', o: (r) => ngay(r.han_hoan_thanh) },
                  ]}
                />
              </The>
            ) : null}
            {tab === 'cong-no' ? <CongNoKhach khachId={k.id} /> : null}
            {tab === 'trao-doi' ? <TraoDoiKhach khachId={k.id} /> : null}
          </>
        );
      }}
    </Tai>
  );
}
