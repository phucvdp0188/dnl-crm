'use client';

/** Phần dùng chung của đối chiếu, nhắc nợ, gia hạn, rủi ro. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { O } from '../../components/ui';
import { useNhanVien } from '../../lib/hooks';

export const TRANG_CONG_NO = [
  { href: '/receivables', ten: 'Phải thu' },
  { href: '/reconciliations', ten: 'Đối chiếu' },
  { href: '/dunning', ten: 'Nhắc nợ' },
  { href: '/payment-extensions', ten: 'Gia hạn' },
  { href: '/debt-risk', ten: 'Rủi ro nợ' },
] as const;

export function TabCongNo() {
  const duong = usePathname();
  return (
    <nav className="tab" aria-label="Các trang công nợ">
      {TRANG_CONG_NO.map((t) => (
        <Link key={t.href} href={t.href} aria-current={duong === t.href ? 'page' : undefined}>
          {t.ten}
        </Link>
      ))}
    </nav>
  );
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
