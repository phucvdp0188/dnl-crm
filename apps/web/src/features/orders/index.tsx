'use client';

import { don_da_dong } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import { NutXuatCsv } from '../../components/nut-xuat-csv';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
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
import { BuocTrangThai } from '../../components/buoc-trang-thai';
import { api, API_URL, lay, phien } from '../../lib/api';
import { docPdf, moPdf } from '../../lib/tai-tep';
import { docTien, homNay, hoacNull, luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { FormDuAn } from '../projects/form';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { FormDon } from './form';
import { TenNguoiGioiThieu } from '../doi-tac/ten';
import { NutNccDaThu } from './ncc';
import { bangXuatDon } from './xuat';

type TtDon = NonNullable<S['Order']['trang_thai']>;
type TtTt = NonNullable<S['Order']['trang_thai_tt']>;

export function DanhSachDon() {
  const coQuyen = useQuyen();
  const router = useRouter();
  const sp = useSearchParams();
  const [tt, setTt] = useState(sp.get('trang_thai') ?? '');
  const [thu, setThu] = useState(sp.get('trang_thai_tt') ?? '');
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  // Màn hình và nút xuất Excel dùng chung lệnh gọi này nên cùng bộ lọc, cùng quyền.
  const tai = (cursor?: string) =>
    lay(
      api.GET('/v1/orders', {
        params: {
          query: {
            q: q || undefined,
            trang_thai: (tt || undefined) as TtDon | undefined,
            trang_thai_tt: (thu || undefined) as TtTt | undefined,
            cursor,
          },
        },
      }),
    );
  const ds = useDanhSach(['orders', q, tt, thu], tai);
  return (
    <>
      <TieuDe ten="Đơn hàng" phu="Đơn thường được tạo khi chấp nhận báo giá; có thể tạo tay.">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('don-hang'),
            trang: [bangXuatDon(await layHetTrang(tai))],
          })}
        />
        <NutXuatCsv
          duong="/v1/orders:export"
          tep="don-hang"
          loc={{ q: q || undefined, trang_thai: tt, trang_thai_tt: thu }}
        />
        {coQuyen('DH_SUA') ? (
          <NutHop nut="Tạo đơn thủ công" ten="Tạo đơn hàng" chinh>
            {(dong) => (
              <FormDon
                xong={(d) => {
                  dong();
                  router.push(`/orders/${d.id}`);
                }}
              />
            )}
          </NutHop>
        ) : null}
      </TieuDe>
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_DON')} value={tt} doi={setTt} />
      <ThanhLoc
        dang={thu ? 1 : 0}
        tim={
          <O
            ten="Tìm đơn hàng"
            type="search"
            placeholder="Mã hoặc tên khách"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <OChon
          ten="Thanh toán"
          trong="Tất cả"
          luaChon={luaChon('TT_TT_DON')}
          value={thu}
          onChange={(e) => setThu(e.target.value)}
        />
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách đơn hàng"
            rows={ds.rows}
            cot={[
              { ten: 'Mã', o: (r) => <Link href={`/orders/${r.id}`}>{r.code}</Link> },
              { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
              { ten: 'Ngày', o: (r) => ngay(r.ngay_dang_ky) },
              {
                ten: 'Trạng thái',
                o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_DON', r.trang_thai)} />,
              },
              {
                ten: 'Thanh toán',
                o: (r) => (
                  <TrangThai ma={r.trang_thai_tt} nhan={nhan('TT_TT_DON', r.trang_thai_tt)} />
                ),
              },
              { ten: 'Tổng tiền', so: true, o: (r) => tien(r.tong_tien) },
              { ten: 'Còn lại', so: true, o: (r) => tien(r.con_lai) },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

/** PDF đơn dựng khi gọi (API không lưu kho); cần Bearer nên mở qua `moPdf`. */
function NutPdfDon({ id, ten }: { id: string; ten: string }) {
  const [loi, setLoi] = useState<Error | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setLoi(null);
          void moPdf(
            () => docPdf(() => phien.fetch(new Request(`${API_URL}/v1/orders/${id}/pdf`))),
            `${ten}.pdf`,
          ).catch((e: Error) => setLoi(e));
        }}
      >
        Xem PDF
      </button>
      <LoiHop loi={loi} />
    </>
  );
}

export function ChiTietDon({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const router = useRouter();
  const q = useQuery({
    queryKey: ['orders', id],
    queryFn: () => lay(api.GET('/v1/orders/{id}', { params: { path: { id } } })),
  });
  const hopDong = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/orders/{id}:create-contract', {
          params: { path: { id }, header: { 'Idempotency-Key': khoa } },
          body: {},
        }),
      ),
    (h) => router.push(`/contracts/${h.id}`),
  );

  return (
    <Tai q={q}>
      {(d) => {
        const mo = !don_da_dong(d.trang_thai);
        return (
          <>
            <TieuDe
              ten={`Đơn hàng ${d.code}`}
              phu={d.ten_khach_hang ?? undefined}
              ve={{ href: '/orders', nhan: 'Danh sách đơn hàng' }}
            >
              <NutPdfDon id={d.id} ten={d.code} />
              {coQuyen('DH_SUA') && mo && d.khach_hang_id ? (
                <NutHop nut="Sửa đơn" ten="Sửa đơn hàng">
                  {(dong) => <FormDon don={d} xong={dong} />}
                </NutHop>
              ) : null}
              {coQuyen('DH_SUA', 'CN_THU') && (d.con_lai ?? 0) > 0 && d.trang_thai !== 'huy' ? (
                <NutHop nut="Ghi nhận thu tiền" chinh>
                  {(dong) => <FormThu d={d} xong={dong} />}
                </NutHop>
              ) : null}
              {coQuyen('DT_QL') && (d.da_thu ?? 0) > 0 ? (
                <NutHop nut="Hoàn tiền" nguyHiem>
                  {(dong) => <FormHoan d={d} xong={dong} />}
                </NutHop>
              ) : null}
              {coQuyen('DA_TAO') && d.khach_hang_id && d.trang_thai !== 'huy' ? (
                <NutHop nut="Tạo dự án">
                  {(dong) => (
                    <FormDuAn
                      khachHangId={d.khach_hang_id!}
                      donHangId={d.id}
                      baoGiaId={d.bao_gia_id ?? undefined}
                      xong={(p) => {
                        dong();
                        router.push(`/projects/${p.id}`);
                      }}
                    />
                  )}
                </NutHop>
              ) : null}
              {coQuyen('HD_SUA') && !d.hop_dong_id && d.khach_hang_id && d.trang_thai !== 'huy' ? (
                <button type="button" disabled={hopDong.isPending} onClick={() => hopDong.mutate()}>
                  Tạo hợp đồng
                </button>
              ) : null}
            </TieuDe>
            <LoiHop loi={hopDong.error} />
            <BuocTrangThai loai="don" ma={d.trang_thai} />
            <SoChinh
              ds={[
                { ten: 'Tổng tiền', gia_tri: tien(d.tong_tien) },
                { ten: 'Đã thu', gia_tri: tien(d.da_thu) },
                {
                  ten: 'Còn lại',
                  gia_tri: tien(d.con_lai),
                  mau: (d.con_lai ?? 0) > 0 ? 'xau' : undefined,
                },
              ]}
            />

            <div className="ct">
              <div className="ct-chinh">
                <The ten="Thông tin">
                  <p>
                    <TrangThai ma={d.trang_thai} nhan={nhan('TT_DON', d.trang_thai)} />{' '}
                    <TrangThai ma={d.trang_thai_tt} nhan={nhan('TT_TT_DON', d.trang_thai_tt)} />
                  </p>
                  <CacTruong>
                    <Truong ten="Khách hàng">
                      {d.khach_hang_id ? (
                        <Link href={`/customers/${d.khach_hang_id}`}>{d.ten_khach_hang}</Link>
                      ) : null}
                    </Truong>
                    <Truong ten="Ngày đăng ký">{ngay(d.ngay_dang_ky)}</Truong>
                    <Truong ten="Phụ trách">{d.ten_nguoi_phu_trach}</Truong>
                    <Truong ten="Ngày giao">{ngay(d.ngay_giao)}</Truong>
                    {d.loi_nhuan !== undefined ? (
                      <Truong ten="Lợi nhuận">{tien(d.loi_nhuan)}</Truong>
                    ) : null}
                    {d.hop_dong_id ? (
                      <Truong ten="Hợp đồng">
                        <Link href={`/contracts/${d.hop_dong_id}`}>Xem hợp đồng</Link>
                      </Truong>
                    ) : null}
                    {d.bao_gia_id ? (
                      <Truong ten="Báo giá">
                        <Link href={`/quotes/${d.bao_gia_id}`}>Xem báo giá</Link>
                      </Truong>
                    ) : null}
                    <Truong ten="Người giới thiệu">
                      {d.ngt_code ? <TenNguoiGioiThieu ma={d.ngt_code} /> : null}
                    </Truong>
                    {d.hhngt_gt ? (
                      <Truong ten="Hoa hồng người giới thiệu (phần NCC thu)">
                        {tien(d.hhngt_gt)}
                      </Truong>
                    ) : null}
                    {d.tt_hoa_hong_ncc ? (
                      <Truong ten="Hoa hồng NCC trả công ty">
                        {tien(d.hoa_hong_ncc)} · đã nhận {tien(d.hhncc_da_nhan)} ·{' '}
                        {nhan('TT_HHNCC', d.tt_hoa_hong_ncc)}
                      </Truong>
                    ) : null}
                    <Truong ten="Ghi chú">{d.ghi_chu}</Truong>
                  </CacTruong>
                </The>
                <The ten="Dịch vụ">
                  <Bang
                    moTa="Dòng đơn hàng"
                    rows={d.dong}
                    cot={[
                      { ten: 'Dịch vụ', o: (l) => l.ten_dv ?? l.ma_dv },
                      { ten: 'Số lượng', so: true, o: (l) => l.so_luong ?? 1 },
                      { ten: 'Đơn giá', so: true, o: (l) => tien(l.don_gia) },
                      { ten: 'VAT', so: true, o: (l) => tien(l.tien_vat) },
                      { ten: 'Thành tiền', so: true, o: (l) => tien(l.thanh_tien) },
                      ...(d.dong.some((l) => l.cach_ban === 'gioi_thieu_ncc_thu')
                        ? [
                            {
                              ten: 'Khách trả NCC',
                              o: (l: S['OrderLine']) =>
                                l.cach_ban === 'gioi_thieu_ncc_thu' ? (
                                  <NutNccDaThu
                                    donId={d.id}
                                    dong={l}
                                    suaDuoc={coQuyen('DH_SUA') && d.trang_thai !== 'huy'}
                                  />
                                ) : (
                                  '—'
                                ),
                            },
                          ]
                        : []),
                    ]}
                  />
                </The>
                <The ten="Phiếu thu, chi">
                  <Bang
                    moTa="Phiếu thu chi của đơn"
                    rows={d.thanh_toan}
                    rong="Chưa thu tiền."
                    cot={[
                      { ten: 'Mã', o: (p) => p.code },
                      { ten: 'Loại', o: (p) => nhan('LOAI_TC', p.loai) },
                      { ten: 'Ngày', o: (p) => ngay(p.ngay_tt) },
                      { ten: 'Hình thức', o: (p) => nhan('HINH_THUC_TT', p.hinh_thuc) },
                      { ten: 'Người thu', o: (p) => p.ten_nguoi_thu ?? '—' },
                      { ten: 'Ghi chú', o: (p) => p.ghi_chu ?? '—' },
                      { ten: 'Số tiền', so: true, o: (p) => tien(p.so_tien) },
                    ]}
                  />
                </The>
              </div>
              {coQuyen('DH_SUA') ? (
                <aside className="ct-phu">
                  <DoiTrangThai d={d} khoa={!mo} />
                </aside>
              ) : null}
            </div>
          </>
        );
      }}
    </Tai>
  );
}

function DoiTrangThai({ d, khoa: daDong }: { d: S['Order']; khoa: boolean }) {
  const [tt, setTt] = useState('');
  const m = useGhi(
    (v: { version: number; trang_thai: TtDon }, khoa) =>
      lay(
        api.POST('/v1/orders/{id}:move-status', {
          params: {
            path: { id: d.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${v.version}"` },
          },
          body: { trang_thai: v.trang_thai },
        }),
      ),
    () => setTt(''),
  );
  return (
    <The ten="Đổi trạng thái đơn">
      {daDong ? <p className="mo">Đơn đã đóng.</p> : null}
      <Form
        nut="Cập nhật trạng thái"
        dangGui={m.isPending}
        loi={m.error}
        onGui={() => m.mutate({ version: d.version, trang_thai: tt as TtDon })}
      >
        <OChon
          ten="Trạng thái mới"
          required
          trong="— Chọn —"
          luaChon={luaChon('TT_DON').filter((l) => l.ma !== d.trang_thai)}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
      </Form>
    </The>
  );
}

function FormThu({ d, xong }: { d: S['Order']; xong: () => void }) {
  const [v, setV] = useState({
    so_tien: String(d.con_lai ?? ''),
    ngay: homNay(),
    hinh_thuc: 'chuyen_khoan',
    ghi_chu: '',
    link_chung_tu: '',
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['PaymentCreate'], khoa) =>
      lay(
        api.POST('/v1/orders/{id}/payments', {
          params: { path: { id: d.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Ghi phiếu thu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          so_tien: docTien(v.so_tien) ?? 0,
          ngay: v.ngay,
          hinh_thuc: v.hinh_thuc as S['PaymentCreate']['hinh_thuc'],
          ghi_chu: hoacNull(v.ghi_chu),
          link_chung_tu: hoacNull(v.link_chung_tu),
        })
      }
    >
      <O
        ten="Số tiền (₫)"
        inputMode="numeric"
        required
        goiY={`Còn phải thu ${tien(d.con_lai)}.`}
        value={v.so_tien}
        onChange={dat('so_tien')}
      />
      <O ten="Ngày thu" type="date" required value={v.ngay} onChange={dat('ngay')} />
      <OChon
        ten="Hình thức"
        luaChon={luaChon('HINH_THUC_TT')}
        value={v.hinh_thuc}
        onChange={dat('hinh_thuc')}
      />
      <O ten="Link chứng từ" type="url" value={v.link_chung_tu} onChange={dat('link_chung_tu')} />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

function FormHoan({ d, xong }: { d: S['Order']; xong: () => void }) {
  const [v, setV] = useState({
    so_tien: '',
    ngay: homNay(),
    hinh_thuc: 'chuyen_khoan',
    ghi_chu: '',
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['RefundCreate'], khoa) =>
      lay(
        api.POST('/v1/orders/{id}:refund', {
          params: { path: { id: d.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Ghi phiếu hoàn"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          so_tien: docTien(v.so_tien) ?? 0,
          ngay: v.ngay,
          hinh_thuc: v.hinh_thuc as S['RefundCreate']['hinh_thuc'],
          ghi_chu: hoacNull(v.ghi_chu),
        })
      }
    >
      <O
        ten="Số tiền hoàn (₫)"
        inputMode="numeric"
        required
        goiY={`Đã thu ${tien(d.da_thu)}.`}
        value={v.so_tien}
        onChange={dat('so_tien')}
      />
      <O ten="Ngày hoàn" type="date" required value={v.ngay} onChange={dat('ngay')} />
      <OChon
        ten="Hình thức"
        luaChon={luaChon('HINH_THUC_TT')}
        value={v.hinh_thuc}
        onChange={dat('hinh_thuc')}
      />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}
