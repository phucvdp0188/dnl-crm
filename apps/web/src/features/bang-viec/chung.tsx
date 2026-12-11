'use client';

/** Phần dùng chung của các trang Bảng việc: hàng tab, ô chọn tháng, kỳ trên URL. */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { O } from '../../components/ui';
import { homNay } from '../../lib/dinh-dang';
import { useMe } from '../../lib/hooks';
import { LA_KY, tabBangViec } from './quy-tac';

/** Tham số trên URL, để chuyển tab và mở lại trang vẫn đúng tháng. */
export function useThamSo() {
  const sp = useSearchParams();
  const router = useRouter();
  const duong = usePathname();
  const dat = (moi: Record<string, string>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(moi)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    const s = q.toString();
    router.replace(s ? `${duong}?${s}` : duong, { scroll: false });
  };
  const tho = sp.get('ky') ?? '';
  return { ky: LA_KY.test(tho) ? tho : '', nhanVien: sp.get('nhan_vien_id') ?? '', dat };
}

export const kyNay = () => homNay().slice(0, 7);

export function TabBangViec({ ky = '' }: { ky?: string }) {
  const duong = usePathname();
  const me = useMe();
  return (
    <nav className="tab" aria-label="Các trang Bảng việc">
      {tabBangViec(me).map((t) => (
        <Link
          key={t.href}
          // Khóa sổ có tháng mặc định riêng (tháng trước) nên không mang tháng đang xem sang.
          href={ky && t.href !== '/period-locks' ? `${t.href}?ky=${ky}` : t.href}
          aria-current={duong === t.href ? 'page' : undefined}
        >
          {t.ten}
        </Link>
      ))}
    </nav>
  );
}

export function ChonThang({ ky, doi }: { ky: string; doi: (ky: string) => void }) {
  return (
    <O
      ten="Tháng"
      type="month"
      value={ky}
      onChange={(e) => {
        if (LA_KY.test(e.target.value)) doi(e.target.value);
      }}
    />
  );
}

export function KhongCoQuyen({ viec }: { viec: string }) {
  return (
    <p role="alert" className="bao loi">
      Bạn không có quyền {viec}.
    </p>
  );
}
