'use client';

/** Chi phí và hiệu quả ZNS (`/v1/zns/report`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Bang, SoChinh, Tai, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { nhan } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabZns } from './chung';
import { dong } from './quy-tac';

function NoiDung() {
  const coQuyen = useQuyen();
  const xemCd = coQuyen('ZNS_CD') || coQuyen('ZNS_DUYET');
  const q = useQuery({
    queryKey: ['zns', 'bao-cao'],
    queryFn: () => lay(api.GET('/v1/zns/report')),
  });
  return (
    <>
      <TieuDe ten="Chi phí ZNS" phu="Tiền đã chi trong tháng và kết quả từng chiến dịch." />
      <TabZns />
      <Tai q={q}>
        {(r) => (
          <>
            <SoChinh
              ds={[
                {
                  ten: 'Đã chi tháng này',
                  gia_tri: `${dong(r.da_dung.thang)} / ${dong(r.ngan_sach)}`,
                },
                { ten: 'Chiến dịch', gia_tri: dong(r.da_dung.chien_dich) },
                { ten: 'Tự động', gia_tri: dong(r.tu_dong.chi_phi) },
                { ten: 'Số tin ZNS', gia_tri: r.da_dung.so_tin },
                { ten: 'Đã chi hôm nay', gia_tri: dong(r.da_dung.ngay) },
              ]}
            />
            <p>
              ZNS tự động tháng này: {r.tu_dong.gui} tin gửi, {r.tu_dong.thanh_cong} thành công.
            </p>
            <The ten="Chiến dịch">
              <Bang
                moTa="Hiệu quả chiến dịch ZNS"
                rows={r.chien_dich}
                rong="Chưa có chiến dịch nào ngoài bản nháp."
                cot={[
                  {
                    ten: 'Mã',
                    o: (c) => (xemCd ? <Link href={`/zns/${c.id}`}>{c.code}</Link> : c.code),
                  },
                  { ten: 'Tên', o: (c) => c.ten },
                  { ten: 'Trạng thái', o: (c) => nhan('TT_ZNS_CD', c.trang_thai) },
                  { ten: 'Đã gửi', so: true, o: (c) => c.tong_ket.da_gui },
                  { ten: 'Thành công', so: true, o: (c) => c.tong_ket.thanh_cong },
                  { ten: 'Lỗi', so: true, o: (c) => c.tong_ket.loi },
                  { ten: 'Chi phí', so: true, o: (c) => dong(c.tong_ket.chi_phi) },
                  { ten: 'Khách phản hồi (7 ngày)', so: true, o: (c) => c.phan_hoi },
                  { ten: 'Khách có đơn (30 ngày)', so: true, o: (c) => c.don_hang },
                  {
                    ten: 'Chi phí mỗi đơn',
                    so: true,
                    o: (c) => (c.chi_phi_don === null ? '—' : dong(c.chi_phi_don)),
                  },
                ]}
              />
            </The>
          </>
        )}
      </Tai>
    </>
  );
}

export function BaoCaoZns() {
  const coQuyen = useQuyen();
  if (!coQuyen('CAIDAT') && !coQuyen('ZNS_CD') && !coQuyen('ZNS_DUYET')) {
    return <KhongCoQuyen viec="xem chi phí ZNS" />;
  }
  return <NoiDung />;
}
