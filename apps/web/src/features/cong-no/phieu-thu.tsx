'use client';

/** Tab Phiếu thu (`GET /v1/receipts`, `CN_XEM`): lọc, tổng, phân bổ, xuất Excel. */
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { NutXuat } from '../../components/nut-xuat';
import { Bang, LoiHop, O, OChon, TaiThem, ThanhLoc, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { TabCongNo } from './chung';
import { bangXuatPhieuThu } from './xuat';

const NGUON = [
  { ma: 'cong_no', nhan: 'Thu công nợ' },
  { ma: 'don_hang', nhan: 'Thu đơn hàng' },
];

export function DanhSachPhieuThu() {
  const khach = useSearchParams().get('khach_hang_id') ?? undefined;
  const [q, setQ] = useState('');
  const qTre = useTre(q.trim());
  const [loc, setLoc] = useState({ tu: '', den: '', hinh_thuc: '', nguoi_thu: '', nguon: '' });
  const dat = (k: keyof typeof loc) => (e: { target: { value: string } }) =>
    setLoc((x) => ({ ...x, [k]: e.target.value }));
  const tai = (cursor?: string): Promise<S['ReceiptPage']> =>
    lay(
      api.GET('/v1/receipts', {
        params: {
          query: {
            q: qTre || undefined,
            khach_hang_id: khach,
            tu: loc.tu || undefined,
            den: loc.den || undefined,
            hinh_thuc: loc.hinh_thuc || undefined,
            nguoi_thu: loc.nguoi_thu || undefined,
            nguon: (loc.nguon || undefined) as 'cong_no' | 'don_hang' | undefined,
            cursor,
          },
        },
      }),
    );
  const ds = useInfiniteQuery({
    queryKey: ['receipts', qTre, loc, khach],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (t: S['ReceiptPage']) => t.next_cursor ?? undefined,
    queryFn: ({ pageParam }) => tai(pageParam),
  });
  const rows = ds.data?.pages.flatMap((t) => t.rows) ?? [];
  const tong = ds.data?.pages[0]?.tong;
  return (
    <>
      <TieuDe ten="Phiếu thu" phu="Tiền khách đã trả và khoản được phân bổ vào.">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('phieu-thu'),
            trang: [bangXuatPhieuThu(await layHetTrang(tai))],
          })}
        />
      </TieuDe>
      <TabCongNo />
      <ThanhLoc
        dang={Object.values(loc).filter(Boolean).length}
        tim={<O ten="Tìm phiếu, khách, ghi chú" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        <O ten="Thu từ ngày" type="date" value={loc.tu} onChange={dat('tu')} />
        <O ten="Thu đến ngày" type="date" value={loc.den} onChange={dat('den')} />
        <OChon
          ten="Hình thức"
          trong="Tất cả"
          luaChon={luaChon('HINH_THUC_TT')}
          value={loc.hinh_thuc}
          onChange={dat('hinh_thuc')}
        />
        <ChonNhanVien
          ten="Người thu"
          trong="Tất cả"
          giaTri={loc.nguoi_thu}
          doi={(v) => setLoc((x) => ({ ...x, nguoi_thu: v }))}
        />
        <OChon
          ten="Nguồn"
          trong="Tất cả"
          luaChon={NGUON}
          value={loc.nguon}
          onChange={dat('nguon')}
        />
      </ThanhLoc>
      {khach ? (
        <p className="mo">
          Đang lọc theo một khách. <Link href="/receipts">Bỏ lọc</Link>
        </p>
      ) : null}
      <The ten="Danh sách phiếu thu">
        <LoiHop loi={ds.error} />
        {tong ? (
          <p aria-label="Tổng của bộ lọc">
            <strong>{tong.so_phieu}</strong> phiếu
            {tong.tong_tien === null ? null : (
              <>
                {' '}
                · Tổng thu <strong>{tien(tong.tong_tien)}</strong>
              </>
            )}
          </p>
        ) : null}
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách phiếu thu"
            rows={rows}
            rong="Chưa có phiếu thu."
            cot={[
              { ten: 'Mã', o: (r) => r.code },
              { ten: 'Ngày thu', o: (r) => ngay(r.ngay_tt) },
              {
                ten: 'Khách',
                o: (r) =>
                  r.khach_hang_id ? (
                    <Link href={`/customers/${r.khach_hang_id}`}>
                      {r.ten_khach_hang ?? r.ma_khach_hang}
                    </Link>
                  ) : (
                    '—'
                  ),
              },
              { ten: 'Số tiền', so: true, o: (r) => tien(r.so_tien) },
              { ten: 'Hình thức', o: (r) => nhan('HINH_THUC_TT', r.hinh_thuc) },
              { ten: 'Người thu', o: (r) => r.ten_nguoi_thu ?? '—' },
              {
                ten: 'Phân bổ',
                o: (r) =>
                  r.phan_bo.length ? (
                    r.phan_bo.map((p, i) => (
                      <div key={`${p.code}-${i}`}>
                        {p.cong_no_id ? (
                          <Link href={`/receivables/${p.cong_no_id}`}>{p.code}</Link>
                        ) : (
                          p.code
                        )}
                        {p.ky ? ` (${p.ky})` : ''}: {tien(p.so_tien)}
                      </div>
                    ))
                  ) : r.don_hang_id ? (
                    <Link href={`/orders/${r.don_hang_id}`}>Đơn hàng</Link>
                  ) : (
                    '—'
                  ),
              },
              { ten: 'Ghi chú', o: (r) => r.ghi_chu ?? '—' },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}
