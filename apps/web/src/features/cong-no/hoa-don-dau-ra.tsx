'use client';

/**
 * Hóa đơn đầu ra (`/v1/output-invoices`): khoản công nợ, đơn hàng đã/chưa có số hóa đơn; ghi, bỏ số
 * hàng loạt và nhập bảng kê đã xuất. Chỉ đổi số và ngày hóa đơn, không đổi tiền.
 */
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  Form,
  LocNhanh,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  TaiThem,
  ThanhLoc,
  The,
  TieuDe,
} from '../../components/ui';
import { api, lay, type LoiApi } from '../../lib/api';
import { homNay, ngay, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { TabCongNo } from './chung';
import { docBangKe } from './dan-bang';
import { NguonBang } from './nguon-bang';
import { bangXuatHoaDon } from './xuat';

type Muc = S['OutputInvoiceItem'];
/** Trần của `:set-number`. */
const TOI_DA_CHON = 300;
const khoa = (m: Pick<Muc, 'loai' | 'id'>) => `${m.loai}:${m.id}`;
const LOAI = [
  { ma: 'CN', nhan: 'Công nợ' },
  { ma: 'DH', nhan: 'Đơn hàng' },
];

export function HoaDonDauRa() {
  const coQuyen = useQuyen();
  const ghiDuoc = coQuyen('CN_LAP');
  const [q, setQ] = useState('');
  const qTre = useTre(q.trim());
  const [tt, setTt] = useState('chua');
  const [loc, setLoc] = useState({ da_thu: '', loai: '', tu: '', den: '' });
  const [chon, setChon] = useState<Map<string, Muc>>(new Map());
  const dat = (k: keyof typeof loc) => (e: { target: { value: string } }) =>
    setLoc((x) => ({ ...x, [k]: e.target.value }));
  const tai = (cursor?: number): Promise<S['OutputInvoicePage']> =>
    lay(
      api.GET('/v1/output-invoices', {
        params: {
          query: {
            q: qTre || undefined,
            tt: (tt || undefined) as 'chua' | 'da' | undefined,
            da_thu: (loc.da_thu || undefined) as 'true' | 'false' | undefined,
            loai: (loc.loai || undefined) as 'CN' | 'DH' | undefined,
            tu: loc.tu || undefined,
            den: loc.den || undefined,
            cursor,
          },
        },
      }),
    );
  // Cursor của danh sách gom là vị trí (số).
  const ds = useInfiniteQuery({
    queryKey: ['output-invoices', qTre, tt, loc],
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (t: S['OutputInvoicePage']) => t.next_cursor ?? undefined,
    queryFn: ({ pageParam }) => tai(pageParam),
  });
  const rows = ds.data?.pages.flatMap((t) => t.rows) ?? [];
  const tong = ds.data?.pages[0]?.tong;
  const chonDuoc = (m: Muc) => m.loai === 'CN' || coQuyen('DH_SUA');
  const daChon = [...chon.values()];
  const doiChon = (m: Muc) =>
    setChon((x) => {
      const y = new Map(x);
      if (!y.delete(khoa(m)) && y.size < TOI_DA_CHON) y.set(khoa(m), m);
      return y;
    });
  const chonHet = () =>
    setChon(
      new Map(
        rows
          .filter(chonDuoc)
          .slice(0, TOI_DA_CHON)
          .map((m) => [khoa(m), m]),
      ),
    );
  // Đổi bộ lọc thì bỏ chọn: không ghi vào dòng đang khuất khỏi màn hình.
  const khoaLoc = JSON.stringify([qTre, tt, loc]);
  const [locChon, setLocChon] = useState(khoaLoc);
  if (locChon !== khoaLoc) {
    setLocChon(khoaLoc);
    setChon(new Map());
  }
  const xuat = () =>
    layHetTrang<Muc>(async (c) => {
      const t = await tai(c === undefined ? undefined : Number(c));
      return { rows: t.rows, next_cursor: t.next_cursor === null ? null : String(t.next_cursor) };
    });
  return (
    <>
      <TieuDe ten="Hóa đơn đầu ra" phu="Khoản đã xuất hay chưa xuất hóa đơn GTGT.">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('hoa-don-dau-ra'),
            trang: [bangXuatHoaDon(await xuat())],
          })}
        />
        {ghiDuoc ? (
          <NutHop nut="Nhập bảng kê" ten="Nhập bảng kê hóa đơn đã xuất">
            {(dong) => <FormBangKe xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCongNo />
      <LocNhanh
        ten="Tình trạng hóa đơn"
        luaChon={[
          { ma: 'chua', nhan: 'Chưa xuất' },
          { ma: 'da', nhan: 'Đã xuất' },
        ]}
        value={tt}
        doi={setTt}
      />
      <ThanhLoc
        dang={Object.values(loc).filter(Boolean).length}
        tim={<O ten="Tìm khách, mã, số hóa đơn" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        <OChon
          ten="Đã thu tiền"
          trong="Tất cả"
          luaChon={[
            { ma: 'true', nhan: 'Đã thu' },
            { ma: 'false', nhan: 'Chưa thu' },
          ]}
          value={loc.da_thu}
          onChange={dat('da_thu')}
        />
        {coQuyen('DH_XEM') ? (
          <OChon ten="Loại" trong="Tất cả" luaChon={LOAI} value={loc.loai} onChange={dat('loai')} />
        ) : null}
        <O ten="Từ ngày" type="date" value={loc.tu} onChange={dat('tu')} />
        <O ten="Đến ngày" type="date" value={loc.den} onChange={dat('den')} />
      </ThanhLoc>
      <The ten="Danh sách hóa đơn đầu ra">
        <LoiHop loi={ds.error} />
        {tong ? (
          <p aria-label="Tổng của bộ lọc">
            <strong>{tong.so_muc}</strong> mục · Chưa xuất <strong>{tong.chua_xuat}</strong> (
            {tien(tong.tien_chua_xuat)}) · trong đó đã thu tiền{' '}
            <strong>{tong.chua_xuat_da_thu}</strong>
          </p>
        ) : null}
        {/* Còn dòng đã chọn thì giữ thanh này: hộp kết quả không bị đóng khi dòng rời bộ lọc. */}
        {ghiDuoc && (rows.length || daChon.length) ? (
          <div className="nhom-nut">
            <button type="button" onClick={chonHet}>
              Chọn các dòng đang hiện
            </button>
            {daChon.length ? (
              <>
                <button type="button" onClick={() => setChon(new Map())}>
                  Bỏ chọn
                </button>
                <NutHop nut={`Ghi số hóa đơn (${daChon.length})`} ten="Ghi số hóa đơn" chinh>
                  {(dong) => (
                    <FormGhiSo
                      muc={daChon}
                      xong={() => {
                        setChon(new Map());
                        dong();
                      }}
                    />
                  )}
                </NutHop>
                {daChon.some((m) => m.so_hd) ? (
                  <NutHop nut="Bỏ số hóa đơn" nguyHiem>
                    {(dong) => (
                      <FormBoSo
                        muc={daChon.filter((m) => m.so_hd)}
                        xong={() => {
                          setChon(new Map());
                          dong();
                        }}
                      />
                    )}
                  </NutHop>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách hóa đơn đầu ra"
            rows={rows.map((m) => ({ ...m, id: khoa(m), goc: m }))}
            rong="Không có mục nào."
            cot={[
              ...(ghiDuoc
                ? [
                    {
                      ten: 'Chọn',
                      o: (r: { goc: Muc }) => (
                        <input
                          type="checkbox"
                          aria-label={`Chọn ${r.goc.code}`}
                          disabled={!chonDuoc(r.goc)}
                          checked={chon.has(khoa(r.goc))}
                          onChange={() => doiChon(r.goc)}
                        />
                      ),
                    },
                  ]
                : []),
              {
                ten: 'Mã',
                o: (r) => (
                  <Link href={`/${r.goc.loai === 'CN' ? 'receivables' : 'orders'}/${r.goc.id}`}>
                    {r.code}
                  </Link>
                ),
              },
              {
                ten: 'Khách',
                o: (r) => (
                  <Link href={`/customers/${r.khach_hang_id}`}>
                    {r.ten_khach_hang ?? r.ma_khach_hang}
                  </Link>
                ),
              },
              { ten: 'Diễn giải', o: (r) => r.dien_giai || '—' },
              { ten: 'Kỳ / ngày', o: (r) => r.ky ?? ngay(r.ngay) },
              { ten: 'Tổng tiền', so: true, o: (r) => tien(r.tong_tien) },
              { ten: 'Còn lại', so: true, o: (r) => tien(r.con_lai) },
              {
                ten: 'Hóa đơn',
                o: (r) =>
                  r.so_hd ? (
                    `${r.so_hd}${r.ngay_hd ? ` · ${ngay(r.ngay_hd)}` : ''}`
                  ) : (
                    <Nhan mau="canh">Chưa xuất</Nhan>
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

function useGhiSo() {
  return useGhi((body: S['SetInvoiceNumberInput'], k) =>
    lay(
      api.POST('/v1/output-invoices:set-number', {
        params: { header: { 'Idempotency-Key': k } },
        body,
      }),
    ),
  );
}

function KetQuaGhiSo({
  kq,
  muc,
  xong,
}: {
  kq: S['SetInvoiceNumberResult'];
  muc: Muc[];
  xong: () => void;
}) {
  const theo = new Map(muc.map((m) => [khoa(m), m.code]));
  return (
    <div role="status">
      <p>
        Đã ghi <strong>{kq.tong.da_ghi}</strong> mục
        {kq.tong.loi ? `, ${kq.tong.loi} mục không ghi được` : ''}.
      </p>
      {kq.ket_qua
        .filter((x) => x.ket_qua !== 'da_ghi')
        .map((x) => (
          <p key={khoa(x)}>
            {theo.get(khoa(x))}:{' '}
            {x.ket_qua === 'khong_duoc_phep' ? 'không được phép' : 'không tìm thấy'}
          </p>
        ))}
      <div className="nhom-nut">
        <button type="button" className="chinh" onClick={xong}>
          Xong
        </button>
      </div>
    </div>
  );
}

const thanMuc = (muc: Muc[]) => muc.map((m) => ({ loai: m.loai, id: m.id }));

function FormGhiSo({ muc, xong }: { muc: Muc[]; xong: () => void }) {
  // Giữ danh sách lúc mở: ghi xong dòng rời bộ lọc "chưa xuất" vẫn hiện đúng kết quả.
  const [ds] = useState(muc);
  const [so, setSo] = useState('');
  const [ngayHd, setNgayHd] = useState(homNay);
  const m = useGhiSo();
  if (m.data) return <KetQuaGhiSo kq={m.data} muc={ds} xong={xong} />;
  return (
    <Form
      nut={`Ghi cho ${ds.length} mục`}
      dangGui={m.isPending}
      voHieu={!so.trim()}
      loi={m.error}
      onGui={() =>
        m.mutate({ muc: thanMuc(ds), so: so.trim(), ...(ngayHd ? { ngay: ngayHd } : {}) })
      }
    >
      <O
        ten="Số hóa đơn"
        required
        maxLength={60}
        value={so}
        onChange={(e) => setSo(e.target.value)}
      />
      <O
        ten="Ngày hóa đơn"
        type="date"
        value={ngayHd}
        onChange={(e) => setNgayHd(e.target.value)}
      />
    </Form>
  );
}

function FormBoSo({ muc, xong }: { muc: Muc[]; xong: () => void }) {
  const [ds] = useState(muc);
  const m = useGhiSo();
  if (m.data) return <KetQuaGhiSo kq={m.data} muc={ds} xong={xong} />;
  return (
    <Form
      nut={`Bỏ số của ${ds.length} mục`}
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate({ muc: thanMuc(ds), so: '' })}
    >
      <p className="rong">
        Bỏ số và ngày hóa đơn của {ds.length} mục đã chọn. Tiền và công nợ không đổi.
      </p>
    </Form>
  );
}

const TRANG_THAI_GHEP = {
  khop: { nhan: 'Khớp', mau: 'tot' },
  da_ghi: { nhan: 'Đã có số', mau: 'thuong' },
  khong_khop: { nhan: 'Không khớp', mau: 'canh' },
  loi: { nhan: 'Lỗi', mau: 'xau' },
} as const;

function FormBangKe({ xong }: { xong: () => void }) {
  const [hang, setHang] = useState<string[][] | null>(null);
  const bang = hang ? docBangKe(hang) : null;
  const doc = bang && bang.loi === null ? bang.kq : null;
  const xem = useMutation<S['ImportInvoicesResult'], LoiApi, void>({
    mutationFn: () =>
      lay(
        api.POST('/v1/output-invoices:import', {
          body: { dong: doc!.dong, xem_truoc: true },
        }),
      ),
  });
  const ghi = useGhi((_: void, k) =>
    lay(
      api.POST('/v1/output-invoices:import', {
        params: { header: { 'Idempotency-Key': k } },
        body: { dong: doc!.dong, xem_truoc: false },
      }),
    ),
  );
  const kq = ghi.data ?? xem.data;
  const daGhi = ghi.data !== undefined;
  return (
    <div>
      <p className="mo">
        Cột: số hóa đơn, ngày lập, MST người mua, tổng tiền thanh toán; thêm ký hiệu, mẫu số nếu có.
        Mỗi dòng ghép với một khoản chưa xuất hóa đơn cùng MST và đúng số tiền; hóa đơn gộp nhiều kỳ
        thì ghi tay.
      </p>
      <NguonBang
        doi={(h) => {
          setHang(h);
          xem.reset();
          ghi.reset();
        }}
      />
      {bang && bang.loi !== null ? (
        <p role="alert" className="bao loi">
          {bang.loi}
        </p>
      ) : null}
      {doc?.loi.length ? (
        <div role="note">
          <p>{doc.loi.length} dòng không đọc được, sẽ bỏ qua:</p>
          <ul>
            {doc.loi.slice(0, 10).map((l) => (
              <li key={l.so}>
                Dòng {l.so}: {l.ly_do}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <LoiHop loi={xem.error ?? ghi.error} />
      <div className="nhom-nut">
        <button
          type="button"
          className={kq ? undefined : 'chinh'}
          disabled={!doc?.dong.length || xem.isPending}
          onClick={() => {
            ghi.reset();
            xem.mutate();
          }}
        >
          {xem.isPending ? 'Đang xem…' : 'Xem trước'}
        </button>
        {xem.data && !daGhi ? (
          <button
            type="button"
            className="chinh"
            disabled={ghi.isPending || xem.data.tong.khop === 0}
            onClick={() => ghi.mutate()}
          >
            {ghi.isPending ? 'Đang ghi…' : `Ghi ${xem.data.tong.khop} hóa đơn khớp`}
          </button>
        ) : null}
        {daGhi ? (
          <button type="button" className="chinh" onClick={xong}>
            Xong
          </button>
        ) : null}
      </div>
      {kq && doc ? (
        <section aria-label="Kết quả ghép bảng kê">
          <p role="status">
            {daGhi ? (
              <>
                Đã ghi <strong>{kq.da_ghi}</strong> hóa đơn.
              </>
            ) : (
              <>
                Xem trước: <strong>{kq.tong.khop}</strong> khớp, {kq.tong.khong_khop} không khớp,{' '}
                {kq.tong.da_ghi} đã có số, {kq.tong.loi} lỗi. Chưa ghi gì.
              </>
            )}
          </p>
          <Bang
            moTa="Dòng bảng kê"
            toiDa={50}
            rows={kq.dong.map((d) => ({ ...d, goc: d.id, id: String(d.stt) }))}
            cot={[
              { ten: 'Dòng', so: true, o: (d) => doc.soDong[d.stt - 1] ?? d.stt },
              { ten: 'Số hóa đơn', o: (d) => d.so_hd },
              { ten: 'Ngày', o: (d) => ngay(d.ngay) },
              {
                ten: 'Khoản ghép',
                o: (d) =>
                  d.goc && d.loai ? (
                    <Link href={`/${d.loai === 'CN' ? 'receivables' : 'orders'}/${d.goc}`}>
                      {d.loai === 'CN' ? 'Xem công nợ' : 'Xem đơn'}
                    </Link>
                  ) : (
                    '—'
                  ),
              },
              {
                ten: 'Kết quả',
                o: (d) => (
                  <>
                    <Nhan mau={TRANG_THAI_GHEP[d.trang_thai].mau}>
                      {TRANG_THAI_GHEP[d.trang_thai].nhan}
                    </Nhan>
                    {d.ly_do ? ` ${d.ly_do}` : ''}
                  </>
                ),
              },
            ]}
          />
        </section>
      ) : null}
    </div>
  );
}
