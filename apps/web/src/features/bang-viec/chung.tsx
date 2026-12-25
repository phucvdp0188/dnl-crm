'use client';

/** Phần dùng chung của các trang Bảng việc: hàng tab, ô chọn tháng, kỳ trên URL. */
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { O } from '../../components/ui';
import { homNay } from '../../lib/dinh-dang';
import { useMe } from '../../lib/hooks';
import { LA_KY, tabBangViec, thangGoXong, type KieuXem } from './quy-tac';

/** Tham số trên URL, để chuyển tab và mở lại trang vẫn đúng tháng. */
export function useThamSo() {
  const sp = useSearchParams();
  const duong = usePathname();
  // `sp` chậm một nhịp sau thao tác: dựng URL mới từ địa chỉ hiện tại và ghi ngay (`history.replaceState`, Next
  // đồng bộ `useSearchParams`), nếu không hai lần đổi liên tiếp thì lần sau đè mất lần trước.
  const dat = (moi: Record<string, string>) => {
    const q = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(moi)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    const s = q.toString();
    window.history.replaceState(null, '', s ? `${duong}?${s}` : duong);
  };
  const tho = sp.get('ky') ?? '';
  const xem = sp.get('xem');
  return {
    ky: LA_KY.test(tho) ? tho : '',
    nhanVien: sp.get('nhan_vien_id') ?? '',
    xem: (xem === 'gon' || xem === 'ma-tran' ? xem : '') as KieuXem | '',
    dat,
  };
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
          href={ky && t.href !== '/accounting-entry' ? `${t.href}?ky=${ky}` : t.href}
          aria-current={duong === t.href ? 'page' : undefined}
        >
          {t.ten}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Giữ giá trị đang gõ trong ô: `ky` từ URL tới chậm một nhịp, và trình duyệt không có bộ chọn tháng thì ô là ô chữ.
 * Chỉ đổi URL khi đã gõ xong; rời ô mà gõ dở thì trở về tháng đang xem.
 *
 * `ky` do chính ô này gửi đi có thể tới khi người dùng đã gõ tiếp (gõ xong tháng rồi sang năm), nên không
 * ghi đè ô; chỉ `ky` đổi từ nơi khác mới ghi đè.
 */
export function ChonThang({ ky, doi }: { ky: string; doi: (ky: string) => void }) {
  const [nhap, setNhap] = useState(ky);
  const [truoc, setTruoc] = useState(ky);
  // Các tháng đã gửi lên URL mà URL chưa đuổi kịp, theo thứ tự gửi.
  const [daGui, setDaGui] = useState<string[]>([]);
  if (ky !== truoc) {
    setTruoc(ky);
    const i = daGui.indexOf(ky);
    // Có thể không vẽ lại cho các lần đổi ở giữa, nên bỏ luôn những tháng gửi trước `ky`.
    setDaGui(i < 0 ? [] : daGui.slice(i + 1));
    if (i < 0) setNhap(ky);
  }
  return (
    <O
      ten="Tháng"
      type="month"
      placeholder="YYYY-MM"
      value={nhap}
      onChange={(e) => {
        setNhap(e.target.value);
        const v = e.target.value;
        if (!thangGoXong(v)) return;
        setDaGui((cac) => [...cac, v]);
        doi(v);
      }}
      onBlur={() => {
        // Hết gõ thì URL lại quyết định.
        setDaGui([]);
        if (!thangGoXong(nhap)) setNhap(ky);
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
