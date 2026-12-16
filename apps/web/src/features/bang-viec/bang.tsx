'use client';

/** Bảng việc tháng của một nhân viên: số tổng, điểm, việc cần làm, ma trận khách × cột. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { NutXuat } from '../../components/nut-xuat';
import { Bang, CacTruong, Nhan, O, OChon, Tai, The, TieuDe, Truong } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonThang, kyNay, TabBangViec, useThamSo } from './chung';
import { tenTepXuat } from '../../lib/xuat';
import { HopDuyet } from './duyet';
import { LuoiGon } from './luoi-gon';
import {
  chiTietO,
  diemSo,
  LOAI_KHACH,
  LOC_MA_TRAN_TRONG,
  locMaTran,
  moTaLoc,
  nhanO,
  O_BANG,
  tenKy,
  tenPhan,
  TRANG_THAI_LOC,
  type KieuXem,
  type LocMaTran,
} from './quy-tac';
import { bangXuatBangViec } from './xuat';

type BangThang = S['WorkBoard'];
type Cot = BangThang['cot'][number];

function Diem({ d }: { d: S['DiemBangViecThang'] }) {
  return (
    <The ten="Điểm tháng">
      <p>
        <strong className="diem-lon">{diemSo(d.diem)}</strong>{' '}
        {d.xep_loai ? <Nhan mau="chinh">Xếp loại {d.xep_loai}</Nhan> : null}{' '}
        {d.tam_tinh ? (
          <Nhan mau="canh">Tạm tính</Nhan>
        ) : (
          <Nhan mau="tot">Đã chốt {thoiDiem(d.chot_luc)}</Nhan>
        )}
      </p>
      <Bang
        moTa="Điểm theo nhóm việc"
        rows={d.nhom}
        cot={[
          { ten: 'Nhóm việc', o: (g) => g.ten },
          { ten: 'Trọng số', o: (g) => diemSo(g.w_thuc), so: true },
          { ten: 'Xong', o: (g) => `${g.xong}/${g.tong}`, so: true },
          { ten: 'Trễ', o: (g) => g.fail, so: true },
          { ten: 'Điểm', o: (g) => diemSo(g.diem), so: true },
        ]}
      />
      <CacTruong>
        <Truong ten="Điểm chất lượng">{diemSo(d.chat_luong)}</Truong>
        {d.quan_ly?.map((p) => (
          <Truong key={p.phan} ten={`${tenPhan(p.phan)} (${diemSo(p.w_thuc)}%)`}>
            {diemSo(p.diem)}
          </Truong>
        ))}
      </CacTruong>
    </The>
  );
}

function ONoiDung({ o }: { o: S['OBangViec'] }) {
  return (
    <>
      <span>{nhanO(o)}</span>
      {chiTietO(o).length ? <small>{chiTietO(o).join(' · ')}</small> : null}
    </>
  );
}

function OMaTran({
  o,
  cot,
  khach,
  ky,
  mo,
}: {
  o: S['OBangViec'] | undefined;
  cot: Cot;
  khach: { id: string; ten: string };
  ky: string;
  mo: (viecId: string) => void;
}) {
  if (!o || o.st === 'na') return <span className="mo">—</span>;
  const lop = `o-bv mau-${O_BANG[o.st].mau}`;
  const noi = `${khach.ten}, ${cot.ten}`;
  if (o.viec_id) {
    return (
      <button type="button" className={lop} onClick={() => mo(o.viec_id!)}>
        <span className="an">{noi}: </span>
        <ONoiDung o={o} />
      </button>
    );
  }
  if (cot.loai === 'ct') {
    return (
      <Link className={lop} href={`/document-checklists?khach_hang_id=${khach.id}`}>
        <span className="an">
          {noi} {tenKy(ky)}:{' '}
        </span>
        <ONoiDung o={o} />
      </Link>
    );
  }
  return (
    <div className={lop}>
      <ONoiDung o={o} />
    </div>
  );
}

/** Chưa chọn kiểu xem thì màn hẹp mở lưới gọn, như bản cũ trên điện thoại (`AppBangViec.html`). */
const HEP = '(max-width: 760px)';
const useManHep = () =>
  useSyncExternalStore(
    (doi) => {
      const m = window.matchMedia(HEP);
      m.addEventListener('change', doi);
      return () => m.removeEventListener('change', doi);
    },
    () => window.matchMedia(HEP).matches,
    () => false,
  );

const CAC_KIEU: { ma: KieuXem; nhan: string }[] = [
  { ma: 'ma-tran', nhan: 'Ma trận' },
  { ma: 'gon', nhan: 'Lưới gọn' },
];

function MaTran({
  d,
  mo,
  loc,
  datLoc,
  kieu,
  datKieu,
}: {
  kieu: KieuXem;
  datKieu: (k: KieuXem) => void;
  d: BangThang;
  mo: (viecId: string) => void;
  loc: LocMaTran;
  datLoc: (v: LocMaTran) => void;
}) {
  if (!d.hang.length) return <p className="mo">Không có khách đang hợp tác trong tháng này.</p>;
  const hang = locMaTran(d.hang, loc);
  const dangLoc = !!(loc.q || loc.st || loc.loai);
  const nhom = d.nhom
    .map((g) => ({ ...g, cot: d.cot.filter((c) => c.nhom === g.id) }))
    .filter((g) => g.cot.length);
  const cot = nhom.flatMap((g) => g.cot);
  const boLoc = (
    <>
      <p className="chi-in">
        {[
          `${d.ten_nhan_vien ?? ''} · tháng ${tenKy(d.ky)}`,
          moTaLoc(loc),
          `${hang.length}/${d.hang.length} khách`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <div className="tab" role="group" aria-label="Kiểu xem">
        {CAC_KIEU.map((k) => (
          <button
            key={k.ma}
            type="button"
            aria-pressed={kieu === k.ma}
            onClick={() => datKieu(k.ma)}
          >
            {k.nhan}
          </button>
        ))}
      </div>
      <div className="loc">
        <O
          ten="Tìm khách"
          type="search"
          placeholder="Mã hoặc tên"
          value={loc.q}
          onChange={(e) => datLoc({ ...loc, q: e.target.value })}
        />
        <OChon
          ten="Trạng thái ô"
          trong="Tất cả"
          luaChon={TRANG_THAI_LOC.map((ma) => ({ ma, nhan: O_BANG[ma].nhan }))}
          value={loc.st}
          onChange={(e) => datLoc({ ...loc, st: e.target.value })}
        />
        <OChon
          ten="Loại khách"
          trong="Tất cả"
          luaChon={Object.entries(LOAI_KHACH).map(([ma, nhan]) => ({ ma, nhan }))}
          value={loc.loai}
          onChange={(e) => datLoc({ ...loc, loai: e.target.value })}
        />
      </div>
      {dangLoc ? (
        <p className="mo" role="status">
          Đang hiện {hang.length}/{d.hang.length} khách. Số trên đầu cột tính cho cả bảng.
        </p>
      ) : null}
    </>
  );
  if (!hang.length) {
    return (
      <>
        {boLoc}
        <p className="mo">Không có khách nào khớp bộ lọc.</p>
      </>
    );
  }
  if (kieu === 'gon') {
    return (
      <>
        {boLoc}
        <LuoiGon
          hang={hang}
          nhom={nhom}
          moTa={`Lưới gọn tháng ${tenKy(d.ky)} theo khách hàng`}
          veO={(h, c, dong) => (
            <OMaTran
              o={h.o[c.id]}
              cot={c}
              khach={{ id: h.khach_hang_id, ten: h.ten_khach_hang }}
              ky={d.ky}
              mo={(id) => {
                dong();
                mo(id);
              }}
            />
          )}
        />
      </>
    );
  }
  return (
    <>
      {boLoc}
      {/* Vùng cuộn ngang phải tới được bằng bàn phím. */}
      <div className="bang-khung" role="region" aria-label="Ma trận khách và việc" tabIndex={0}>
        <table className="ma-tran">
          <caption className="an">Việc tháng {tenKy(d.ky)} theo khách hàng</caption>
          <thead>
            <tr>
              <th scope="col" rowSpan={2} className="khach">
                Khách hàng
              </th>
              {nhom.map((g) => (
                <th key={g.id} scope="colgroup" colSpan={g.cot.length}>
                  {g.ten}
                </th>
              ))}
            </tr>
            <tr>
              {cot.map((c) => (
                <th key={c.id} scope="col">
                  {c.ten}
                  <small className="mo">
                    {d.tong_cot[c.id]?.xong ?? 0}/{d.tong_cot[c.id]?.tong ?? 0}
                  </small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hang.map((h) => (
              <tr key={h.khach_hang_id}>
                <th scope="row" className="khach">
                  <Link href={`/customers/${h.khach_hang_id}`}>{h.ten_khach_hang}</Link>
                  <small className="mo">
                    {h.ma_khach_hang} · xong {h.xong}/{h.tong}
                  </small>
                </th>
                {cot.map((c) => (
                  <td key={c.id}>
                    <OMaTran
                      o={h.o[c.id]}
                      cot={c}
                      khach={{ id: h.khach_hang_id, ten: h.ten_khach_hang }}
                      ky={d.ky}
                      mo={mo}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function NoiDung({
  d,
  loc,
  datLoc,
  kieu,
  datKieu,
}: {
  d: BangThang;
  loc: LocMaTran;
  datLoc: (v: LocMaTran) => void;
  kieu: KieuXem;
  datKieu: (k: KieuXem) => void;
}) {
  const [viec, setViec] = useState<string | null>(null);
  const coQuyen = useQuyen();
  const tenCot = (id: string) => d.cot.find((c) => c.id === id)?.ten ?? 'Việc khác';
  const t = d.tong;
  const nutViec = (id: string | null, ma: string | null | undefined) =>
    id ? (
      <button type="button" className="nut-viec" onClick={() => setViec(id)}>
        Mở {ma}
      </button>
    ) : null;
  return (
    <>
      {coQuyen('BV_DUYET') && d.cho_duyet ? (
        <p className="bao" role="note">
          <Link href="/work-board/review">{d.cho_duyet} việc đang chờ bạn duyệt</Link>
        </p>
      ) : null}
      <The ten="Tổng hợp">
        <CacTruong>
          <Truong ten="Đầu việc">{t.viec}</Truong>
          <Truong ten="Đã xong">{t.xong}</Truong>
          <Truong ten="Xong đúng hạn">{t.dung_han}</Truong>
          <Truong ten="Đang làm">{t.dang_lam}</Truong>
          <Truong ten="Quá hạn">{t.qua_han}</Truong>
          <Truong ten="Tỷ lệ đúng hạn">{t.ty_le === null ? '—' : `${t.ty_le}%`}</Truong>
        </CacTruong>
      </The>
      <div className="hai-cot">
        <Diem d={d.diem} />
        <The ten="Việc cần làm ngay">
          <Bang
            moTa="Việc cần làm ngay"
            rong="Không có việc quá hạn, sắp tới hạn hay bị trả lại."
            rows={d.can_lam.map((x, i) => ({ ...x, id: `${i}` }))}
            cot={[
              { ten: 'Khách', o: (x) => x.ten_khach_hang ?? '—' },
              { ten: 'Việc', o: (x) => tenCot(x.cot) },
              {
                ten: 'Trạng thái',
                o: (x) => <Nhan mau={O_BANG[x.st].mau}>{O_BANG[x.st].nhan}</Nhan>,
              },
              { ten: '', o: (x) => nutViec(x.viec_id, x.ma_viec) },
            ]}
          />
        </The>
      </div>
      <The ten="Ma trận tháng">
        <MaTran d={d} mo={setViec} loc={loc} datLoc={datLoc} kieu={kieu} datKieu={datKieu} />
      </The>
      {d.khac.length ? (
        <The ten="Việc ở khách người khác phụ trách">
          <Bang
            moTa="Việc ở khách người khác phụ trách"
            rows={d.khac.map((o, i) => ({ ...o, id: `${i}` }))}
            cot={[
              { ten: 'Khách', o: (o) => o.ten_khach_hang ?? '—' },
              { ten: 'Việc', o: (o) => tenCot(o.cot) },
              {
                ten: 'Trạng thái',
                o: (o) => <Nhan mau={O_BANG[o.st].mau}>{nhanO(o)}</Nhan>,
              },
              { ten: 'Chi tiết', o: (o) => chiTietO(o).join(' · ') },
              { ten: '', o: (o) => nutViec(o.viec_id, o.ma_viec) },
            ]}
          />
        </The>
      ) : null}
      <HopDuyet viecId={viec} dong={() => setViec(null)} />
    </>
  );
}

export function TrangBangViec() {
  const me = useMe();
  const coQuyen = useQuyen();
  const { ky, nhanVien, xem, dat } = useThamSo();
  const hep = useManHep();
  const kieu = xem || (hep ? 'gon' : 'ma-tran');
  const thang = ky || kyNay();
  const xemNguoiKhac = coQuyen('BV_XEMNHOM');
  const nv = nhanVien === me.id ? '' : nhanVien;
  // Giữ bộ lọc ma trận khi đổi tháng hoặc người xem.
  const [loc, setLoc] = useState(LOC_MA_TRAN_TRONG);
  const q = useQuery({
    queryKey: ['work-board', thang, nv],
    queryFn: () =>
      lay(
        api.GET('/v1/work-board', {
          params: { query: { ky: thang, nhan_vien_id: nv || undefined } },
        }),
      ),
  });
  return (
    <>
      <TieuDe
        ten="Bảng việc tháng"
        phu={q.data ? `${q.data.ten_nhan_vien ?? ''} · tháng ${tenKy(thang)}` : undefined}
      >
        {q.data ? (
          <button type="button" onClick={() => window.print()}>
            In
          </button>
        ) : null}
        {q.data ? (
          <NutXuat
            dung={async () => ({
              tep: tenTepXuat('bang-viec'),
              trang: bangXuatBangViec(q.data, loc),
            })}
          />
        ) : null}
      </TieuDe>
      <TabBangViec ky={ky} />
      <div className="loc">
        <ChonThang ky={thang} doi={(v) => dat({ ky: v })} />
        {xemNguoiKhac ? (
          <ChonNhanVien
            ten="Nhân viên"
            trong="Của tôi"
            giaTri={nv}
            doi={(v) => dat({ nhan_vien_id: v })}
          />
        ) : null}
      </div>
      <Tai q={q}>
        {(d) => (
          <NoiDung d={d} loc={loc} datLoc={setLoc} kieu={kieu} datKieu={(k) => dat({ xem: k })} />
        )}
      </Tai>
    </>
  );
}
