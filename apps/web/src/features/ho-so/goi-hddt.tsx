'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { NutXuat } from '../../components/nut-xuat';
import { DsTep, OTep } from '../../components/tep';
import {
  Bang,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  ThanhLoc,
  The,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull, ngay } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { bangPhang, tenTepXuat } from '../../lib/xuat';
import { LocKhach, NutXoaDong, soTien } from './chung';
import { NutNhapCsv } from './nhap-csv';
import { dongGoi, MAU, mauMuc, MUC_HDDT, nhanTrong, TT_GOI, type BodyGoi } from './quy-tac';

type Dong = S['EinvoicePackage'];
type Muc = NonNullable<Dong['muc']>;

export function TabGoiHddt() {
  const sua = useQuyen()('HS_SUA');
  const [khach, setKhach] = useState('');
  const [ncc, setNcc] = useState('');
  const [muc, setMuc] = useState('');
  const tai = () =>
    lay(
      api.GET('/v1/einvoice-packages', {
        params: {
          query: {
            khach_hang_id: khach || undefined,
            nha_cung_cap: ncc.trim() || undefined,
            muc: (muc || undefined) as Muc | 'canh_bao' | undefined,
          },
        },
      }),
    );
  const q = useQuery({ queryKey: ['einvoice-packages', khach, ncc, muc], queryFn: tai });
  const rows = q.data?.rows ?? [];
  return (
    <>
      <div className="nhom-nut">
        {sua ? (
          <>
            <NutHop nut="Thêm gói hóa đơn" ten="Thêm gói hóa đơn điện tử" chinh>
              {(dong) => <FormGoi xong={dong} />}
            </NutHop>
            <NutNhapCsv
              cfg={{
                ten: 'Nhập gói hóa đơn từ CSV',
                cotBatBuoc: ['ma_khach', 'goi_so_luong', 'ngay_mua'],
                mau: MAU['goi-hddt'],
                tenMau: 'mau-goi-hddt.csv',
                doc: dongGoi,
                gui: (khachId, body: BodyGoi, khoa) =>
                  lay(
                    api.POST('/v1/einvoice-packages', {
                      params: { header: { 'Idempotency-Key': khoa } },
                      body: { ...body, khach_hang_id: khachId },
                    }),
                  ),
              }}
            />
          </>
        ) : null}
        <NutXuat
          dung={async () => {
            const d = await tai();
            return {
              tep: tenTepXuat('goi-hoa-don-dien-tu'),
              trang: [
                bangPhang(
                  'Gói hóa đơn điện tử',
                  [
                    'Mã khách',
                    'Khách',
                    'Nhà cung cấp',
                    'Ký hiệu',
                    'Số trong gói',
                    'Ngày mua',
                    'Đã dùng',
                    'Còn lại',
                    'Mức',
                    'Trạng thái',
                    'Ghi chú',
                  ],
                  d.rows.map((r) => [
                    r.khach_hang_code ?? '',
                    r.ten_khach_hang ?? '',
                    r.nha_cung_cap ?? '',
                    r.ky_hieu ?? '',
                    r.goi_so_luong,
                    ngay(r.ngay_mua),
                    r.da_dung,
                    r.con_lai,
                    nhanTrong(MUC_HDDT, r.muc),
                    nhanTrong(TT_GOI, r.trang_thai),
                    r.ghi_chu ?? '',
                  ]),
                ),
              ],
            };
          }}
        />
      </div>
      <ThanhLoc
        dang={[khach, ncc, muc].filter(Boolean).length}
        tim={
          <O
            ten="Nhà cung cấp"
            type="search"
            value={ncc}
            onChange={(e) => setNcc(e.target.value)}
          />
        }
      >
        <LocKhach giaTri={khach} doi={setKhach} />
        <OChon
          ten="Mức còn lại"
          trong="Tất cả"
          luaChon={[{ ma: 'canh_bao', nhan: 'Cần cảnh báo (dưới 50 số)' }, ...MUC_HDDT]}
          value={muc}
          onChange={(e) => setMuc(e.target.value)}
        />
      </ThanhLoc>
      <The ten="Gói hóa đơn điện tử">
        <LoiHop loi={q.error} />
        {q.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách gói hóa đơn điện tử"
            rows={rows}
            rong="Chưa có gói hóa đơn điện tử nào khớp bộ lọc."
            cot={[
              { ten: 'Khách', o: (r) => `${r.khach_hang_code ?? ''} · ${r.ten_khach_hang ?? ''}` },
              {
                ten: 'Nhà cung cấp',
                o: (r) => (
                  <>
                    {r.nha_cung_cap ?? '—'}
                    {r.ky_hieu ? <div className="mo">Ký hiệu {r.ky_hieu}</div> : null}
                  </>
                ),
              },
              { ten: 'Số trong gói', so: true, o: (r) => r.goi_so_luong },
              { ten: 'Ngày mua', o: (r) => ngay(r.ngay_mua) },
              { ten: 'Đã dùng', so: true, o: (r) => r.da_dung ?? '—' },
              {
                ten: 'Còn lại',
                so: true,
                o: (r) => (r.con_lai === null ? '—' : <strong>{r.con_lai}</strong>),
              },
              {
                ten: 'Mức',
                o: (r) =>
                  r.muc ? <Nhan mau={mauMuc(r.muc)}>{nhanTrong(MUC_HDDT, r.muc)}</Nhan> : '—',
              },
              {
                ten: 'Khách còn lại',
                so: true,
                o: (r) =>
                  r.tong_con_lai_khach === null ? (
                    '—'
                  ) : (
                    <>
                      {r.tong_con_lai_khach}
                      <div className="mo">
                        {r.du_kien_het_thang !== null
                          ? `Dự kiến hết sau ${r.du_kien_het_thang.toFixed(1)} tháng`
                          : ''}
                      </div>
                    </>
                  ),
              },
              { ten: 'Trạng thái', o: (r) => nhanTrong(TT_GOI, r.trang_thai) },
              {
                ten: 'Hợp đồng',
                o: (r) =>
                  r.file_hop_dong ? (
                    <DsTep loai="goi_hddt" doiTuongId={r.id} ds={r.file_hop_dong.split('\n')} />
                  ) : (
                    '—'
                  ),
              },
              ...(sua ? [{ ten: 'Thao tác', o: (r: Dong) => <ThaoTac r={r} /> }] : []),
            ]}
          />
        )}
      </The>
    </>
  );
}

function ThaoTac({ r }: { r: Dong }) {
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/einvoice-packages/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten="Sửa gói hóa đơn điện tử">
        {(dong) => <FormGoi r={r} xong={dong} />}
      </NutHop>
      <NutXoaDong
        ten="Xóa gói hóa đơn"
        dangGui={xoa.isPending}
        loi={xoa.error}
        xoa={() => xoa.mutate()}
      />
    </div>
  );
}

interface V {
  khach: string;
  ncc: string;
  kh: string;
  sl: string;
  ngay: string;
  dau: string;
  tt: string;
  hd: string;
  ghi: string;
}
const goc = (r?: Dong): V => ({
  khach: r?.khach_hang_id ?? '',
  ncc: r?.nha_cung_cap ?? '',
  kh: r?.ky_hieu ?? '',
  sl: r?.goi_so_luong?.toString() ?? '',
  ngay: r?.ngay_mua ?? '',
  dau: r?.so_da_dung_dau_ky?.toString() ?? '0',
  tt: r?.trang_thai ?? 'dang_dung',
  hd: r?.file_hop_dong ?? '',
  ghi: r?.ghi_chu ?? '',
});

function FormGoi({ r, xong }: { r?: Dong; xong: () => void }) {
  const [g] = useState(() => goc(r));
  const [v, setV] = useState<V>(g);
  const [version, setVersion] = useState(r?.version ?? 0);
  const dat = (k: keyof V) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const sl = soTien(v.sl);
  const dau = soTien(v.dau);
  const loi: string[] = [];
  if (!r && !v.khach) loi.push('Chọn khách.');
  if (sl.loi || sl.v === null || sl.v < 1) loi.push('Số hóa đơn trong gói phải từ 1.');
  if (!v.ngay) loi.push('Nhập ngày mua.');
  if (dau.loi) loi.push('Số đã dùng đầu kỳ không hợp lệ.');
  const body = (x: V) => ({
    goi_so_luong: soTien(x.sl).v ?? 1,
    ngay_mua: x.ngay,
    nha_cung_cap: hoacNull(x.ncc),
    ky_hieu: hoacNull(x.kh),
    so_da_dung_dau_ky: soTien(x.dau).v ?? 0,
    trang_thai: x.tt as 'dang_dung' | 'ngung_dung',
    file_hop_dong: hoacNull(x.hd),
    ghi_chu: hoacNull(x.ghi),
  });
  const m = useGhi(
    (_: void, khoa) =>
      r
        ? lay(
            api.PATCH('/v1/einvoice-packages/{id}', {
              params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
              body: thayDoi(body(v), body(g)),
            }),
          )
        : lay(
            api.POST('/v1/einvoice-packages', {
              params: { header: { 'Idempotency-Key': khoa } },
              body: { ...body(v), khach_hang_id: v.khach },
            }),
          ),
    xong,
  );
  return (
    <Form
      nut={r ? 'Lưu thay đổi' : 'Lưu gói'}
      dangGui={m.isPending}
      voHieu={loi.length > 0}
      loi={m.error}
      onGui={() => m.mutate()}
      phu={
        r ? (
          <XungDotPhienBan
            loi={m.error}
            moi={r.version}
            dangDung={version}
            dung={() => setVersion(r.version)}
          />
        ) : undefined
      }
    >
      {r ? null : (
        <ChonKhach giaTri={v.khach} doi={(id) => setV((x) => ({ ...x, khach: id }))} required />
      )}
      <O ten="Nhà cung cấp" value={v.ncc} onChange={dat('ncc')} />
      <O ten="Ký hiệu / mẫu số" value={v.kh} onChange={dat('kh')} />
      <O
        ten="Số hóa đơn trong gói"
        required
        inputMode="numeric"
        value={v.sl}
        onChange={dat('sl')}
      />
      <O ten="Ngày mua" type="date" required value={v.ngay} onChange={dat('ngay')} />
      <O
        ten="Số đã dùng đầu kỳ"
        inputMode="numeric"
        value={v.dau}
        onChange={dat('dau')}
        goiY="Số đã dùng trước khi theo dõi ở hệ thống này; số dùng tiếp tính từ hóa đơn tháng."
      />
      <OChon ten="Trạng thái" required luaChon={[...TT_GOI]} value={v.tt} onChange={dat('tt')} />
      <OTep
        ten="Hợp đồng, chứng từ gói"
        loai="goi_hddt"
        doiTuongId={r?.id}
        giaTri={v.hd}
        doi={(sua) => setV((x) => ({ ...x, hd: sua(x.hd) }))}
      />
      <OVan ten="Ghi chú" value={v.ghi} onChange={dat('ghi')} />
      {loi.length ? (
        <div className="rong" role="alert">
          <ul>
            {loi.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </Form>
  );
}
