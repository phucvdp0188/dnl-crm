'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import logoDnl from '../assets/logo-dnl.png';
import { api, lay, phien } from '../lib/api';
import { TabNhom } from './tab-nhom';
import { GIAO_DIEN, doc_giao_dien, doi_giao_dien, useGiaoDien } from '../lib/giao-dien';
import { usePhien } from '../lib/hooks';
import { BieuTuong } from './bieu-tuong';
import { Chuong } from './chuong';
import { MENU_DAY, gomTheoNhom, menuTheoQuyen, trangDauNhom } from './menu';
import { mangRieng } from '../features/viec-dinh-ky/quy-tac';
import { TimNhanh } from './tim-nhanh';
import { NutHoi } from '../features/huong-dan/nut-hoi';
import { TRANG_BANG_VIEC } from '../features/bang-viec/quy-tac';
import { TRANG_CONG_NO } from '../features/cong-no/chung';
import { TRANG_GIA_HAN } from '../features/gia-han-dich-vu/quy-tac';
import { TRANG_VIEC_DINH_KY } from '../features/viec-dinh-ky/chung';

/** Mục đại diện của một nhóm trang sáng ở mọi trang trong nhóm. */
const NHOM_TRANG: Record<string, readonly string[]> = {
  '/receivables': TRANG_CONG_NO.map((t) => t.href),
  '/renewals': TRANG_GIA_HAN.map((t) => t.href),
  '/compliance-calendar': TRANG_VIEC_DINH_KY,
  '/work-board': TRANG_BANG_VIEC,
  '/handovers': ['/handovers', '/staff-handovers', '/customer-handovers'],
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
  const [nhomCuoi, setNhomCuoi] = useState('');
  const [tha, setTha] = useState<{ ten: string; duong: string } | null>(null);

  const giaoDien = useGiaoDien();
  const coBangViec =
    p.trang_thai === 'da_dang_nhap' &&
    !p.me.must_change_password &&
    p.me.permissions.includes('KH_XEM');
  // Huy hiệu chỉ có ở mẫu A; lỗi tải thì không hiện, trang Công việc vẫn báo lỗi của nó.
  const quaHan = useQuery({
    queryKey: ['tasks', 'huy-hieu'],
    queryFn: () =>
      lay(
        api.GET('/v1/tasks', {
          params: { query: { cua_toi: 'true', mo: 'true', qua_han: 'true', limit: 100 } },
        }),
      ),
    enabled: coBangViec && giaoDien === 'a',
  });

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

  const muc = menuTheoQuyen(me.permissions, mangRieng(me) === 'phap_ly');
  const soQuaHan =
    giaoDien === 'a' && quaHan.data?.rows.length
      ? `${quaHan.data.rows.length}${quaHan.data.next_cursor ? '+' : ''}`
      : null;
  const day = MENU_DAY.flatMap((h) => muc.filter((m) => m.href === h));
  const nhom = gomTheoNhom(muc);
  // Nhóm đang mở theo đường dẫn; trang không có trong menu giữ nhóm vừa dùng.
  const nhomDuong = muc.find((m) => dangO(duong, m.href))?.nhom;
  if (nhomDuong !== undefined && nhomDuong !== nhomCuoi) setNhomCuoi(nhomDuong);
  const nhomMo = nhomDuong ?? nhomCuoi;

  return (
    <div className="khung" data-nhom-mo={nhomMo}>
      <a href="#noi-dung" className="bo-qua">
        Bỏ qua menu
      </a>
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
        <Link href="/" className="logo-dinh">
          <i aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo nhỏ, đã gắn vào bundle */}
            <img src={logoDnl.src} width={logoDnl.width} height={logoDnl.height} alt="" />
          </i>
          <strong>DNL CRM</strong>
        </Link>
        <nav className="tab-nhom" aria-label="Nhóm menu">
          {nhom.map((n) =>
            n.ten ? (
              <TabNhom
                key={n.ten}
                nhom={n}
                href={trangDauNhom(nhom, n.ten)}
                dangO={(h) => dangO(duong, h)}
                hienTai={n.ten === nhomMo}
                mo={tha?.duong === duong && tha.ten === n.ten}
                doiMo={(b) => setTha(b ? { ten: n.ten, duong } : null)}
              />
            ) : (
              <Link
                key="tong-quan"
                href="/"
                className="tab-lk"
                aria-current={nhomMo === '' ? 'true' : undefined}
              >
                Tổng quan
              </Link>
            ),
          )}
        </nav>
        <TimNhanh />
        <NutHoi nhom={NHOM_TRANG} />
        <Chuong />
        <label className="chon-giao-dien-dinh">
          <span className="an">Giao diện</span>
          <select
            id="giao-dien"
            value={giaoDien}
            onChange={(e) => doi_giao_dien(doc_giao_dien(e.target.value))}
          >
            {GIAO_DIEN.map((g) => (
              <option key={g.ma} value={g.ma}>
                {g.nhan}
              </option>
            ))}
          </select>
        </label>
        <Link href="/change-password" title="Đổi mật khẩu" className="ten-toi">
          <BieuTuong ten="toi" />
          <span>{me.ho_ten}</span>
        </Link>
        <DangXuat />
      </header>
      <nav className={moMenu ? 'ben mo-menu' : 'ben'} id="menu" aria-label="Menu chính">
        {nhom.map((n) => (
          <div
            key={n.ten}
            className="nhom-ben"
            data-nhom={n.ten}
            data-mo={n.ten === nhomMo ? '' : undefined}
          >
            {n.ten ? <p className="nhom-menu">{n.ten}</p> : null}
            {n.muc.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                onClick={() => setMoMenu(false)}
                aria-current={dangO(duong, m.href) ? 'page' : undefined}
                aria-describedby={m.href === '/work-board' && soQuaHan ? 'so-qua-han' : undefined}
              >
                <BieuTuong ten={m.icon} />
                {m.ten}
                {m.href === '/work-board' && soQuaHan ? (
                  <span className="huy-hieu" aria-hidden="true">
                    {soQuaHan}
                  </span>
                ) : null}
              </Link>
            ))}
          </div>
        ))}
        {soQuaHan ? (
          <span id="so-qua-han" className="an">
            {soQuaHan} việc quá hạn của tôi
          </span>
        ) : null}
      </nav>
      <div className="phan-chinh">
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
