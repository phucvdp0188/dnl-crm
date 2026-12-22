'use client';

/** Danh sách nhắc gia hạn gom chữ ký số và dịch vụ (`/v1/renewals`, `GH_XEM`). */
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  LocNhanh,
  LoiHop,
  NutHop,
  O,
  OChon,
  TaiThem,
  ThanhLoc,
  The,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { NhanConLai, TabGiaHan, useQuyenGiaHan } from './chung';
import { FormGuiEmail, TOI_DA_GUI } from './gui-email';
import { NutLienHe } from './lien-he';
import { LOAI_GIA_HAN, NHOM_HAN } from './quy-tac';
import { bangXuatGiaHan } from './xuat';

/** `het` là chỉ mục đã hết hạn (`chi_het`), còn lại là số ngày tối đa. */
const KHOANG = [
  { ma: '7', nhan: '7 ngày' },
  { ma: '15', nhan: '15 ngày' },
  { ma: '30', nhan: '30 ngày' },
  { ma: '60', nhan: '60 ngày' },
  { ma: '90', nhan: '90 ngày' },
  { ma: 'het', nhan: 'Đã hết hạn' },
];

const TRANG_THAI_LH = [{ ma: 'chua', nhan: 'Chưa xử lý xong' }, ...luaChon('TT_LH')];

export function SapDenHan() {
  const quyen = useQuyenGiaHan();
  const [khoang, setKhoang] = useState('60');
  const [tim, setTim] = useState('');
  const [loai, setLoai] = useState('');
  const [tt, setTt] = useState('');
  const [nv, setNv] = useState('');
  const [ncc, setNcc] = useState('');
  const [boHet, setBoHet] = useState(false);
  const q = useTre(tim.trim());
  const nccTre = useTre(ncc.trim());
  const loc = {
    ...(khoang === 'het'
      ? { chi_het: 'true' as const }
      : { days: Number(khoang), bo_het: boHet ? ('true' as const) : undefined }),
    q: q || undefined,
    loai: (loai || undefined) as 'cks' | 'dv' | undefined,
    trang_thai_lh: (tt || undefined) as 'chua' | S['RenewalItem']['trang_thai_lh'] | undefined,
    nv: nv || undefined,
    nha_cung_cap: nccTre || undefined,
  };
  const tai = (cursor?: number) =>
    lay(api.GET('/v1/renewals', { params: { query: { ...loc, cursor } } }));
  // Cursor của danh sách gom là vị trí (số), khác các danh sách dùng mã.
  const ds = useInfiniteQuery({
    queryKey: ['renewals', loc],
    queryFn: ({ pageParam }) => tai(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (t) => t.next_cursor ?? undefined,
  });
  const dau = ds.data?.pages[0];
  const rows = ds.data?.pages.flatMap((t) => t.rows) ?? [];
  // Đổi bộ lọc thì bỏ chọn: không gửi cho dòng đang khuất khỏi màn hình.
  const [chon, setChon] = useState<Map<string, S['RenewalItem']>>(new Map());
  const khoaLoc = JSON.stringify(loc);
  const [locChon, setLocChon] = useState(khoaLoc);
  if (locChon !== khoaLoc) {
    setLocChon(khoaLoc);
    setChon(new Map());
  }
  const doiChon = (r: S['RenewalItem']) =>
    setChon((x) => {
      const y = new Map(x);
      if (!y.delete(r.id) && y.size < TOI_DA_GUI) y.set(r.id, r);
      return y;
    });
  const xuat = () =>
    layHetTrang<S['RenewalItem']>(async (c) => {
      const t = await tai(c === undefined ? undefined : Number(c));
      return { rows: t.rows, next_cursor: t.next_cursor === null ? null : String(t.next_cursor) };
    });
  return (
    <>
      <TieuDe ten="Gia hạn dịch vụ" phu="Chữ ký số và dịch vụ có thời hạn sắp đến hạn.">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('sap-den-han'),
            trang: [bangXuatGiaHan(await xuat())],
          })}
        />
      </TieuDe>
      <TabGiaHan />
      <LocNhanh ten="Đến hạn trong" tatCa={false} luaChon={KHOANG} value={khoang} doi={setKhoang} />
      <ThanhLoc
        dang={[loai, tt, nv, ncc, boHet && khoang !== 'het'].filter(Boolean).length}
        tim={
          <O
            ten="Tìm"
            type="search"
            placeholder="Khách, MST, SĐT, serial, dịch vụ"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <OChon
          ten="Loại"
          trong="Tất cả"
          luaChon={LOAI_GIA_HAN}
          value={loai}
          onChange={(e) => setLoai(e.target.value)}
        />
        <OChon
          ten="Trạng thái liên hệ"
          trong="Tất cả"
          luaChon={TRANG_THAI_LH}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
        <ChonNhanVien ten="NV phụ trách" trong="Tất cả" giaTri={nv} doi={setNv} />
        <O ten="Nhà cung cấp" value={ncc} onChange={(e) => setNcc(e.target.value)} />
        {khoang !== 'het' ? (
          <label>
            <input type="checkbox" checked={boHet} onChange={(e) => setBoHet(e.target.checked)} />{' '}
            Ẩn mục đã quá hạn
          </label>
        ) : null}
      </ThanhLoc>
      {dau ? (
        <ul className="dem-nhom" aria-label="Số mục theo thời hạn">
          {NHOM_HAN.map((n) => (
            <li key={n.ma}>
              <strong>{dau.thong_ke[n.ma]}</strong>
              <span>{n.nhan}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <>
            <p className="mo">{dau?.tong ?? 0} mục.</p>
            {quyen.lienHe && (rows.length || chon.size) ? (
              <div className="nhom-nut">
                <button
                  type="button"
                  onClick={() => setChon(new Map(rows.slice(0, TOI_DA_GUI).map((r) => [r.id, r])))}
                >
                  Chọn các dòng đang hiện
                </button>
                {chon.size ? (
                  <>
                    <button type="button" onClick={() => setChon(new Map())}>
                      Bỏ chọn
                    </button>
                    <NutHop nut={`Gửi email (${chon.size})`} ten="Gửi email nhắc gia hạn" chinh>
                      {(dong) => (
                        <FormGuiEmail
                          muc={[...chon.values()]}
                          xong={() => {
                            setChon(new Map());
                            dong();
                          }}
                        />
                      )}
                    </NutHop>
                  </>
                ) : null}
              </div>
            ) : null}
            <Bang
              moTa="Danh sách sắp đến hạn"
              rong="Không có mục nào đến hạn."
              rows={rows}
              cot={[
                ...(quyen.lienHe
                  ? [
                      {
                        ten: 'Chọn',
                        o: (r: S['RenewalItem']) => (
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${r.code}`}
                            checked={chon.has(r.id)}
                            onChange={() => doiChon(r)}
                          />
                        ),
                      },
                    ]
                  : []),
                {
                  ten: 'Dịch vụ',
                  o: (r) => (
                    <Link
                      href={`/${r.loai === 'cks' ? 'digital-signatures' : 'term-services'}/${r.id}`}
                    >
                      {r.ten_dv ?? r.code}
                    </Link>
                  ),
                },
                {
                  ten: 'Khách',
                  o: (r) => (
                    <Link href={`/customers/${r.khach_hang_id}`}>
                      {r.ten_khach_hang ?? r.khach_hang_code}
                    </Link>
                  ),
                },
                {
                  ten: 'Liên hệ khách',
                  o: (r) => [r.nguoi_lien_he, r.sdt].filter(Boolean).join(' · ') || '—',
                },
                { ten: 'Hết hạn', o: (r) => ngay(r.den_ngay) },
                { ten: 'Còn lại', o: (r) => <NhanConLai n={r.con_lai} /> },
                { ten: 'Trạng thái liên hệ', o: (r) => nhan('TT_LH', r.trang_thai_lh) },
                { ten: 'NV phụ trách', o: (r) => r.ten_nv_phu_trach ?? '—' },
                ...(quyen.lienHe
                  ? [
                      {
                        ten: 'Thao tác',
                        o: (r: S['RenewalItem']) => <NutLienHe muc={r} ten={r.code} />,
                      },
                    ]
                  : []),
              ]}
            />
          </>
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}
