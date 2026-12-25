'use client';

/** Sổ thu chi (`/v1/cash-entries`, `CN_XEM`; lập, sửa, hủy cần `DT_QL`). */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  HopThoai,
  LocNhanh,
  LoiHop,
  O,
  OChon,
  SoChinh,
  TaiThem,
  ThanhLoc,
  The,
  TieuDe,
  Nhan,
  ThongBaoTot,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { ChiTietPhieu } from './chi-tiet';
import { FormLapPhieu, useKhoanMuc } from './form';
import type { DoiTuong } from './quy-tac';
import { bangXuatThuChi } from './xuat';

const LOC_TRONG = { tu: '', den: '', hinh_thuc: '', doi_tuong: '', khoan_muc: '' };

export function SoThuChi() {
  const coQuyen = useQuyen();
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  const [loai, setLoai] = useState('');
  const [loc, setLoc] = useState(LOC_TRONG);
  const dat = (k: keyof typeof loc) => (e: { target: { value: string } }) =>
    setLoc((x) => ({ ...x, [k]: e.target.value }));
  const km = useKhoanMuc();
  const [xem, setXem] = useState<{ id: string; moiLap?: boolean } | null>(null);
  const [lap, setLap] = useState(false);
  const [daHuy, setDaHuy] = useState('');
  const tai = (cursor?: string): Promise<S['CashEntryList']> =>
    lay(
      api.GET('/v1/cash-entries', {
        params: {
          query: {
            q: q || undefined,
            loai: (loai || undefined) as 'thu' | 'chi' | undefined,
            doi_tuong: (loc.doi_tuong || undefined) as DoiTuong | undefined,
            hinh_thuc: (loc.hinh_thuc || undefined) as 'chuyen_khoan' | 'tien_mat' | undefined,
            khoan_muc: loc.khoan_muc || undefined,
            tu: loc.tu || undefined,
            den: loc.den || undefined,
            cursor,
          },
        },
      }),
    );
  const ds = useInfiniteQuery({
    queryKey: ['cash-entries', 'so', q, loai, loc],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (t: S['CashEntryList']) => t.next_cursor ?? undefined,
    queryFn: ({ pageParam }) => tai(pageParam),
  });
  const rows = ds.data?.pages.flatMap((t) => t.rows) ?? [];
  const tong = ds.data?.pages[0]?.tong;
  return (
    <>
      <TieuDe ten="Sổ thu chi" phu="Mọi khoản tiền vào, ra. Mỗi khoản chỉ ghi một lần.">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('so-thu-chi'),
            trang: [bangXuatThuChi(await layHetTrang(tai))],
          })}
        />
        {coQuyen('DT_QL') ? (
          <button type="button" className="chinh" onClick={() => setLap(true)}>
            Lập phiếu
          </button>
        ) : null}
      </TieuDe>
      {daHuy ? <ThongBaoTot>Đã hủy phiếu {daHuy}.</ThongBaoTot> : null}
      <LocNhanh ten="Loại phiếu" luaChon={luaChon('LOAI_TC')} value={loai} doi={setLoai} />
      <ThanhLoc
        dang={Object.values(loc).filter(Boolean).length}
        tim={
          <O
            ten="Tìm phiếu"
            type="search"
            placeholder="Mã, nội dung, đối tượng, đơn"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <O ten="Từ ngày" type="date" value={loc.tu} onChange={dat('tu')} />
        <O ten="Đến ngày" type="date" value={loc.den} onChange={dat('den')} />
        <OChon
          ten="Đối tượng"
          trong="Tất cả"
          luaChon={luaChon('DOI_TUONG_TC')}
          value={loc.doi_tuong}
          onChange={dat('doi_tuong')}
        />
        <OChon
          ten="Khoản mục"
          trong="Tất cả"
          luaChon={km.map((k) => ({ ma: k, nhan: k }))}
          value={loc.khoan_muc}
          onChange={dat('khoan_muc')}
        />
        <OChon
          ten="Hình thức"
          trong="Tất cả"
          luaChon={luaChon('HINH_THUC_TT')}
          value={loc.hinh_thuc}
          onChange={dat('hinh_thuc')}
        />
      </ThanhLoc>
      <LoiHop loi={ds.error} />
      {tong && tong.thu !== null && tong.chi !== null && tong.ton !== null ? (
        <SoChinh
          ds={[
            { ten: 'Thu', gia_tri: tien(tong.thu) },
            { ten: 'Chi', gia_tri: tien(tong.chi) },
            { ten: 'Tồn (thu − chi)', gia_tri: tien(tong.ton), mau: tong.ton < 0 ? 'xau' : 'tot' },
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
            <p className="mo">{tong?.so_phieu ?? 0} phiếu</p>
            <Bang
              moTa="Sổ thu chi"
              rows={rows}
              rong="Không có phiếu nào khớp bộ lọc."
              cot={[
                {
                  ten: 'Mã',
                  o: (r) => (
                    <button type="button" className="lien-ket" onClick={() => setXem({ id: r.id })}>
                      {r.code}
                    </button>
                  ),
                },
                { ten: 'Ngày', o: (r) => ngay(r.ngay_tt) },
                {
                  ten: 'Loại',
                  o: (r) => (
                    <Nhan mau={r.loai === 'thu' ? 'tot' : 'canh'}>{nhan('LOAI_TC', r.loai)}</Nhan>
                  ),
                },
                { ten: 'Số tiền', so: true, o: (r) => tien(r.so_tien) },
                { ten: 'Đối tượng', o: (r) => r.ten_doi_tuong ?? '—' },
                { ten: 'Khoản mục', o: (r) => r.khoan_muc ?? r.nhan_nguon ?? '—' },
                { ten: 'Nội dung', o: (r) => r.ghi_chu ?? '—' },
              ]}
            />
            <TaiThem q={ds} />
          </>
        ) : null}
      </The>
      <HopThoai ten="Lập phiếu thu, chi" mo={lap} dong={() => setLap(false)}>
        <FormLapPhieu
          xong={(p) => {
            setLap(false);
            setDaHuy('');
            setXem({ id: p.id, moiLap: true });
          }}
        />
      </HopThoai>
      <HopThoai
        ten={`Phiếu ${rows.find((r) => r.id === xem?.id)?.code ?? ''}`.trim()}
        mo={!!xem}
        dong={() => setXem(null)}
      >
        {xem ? (
          <ChiTietPhieu
            key={xem.id}
            id={xem.id}
            moiLap={xem.moiLap}
            daHuy={(code) => {
              setXem(null);
              setDaHuy(code);
            }}
          />
        ) : null}
      </HopThoai>
    </>
  );
}
