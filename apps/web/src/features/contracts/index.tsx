'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { DsTep, PhienBan } from '../../components/tep';
import { CacTruong, NutHop, Tai, The, TieuDe, TrangThai, Truong } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, nhan, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import { FormSuaHopDong, FormThanhLy, XacNhanKichHoat } from './hanh-dong';
import { coTheKichHoat, coTheSua, coTheThanhLy } from './quy-tac';

/** Xem, sửa, kích hoạt, thanh lý (HD_SUA). Hợp đồng tạo từ báo giá hoặc đơn, không tạo tay. */
export function ChiTietHopDong({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['contracts', id],
    queryFn: () => lay(api.GET('/v1/contracts/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(h) => (
        <>
          <TieuDe ten={`Hợp đồng ${h.so_hd ?? h.code}`} phu={h.code}>
            {coQuyen('HD_SUA') && coTheSua(h.trang_thai) ? (
              <NutHop nut="Sửa" ten="Sửa hợp đồng">
                {(dong) => <FormSuaHopDong h={h} xong={dong} />}
              </NutHop>
            ) : null}
            {coQuyen('HD_SUA') && coTheKichHoat(h.trang_thai) ? (
              <NutHop nut="Kích hoạt" ten="Kích hoạt hợp đồng" chinh>
                {(dong) => <XacNhanKichHoat h={h} xong={dong} />}
              </NutHop>
            ) : null}
            {coQuyen('HD_SUA') && coTheThanhLy(h.trang_thai) ? (
              <NutHop nut="Thanh lý" ten="Thanh lý hợp đồng" nguyHiem>
                {(dong) => <FormThanhLy h={h} xong={dong} />}
              </NutHop>
            ) : null}
          </TieuDe>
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
              <Truong ten="Link file">
                {h.link_file ? (
                  <DsTep loai="hop_dong" doiTuongId={h.id} ds={[h.link_file]} />
                ) : null}
              </Truong>
              <Truong ten="Link bản đã ký">
                {h.link_ban_ky ? (
                  <DsTep loai="hop_dong" doiTuongId={h.id} ds={[h.link_ban_ky]} />
                ) : null}
              </Truong>
              <Truong ten="File đã tải lên">
                <PhienBan
                  ten={h.so_hd ?? h.code}
                  loai="hop_dong"
                  doiTuongId={h.id}
                  dangDung={h.link_ban_ky ? [h.link_ban_ky] : []}
                />
              </Truong>
              {h.trang_thai === 'thanh_ly' ? (
                <>
                  <Truong ten="Ngày thanh lý">{ngay(h.ngay_thanh_ly)}</Truong>
                  <Truong ten="Lý do thanh lý">{h.ly_do_thanh_ly}</Truong>
                </>
              ) : null}
              <Truong ten="Ghi chú">{h.ghi_chu}</Truong>
            </CacTruong>
          </The>
        </>
      )}
    </Tai>
  );
}
