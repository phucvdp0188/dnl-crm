'use client';

/** Đề xuất nội bộ: các hộp việc, lọc, lập phiếu (`/v1/requests`). */
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  HopThoai,
  LocNhanh,
  LoiHop,
  Nhan,
  O,
  OChon,
  SoChinh,
  Tai,
  TaiThem,
  ThanhLoc,
  The,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem, tien } from '../../lib/dinh-dang';
import { useMe, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { FormDeXuat } from './form';
import { cacHop, NHOM_LOAI, TRANG_THAI, type Hop, type TrangThaiDx } from './quy-tac';
import { bangXuatDeXuat } from './xuat';

const LOC_TRONG = { trang_thai: '', loai_id: '', nguoi_tao: '', tu: '', den: '' };

export function useLoaiDeXuat() {
  return useQuery({
    queryKey: ['request-types'],
    queryFn: () => lay(api.GET('/v1/request-types')),
  });
}

/** Chọn loại rồi điền biểu mẫu của loại đó. */
function LapDeXuat({ xong }: { xong: (p: S['InternalRequest']) => void }) {
  const q = useLoaiDeXuat();
  const [chon, setChon] = useState<string | null>(null);
  return (
    <Tai q={q}>
      {({ rows }) => {
        const dung = rows.filter((l) => l.kich_hoat);
        const loai = dung.find((l) => l.id === chon);
        if (loai) {
          return (
            <>
              <button type="button" onClick={() => setChon(null)}>
                ← Chọn loại khác
              </button>
              <h3>
                {loai.icon} {loai.ten_loai}
              </h3>
              {loai.mo_ta ? <p className="mo">{loai.mo_ta}</p> : null}
              <FormDeXuat key={loai.id} loai={loai} xong={xong} />
            </>
          );
        }
        if (!dung.length) return <p className="mo">Chưa có loại đề xuất nào đang dùng.</p>;
        return (
          <ul className="ds" aria-label="Loại đề xuất">
            {dung.map((l) => (
              <li key={l.id}>
                <button type="button" className="lien-ket" onClick={() => setChon(l.id)}>
                  {l.icon} {l.ten_loai}
                </button>
                <div className="mo">
                  {NHOM_LOAI[l.nhom]}
                  {l.mo_ta ? ` · ${l.mo_ta}` : ''}
                </div>
              </li>
            ))}
          </ul>
        );
      }}
    </Tai>
  );
}

export function DanhSachDeXuat() {
  const me = useMe();
  const router = useRouter();
  const [hop, setHop] = useState<Hop | ''>('');
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  const [loc, setLoc] = useState(LOC_TRONG);
  const [lap, setLap] = useState(false);
  const dat = (k: keyof typeof loc) => (e: { target: { value: string } }) =>
    setLoc((x) => ({ ...x, [k]: e.target.value }));
  const loai = useLoaiDeXuat();
  const tai = (cursor?: string): Promise<S['InternalRequestList']> =>
    lay(
      api.GET('/v1/requests', {
        params: {
          query: {
            hop: hop || undefined,
            q: q || undefined,
            trang_thai: (loc.trang_thai || undefined) as TrangThaiDx | undefined,
            loai_id: loc.loai_id || undefined,
            nguoi_tao: loc.nguoi_tao || undefined,
            tu: loc.tu || undefined,
            den: loc.den || undefined,
            cursor,
          },
        },
      }),
    );
  const ds = useInfiniteQuery({
    queryKey: ['requests', 'ds', hop, q, loc],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (t: S['InternalRequestList']) => t.next_cursor ?? undefined,
    queryFn: ({ pageParam }) => tai(pageParam),
    placeholderData: keepPreviousData,
  });
  const rows = ds.data?.pages.flatMap((t) => t.rows) ?? [];
  const dau = ds.data?.pages[0];
  const dangXem = hop || dau?.hop || 'gui';

  return (
    <>
      <TieuDe ten="Đề xuất nội bộ" phu="Nghỉ phép, tạm ứng, chi hộ, mua sắm và các đề xuất khác.">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('de-xuat'),
            trang: [bangXuatDeXuat(await layHetTrang(tai))],
          })}
        />
        {me.permissions.includes('DX_TAO') ? (
          <button type="button" className="chinh" onClick={() => setLap(true)}>
            Lập đề xuất
          </button>
        ) : null}
      </TieuDe>
      <LocNhanh
        ten="Hộp đề xuất"
        tatCa={false}
        luaChon={cacHop(me.permissions).map((h) => ({
          ma: h.ma,
          nhan: dau ? `${h.ten} (${dau.dem[h.ma]})` : h.ten,
        }))}
        value={dangXem}
        doi={(ma) => setHop(ma as Hop)}
      />
      <ThanhLoc
        dang={Object.values(loc).filter(Boolean).length}
        tim={
          <O
            ten="Tìm đề xuất"
            type="search"
            placeholder="Mã, tiêu đề, người gửi, khách"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <OChon
          ten="Loại"
          trong="Tất cả"
          luaChon={(loai.data?.rows ?? []).map((l) => ({ ma: l.id, nhan: l.ten_loai }))}
          value={loc.loai_id}
          onChange={dat('loai_id')}
        />
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={Object.entries(TRANG_THAI).map(([ma, t]) => ({ ma, nhan: t.nhan }))}
          value={loc.trang_thai}
          onChange={dat('trang_thai')}
        />
        <ChonNhanVien
          ten="Người đề xuất"
          trong="Tất cả"
          giaTri={loc.nguoi_tao}
          doi={(v) => setLoc((x) => ({ ...x, nguoi_tao: v }))}
        />
        <O ten="Từ ngày gửi" type="date" value={loc.tu} onChange={dat('tu')} />
        <O ten="Đến ngày gửi" type="date" value={loc.den} onChange={dat('den')} />
      </ThanhLoc>
      <LoiHop loi={ds.error} />
      {dau ? (
        <SoChinh
          ds={[
            { ten: 'Số đề xuất', gia_tri: dau.tong.so_de_xuat },
            { ten: 'Tổng tiền', gia_tri: tien(dau.tong.so_tien) },
          ]}
        />
      ) : null}
      <The>
        {ds.isPending ? (
          <p className="mo" role="status">
            Đang tải…
          </p>
        ) : ds.data ? (
          <>
            <Bang
              moTa="Danh sách đề xuất"
              rows={rows}
              rong="Không có đề xuất nào trong hộp này."
              cot={[
                { ten: 'Mã', o: (r) => <Link href={`/requests/${r.id}`}>{r.code}</Link> },
                { ten: 'Đề xuất', o: (r) => r.tieu_de },
                { ten: 'Loại', o: (r) => `${r.icon ?? ''} ${r.ten_loai}`.trim() },
                { ten: 'Người đề xuất', o: (r) => r.ten_nguoi_tao ?? '—' },
                { ten: 'Ngày gửi', o: (r) => thoiDiem(r.ngay_gui) },
                { ten: 'Số tiền', so: true, o: (r) => (r.so_tien ? tien(r.so_tien) : '—') },
                {
                  ten: 'Trạng thái',
                  o: (r) => (
                    <Nhan mau={TRANG_THAI[r.trang_thai].mau}>{TRANG_THAI[r.trang_thai].nhan}</Nhan>
                  ),
                },
                { ten: 'Đang chờ', o: (r) => r.ten_nguoi_duyet.join(', ') || '—' },
              ]}
            />
            <TaiThem q={ds} />
          </>
        ) : null}
      </The>
      <HopThoai ten="Lập đề xuất" mo={lap} dong={() => setLap(false)}>
        <LapDeXuat xong={(p) => router.push(`/requests/${p.id}?moi=1`)} />
      </HopThoai>
    </>
  );
}
