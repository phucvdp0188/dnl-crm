'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { api, lay, phien } from '../lib/api';
import { usePhien } from '../lib/hooks';
import { BieuTuong } from './bieu-tuong';
import { Chuong } from './chuong';
import { MENU_DAY, menuTheoQuyen } from './menu';
import { TimNhanh } from './tim-nhanh';
import { TRANG_BANG_VIEC } from '../features/bang-viec/quy-tac';
import { TRANG_CONG_NO } from '../features/cong-no/chung';
import { TRANG_VIEC_DINH_KY } from '../features/viec-dinh-ky/chung';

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

  const muc = menuTheoQuyen(me.permissions);
  const day = MENU_DAY.flatMap((h) => muc.filter((m) => m.href === h));

  return (
    <div className="khung">
      <a href="#noi-dung" className="bo-qua">
        Bỏ qua menu
      </a>
      <nav className={moMenu ? 'ben mo-menu' : 'ben'} id="menu" aria-label="Menu chính">
        <div className="cong-ty">
          <i aria-hidden="true">D</i>
          <span>
            <strong>DNL CRM</strong>
            <small>Kế toán · Pháp lý · Thuế</small>
          </span>
        </div>
        {muc.map((m, i) => (
          <Fragment key={m.href}>
            {m.nhom && m.nhom !== muc[i - 1]?.nhom ? <p className="nhom-menu">{m.nhom}</p> : null}
            <Link
              href={m.href}
              onClick={() => setMoMenu(false)}
              aria-current={dangO(duong, m.href) ? 'page' : undefined}
            >
              <BieuTuong ten={m.icon} />
              {m.ten}
            </Link>
          </Fragment>
        ))}
      </nav>
      <div className="phan-chinh">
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
          <TimNhanh />
          <Chuong />
          <Link href="/change-password" title="Đổi mật khẩu" className="ten-toi">
            <BieuTuong ten="toi" />
            <span>{me.ho_ten}</span>
          </Link>
          <DangXuat />
        </header>
        <main className="noi-dung" id="noi-dung">
          {children}
        </main>
      </div>
      <nav className="thanh-day" aria-label="Menu nhanh">
        {day.map((m) => (
          <Link
            key={m.href}
            href={m.href}
            onClick={() => setMoMenu(false)}
            aria-current={dangO(duong, m.href) ? 'page' : undefined}
          >
            <BieuTuong ten={m.icon} co={20} />
            {m.ten}
          </Link>
        ))}
      </nav>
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
