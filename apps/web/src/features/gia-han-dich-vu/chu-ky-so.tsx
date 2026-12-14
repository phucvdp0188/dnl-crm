'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import {
  Bang,
  CacTruong,
  Form,
  LocNhanh,
  LoiHop,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  TaiThem,
  ThanhLoc,
  The,
  TieuDe,
  TrangThai,
  Truong,
  XungDotPhienBan,
  type Cot,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { NhanConLai, NutXoa, TabGiaHan, useQuyenGiaHan } from './chung';
import { ChonDon } from './don';
import { NutLienHe } from './lien-he';
import {
  boTrong,
  dongLichSu,
  nhanTinhTrang,
  rongThanhNull,
  TINH_TRANG_CKS,
  tuCks,
} from './quy-tac';

type Cks = S['DigitalSignature'];
/**
 * `openapi.yaml` thụt lề sai ở `DigitalSignatureDetail` nên kiểu sinh ra thiếu `lich_su`, `chuoi_thay_the`
 * (API vẫn trả). Khai ở đây đến khi phiên API sửa hợp đồng (handover S24).
 */
type ChiTiet = Cks & {
  lich_su: Record<string, unknown>[];
  chuoi_thay_the: {
    id: string;
    code: string;
    vai: 'thay_cho' | 'thay_bang';
    nha_cung_cap: string | null;
    so_serial: string | null;
    tu_ngay: string | null;
    den_ngay: string | null;
  }[];
};
const chiTiet = (p: Promise<unknown>) => p as Promise<ChiTiet>;
type TinhTrang = 'het_han' | 'sap_het_han' | 'con_han';

const TRANG_THAI_SD = [...luaChon('TT_SD_CKS'), { ma: 'tat_ca', nhan: 'Tất cả' }];

function cotCks(coKhach: boolean): Cot<Cks>[] {
  return [
    { ten: 'Mã', o: (r) => <Link href={`/digital-signatures/${r.id}`}>{r.code}</Link> },
    ...(coKhach
      ? [
          {
            ten: 'Khách',
            o: (r: Cks) => (
              <Link href={`/customers/${r.khach_hang_id}`}>
                {r.ten_khach_hang ?? r.khach_hang_code}
              </Link>
            ),
          },
        ]
      : []),
    { ten: 'Nhà cung cấp', o: (r) => r.nha_cung_cap ?? '—' },
    { ten: 'Serial', o: (r) => r.so_serial ?? '—' },
    { ten: 'Gói', o: (r) => nhan('GOI_CKS', r.goi_nam) },
    { ten: 'Hết hạn', o: (r) => ngay(r.den_ngay) },
    { ten: 'Còn lại', o: (r) => <NhanConLai n={r.con_lai} /> },
    {
      ten: 'Tình trạng',
      o: (r) => <TrangThai ma={r.tinh_trang} nhan={nhanTinhTrang(r.tinh_trang)} />,
    },
    { ten: 'Liên hệ', o: (r) => nhan('TT_LH', r.trang_thai_lh) },
  ];
}

export function DanhSachCks() {
  const router = useRouter();
  const quyen = useQuyenGiaHan();
  const [tim, setTim] = useState('');
  const [sd, setSd] = useState('dang_dung');
  const [tinhTrang, setTinhTrang] = useState('');
  const [ncc, setNcc] = useState('');
  const [khach, setKhach] = useState('');
  const q = useTre(tim.trim());
  const nccTre = useTre(ncc.trim());
  const ds = useDanhSach(['digital-signatures', q, sd, tinhTrang, nccTre, khach], (cursor) =>
    lay(
      api.GET('/v1/digital-signatures', {
        params: {
          query: {
            q: q || undefined,
            trang_thai_sd: sd as 'dang_dung',
            tinh_trang: (tinhTrang || undefined) as TinhTrang | undefined,
            nha_cung_cap: nccTre || undefined,
            khach_hang_id: khach || undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe ten="Chữ ký số" phu="Chứng thư số của khách và ngày hết hạn.">
        {quyen.sua ? (
          <>
            <Link className="nut" href="/digital-signatures/review">
              Rà soát hết hạn
            </Link>
            <NutHop nut="Thêm chữ ký số" chinh>
              {(dong) => (
                <FormCks
                  xong={(k) => {
                    dong();
                    router.push(`/digital-signatures/${k.id}`);
                  }}
                />
              )}
            </NutHop>
          </>
        ) : null}
      </TieuDe>
      <TabGiaHan />
      <LocNhanh
        ten="Tình trạng"
        luaChon={[...TINH_TRANG_CKS]}
        value={tinhTrang}
        doi={setTinhTrang}
      />
      <ThanhLoc
        dang={[sd !== 'dang_dung', ncc, khach].filter(Boolean).length}
        tim={
          <O
            ten="Tìm chữ ký số"
            type="search"
            placeholder="Mã, serial, khách, MST"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <OChon
          ten="Trạng thái sử dụng"
          luaChon={TRANG_THAI_SD}
          value={sd}
          onChange={(e) => setSd(e.target.value)}
        />
        <O ten="Nhà cung cấp" value={ncc} onChange={(e) => setNcc(e.target.value)} />
        <ChonKhach giaTri={khach} doi={setKhach} />
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách chữ ký số"
            rong="Không có chữ ký số."
            rows={ds.rows}
            cot={cotCks(true)}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

/** Thẻ trong hồ sơ khách: mọi chữ ký số của khách, kể cả bản đã ngừng, đã thay thế. */
export function TheCksKhach({ khachId }: { khachId: string }) {
  const quyen = useQuyenGiaHan();
  const ds = useDanhSach(['digital-signatures', 'khach', khachId], (cursor) =>
    lay(
      api.GET('/v1/digital-signatures', {
        params: { query: { khach_hang_id: khachId, trang_thai_sd: 'tat_ca', cursor } },
      }),
    ),
  );
  return (
    <The
      ten="Chữ ký số"
      hanhDong={
        quyen.sua ? (
          <NutHop nut="Thêm chữ ký số">
            {(dong) => <FormCks khachId={khachId} xong={dong} />}
          </NutHop>
        ) : null
      }
    >
      <LoiHop loi={ds.error} />
      {ds.isPending ? (
        <p role="status">Đang tải…</p>
      ) : (
        <Bang
          moTa="Chữ ký số của khách"
          rong="Khách chưa có chữ ký số."
          rows={ds.rows}
          cot={cotCks(false)}
        />
      )}
      <TaiThem q={ds} />
    </The>
  );
}

/** Thêm (không có `k`) hoặc sửa một chữ ký số. */
function FormCks({
  k,
  khachId: khachSan,
  xong,
}: {
  k?: ChiTiet;
  khachId?: string;
  xong: (k: ChiTiet) => void;
}) {
  const quyen = useQuyenGiaHan();
  const [goc] = useState(() => tuCks(k));
  const [version, setVersion] = useState(k?.version ?? 0);
  const [v, setV] = useState(goc);
  const [khach, setKhach] = useState(k?.khach_hang_id ?? khachSan ?? '');
  const dat = (ten: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [ten]: e.target.value }));
  const m = useGhi(
    (body: Record<string, unknown>, khoa) =>
      chiTiet(
        k
          ? lay(
              api.PATCH('/v1/digital-signatures/{id}', {
                params: { path: { id: k.id }, header: { 'If-Match': khop(version) } },
                body: body as S['DigitalSignatureUpdate'],
              }),
            )
          : lay(
              api.POST('/v1/digital-signatures', {
                params: { header: { 'Idempotency-Key': khoa } },
                body: body as S['DigitalSignatureCreate'],
              }),
            ),
      ),
    xong,
  );
  function gui() {
    if (!k) return m.mutate({ ...boTrong(rongThanhNull(v)), khach_hang_id: khach });
    const body = thayDoi(rongThanhNull(v), rongThanhNull(goc));
    if (!Object.keys(body).length) return xong(k);
    m.mutate(body);
  }
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={gui}
      phu={
        k ? (
          <XungDotPhienBan
            loi={m.error}
            moi={k.version}
            dangDung={version}
            dung={() => {
              setVersion(k.version);
              m.reset();
            }}
          />
        ) : null
      }
    >
      {!k && !khachSan ? <ChonKhach giaTri={khach} doi={setKhach} required /> : null}
      <O
        ten="Nhà cung cấp"
        required
        maxLength={100}
        value={v.nha_cung_cap}
        onChange={dat('nha_cung_cap')}
      />
      <O
        ten="Tên trên chữ ký số"
        maxLength={300}
        value={v.ten_tren_cks}
        onChange={dat('ten_tren_cks')}
      />
      <O ten="Số serial" maxLength={100} value={v.so_serial} onChange={dat('so_serial')} />
      <OChon
        ten="Gói"
        trong="—"
        luaChon={luaChon('GOI_CKS')}
        value={v.goi_nam}
        onChange={dat('goi_nam')}
      />
      <O ten="Hiệu lực từ" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O
        ten="Hết hạn"
        type="date"
        goiY={
          k
            ? 'Đổi ngày bắt đầu hoặc gói thì tự tính lại, trừ khi bạn sửa ô này.'
            : 'Bỏ trống thì tính từ ngày bắt đầu và gói.'
        }
        value={v.den_ngay}
        onChange={dat('den_ngay')}
      />
      <O
        ten="Người giữ token"
        maxLength={200}
        value={v.nguoi_giu_token}
        onChange={dat('nguoi_giu_token')}
      />
      <O
        ten="Link file chứng thư"
        maxLength={500}
        value={v.file_chung_thu}
        onChange={dat('file_chung_thu')}
      />
      {quyen.don ? (
        <ChonDon
          khachId={khach}
          giaTri={v.don_hang_id}
          doi={(id) => setV((x) => ({ ...x, don_hang_id: id }))}
        />
      ) : null}
      <OVan ten="Ghi chú" maxLength={2000} value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

function FormGiaHanCks({ k, xong }: { k: ChiTiet; xong: () => void }) {
  const router = useRouter();
  const [version] = useState(k.version);
  const [v, setV] = useState({
    cach: 'cung',
    goi_nam: k.goi_nam ?? 'nam_1',
    tu_ngay: '',
    den_ngay: '',
    so_serial: '',
    nha_cung_cap: '',
    ghi_chu: '',
  });
  const [noiKhac, setNoiKhac] = useState(false);
  const dat = (ten: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [ten]: e.target.value }));
  const m = useGhi(
    (body: S['DigitalSignatureRenew'], khoa) =>
      chiTiet(
        lay(
          api.POST('/v1/digital-signatures/{id}:renew', {
            params: {
              path: { id: k.id },
              header: { 'If-Match': khop(version), 'Idempotency-Key': khoa },
            },
            body,
          }),
        ),
      ),
    (kq) => {
      xong();
      if (kq.id !== k.id) router.push(`/digital-signatures/${kq.id}`);
    },
  );
  const tuMacDinh = k.den_ngay && k.den_ngay >= homNay() ? 'ngày sau hạn hiện tại' : 'hôm nay';
  return (
    <Form
      nut="Gia hạn"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          ...boTrong(rongThanhNull(v)),
          cach: v.cach as 'cung' | 'moi',
          ...(noiKhac ? { noi_khac: true } : {}),
        } as S['DigitalSignatureRenew'])
      }
    >
      <OChon
        ten="Cách gia hạn"
        luaChon={[
          { ma: 'cung', nhan: 'Cùng chứng thư (ghi đè hạn)' },
          { ma: 'moi', nhan: 'Cấp chứng thư mới (bản này thành Đã thay thế)' },
        ]}
        value={v.cach}
        onChange={dat('cach')}
      />
      <OChon ten="Gói" luaChon={luaChon('GOI_CKS')} value={v.goi_nam} onChange={dat('goi_nam')} />
      <O
        ten="Hiệu lực từ"
        type="date"
        goiY={`Bỏ trống: ${tuMacDinh}.`}
        value={v.tu_ngay}
        onChange={dat('tu_ngay')}
      />
      <O
        ten="Hết hạn mới"
        type="date"
        goiY="Bỏ trống thì tính từ ngày bắt đầu và gói."
        value={v.den_ngay}
        onChange={dat('den_ngay')}
      />
      <O ten="Số serial mới" maxLength={100} value={v.so_serial} onChange={dat('so_serial')} />
      <O
        ten="Nhà cung cấp mới"
        maxLength={100}
        goiY="Bỏ trống nếu không đổi."
        value={v.nha_cung_cap}
        onChange={dat('nha_cung_cap')}
      />
      <label className="rong">
        <input type="checkbox" checked={noiKhac} onChange={(e) => setNoiKhac(e.target.checked)} />{' '}
        Khách tự gia hạn ở nơi khác
      </label>
      <OVan ten="Ghi chú" maxLength={300} value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

function FormNgung({ k, xong }: { k: ChiTiet; xong: () => void }) {
  const [version] = useState(k.version);
  const [lyDo, setLyDo] = useState('');
  const [ngayNgung, setNgayNgung] = useState(homNay());
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['DigitalSignatureStop'], khoa) =>
      lay(
        api.POST('/v1/digital-signatures/{id}:stop', {
          params: {
            path: { id: k.id },
            header: { 'If-Match': khop(version), 'Idempotency-Key': khoa },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Ngừng sử dụng"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        // API trả câu chung "Dữ liệu không hợp lệ: ly_do." nên kiểm ở đây (handover S24).
        const ly_do = lyDo.trim();
        setLoiWeb(ly_do ? null : new Error('Chọn lý do ngừng sử dụng.'));
        if (ly_do) m.mutate({ ly_do, ngay: ngayNgung || null });
      }}
    >
      <p className="mo rong">Việc nhắc đang mở của chữ ký số này sẽ bị hủy.</p>
      <O ten="Lý do ngừng" maxLength={200} value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
      <O
        ten="Ngày ngừng"
        type="date"
        value={ngayNgung}
        onChange={(e) => setNgayNgung(e.target.value)}
      />
    </Form>
  );
}

function FormDungLai({ k, xong }: { k: ChiTiet; xong: () => void }) {
  const [version] = useState(k.version);
  const m = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/digital-signatures/{id}:resume', {
          params: {
            path: { id: k.id },
            header: { 'If-Match': khop(version), 'Idempotency-Key': khoa },
          },
        }),
      ),
    xong,
  );
  return (
    <Form nut="Dùng lại" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      <p className="rong">Chuyển {k.code} về Đang dùng.</p>
      <p className="mo rong">
        Trạng thái liên hệ giữ nguyên. Nếu đang là &quot;Không gia hạn&quot;, hãy bấm Liên hệ và đặt
        lại để hệ thống còn nhắc hạn.
      </p>
    </Form>
  );
}

export function ChiTietCks({ id }: { id: string }) {
  const quyen = useQuyenGiaHan();
  const q = useQuery({
    queryKey: ['digital-signatures', id],
    queryFn: () =>
      chiTiet(lay(api.GET('/v1/digital-signatures/{id}', { params: { path: { id } } }))),
  });
  return (
    <Tai q={q}>
      {(k) => (
        <>
          <TieuDe ten={`Chữ ký số ${k.code}`} phu={k.ten_khach_hang ?? undefined}>
            {quyen.lienHe && k.trang_thai_sd !== 'da_thay_the' ? (
              <NutLienHe muc={{ loai: 'cks', id: k.id, version: k.version }} ten={k.code} />
            ) : null}
            {quyen.sua && k.trang_thai_sd !== 'da_thay_the' ? (
              <>
                <NutHop nut="Sửa" ten="Sửa chữ ký số">
                  {(dong) => <FormCks k={k} xong={dong} />}
                </NutHop>
                <NutHop nut="Gia hạn" ten="Gia hạn chữ ký số" chinh>
                  {(dong) => <FormGiaHanCks k={k} xong={dong} />}
                </NutHop>
                {k.trang_thai_sd === 'ngung_su_dung' ? (
                  <NutHop nut="Dùng lại" ten="Dùng lại chữ ký số">
                    {(dong) => <FormDungLai k={k} xong={dong} />}
                  </NutHop>
                ) : (
                  <NutHop nut="Ngừng sử dụng" ten="Ngừng sử dụng chữ ký số">
                    {(dong) => <FormNgung k={k} xong={dong} />}
                  </NutHop>
                )}
              </>
            ) : null}
            {quyen.sua ? (
              <NutXoa
                ten="Xóa chữ ký số"
                cau={`Xóa ${k.code}? Việc nhắc đang mở sẽ bị hủy.`}
                ve="/digital-signatures"
                xoa={() =>
                  lay(
                    api.DELETE('/v1/digital-signatures/{id}', {
                      params: { path: { id: k.id }, header: { 'If-Match': khop(k.version) } },
                    }),
                  )
                }
              />
            ) : null}
          </TieuDe>
          {k.trang_thai_sd === 'da_thay_the' ? (
            <p className="bao canh" role="note">
              Chữ ký số này đã được thay bằng bản khác nên không sửa hay gia hạn được.
              {k.thay_bang_id ? (
                <>
                  {' '}
                  <Link href={`/digital-signatures/${k.thay_bang_id}`}>Mở bản mới</Link>
                </>
              ) : null}
            </p>
          ) : null}
          <The ten="Thông tin">
            <p>
              <TrangThai ma={k.tinh_trang} nhan={nhanTinhTrang(k.tinh_trang)} />{' '}
              <NhanConLai n={k.con_lai} />
            </p>
            <CacTruong>
              <Truong ten="Khách hàng">
                <Link href={`/customers/${k.khach_hang_id}`}>
                  {k.ten_khach_hang ?? k.khach_hang_code}
                </Link>
              </Truong>
              <Truong ten="Nhà cung cấp">{k.nha_cung_cap}</Truong>
              <Truong ten="Tên trên chữ ký số">{k.ten_tren_cks}</Truong>
              <Truong ten="Số serial">{k.so_serial}</Truong>
              <Truong ten="Gói">{nhan('GOI_CKS', k.goi_nam)}</Truong>
              <Truong ten="Hiệu lực từ">{ngay(k.tu_ngay)}</Truong>
              <Truong ten="Hết hạn">{ngay(k.den_ngay)}</Truong>
              <Truong ten="Người giữ token">{k.nguoi_giu_token}</Truong>
              <Truong ten="Link file chứng thư">{k.file_chung_thu}</Truong>
              <Truong ten="Liên hệ">{nhan('TT_LH', k.trang_thai_lh)}</Truong>
              <Truong ten="Liên hệ gần nhất">
                {k.lan_nhac_cuoi
                  ? [thoiDiem(k.lan_nhac_cuoi), k.kenh_nhac_cuoi].filter(Boolean).join(' · ')
                  : null}
              </Truong>
              {k.trang_thai_sd !== 'dang_dung' ? (
                <>
                  <Truong ten="Ngày ngừng">{ngay(k.ngay_ngung)}</Truong>
                  <Truong ten="Lý do ngừng">{k.ly_do_ngung}</Truong>
                </>
              ) : null}
              {k.don_hang_id && quyen.don ? (
                <Truong ten="Đơn hàng">
                  <Link href={`/orders/${k.don_hang_id}`}>Xem đơn hàng</Link>
                </Truong>
              ) : null}
              <Truong ten="Ghi chú">
                {k.ghi_chu ? <span className="giu-dong">{k.ghi_chu}</span> : null}
              </Truong>
            </CacTruong>
          </The>
          <The ten="Lịch sử gia hạn">
            <Bang
              moTa="Lịch sử gia hạn"
              rong="Chưa gia hạn lần nào."
              rows={k.lich_su.map((m, i) => ({ ...dongLichSu(m), id: String(i) })).reverse()}
              cot={[
                { ten: 'Ngày ghi', o: (m) => ngay(m.luc) },
                { ten: 'Cách', o: (m) => m.nguon || '—' },
                { ten: 'Từ ngày', o: (m) => ngay(m.tu) },
                { ten: 'Đến ngày', o: (m) => ngay(m.den) },
                { ten: 'Serial', o: (m) => m.serial || '—' },
                { ten: 'Người ghi', o: (m) => m.nguoi || '—' },
                { ten: 'Ghi chú', o: (m) => m.ghi_chu || '—' },
              ]}
            />
          </The>
          {k.chuoi_thay_the.length ? (
            <The ten="Bản liên quan">
              <Bang
                moTa="Các bản thay thế liên quan"
                rows={k.chuoi_thay_the}
                cot={[
                  {
                    ten: 'Mã',
                    o: (r) => <Link href={`/digital-signatures/${r.id}`}>{r.code}</Link>,
                  },
                  { ten: 'Quan hệ', o: (r) => (r.vai === 'thay_cho' ? 'Bản cũ' : 'Bản mới') },
                  { ten: 'Nhà cung cấp', o: (r) => r.nha_cung_cap ?? '—' },
                  { ten: 'Serial', o: (r) => r.so_serial ?? '—' },
                  { ten: 'Từ ngày', o: (r) => ngay(r.tu_ngay) },
                  { ten: 'Đến ngày', o: (r) => ngay(r.den_ngay) },
                ]}
              />
            </The>
          ) : null}
        </>
      )}
    </Tai>
  );
}
