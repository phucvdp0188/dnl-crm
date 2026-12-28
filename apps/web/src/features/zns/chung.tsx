'use client';

/** Phần dùng chung của các màn ZNS: truy vấn cài đặt và mẫu, cảnh báo kênh, tab. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SoChinh } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { conNganSach, dong } from './quy-tac';

export function useCaiDatZns() {
  return useQuery({
    queryKey: ['zns', 'cai-dat'],
    queryFn: () => lay(api.GET('/v1/zns/settings')),
  });
}

export function useMauZns() {
  return useQuery({
    queryKey: ['zns', 'mau'],
    queryFn: () => lay(api.GET('/v1/zns/templates')),
  });
}

/** Hạn mức Zalo còn lại hôm nay; chỉ để báo, lỗi thì coi như không biết. */
export function useHanMucZns() {
  const q = useQuery({
    queryKey: ['zns', 'han-muc'],
    queryFn: () => lay(api.GET('/v1/zns/quota')),
    staleTime: 60_000,
  });
  return q.data?.han_muc;
}

export function CanhBaoKenh({ c }: { c: S['ZnsSettings'] }) {
  if (c.zalo_bat && c.vong_gui) return null;
  return (
    <p className="bao canh" role="note">
      {c.zalo_bat
        ? 'Vòng gửi chiến dịch đang tắt: chiến dịch đã duyệt sẽ chưa gửi tin nào cho tới khi bật ở Cài đặt › ZNS.'
        : 'Kênh Zalo đang tắt trên máy chủ: không gửi được tin ZNS.'}
    </p>
  );
}

export function SoNganSach({ c }: { c: S['ZnsSettings'] }) {
  return (
    <SoChinh
      ds={[
        { ten: 'Đã chi tháng này', gia_tri: `${dong(c.da_dung.thang)} / ${dong(c.ngan_sach)}` },
        {
          ten: 'Chiến dịch đã chi',
          gia_tri: `${dong(c.da_dung.chien_dich)} / ${dong(c.chien_dich)}`,
        },
        {
          ten: 'Còn cho chiến dịch',
          gia_tri: dong(conNganSach(c)),
          mau: conNganSach(c) ? undefined : 'xau',
        },
        { ten: 'Tự động đã chi', gia_tri: `${dong(c.da_dung.tu_dong)} / ${dong(c.tu_dong)}` },
      ]}
    />
  );
}

export function TabZns() {
  const duong = usePathname();
  const coQuyen = useQuyen();
  const xemCd = coQuyen('ZNS_CD') || coQuyen('ZNS_DUYET');
  const tab = [
    ...(xemCd ? [{ href: '/zns', ten: 'Chiến dịch' }] : []),
    { href: '/zns/report', ten: 'Báo cáo chi phí' },
    ...(coQuyen('CAIDAT') ? [{ href: '/settings/zns', ten: 'Cài đặt ZNS' }] : []),
  ];
  return (
    <nav className="tab" aria-label="Các trang ZNS">
      {tab.map((t) => (
        <Link key={t.href} href={t.href} aria-current={duong === t.href ? 'page' : undefined}>
          {t.ten}
        </Link>
      ))}
    </nav>
  );
}
