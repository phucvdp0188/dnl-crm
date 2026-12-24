'use client';

/** Phần dùng chung của đối chiếu, nhắc nợ, gia hạn, rủi ro. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { O } from '../../components/ui';
import { useMe, useNhanVien } from '../../lib/hooks';
import { mangRieng } from '../viec-dinh-ky/quy-tac';

export const TRANG_CONG_NO = [
  { href: '/receivables', ten: 'Phải thu' },
  { href: '/receipts', ten: 'Phiếu thu' },
  { href: '/output-invoices', ten: 'Hóa đơn đầu ra' },
  { href: '/reconciliations', ten: 'Đối chiếu' },
  { href: '/dunning', ten: 'Nhắc nợ' },
  { href: '/payment-extensions', ten: 'Gia hạn thanh toán' },
  { href: '/debt-risk', ten: 'Rủi ro nợ' },
] as const;

/** API chỉ cho tài khoản không giới hạn mảng dùng các trang này (`canMangTatCa`). */
const CAN_MANG_TAT_CA: readonly string[] = ['/reconciliations', '/dunning', '/debt-risk'];

export function useBiGioiHanMang(): boolean {
  const me = useMe();
  return mangRieng(me) !== null;
}

export function TabCongNo() {
  const duong = usePathname();
  const gioiHan = useBiGioiHanMang();
  return (
    <nav className="tab" aria-label="Các trang công nợ">
      {TRANG_CONG_NO.filter((t) => !(gioiHan && CAN_MANG_TAT_CA.includes(t.href))).map((t) => (
        <Link key={t.href} href={t.href} aria-current={duong === t.href ? 'page' : undefined}>
          {t.ten}
        </Link>
      ))}
    </nav>
  );
}

/** Số dòng tối đa của hàng đợi nhắc nợ và danh sách rủi ro (API không phân trang hai danh sách này). */
export const GIOI_HAN_DONG = 500;

export function GhiChuGioiHan({ soDong }: { soDong: number }) {
  return soDong >= GIOI_HAN_DONG ? (
    <p className="mo" role="note">
      Chỉ hiện {GIOI_HAN_DONG} dòng đầu, có thể còn nữa: lọc theo nhân viên phụ trách để xem hết.
    </p>
  ) : null;
}

export function useTenNhanVien() {
  const ds = useNhanVien();
  return (id: string | null | undefined) =>
    id ? (ds.find((u) => u.id === id)?.ho_ten ?? '—') : '—';
}

/**
 * Nội dung soạn sẵn để nhân viên tự gửi (hệ chưa gửi thư): link (nếu có) và đoạn văn, có nút sao chép.
 */
export function NoiDungMau({
  tieuDe,
  noiDung,
  link,
  tenLink,
}: {
  tieuDe?: string;
  noiDung: string;
  link?: string;
  tenLink?: string;
}) {
  const [daChep, setDaChep] = useState(false);
  return (
    <div className="noi-dung-mau">
      {link ? <O ten={tenLink ?? 'Link'} readOnly value={link} /> : null}
      {tieuDe ? <O ten="Tiêu đề" readOnly value={tieuDe} /> : null}
      <div className="o">
        <label>
          Nội dung mẫu
          <textarea rows={8} readOnly value={noiDung} />
        </label>
      </div>
      <button
        type="button"
        onClick={() => {
          // Trang http (không có clipboard) thì người dùng tự bôi đen để chép.
          void navigator.clipboard?.writeText(noiDung).then(
            () => setDaChep(true),
            () => setDaChep(false),
          );
        }}
      >
        {daChep ? 'Đã sao chép' : 'Sao chép nội dung'}
      </button>
    </div>
  );
}
