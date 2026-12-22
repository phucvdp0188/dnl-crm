'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  Bang,
  LoiHop,
  Tai,
  TaiThem,
  The,
  TieuDe,
  TrangThai,
  LocNhanh,
  O,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useDanhSach, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NutXuatCsv } from '../../components/nut-xuat-csv';
import { FormBaoGia } from './form';

type TrangThaiBg = NonNullable<S['Quote']['trang_thai']>;

export function DanhSachBaoGia() {
  const coQuyen = useQuyen();
  const [tt, setTt] = useState(useSearchParams().get('trang_thai') ?? '');
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  const ds = useDanhSach(['quotes', q, tt], (cursor) =>
    lay(
      api.GET('/v1/quotes', {
        params: {
          query: {
            q: q || undefined,
            trang_thai: (tt || undefined) as TrangThaiBg | undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe
        ten="Báo giá"
        phu="Bản cũ khi sửa theo yêu cầu khách ở trạng thái Thay thế (lọc để xem)."
      >
        <NutXuatCsv
          duong="/v1/quotes:export"
          tep="bao-gia"
          loc={{ q: q || undefined, trang_thai: tt }}
        />
        {coQuyen('HD_SUA') ? (
          <Link className="nut chinh" href="/quotes/new">
            Soạn báo giá
          </Link>
        ) : null}
      </TieuDe>
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_BG')} value={tt} doi={setTt} />
      <div className="loc">
        <O
          ten="Tìm báo giá"
          type="search"
          placeholder="Mã, tên khách hoặc MST"
          value={tim}
          onChange={(e) => setTim(e.target.value)}
        />
      </div>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách báo giá"
            rows={ds.rows}
            cot={[
              { ten: 'Mã', o: (r) => <Link href={`/quotes/${r.id}`}>{r.code}</Link> },
              { ten: 'Khách', o: (r) => r.ten_khach ?? '—' },
              { ten: 'Ngày lập', o: (r) => ngay(r.ngay_lap) },
              { ten: 'Hiệu lực đến', o: (r) => ngay(r.hieu_luc_den) },
              {
                ten: 'Trạng thái',
                o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_BG', r.trang_thai)} />,
              },
              { ten: 'Tổng tiền', so: true, o: (r) => tien(r.tong_tien) },
              { ten: 'Người lập', o: (r) => r.ten_nguoi_lap ?? '—' },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

export function SoanBaoGia() {
  const router = useRouter();
  const sp = useSearchParams();
  const coHoiId = sp.get('co_hoi_id') ?? undefined;
  const khachHangId = sp.get('khach_hang_id') ?? '';
  const coHoi = useQuery({
    queryKey: ['leads', coHoiId],
    queryFn: () => lay(api.GET('/v1/leads/{id}', { params: { path: { id: coHoiId! } } })),
    enabled: !!coHoiId,
  });
  const form = (d?: S['LeadDetail']) => (
    <FormBaoGia
      coHoiId={coHoiId}
      khachHangId={khachHangId || d?.co_hoi.khach_hang_id || ''}
      goiY={
        d && !d.co_hoi.khach_hang_id
          ? {
              ten_khach: d.co_hoi.ten_dn_moi ?? d.lien_he?.ho_ten ?? '',
              nguoi_lien_he: d.lien_he?.ho_ten ?? '',
              sdt: d.lien_he?.sdt ?? '',
              email: d.lien_he?.email ?? '',
            }
          : undefined
      }
      xong={(b) => router.replace(`/quotes/${b.id}`)}
    />
  );
  return (
    <>
      <TieuDe
        ten="Soạn báo giá"
        phu={coHoi.data ? `Cho cơ hội ${coHoi.data.co_hoi.code}` : undefined}
      />
      <The>{coHoiId ? <Tai q={coHoi}>{form}</Tai> : form()}</The>
    </>
  );
}
