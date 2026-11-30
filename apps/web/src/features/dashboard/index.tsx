'use client';

/**
 * Tổng quan tối giản, ghép từ các API danh sách (chưa có endpoint tổng hợp). Số đếm tối đa một
 * trang 200 dòng, nhiều hơn thì hiện "200+".
 */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { nhan, tien } from '../../lib/dinh-dang';
import { useMe, useQuyen } from '../../lib/hooks';
import { BangViec } from '../tasks/bang';

const dem = (t: { rows: unknown[]; next_cursor: string | null } | undefined) =>
  t ? `${t.rows.length}${t.next_cursor ? '+' : ''}` : '…';

function SoLieu({ href, ten, so }: { href: string; ten: string; so: string }) {
  return (
    <Link href={href} className="the">
      <span className="mo">{ten}</span>
      <b>{so}</b>
    </Link>
  );
}

export function TongQuan() {
  const me = useMe();
  const coQuyen = useQuyen();
  const viec = useQuery({
    queryKey: ['tasks', 'tong-quan'],
    queryFn: () =>
      lay(api.GET('/v1/tasks', { params: { query: { cua_toi: 'true', mo: 'true', limit: 200 } } })),
    enabled: coQuyen('KH_XEM'),
  });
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

  const quaHan = viec.data?.rows.filter((v) => v.qua_han) ?? [];
  const tong = coHoi.data?.tong as Record<string, { so: number; gia_tri: number }> | undefined;
  const loi = viec.error ?? coHoi.error ?? choGui.error ?? yeuCauSua.error ?? chuaThu.error;

  return (
    <>
      <TieuDe ten="Tổng quan" phu={`Xin chào, ${me.ho_ten}.`} />
      {loi ? (
        <p role="alert" className="bao loi">
          {loi.message}
        </p>
      ) : null}
      <div className="so-lieu">
        {coQuyen('KH_XEM') ? (
          <>
            <SoLieu href="/tasks" ten="Việc của tôi đang mở" so={dem(viec.data)} />
            <SoLieu
              href="/tasks?loc=qua_han"
              ten="Việc quá hạn"
              so={viec.data ? String(quaHan.length) : '…'}
            />
          </>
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
      {tong ? (
        <The ten="Cơ hội theo giai đoạn">
          <div className="so-lieu">
            {coHoi.data!.giai_doan.map((gd) => (
              <Link key={gd} href="/leads">
                <span className="mo">{nhan('GD_CH', gd)}</span>
                <b>{tong[gd]?.so ?? 0}</b>
                <small>{tien(tong[gd]?.gia_tri ?? 0)}</small>
              </Link>
            ))}
          </div>
        </The>
      ) : null}
      {viec.data ? (
        <The ten="Việc quá hạn của tôi">
          <BangViec rows={quaHan.slice(0, 10)} />
        </The>
      ) : null}
    </>
  );
}
