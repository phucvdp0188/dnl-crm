'use client';

import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  TaiThem,
  ThanhLoc,
  The,
  ThongBaoTot,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull, ngay, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { bangPhang, layHetTrang, tenTepXuat } from '../../lib/xuat';
import { cotChon, LocKhach, NutXoaDong, soTien } from './chung';
import { NutCaiDatBh, NutNhapC12 } from './c12';
import { NutNhapCsv } from './nhap-csv';
import { NutThongBaoNop } from './thong-bao-nop';
import {
  dongBaoHiem,
  KHOAN_BH,
  KY_THANG,
  MAU,
  nhanTrong,
  TT_NO,
  type BodyBaoHiem,
} from './quy-tac';

type Dong = S['InsuranceDebt'];
type KhoanBh = NonNullable<Dong['khoan']>;

export function TabNoBaoHiem() {
  const quyen = useQuyen();
  const sua = quyen('HS_SUA');
  const baoNop = quyen('CV_SUA');
  const [chon, setChon] = useState<ReadonlySet<string>>(new Set());
  const [khach, setKhach] = useState('');
  const [khoan, setKhoan] = useState('');
  const [tt, setTt] = useState('');
  const [quaHan, setQuaHan] = useState('');
  const tai = (cursor?: string) =>
    lay(
      api.GET('/v1/insurance-debts', {
        params: {
          query: {
            khach_hang_id: khach || undefined,
            khoan: (khoan || undefined) as KhoanBh | undefined,
            trang_thai: (tt || undefined) as
              'con_no' | 'da_nop_du' | 'da_chuyen_ky_sau' | undefined,
            qua_han: (quaHan || undefined) as 'true' | 'false' | undefined,
            cursor,
          },
        },
      }),
    );
  const ds = useDanhSach(['insurance-debts', khach, khoan, tt, quaHan], tai);
  const tong = (ds.data?.pages[0] as { tong_con_no?: number } | undefined)?.tong_con_no;
  return (
    <>
      <div className="nhom-nut">
        {sua ? (
          <>
            <NutHop nut="Thêm nợ BHXH, KPCĐ" ten="Thêm nợ BHXH, KPCĐ" chinh>
              {(dong) => <FormBh xong={dong} />}
            </NutHop>
            <NutNhapCsv
              cfg={{
                ten: 'Nhập nợ BHXH, KPCĐ từ CSV',
                cotBatBuoc: ['ma_khach', 'ky', 'so_phai_nop'],
                mau: MAU['bao-hiem'],
                tenMau: 'mau-no-bhxh.csv',
                doc: dongBaoHiem,
                gui: (khachId, body: BodyBaoHiem, khoa) =>
                  lay(
                    api.POST('/v1/insurance-debts', {
                      params: { header: { 'Idempotency-Key': khoa } },
                      body: {
                        ...body,
                        khoan: body.khoan ?? 'bhxh_bhyt_bhtn',
                        khach_hang_id: khachId,
                      },
                    }),
                  ),
              }}
            />
            <NutNhapC12 />
          </>
        ) : null}
        {baoNop ? <NutThongBaoNop baoHiem={[...chon]} xong={() => setChon(new Set())} /> : null}
        {quyen('CAIDAT') ? <NutCaiDatBh /> : null}
        <NutXuat
          dung={async () => {
            const rows = await layHetTrang(tai);
            return {
              tep: tenTepXuat('no-bhxh-kpcd'),
              trang: [
                bangPhang(
                  'Nợ BHXH, KPCĐ',
                  [
                    'Mã khách',
                    'Khách',
                    'Kỳ',
                    'Khoản',
                    'Số lao động',
                    'Quỹ lương',
                    'Nợ kỳ trước',
                    'Phát sinh',
                    'Tiền lãi',
                    'Số thừa',
                    'Phải nộp',
                    'Đã nộp',
                    'Còn nợ',
                    'Hạn nộp',
                    'Trạng thái',
                    'Mã đơn vị',
                    'Ngày thông báo',
                    'Ghi chú',
                  ],
                  rows.map((r) => [
                    r.khach_hang_code ?? '',
                    r.ten_khach_hang ?? '',
                    r.ky ?? '',
                    nhanTrong(KHOAN_BH, r.khoan),
                    r.so_lao_dong,
                    { v: r.quy_luong, tien: true },
                    { v: r.ky_truoc_no, tien: true },
                    { v: r.phat_sinh, tien: true },
                    { v: r.tien_lai, tien: true },
                    { v: r.so_thua, tien: true },
                    { v: r.so_phai_nop, tien: true },
                    { v: r.so_da_nop, tien: true },
                    { v: r.con_no, tien: true },
                    ngay(r.han_nop),
                    nhanTrong(TT_NO, r.trang_thai),
                    r.ma_don_vi ?? '',
                    ngay(r.ngay_thong_bao),
                    r.ghi_chu ?? '',
                  ]),
                ),
              ],
            };
          }}
        />
      </div>
      <ThanhLoc dang={[khach, khoan, tt, quaHan].filter(Boolean).length}>
        <LocKhach giaTri={khach} doi={setKhach} />
        <OChon
          ten="Khoản"
          trong="Tất cả"
          luaChon={[...KHOAN_BH]}
          value={khoan}
          onChange={(e) => setKhoan(e.target.value)}
        />
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={[...TT_NO]}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
        <OChon
          ten="Hạn nộp"
          trong="Tất cả"
          luaChon={[
            { ma: 'true', nhan: 'Quá hạn' },
            { ma: 'false', nhan: 'Chưa quá hạn' },
          ]}
          value={quaHan}
          onChange={(e) => setQuaHan(e.target.value)}
        />
      </ThanhLoc>
      <The ten="Nợ BHXH và KPCĐ">
        <LoiHop loi={ds.error} />
        {tong !== undefined ? (
          <p role="status">
            Tổng còn nợ theo bộ lọc: <strong>{tien(tong)}</strong>
          </p>
        ) : null}
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách nợ BHXH và KPCĐ"
            rows={ds.rows}
            rong="Chưa có khoản nợ BHXH, KPCĐ nào khớp bộ lọc."
            cot={[
              ...(baoNop ? [cotChon<Dong>(chon, setChon, 'nợ BHXH')] : []),
              { ten: 'Khách', o: (r) => `${r.khach_hang_code ?? ''} · ${r.ten_khach_hang ?? ''}` },
              { ten: 'Kỳ', o: (r) => r.ky ?? '—' },
              { ten: 'Khoản', o: (r) => nhanTrong(KHOAN_BH, r.khoan) },
              { ten: 'Nợ kỳ trước', so: true, o: (r) => tien(r.ky_truoc_no) },
              { ten: 'Phát sinh', so: true, o: (r) => tien(r.phat_sinh) },
              { ten: 'Lãi', so: true, o: (r) => tien(r.tien_lai) },
              { ten: 'Phải nộp', so: true, o: (r) => tien(r.so_phai_nop) },
              { ten: 'Đã nộp', so: true, o: (r) => tien(r.so_da_nop) },
              {
                ten: 'Còn nợ',
                so: true,
                o: (r) => (r.con_no ? <strong>{tien(r.con_no)}</strong> : tien(r.con_no)),
              },
              { ten: 'Hạn nộp', o: (r) => ngay(r.han_nop) },
              {
                ten: 'Trạng thái',
                o: (r) => (
                  <Nhan mau={r.trang_thai === 'con_no' ? 'canh' : 'tot'}>
                    {nhanTrong(TT_NO, r.trang_thai)}
                  </Nhan>
                ),
              },
              ...(sua ? [{ ten: 'Thao tác', o: (r: Dong) => <ThaoTac r={r} /> }] : []),
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

function ThaoTac({ r }: { r: Dong }) {
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/insurance-debts/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa nợ BHXH kỳ ${r.ky ?? ''}`}>
        {(dong) => <FormBh r={r} xong={dong} />}
      </NutHop>
      {r.khoan === 'bhxh_bhyt_bhtn' ? <ChuyenKy r={r} /> : null}
      <NutXoaDong
        ten="Xóa nợ BHXH"
        dangGui={xoa.isPending}
        loi={xoa.error}
        xoa={() => xoa.mutate()}
      />
    </div>
  );
}

/** Chuyển kỳ sau: chỉ đổi trạng thái các dòng BHXH còn nợ của kỳ trước, không cộng tiền (đã chốt ở K08). */
function ChuyenKy({ r }: { r: Dong }) {
  const [n, setN] = useState<number | null>(null);
  const m = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/insurance-debts/{id}:carry-forward', {
          params: { path: { id: r.id }, header: { 'Idempotency-Key': khoa } },
        }),
      ),
    (kq) => setN(kq.so_dong_chuyen),
  );
  return (
    <NutHop nut="Chuyển kỳ sau" ten={`Chuyển nợ kỳ trước vào kỳ ${r.ky ?? ''}`}>
      {(dong) => (
        <div>
          {n === null ? (
            <>
              <p>
                Các dòng BHXH, BHYT, BHTN còn nợ của kỳ trước của khách này sẽ đổi thành “Đã chuyển
                kỳ sau” (còn nợ 0). <strong>Hệ thống không tự cộng tiền</strong> vào kỳ {r.ky}: hãy
                nhập số nợ kỳ trước ở dòng này. Kinh phí công đoàn không chuyển.
              </p>
              <LoiHop loi={m.error} />
              <div className="nhom-nut">
                <button
                  type="button"
                  className="chinh"
                  disabled={m.isPending}
                  onClick={() => m.mutate()}
                >
                  {m.isPending ? 'Đang chuyển…' : 'Chuyển kỳ sau'}
                </button>
                <button type="button" onClick={dong}>
                  Hủy
                </button>
              </div>
            </>
          ) : (
            <>
              <ThongBaoTot>
                {n ? `Đã chuyển ${n} dòng của kỳ trước.` : 'Không có dòng nào cần chuyển.'}
              </ThongBaoTot>
              <div className="nhom-nut">
                <button type="button" className="chinh" onClick={dong}>
                  Đóng
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </NutHop>
  );
}

const TRUONG_SO = [
  ['so_lao_dong', 'Số lao động'],
  ['quy_luong', 'Quỹ lương (₫)'],
  ['ky_truoc_no', 'Nợ kỳ trước (₫)'],
  ['phat_sinh', 'Phát sinh (₫)'],
  ['tien_lai', 'Tiền lãi (₫)'],
  ['so_thua', 'Số thừa (₫)'],
] as const;
type KSo = (typeof TRUONG_SO)[number][0];

interface V {
  khach: string;
  ky: string;
  khoan: string;
  phai: string;
  da: string;
  han: string;
  dv: string;
  tb: string;
  ghi: string;
  so: Record<KSo, string>;
}
const goc = (r?: Dong): V => ({
  khach: r?.khach_hang_id ?? '',
  ky: r?.ky ?? '',
  khoan: r?.khoan ?? 'bhxh_bhyt_bhtn',
  phai: r?.so_phai_nop?.toString() ?? '',
  da: r?.so_da_nop?.toString() ?? '',
  han: r?.han_nop ?? '',
  dv: r?.ma_don_vi ?? '',
  tb: r?.ngay_thong_bao ?? '',
  ghi: r?.ghi_chu ?? '',
  so: Object.fromEntries(TRUONG_SO.map(([k]) => [k, r?.[k]?.toString() ?? ''])) as Record<
    KSo,
    string
  >,
});

function FormBh({ r, xong }: { r?: Dong; xong: () => void }) {
  const [g] = useState(() => goc(r));
  const [v, setV] = useState<V>(g);
  const [version, setVersion] = useState(r?.version ?? 0);
  const dat = (k: Exclude<keyof V, 'so'>) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const loi: string[] = [];
  if (!r && !v.khach) loi.push('Chọn khách.');
  if (!KY_THANG.test(v.ky)) loi.push('Kỳ phải dạng năm-tháng, ví dụ 2026-11.');
  const phai = soTien(v.phai);
  if (phai.loi || phai.v === null) loi.push('Số phải nộp phải là số tiền không âm.');
  if (soTien(v.da).loi) loi.push('Số đã nộp không hợp lệ.');
  for (const [k, ten] of TRUONG_SO)
    if (soTien(v.so[k]).loi) loi.push(`${ten.replace(' (₫)', '')} không hợp lệ.`);
  const body = (x: V) => ({
    ky: x.ky,
    khoan: x.khoan as KhoanBh,
    so_phai_nop: soTien(x.phai).v ?? 0,
    so_da_nop: soTien(x.da).v ?? 0,
    han_nop: hoacNull(x.han),
    ma_don_vi: hoacNull(x.dv),
    ngay_thong_bao: hoacNull(x.tb),
    ghi_chu: hoacNull(x.ghi),
    ...Object.fromEntries(TRUONG_SO.map(([k]) => [k, soTien(x.so[k]).v])),
  });
  const m = useGhi(
    (_: void, khoa) =>
      r
        ? lay(
            api.PATCH('/v1/insurance-debts/{id}', {
              params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
              body: thayDoi(body(v), body(g)),
            }),
          )
        : lay(
            api.POST('/v1/insurance-debts', {
              params: { header: { 'Idempotency-Key': khoa } },
              body: { ...body(v), khach_hang_id: v.khach },
            }),
          ),
    xong,
  );
  return (
    <Form
      nut={r ? 'Lưu thay đổi' : 'Lưu nợ BHXH'}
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
      <O ten="Kỳ" type="month" required value={v.ky} onChange={dat('ky')} />
      <OChon ten="Khoản" required luaChon={[...KHOAN_BH]} value={v.khoan} onChange={dat('khoan')} />
      <O ten="Số phải nộp (₫)" required inputMode="numeric" value={v.phai} onChange={dat('phai')} />
      <O ten="Số đã nộp (₫)" inputMode="numeric" value={v.da} onChange={dat('da')} />
      {TRUONG_SO.map(([k, ten]) => (
        <O
          key={k}
          ten={ten}
          inputMode="numeric"
          value={v.so[k]}
          onChange={(e) => setV((x) => ({ ...x, so: { ...x.so, [k]: e.target.value } }))}
        />
      ))}
      <O
        ten="Hạn nộp"
        type="date"
        value={v.han}
        onChange={dat('han')}
        goiY="Để trống thì hệ thống tự tính theo quy tắc cũ."
      />
      <O ten="Mã đơn vị" value={v.dv} onChange={dat('dv')} />
      <O ten="Ngày thông báo" type="date" value={v.tb} onChange={dat('tb')} />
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
