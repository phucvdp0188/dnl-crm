'use client';

/** Số liệu bán hàng chưa nằm trong `GET /v1/overview`: cơ hội, báo giá chờ, đơn chưa thu. Ghép từ API danh sách. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { LoiHop, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useQuyen } from '../../lib/hooks';
import { KhoiPheu } from './khoi';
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

export function BanHang() {
  const coQuyen = useQuyen();
  const coHoi = useQuery({
    queryKey: ['leads', 'tong-quan'],
    queryFn: () => lay(api.GET('/v1/leads', { params: { query: {} } })),
    enabled: coQuyen('CO_HOI'),
  });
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
  if (!coQuyen('CO_HOI') && !coQuyen('HD_XEM') && !coQuyen('DH_XEM')) return null;
  const tong = coHoi.data?.tong as Record<string, { so: number; gia_tri: number }> | undefined;
  const dangMo = coHoi.data?.giai_doan.filter((g) => !GIAI_DOAN_DA_DONG.includes(g));
  const cong = (k: 'so' | 'gia_tri') => dangMo?.reduce((s, g) => s + (tong?.[g]?.[k] ?? 0), 0);
  return (
    <>
      <The ten="Bán hàng">
        <LoiHop loi={coHoi.error ?? choGui.error ?? yeuCauSua.error ?? chuaThu.error} />
        <div className="so-lieu so-chinh">
          {coQuyen('CO_HOI') ? (
            <SoLieu
              href="/leads"
              ten="Cơ hội đang mở"
              so={tong ? tien_gon(cong('gia_tri')!) : '…'}
              phu={tong ? `${cong('so')} cơ hội` : undefined}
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
      {coHoi.data && tong ? <KhoiPheu giaiDoan={coHoi.data.giai_doan} tong={tong} /> : null}
    </>
  );
}
