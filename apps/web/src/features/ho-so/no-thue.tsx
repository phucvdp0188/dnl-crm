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
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull, ngay, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { layHetTrang, tenTepXuat, bangPhang } from '../../lib/xuat';
import { cotChon, LocKhach, NutXoaDong, soTien } from './chung';
import { NutNhapCsv } from './nhap-csv';
import { NutThongBaoNop } from './thong-bao-nop';
import { NutQuyTacToKhai, NutToKhai } from './to-khai';
import { dongNoThue, KY_THUE, LOAI_THUE, MAU, nhanTrong, TT_NO, type BodyNoThue } from './quy-tac';

type Dong = S['TaxDebt'];

export function TabNoThue() {
  const quyen = useQuyen();
  const sua = quyen('HS_SUA');
  const baoNop = quyen('CV_SUA');
  const [chon, setChon] = useState<ReadonlySet<string>>(new Set());
  const [khach, setKhach] = useState('');
  const [ky, setKy] = useState('');
  const [loai, setLoai] = useState('');
  const [tt, setTt] = useState('');
  const [quaHan, setQuaHan] = useState('');
  const query = () => ({
    khach_hang_id: khach || undefined,
    ky: ky.trim() || undefined,
    loai_thue: (loai || undefined) as Dong['loai_thue'] extends infer T
      ? Exclude<T, null> | undefined
      : never,
    trang_thai: (tt || undefined) as 'con_no' | 'da_nop_du' | undefined,
    qua_han: (quaHan || undefined) as 'true' | 'false' | undefined,
  });
  const tai = (cursor?: string) =>
    lay(api.GET('/v1/tax-debts', { params: { query: { ...query(), cursor } } }));
  const ds = useDanhSach(['tax-debts', khach, ky, loai, tt, quaHan], tai);
  const tong = (ds.data?.pages[0] as { tong_con_no?: number } | undefined)?.tong_con_no;
  return (
    <>
      <div className="nhom-nut">
        {sua ? (
          <>
            <NutHop nut="Thêm nợ thuế" ten="Thêm nợ thuế" chinh>
              {(dong) => <FormNoThue xong={dong} />}
            </NutHop>
            <NutNhapCsv
              cfg={{
                ten: 'Nhập nợ thuế từ CSV',
                cotBatBuoc: ['ma_khach', 'loai_thue', 'ky', 'so_phai_nop'],
                mau: MAU['no-thue'],
                tenMau: 'mau-no-thue.csv',
                doc: dongNoThue,
                gui: (khachId, body: BodyNoThue, khoa) =>
                  lay(
                    api.POST('/v1/tax-debts', {
                      params: { header: { 'Idempotency-Key': khoa } },
                      body: { ...body, khach_hang_id: khachId },
                    }),
                  ),
              }}
            />
            <NutToKhai nut="Đọc tờ khai XML" />
            <NutQuyTacToKhai />
          </>
        ) : null}
        {baoNop ? <NutThongBaoNop thue={[...chon]} xong={() => setChon(new Set())} /> : null}
        <NutXuat
          dung={async () => {
            const rows = await layHetTrang(tai);
            return {
              tep: tenTepXuat('no-thue'),
              trang: [
                bangPhang(
                  'Nợ thuế',
                  [
                    'Mã khách',
                    'Khách',
                    'Loại thuế',
                    'Kỳ',
                    'Phải nộp',
                    'Đã nộp',
                    'Còn nợ',
                    'Hạn nộp',
                    'Tiền phạt',
                    'Trạng thái',
                    'Ghi chú',
                  ],
                  rows.map((r) => [
                    r.khach_hang_code ?? '',
                    r.ten_khach_hang ?? '',
                    nhanTrong(LOAI_THUE, r.loai_thue),
                    r.ky ?? '',
                    { v: r.so_phai_nop, tien: true },
                    { v: r.so_da_nop, tien: true },
                    { v: r.con_no, tien: true },
                    ngay(r.han_nop),
                    { v: r.tien_phat, tien: true },
                    nhanTrong(TT_NO, r.trang_thai),
                    r.ghi_chu ?? '',
                  ]),
                ),
              ],
            };
          }}
        />
      </div>
      <ThanhLoc
        dang={[khach, ky, loai, tt, quaHan].filter(Boolean).length}
        tim={
          <O
            ten="Kỳ"
            value={ky}
            onChange={(e) => setKy(e.target.value)}
            placeholder="2026-Q3, 2026-11, 2026"
          />
        }
      >
        <LocKhach giaTri={khach} doi={setKhach} />
        <OChon
          ten="Loại thuế"
          trong="Tất cả"
          luaChon={[...LOAI_THUE]}
          value={loai}
          onChange={(e) => setLoai(e.target.value)}
        />
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={TT_NO.slice(0, 2).map((t) => ({ ...t }))}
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
      <The ten="Nợ thuế">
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
            moTa="Danh sách nợ thuế"
            rows={ds.rows}
            rong="Chưa có khoản nợ thuế nào khớp bộ lọc."
            cot={[
              ...(baoNop ? [cotChon<Dong>(chon, setChon, 'nợ thuế')] : []),
              { ten: 'Khách', o: (r) => `${r.khach_hang_code ?? ''} · ${r.ten_khach_hang ?? ''}` },
              { ten: 'Loại', o: (r) => nhanTrong(LOAI_THUE, r.loai_thue) },
              { ten: 'Kỳ', o: (r) => r.ky ?? '—' },
              { ten: 'Phải nộp', so: true, o: (r) => tien(r.so_phai_nop) },
              { ten: 'Đã nộp', so: true, o: (r) => tien(r.so_da_nop) },
              {
                ten: 'Còn nợ',
                so: true,
                o: (r) => (r.con_no ? <strong>{tien(r.con_no)}</strong> : tien(r.con_no)),
              },
              { ten: 'Hạn nộp', o: (r) => ngay(r.han_nop) },
              { ten: 'Phạt', so: true, o: (r) => tien(r.tien_phat) },
              {
                ten: 'Trạng thái',
                o: (r) => (
                  <Nhan mau={r.trang_thai === 'da_nop_du' ? 'tot' : 'canh'}>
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
      api.DELETE('/v1/tax-debts/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa nợ thuế ${r.ky ?? ''}`}>
        {(dong) => <FormNoThue r={r} xong={dong} />}
      </NutHop>
      <NutXoaDong
        ten="Xóa nợ thuế"
        dangGui={xoa.isPending}
        loi={xoa.error}
        xoa={() => xoa.mutate()}
      />
    </div>
  );
}

interface V {
  khach: string;
  loai: string;
  ky: string;
  phai: string;
  da: string;
  phat: string;
  han: string;
  ghi: string;
}
const goc = (r?: Dong): V => ({
  khach: r?.khach_hang_id ?? '',
  loai: r?.loai_thue ?? 'gtgt',
  ky: r?.ky ?? '',
  phai: r?.so_phai_nop?.toString() ?? '',
  da: r?.so_da_nop?.toString() ?? '',
  phat: r?.tien_phat?.toString() ?? '',
  han: r?.han_nop ?? '',
  ghi: r?.ghi_chu ?? '',
});

function FormNoThue({ r, xong }: { r?: Dong; xong: () => void }) {
  const [g] = useState(() => goc(r));
  const [v, setV] = useState<V>(g);
  const [version, setVersion] = useState(r?.version ?? 0);
  const dat = (k: keyof V) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const phai = soTien(v.phai);
  const da = soTien(v.da);
  const phat = soTien(v.phat);
  const loi: string[] = [];
  if (!r && !v.khach) loi.push('Chọn khách.');
  if (!KY_THUE.test(v.ky.trim())) loi.push('Kỳ phải dạng 2026-11, 2026-Q3, 2026 hoặc 2026-11-30.');
  if (phai.loi || phai.v === null) loi.push('Số phải nộp phải là số tiền không âm.');
  if (da.loi) loi.push('Số đã nộp không phải số tiền hợp lệ.');
  if (phat.loi) loi.push('Tiền phạt không phải số tiền hợp lệ.');
  const body = (x: V) => ({
    loai_thue: x.loai as BodyNoThue['loai_thue'],
    ky: x.ky.trim(),
    so_phai_nop: soTien(x.phai).v ?? 0,
    so_da_nop: soTien(x.da).v ?? 0,
    tien_phat: soTien(x.phat).v ?? 0,
    han_nop: hoacNull(x.han),
    ghi_chu: hoacNull(x.ghi),
  });
  const m = useGhi(
    (_: void, khoa) =>
      r
        ? lay(
            api.PATCH('/v1/tax-debts/{id}', {
              params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
              body: thayDoi(body(v), body(g)),
            }),
          )
        : lay(
            api.POST('/v1/tax-debts', {
              params: { header: { 'Idempotency-Key': khoa } },
              body: { ...body(v), han_nop: hoacNull(v.han), khach_hang_id: v.khach },
            }),
          ),
    xong,
  );
  return (
    <Form
      nut={r ? 'Lưu thay đổi' : 'Lưu nợ thuế'}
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
      <OChon
        ten="Loại thuế"
        required
        luaChon={[...LOAI_THUE]}
        value={v.loai}
        onChange={dat('loai')}
      />
      <O
        ten="Kỳ"
        required
        value={v.ky}
        onChange={dat('ky')}
        goiY="2026-11, 2026-Q3, 2026 hoặc 2026-11-30."
      />
      <O ten="Số phải nộp (₫)" required inputMode="numeric" value={v.phai} onChange={dat('phai')} />
      <O ten="Số đã nộp (₫)" inputMode="numeric" value={v.da} onChange={dat('da')} />
      <O ten="Tiền phạt (₫)" inputMode="numeric" value={v.phat} onChange={dat('phat')} />
      <O ten="Hạn nộp" type="date" value={v.han} onChange={dat('han')} />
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
