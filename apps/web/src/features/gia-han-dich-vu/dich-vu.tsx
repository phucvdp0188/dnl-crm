'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonDoiTac, ChonKhach } from '../../components/chon';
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
import { luaChon, ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useDichVu, useGhi, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { NhanConLai, NutXoa, TabGiaHan, useQuyenGiaHan } from './chung';
import { ChonDon } from './don';
import { NutLienHe } from './lien-he';
import { boTrong, rongThanhNull, tenDichVuCoHan, tuDv } from './quy-tac';

type Dv = S['TermService'];

function cotDv(coKhach: boolean): Cot<Dv>[] {
  return [
    { ten: 'Mã', o: (r) => <Link href={`/term-services/${r.id}`}>{r.code}</Link> },
    { ten: 'Dịch vụ', o: (r) => tenDichVuCoHan(r) },
    ...(coKhach
      ? [
          {
            ten: 'Khách',
            o: (r: Dv) => (
              <Link href={`/customers/${r.khach_hang_id}`}>
                {r.ten_khach_hang ?? r.khach_hang_code}
              </Link>
            ),
          },
        ]
      : []),
    { ten: 'Nhà cung cấp', o: (r) => r.nha_cung_cap ?? '—' },
    { ten: 'Hết hạn', o: (r) => ngay(r.den_ngay) },
    { ten: 'Còn lại', o: (r) => <NhanConLai n={r.con_lai} /> },
    {
      ten: 'Trạng thái',
      o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_DVCH', r.trang_thai)} />,
    },
    { ten: 'Liên hệ', o: (r) => nhan('TT_LH', r.trang_thai_lh) },
  ];
}

export function DanhSachDv() {
  const router = useRouter();
  const quyen = useQuyenGiaHan();
  const [tim, setTim] = useState('');
  const [tt, setTt] = useState('');
  const [khach, setKhach] = useState('');
  const q = useTre(tim.trim());
  const ds = useDanhSach(['term-services', q, tt, khach], (cursor) =>
    lay(
      api.GET('/v1/term-services', {
        params: {
          query: {
            q: q || undefined,
            trang_thai: (tt || undefined) as Dv['trang_thai'] | undefined,
            khach_hang_id: khach || undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe ten="Dịch vụ có thời hạn" phu="Phần mềm, tên miền và dịch vụ khác có ngày hết hạn.">
        {quyen.sua ? (
          <NutHop nut="Thêm dịch vụ" ten="Thêm dịch vụ có thời hạn" chinh>
            {(dong) => (
              <FormDv
                xong={(d) => {
                  dong();
                  router.push(`/term-services/${d.id}`);
                }}
              />
            )}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabGiaHan />
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_DVCH')} value={tt} doi={setTt} />
      <ThanhLoc
        dang={khach ? 1 : 0}
        tim={
          <O
            ten="Tìm dịch vụ"
            type="search"
            placeholder="Mã, tên, serial, khách, MST"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <ChonKhach giaTri={khach} doi={setKhach} />
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách dịch vụ có thời hạn"
            rong="Không có dịch vụ."
            rows={ds.rows}
            cot={cotDv(true)}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

/** Thẻ trong hồ sơ khách. */
export function TheDvKhach({ khachId }: { khachId: string }) {
  const quyen = useQuyenGiaHan();
  const ds = useDanhSach(['term-services', 'khach', khachId], (cursor) =>
    lay(api.GET('/v1/term-services', { params: { query: { khach_hang_id: khachId, cursor } } })),
  );
  return (
    <The
      ten="Dịch vụ có thời hạn"
      hanhDong={
        quyen.sua ? (
          <NutHop nut="Thêm dịch vụ" ten="Thêm dịch vụ có thời hạn">
            {(dong) => <FormDv khachId={khachId} xong={dong} />}
          </NutHop>
        ) : null
      }
    >
      <LoiHop loi={ds.error} />
      {ds.isPending ? (
        <p role="status">Đang tải…</p>
      ) : (
        <Bang
          moTa="Dịch vụ có thời hạn của khách"
          rong="Khách chưa có dịch vụ có thời hạn."
          rows={ds.rows}
          cot={cotDv(false)}
        />
      )}
      <TaiThem q={ds} />
    </The>
  );
}

/** Thêm (không có `d`) hoặc sửa một dịch vụ có thời hạn. */
function FormDv({
  d,
  khachId: khachSan,
  xong,
}: {
  d?: Dv;
  khachId?: string;
  xong: (d: Dv) => void;
}) {
  const quyen = useQuyenGiaHan();
  const danhMuc = useDichVu();
  const [goc] = useState(() => tuDv(d));
  const [version, setVersion] = useState(d?.version ?? 0);
  const [v, setV] = useState(goc);
  const [khach, setKhach] = useState(d?.khach_hang_id ?? khachSan ?? '');
  const dat = (ten: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [ten]: e.target.value }));
  const maDv = danhMuc.map((s) => ({ ma: s.ma_dv, nhan: `${s.ma_dv} · ${s.ten_dv}` }));
  // Mã ngoài danh mục (dữ liệu cũ) vẫn giữ được.
  if (v.ma_dv && !maDv.some((l) => l.ma === v.ma_dv)) maDv.unshift({ ma: v.ma_dv, nhan: v.ma_dv });
  const m = useGhi(
    (body: Record<string, unknown>, khoa) =>
      d
        ? lay(
            api.PATCH('/v1/term-services/{id}', {
              params: { path: { id: d.id }, header: { 'If-Match': khop(version) } },
              body: body as S['TermServiceUpdate'],
            }),
          )
        : lay(
            api.POST('/v1/term-services', {
              params: { header: { 'Idempotency-Key': khoa } },
              body: body as S['TermServiceCreate'],
            }),
          ),
    xong,
  );
  function gui() {
    if (!d) return m.mutate({ ...boTrong(rongThanhNull(v)), khach_hang_id: khach });
    const body = thayDoi(rongThanhNull(v), rongThanhNull(goc));
    if (!Object.keys(body).length) return xong(d);
    m.mutate(body);
  }
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={gui}
      phu={
        d ? (
          <XungDotPhienBan
            loi={m.error}
            moi={d.version}
            dangDung={version}
            dung={() => {
              setVersion(d.version);
              m.reset();
            }}
          />
        ) : null
      }
    >
      {!d && !khachSan ? <ChonKhach giaTri={khach} doi={setKhach} required /> : null}
      <OChon ten="Mã dịch vụ" trong="—" luaChon={maDv} value={v.ma_dv} onChange={dat('ma_dv')} />
      <O
        ten="Tên dịch vụ"
        maxLength={300}
        goiY="Bỏ trống thì lấy tên theo mã dịch vụ."
        value={v.ten_dv}
        onChange={dat('ten_dv')}
      />
      <O ten="Nhà cung cấp" maxLength={100} value={v.nha_cung_cap} onChange={dat('nha_cung_cap')} />
      {quyen.doiTac ? (
        <ChonDoiTac
          giaTri={v.doi_tac_code}
          doi={(ma) => setV((x) => ({ ...x, doi_tac_code: ma }))}
        />
      ) : null}
      <O ten="Số serial" maxLength={100} value={v.so_serial} onChange={dat('so_serial')} />
      <O ten="Từ ngày" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Hết hạn" type="date" required value={v.den_ngay} onChange={dat('den_ngay')} />
      <OChon
        ten="Trạng thái"
        luaChon={luaChon('TT_DVCH')}
        value={v.trang_thai}
        onChange={dat('trang_thai')}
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

export function ChiTietDv({ id }: { id: string }) {
  const quyen = useQuyenGiaHan();
  const q = useQuery({
    queryKey: ['term-services', id],
    queryFn: () => lay(api.GET('/v1/term-services/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          <TieuDe ten={tenDichVuCoHan(d)} phu={`${d.code} · ${d.ten_khach_hang ?? ''}`}>
            {quyen.lienHe ? (
              <NutLienHe muc={{ loai: 'dv', id: d.id, version: d.version }} ten={d.code} />
            ) : null}
            {quyen.sua ? (
              <>
                <NutHop nut="Sửa" ten="Sửa dịch vụ" chinh>
                  {(dong) => <FormDv d={d} xong={dong} />}
                </NutHop>
                <NutXoa
                  ten="Xóa dịch vụ"
                  cau={`Xóa ${d.code}? Việc nhắc đang mở sẽ bị hủy.`}
                  ve="/term-services"
                  xoa={() =>
                    lay(
                      api.DELETE('/v1/term-services/{id}', {
                        params: { path: { id: d.id }, header: { 'If-Match': khop(d.version) } },
                      }),
                    )
                  }
                />
              </>
            ) : null}
          </TieuDe>
          <The ten="Thông tin">
            <p>
              <TrangThai ma={d.trang_thai} nhan={nhan('TT_DVCH', d.trang_thai)} />{' '}
              <NhanConLai n={d.con_lai} />
            </p>
            <CacTruong>
              <Truong ten="Khách hàng">
                <Link href={`/customers/${d.khach_hang_id}`}>
                  {d.ten_khach_hang ?? d.khach_hang_code}
                </Link>
              </Truong>
              <Truong ten="Mã dịch vụ">{d.ma_dv}</Truong>
              <Truong ten="Nhà cung cấp">{d.nha_cung_cap}</Truong>
              {quyen.doiTac ? <Truong ten="Mã đối tác">{d.doi_tac_code}</Truong> : null}
              <Truong ten="Số serial">{d.so_serial}</Truong>
              <Truong ten="Từ ngày">{ngay(d.tu_ngay)}</Truong>
              <Truong ten="Hết hạn">{ngay(d.den_ngay)}</Truong>
              <Truong ten="Liên hệ">{nhan('TT_LH', d.trang_thai_lh)}</Truong>
              <Truong ten="Liên hệ gần nhất">
                {d.lan_nhac_cuoi
                  ? [thoiDiem(d.lan_nhac_cuoi), d.kenh_nhac_cuoi].filter(Boolean).join(' · ')
                  : null}
              </Truong>
              {d.don_hang_id && quyen.don ? (
                <Truong ten="Đơn hàng">
                  <Link href={`/orders/${d.don_hang_id}`}>Xem đơn hàng</Link>
                </Truong>
              ) : null}
              <Truong ten="Ghi chú">
                {d.ghi_chu ? <span className="giu-dong">{d.ghi_chu}</span> : null}
              </Truong>
            </CacTruong>
          </The>
        </>
      )}
    </Tai>
  );
}
