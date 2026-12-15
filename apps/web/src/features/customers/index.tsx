'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  TaiThem,
  The,
  TieuDe,
  TrangThai,
  Truong,
  LocNhanh,
  ThanhLoc,
  SoChinh,
} from '../../components/ui';
import { TheHoaDonThang } from '../cong-no/hoa-don-thang';
import { CongNoKhach } from '../cong-no/the-khach';
import { TheCksKhach } from '../gia-han-dich-vu/chu-ky-so';
import { TheDvKhach } from '../gia-han-dich-vu/dich-vu';
import { api, lay } from '../../lib/api';
import { hoacNull, luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useMe, useQuyen, useTre } from '../../lib/hooks';
import { tabViecDinhKy } from '../viec-dinh-ky/quy-tac';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

export function DanhSachKhach() {
  const router = useRouter();
  const coQuyen = useQuyen();
  const [q, setQ] = useState('');
  const [trangThai, setTrangThai] = useState('');
  const [nv, setNv] = useState('');
  const tre = useTre(q.trim());
  const ds = useDanhSach(['customers', tre, trangThai, nv], (cursor) =>
    lay(
      api.GET('/v1/customers', {
        params: {
          query: {
            q: tre || undefined,
            trang_thai: trangThai || undefined,
            nv_phu_trach: nv || undefined,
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
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_KH')} value={trangThai} doi={setTrangThai} />
      <ThanhLoc
        dang={nv ? 1 : 0}
        tim={<O ten="Tìm" type="search" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        <ChonNhanVien ten="NV phụ trách" trong="Tất cả" giaTri={nv} doi={setNv} />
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
              {
                ten: 'Tên',
                o: (r) => <Link href={`/customers/${r.id}`}>{r.ten_dn ?? r.code}</Link>,
              },
              { ten: 'MST', o: (r) => r.mst ?? '—' },
              {
                ten: 'Trạng thái',
                o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_KH', r.trang_thai)} />,
              },
              { ten: 'NV phụ trách', o: (r) => r.ten_nv_phu_trach ?? '—' },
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

function tuKhach(k: S['Customer'] | undefined) {
  return {
    ten_dn: k?.ten_dn ?? '',
    mst: k?.mst ?? '',
    loai_kh: k ? (k.loai_kh ?? '') : 'doanh_nghiep',
    loai_hinh: k?.loai_hinh ?? '',
    linh_vuc: k?.linh_vuc ?? '',
    dia_chi: k?.dia_chi ?? '',
    nguoi_dai_dien: k?.nguoi_dai_dien ?? '',
    chuc_vu_ndd: k?.chuc_vu_ndd ?? '',
    sdt: k?.sdt ?? '',
    email: k?.email ?? '',
    thue_vat: k?.thue_vat ?? '',
    ky_ke_khai_thue: k?.ky_ke_khai_thue ?? '',
    trang_thai: k?.trang_thai ?? '',
    nv_phu_trach: k?.nv_phu_trach ?? '',
    truong_nhom: k?.truong_nhom ?? '',
    nv_phap_ly: k?.nv_phap_ly ?? '',
    ghi_chu: k?.ghi_chu ?? '',
  };
}

function thanhBody(v: ReturnType<typeof tuKhach>): S['CustomerInput'] {
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [k, hoacNull(x)]),
  ) as S['CustomerInput'];
}

function FormKhach({ k, xong }: { k?: S['Customer']; xong: (k: S['Customer']) => void }) {
  const [goc] = useState(() => tuKhach(k));
  const [version] = useState(k?.version ?? 0);
  const [v, setV] = useState(goc);
  const dat = (ten: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [ten]: e.target.value }));
  const chon = (ten: keyof typeof v) => (id: string) => setV((x) => ({ ...x, [ten]: id }));
  const m = useGhi(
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
  function gui() {
    if (k) return m.mutate(thayDoi(thanhBody(v), thanhBody(goc)));
    m.mutate(
      Object.fromEntries(
        Object.entries(thanhBody(v)).filter(([, x]) => x !== null),
      ) as S['CustomerInput'],
    );
  }
  return (
    <Form nut="Lưu" dangGui={m.isPending} loi={m.error} onGui={gui}>
      <O ten="Tên doanh nghiệp / khách" required value={v.ten_dn} onChange={dat('ten_dn')} />
      <O ten="Mã số thuế" value={v.mst} onChange={dat('mst')} />
      <OChon
        ten="Loại khách"
        trong="—"
        luaChon={luaChon('LOAI_KH')}
        value={v.loai_kh}
        onChange={dat('loai_kh')}
      />
      <OChon
        ten="Loại hình"
        trong="—"
        luaChon={luaChon('LOAI_HINH')}
        value={v.loai_hinh}
        onChange={dat('loai_hinh')}
      />
      <OChon
        ten="Lĩnh vực"
        trong="—"
        luaChon={luaChon('LINH_VUC')}
        value={v.linh_vuc}
        onChange={dat('linh_vuc')}
      />
      <O ten="Địa chỉ" value={v.dia_chi} onChange={dat('dia_chi')} />
      <O ten="Người đại diện" value={v.nguoi_dai_dien} onChange={dat('nguoi_dai_dien')} />
      <O ten="Chức vụ" value={v.chuc_vu_ndd} onChange={dat('chuc_vu_ndd')} />
      <O ten="Số điện thoại" inputMode="tel" value={v.sdt} onChange={dat('sdt')} />
      <O ten="Email" type="email" value={v.email} onChange={dat('email')} />
      <OChon
        ten="Thuế VAT"
        trong="—"
        luaChon={luaChon('VAT')}
        value={v.thue_vat}
        onChange={dat('thue_vat')}
      />
      <OChon
        ten="Kỳ kê khai thuế"
        trong="—"
        luaChon={luaChon('KY_KE_KHAI')}
        value={v.ky_ke_khai_thue}
        onChange={dat('ky_ke_khai_thue')}
      />
      <OChon
        ten="Trạng thái hợp tác"
        trong="—"
        luaChon={luaChon('TT_KH')}
        value={v.trang_thai}
        onChange={dat('trang_thai')}
      />
      <ChonNhanVien ten="NV phụ trách" giaTri={v.nv_phu_trach} doi={chon('nv_phu_trach')} />
      <ChonNhanVien ten="Trưởng nhóm" giaTri={v.truong_nhom} doi={chon('truong_nhom')} />
      <ChonNhanVien ten="NV pháp lý" giaTri={v.nv_phap_ly} doi={chon('nv_phap_ly')} />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

const TAB_KHACH = [
  { ma: 'ho-so', ten: 'Hồ sơ' },
  { ma: 'dich-vu', ten: 'Dịch vụ' },
  { ma: 'ban-hang', ten: 'Bán hàng' },
  { ma: 'du-an', ten: 'Dự án' },
  { ma: 'cong-no', ten: 'Công nợ' },
] as const;

export function ChiTietKhach({ id }: { id: string }) {
  const coQuyen = useQuyen();
  // Tab nằm trên địa chỉ để tải lại hay quay lại vẫn đúng chỗ.
  const dsTab = TAB_KHACH.filter((t) => t.ma !== 'cong-no' || coQuyen('CN_XEM'));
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
                  <CacTruong>
                    <Truong ten="Mã số thuế">{k.mst}</Truong>
                    <Truong ten="Địa chỉ">{k.dia_chi}</Truong>
                    <Truong ten="Người đại diện">
                      {[k.nguoi_dai_dien, k.chuc_vu_ndd].filter(Boolean).join(' · ')}
                    </Truong>
                    <Truong ten="Số điện thoại">{k.sdt}</Truong>
                    <Truong ten="Email">{k.email}</Truong>
                    <Truong ten="Loại hình">{nhan('LOAI_HINH', k.loai_hinh)}</Truong>
                    <Truong ten="Lĩnh vực">{nhan('LINH_VUC', k.linh_vuc)}</Truong>
                    <Truong ten="Kỳ kê khai">{nhan('KY_KE_KHAI', k.ky_ke_khai_thue)}</Truong>
                    <Truong ten="NV phụ trách">{d.nv_phu_trach}</Truong>
                    <Truong ten="Trưởng nhóm">{d.truong_nhom}</Truong>
                    <Truong ten="NV pháp lý">{d.nv_phap_ly}</Truong>
                    <Truong ten="Ghi chú">{k.ghi_chu}</Truong>
                  </CacTruong>
                </The>
                <The ten="Người liên hệ">
                  <Bang
                    toiDa={5}
                    moTa="Người liên hệ của khách"
                    rows={d.lien_he.map((l) => ({ ...l, id: l.lien_he_id }))}
                    cot={[
                      {
                        ten: 'Họ tên',
                        o: (l) =>
                          coQuyen('CO_HOI') ? (
                            <Link href={`/contacts/${l.id}`}>{l.ho_ten}</Link>
                          ) : (
                            l.ho_ten
                          ),
                      },
                      { ten: 'SĐT', o: (l) => l.sdt ?? '—' },
                      { ten: 'Vai trò', o: (l) => l.vai_tro ?? '—' },
                    ]}
                  />
                </The>
              </>
            ) : null}
            {tab === 'dich-vu' ? (
              <>
                <The ten="Dịch vụ đang dùng">
                  <Bang
                    toiDa={5}
                    moTa="Dịch vụ của khách"
                    rows={d.dich_vu}
                    cot={[
                      { ten: 'Dịch vụ', o: (r) => r.ten_dv },
                      { ten: 'Từ ngày', o: (r) => ngay(r.tu_ngay) },
                      { ten: 'Trạng thái', o: (r) => nhan('TT_DV', r.trang_thai) },
                      { ten: 'Phí riêng', so: true, o: (r) => tien(r.muc_phi_rieng) },
                    ]}
                  />
                </The>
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
          </>
        );
      }}
    </Tai>
  );
}
