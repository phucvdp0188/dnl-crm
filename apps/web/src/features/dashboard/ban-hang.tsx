'use client';

/**
 * Khối bán hàng. Cơ hội lấy từ `GET /v1/overview` (`bieu_do`, theo nhân viên đang xem); báo giá chờ và đơn chưa thu
 * chưa nằm trong đó nên vẫn ghép từ API danh sách, không theo bộ lọc.
 */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { LoiHop, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useQuyen } from '../../lib/hooks';
import { KhoiPheu, type CoHoiTheoGiaiDoan } from './khoi';
import { GIAI_DOAN_DA_DONG, tien_gon } from './quy-tac';

const dem = (t: { rows: unknown[]; next_cursor: string | null } | undefined) =>
  t ? `${t.rows.length}${t.next_cursor ? '+' : ''}` : '…';

function SoLieu({ href, ten, so, phu }: { href: string; ten: string; so: string; phu?: string }) {
  return (
    <Link href={href} className="the">
      <span className="mo">{ten}</span>
      <b>{so}</b>
      {phu ? <small className="mo">{phu}</small> : null}
    </Link>
  );
}

export function BanHang({ coHoi }: { coHoi: CoHoiTheoGiaiDoan | null }) {
  const coQuyen = useQuyen();
  const choGui = useQuery({
    queryKey: ['quotes', 'tong-quan', 'khach_dong_y'],
    queryFn: () =>
      lay(api.GET('/v1/quotes', { params: { query: { trang_thai: 'khach_dong_y', limit: 200 } } })),
    enabled: coQuyen('HD_XEM'),
  });
  const yeuCauSua = useQuery({
    queryKey: ['quotes', 'tong-quan', 'yeu_cau_sua'],
    queryFn: () =>
      lay(api.GET('/v1/quotes', { params: { query: { trang_thai: 'yeu_cau_sua', limit: 200 } } })),
    enabled: coQuyen('HD_XEM'),
  });
  const chuaThu = useQuery({
    queryKey: ['orders', 'tong-quan'],
    queryFn: () =>
      lay(
        api.GET('/v1/orders', {
          params: { query: { trang_thai_tt: 'chua_thanh_toan', limit: 200 } },
        }),
      ),
    enabled: coQuyen('DH_XEM'),
  });
  if (!coHoi && !coQuyen('HD_XEM') && !coQuyen('DH_XEM')) return null;
  const dangMo = coHoi?.filter((d) => !GIAI_DOAN_DA_DONG.includes(d.giai_doan)) ?? [];
  const cong = (k: 'so' | 'gia_tri') => dangMo.reduce((s, d) => s + d[k], 0);
  return (
    <>
      <The ten="Bán hàng">
        <LoiHop loi={choGui.error ?? yeuCauSua.error ?? chuaThu.error} />
        <p className="mo">
          Cơ hội tính theo nhân viên đang xem, không theo mảng và trạng thái khách. Báo giá và đơn
          hàng không theo bộ lọc.
        </p>
        <div className="so-lieu so-chinh">
          {coHoi ? (
            <SoLieu
              href="/leads"
              ten="Cơ hội đang mở"
              so={tien_gon(cong('gia_tri'))}
              phu={`${cong('so')} cơ hội`}
            />
          ) : null}
          {coQuyen('HD_XEM') ? (
            <>
              <SoLieu
                href="/quotes?trang_thai=khach_dong_y"
                ten="Khách đã đồng ý, chờ chấp nhận"
                so={dem(choGui.data)}
              />
              <SoLieu
                href="/quotes?trang_thai=yeu_cau_sua"
                ten="Khách yêu cầu sửa báo giá"
                so={dem(yeuCauSua.data)}
              />
            </>
          ) : null}
          {coQuyen('DH_XEM') ? (
            <SoLieu
              href="/orders?trang_thai_tt=chua_thanh_toan"
              ten="Đơn chưa thu tiền"
              so={dem(chuaThu.data)}
            />
          ) : null}
        </div>
      </The>
      {coHoi ? <KhoiPheu ds={coHoi} /> : null}
    </>
  );
}
