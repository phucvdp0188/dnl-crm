'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMe } from '../../lib/hooks';
import { tabCaiDat } from './quy-tac';

export function TabCaiDat() {
  const duong = usePathname();
  const me = useMe();
  return (
    <nav className="tab" aria-label="Các trang cài đặt">
      {tabCaiDat(me).map((t) => (
        <Link key={t.href} href={t.href} aria-current={duong === t.href ? 'page' : undefined}>
          {t.ten}
        </Link>
      ))}
    </nav>
  );
}
