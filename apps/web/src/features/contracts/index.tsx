'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { CacTruong, Tai, The, TieuDe, TrangThai, Truong } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, nhan, tien } from '../../lib/dinh-dang';

/** Chỉ xem: sửa, kích hoạt, thanh lý hợp đồng chưa nằm trong web pilot. */
export function ChiTietHopDong({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['contracts', id],
    queryFn: () => lay(api.GET('/v1/contracts/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(h) => (
        <>
          <TieuDe ten={`Hợp đồng ${h.so_hd ?? h.code}`} phu={h.code} />
          <The ten="Thông tin">
            <p>
              <TrangThai ma={h.trang_thai} nhan={nhan('TT_HD', h.trang_thai)} />
            </p>
            <CacTruong>
              <Truong ten="Khách hàng">
                {h.khach_hang_id ? (
                  <Link href={`/customers/${h.khach_hang_id}`}>{h.ten_khach_hang}</Link>
                ) : null}
              </Truong>
              <Truong ten="Loại">{nhan('LOAI_HD', h.loai_hd)}</Truong>
              <Truong ten="Ngày ký">{ngay(h.ngay_ky)}</Truong>
              <Truong ten="Từ ngày">{ngay(h.tu_ngay)}</Truong>
              <Truong ten="Đến ngày">{ngay(h.den_ngay)}</Truong>
              <Truong ten="Giá trị">{tien(h.gia_tri)}</Truong>
              {h.bao_gia_id ? (
                <Truong ten="Báo giá">
                  <Link href={`/quotes/${h.bao_gia_id}`}>Xem báo giá</Link>
                </Truong>
              ) : null}
              {h.don_hang_id ? (
                <Truong ten="Đơn hàng">
                  <Link href={`/orders/${h.don_hang_id}`}>Xem đơn hàng</Link>
                </Truong>
              ) : null}
              <Truong ten="Ghi chú">{h.ghi_chu}</Truong>
            </CacTruong>
          </The>
        </>
      )}
    </Tai>
  );
}
