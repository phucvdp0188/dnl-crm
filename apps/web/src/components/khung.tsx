'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api, lay, phien } from '../lib/api';
import { usePhien } from '../lib/hooks';
import type { MaQuyen } from '../lib/kieu';
import { Chuong } from './chuong';
import { TRANG_BANG_VIEC } from '../features/bang-viec/quy-tac';
import { TRANG_CONG_NO } from '../features/cong-no/chung';
import { TRANG_VIEC_DINH_KY } from '../features/viec-dinh-ky/chung';

const MENU: { href: string; ten: string; quyen?: MaQuyen }[] = [
  { href: '/', ten: 'Tổng quan' },
  { href: '/leads', ten: 'Cơ hội', quyen: 'CO_HOI' },
  { href: '/contacts', ten: 'Người liên hệ', quyen: 'CO_HOI' },
  { href: '/customers', ten: 'Khách hàng', quyen: 'KH_XEM' },
  { href: '/quotes', ten: 'Báo giá', quyen: 'HD_XEM' },
  { href: '/orders', ten: 'Đơn hàng', quyen: 'DH_XEM' },
  { href: '/projects', ten: 'Dự án', quyen: 'DA_XEM' },
  { href: '/tasks', ten: 'Công việc', quyen: 'KH_XEM' },
  { href: '/compliance-calendar', ten: 'Việc định kỳ' },
  { href: '/work-board', ten: 'Bảng việc', quyen: 'KH_XEM' },
  { href: '/reports', ten: 'Báo cáo & duyệt', quyen: 'KH_XEM' },
  { href: '/receivables', ten: 'Công nợ', quyen: 'CN_XEM' },
  { href: '/users', ten: 'Người dùng', quyen: 'ND_QL' },
];

/** Mục đại diện của một nhóm trang sáng ở mọi trang trong nhóm. */
const NHOM_TRANG: Record<string, readonly string[]> = {
  '/receivables': TRANG_CONG_NO.map((t) => t.href),
  '/compliance-calendar': TRANG_VIEC_DINH_KY,
  '/work-board': TRANG_BANG_VIEC,
};

function dangO(duong: string, href: string): boolean {
  if (href === '/') return duong === '/';
  const nhom = NHOM_TRANG[href] ?? [href];
  return nhom.some((h) => duong.startsWith(h));
}

export function Khung({ children }: { children: ReactNode }) {
  const p = usePhien();
  const router = useRouter();
  const duong = usePathname();
  const [moMenu, setMoMenu] = useState(false);

  const phaiDoiMk = p.trang_thai === 'da_dang_nhap' && p.me.must_change_password;
  useEffect(() => {
    if (p.trang_thai === 'khach') {
      router.replace(`/login?tiep=${encodeURIComponent(duong)}`);
    } else if (phaiDoiMk) {
      router.replace('/change-password');
    }
  }, [p.trang_thai, phaiDoiMk, duong, router]);

  if (p.trang_thai !== 'da_dang_nhap' || phaiDoiMk) {
    return (
      <p className="giua" role="status">
        Đang tải…
      </p>
    );
  }
  const { me } = p;
  if (me.actor_type !== 'staff') {
    return (
      <main className="giua">
        <div>
          <p>Cổng khách hàng và nhà cung cấp chưa mở trong giai đoạn thử nghiệm.</p>
          <DangXuat />
        </div>
      </main>
    );
  }

  return (
    <div className="khung">
      <a href="#noi-dung" className="bo-qua">
        Bỏ qua menu
      </a>
      <nav className={moMenu ? 'ben mo-menu' : 'ben'} id="menu" aria-label="Menu chính">
        <strong>DNL CRM</strong>
        {MENU.filter((m) => !m.quyen || me.permissions.includes(m.quyen)).map((m) => (
          <Link
            key={m.href}
            href={m.href}
            onClick={() => setMoMenu(false)}
            aria-current={dangO(duong, m.href) ? 'page' : undefined}
          >
            {m.ten}
          </Link>
        ))}
      </nav>
      <div>
        <header className="dinh">
          <button
            type="button"
            className="nut-menu"
            aria-expanded={moMenu}
            aria-controls="menu"
            onClick={() => setMoMenu(!moMenu)}
          >
            ☰ Menu
          </button>
          <Chuong />
          <Link href="/change-password" title="Đổi mật khẩu">
            {me.ho_ten}
          </Link>
          <DangXuat />
        </header>
        <main className="noi-dung" id="noi-dung">
          {children}
        </main>
      </div>
    </div>
  );
}

function DangXuat() {
  return (
    <button
      type="button"
      onClick={() => {
        void lay(api.POST('/v1/auth/logout', { body: {} }))
          .catch(() => undefined)
          .finally(() => phien.xoa());
      }}
    >
      Đăng xuất
    </button>
  );
}
