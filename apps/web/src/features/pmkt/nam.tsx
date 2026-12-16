'use client';

/** Tab Năm: khách × 12 tháng, tổng đúng/trễ/trả lại/tồn và bốn mục cuối năm. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { O, OChon, Tai, The, ThanhLoc } from '../../components/ui';
import { api, lay } from '../../lib/api';
import type { S } from '../../lib/kieu';
import { kyNay, useThamSo } from '../bang-viec/chung';
import { HopDuyet } from '../bang-viec/duyet';
import { O_THANG, tenKy } from '../bang-viec/quy-tac';
import { HopLichSu, XuatVaIn, type OLichSu } from './chung';
import { CUOI_NAM, KY_HIEU_THANG, locKhach, luaChonNhanVien } from './quy-tac';
import { bangNam } from './xuat';

type CuoiNam = { st: 'done' | 'over' | 'doing' } | null;

function MucCuoiNam({ x, href }: { x: CuoiNam; href?: string }) {
  if (!x) return <>–</>;
  return href ? <Link href={href}>{CUOI_NAM[x.st]}</Link> : <>{CUOI_NAM[x.st]}</>;
}

function BangNam({ d }: { d: S['AccountingEntryYearly'] }) {
  const [loc, setLoc] = useState({ q: '', nv: '' });
  const [viec, setViec] = useState<string | null>(null);
  const [lichSu, setLichSu] = useState<OLichSu | null>(null);
  const rows = locKhach(d.rows, loc, (r) => r.nv_phu_trach);
  return (
    <>
      <ThanhLoc
        dang={loc.nv ? 1 : 0}
        tim={
          <O
            ten="Tìm khách"
            type="search"
            value={loc.q}
            onChange={(e) => setLoc({ ...loc, q: e.target.value })}
          />
        }
      >
        <OChon
          ten="Nhân viên phụ trách"
          trong="Tất cả"
          luaChon={luaChonNhanVien(d.rows, (r) => [r.nv_phu_trach, r.ten_nv_phu_trach])}
          value={loc.nv}
          onChange={(e) => setLoc({ ...loc, nv: e.target.value })}
        />
      </ThanhLoc>
      <XuatVaIn man="nhap-lieu-nam" trang={() => bangNam(d.nam, rows)} />
      <p className="chi-in">
        Nhập liệu năm {d.nam} · {rows.length}/{d.rows.length} khách
      </p>
      <p className="mo">
        {(Object.keys(KY_HIEU_THANG) as (keyof typeof KY_HIEU_THANG)[])
          .map((st) => `${KY_HIEU_THANG[st]} ${O_THANG[st].nhan}`)
          .join(' · ')}
      </p>
      <The>
        {rows.length ? (
          <div className="bang-khung" tabIndex={0} role="region" aria-label="Bảng nhập liệu năm">
            <table className="luoi-gon">
              <caption className="an">Nhập liệu năm {d.nam}</caption>
              <thead>
                <tr>
                  <th scope="col" className="khach">
                    Khách
                  </th>
                  {Array.from({ length: 12 }, (_, i) => (
                    <th key={i} scope="col">
                      T{i + 1}
                    </th>
                  ))}
                  {[
                    'Đúng',
                    'Trễ',
                    'Trả lại',
                    'Tồn',
                    'Khóa đến',
                    'Kết xuất',
                    'BCTC',
                    'TNDN',
                    'TNCN',
                  ].map((t) => (
                    <th key={t} scope="col">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.khach_hang_id}>
                    <th scope="row" className="khach">
                      <Link href={`/customers/${r.khach_hang_id}`}>{r.ten_khach_hang}</Link>
                      <small className="mo">{r.ma_khach_hang}</small>
                    </th>
                    {r.thang.map((o) => {
                      const nhan = `T${Number(o.ky.slice(5))}: ${O_THANG[o.st].nhan}`;
                      const lop = `o-gon mau-${O_THANG[o.st].mau}`;
                      return (
                        <td key={o.ky}>
                          {o.st === 'none' ? (
                            <span className="mo">–</span>
                          ) : (
                            <button
                              type="button"
                              className={lop}
                              title={nhan}
                              onClick={() =>
                                o.viec_id
                                  ? setViec(o.viec_id)
                                  : setLichSu({
                                      khachId: r.khach_hang_id,
                                      ten: r.ten_khach_hang,
                                      ky: o.ky,
                                    })
                              }
                            >
                              <span aria-hidden="true">{KY_HIEU_THANG[o.st]}</span>
                              <span className="an">{nhan}</span>
                            </button>
                          )}
                        </td>
                      );
                    })}
                    <td>{r.tong.dung}</td>
                    <td>{r.tong.tre}</td>
                    <td>{r.tong.tra_lai}</td>
                    <td>{r.tong.ton}</td>
                    <td>{r.khoa_den ? tenKy(r.khoa_den) : '–'}</td>
                    <td>
                      <MucCuoiNam x={r.cuoi_nam.ket_xuat} />
                    </td>
                    {[r.cuoi_nam.bctc, r.cuoi_nam.tndn, r.cuoi_nam.tncn].map((x, i) => (
                      <td key={i}>
                        <MucCuoiNam x={x} href={x ? `/reports/${x.bao_cao_id}` : undefined} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mo">Không có khách nào khớp bộ lọc.</p>
        )}
      </The>
      <HopDuyet viecId={viec} dong={() => setViec(null)} />
      <HopLichSu o={lichSu} dong={() => setLichSu(null)} />
    </>
  );
}

export function TabNam() {
  const { dat } = useThamSo();
  const namNay = Number(kyNay().slice(0, 4));
  const tho = Number(useSearchParams().get('nam'));
  const nam = tho >= 2000 && tho <= 2100 ? tho : namNay;
  const q = useQuery({
    queryKey: ['accounting-entry', 'yearly', nam],
    queryFn: () => lay(api.GET('/v1/accounting-entry/yearly', { params: { query: { nam } } })),
  });
  return (
    <>
      <div className="loc">
        <OChon
          ten="Năm"
          luaChon={[...new Set([nam, namNay + 1, namNay, namNay - 1, namNay - 2])]
            .sort((a, b) => b - a)
            .map((n) => ({ ma: String(n), nhan: String(n) }))}
          value={String(nam)}
          onChange={(e) => dat({ nam: e.target.value })}
        />
      </div>
      <Tai q={q}>{(d) => <BangNam key={d.nam} d={d} />}</Tai>
    </>
  );
}
