'use client';

/** Ctrl+K: chuyển nhanh tới một màn hình, hoặc mở một khách hàng theo mã, tên, MST. */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, lay } from '../lib/api';
import { useMe, useQuyen, useTre } from '../lib/hooks';
import { BieuTuong } from './bieu-tuong';
import { menuTheoQuyen } from './menu';
import { mangRieng } from '../features/viec-dinh-ky/quy-tac';
import { khong_dau } from './tim-nhanh-loc';
import { HopThoai, LoiHop } from './ui';

export function TimNhanh() {
  const [mo, setMo] = useState(false);
  useEffect(() => {
    const phim = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMo(true);
      }
    };
    document.addEventListener('keydown', phim);
    return () => document.removeEventListener('keydown', phim);
  }, []);
  return (
    <>
      <button type="button" className="nut-tim" onClick={() => setMo(true)}>
        <BieuTuong ten="tim" />
        <span>Tìm nhanh</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      <HopThoai ten="Tìm nhanh" mo={mo} dong={() => setMo(false)}>
        <KetQua dong={() => setMo(false)} />
      </HopThoai>
    </>
  );
}

function KetQua({ dong }: { dong: () => void }) {
  const me = useMe();
  const coQuyen = useQuyen();
  const router = useRouter();
  const [q, setQ] = useState('');
  const qTre = useTre(q.trim());
  const o = useRef<HTMLInputElement>(null);
  // Chờ hộp thoại mở xong (showModal) rồi mới đưa con trỏ vào ô tìm.
  useEffect(() => {
    const khung = requestAnimationFrame(() => o.current?.focus());
    return () => cancelAnimationFrame(khung);
  }, []);
  const khach = useQuery({
    queryKey: ['customers', 'tim-nhanh', qTre],
    queryFn: () => lay(api.GET('/v1/customers', { params: { query: { q: qTre, limit: 8 } } })),
    enabled: coQuyen('KH_XEM') && qTre.length >= 2,
  });
  const man = menuTheoQuyen(me.permissions, mangRieng(me) === 'phap_ly').filter((m) =>
    khong_dau(m.ten).includes(khong_dau(q)),
  );
  const ds = [
    ...man.map((m) => ({ href: m.href, ten: m.ten, phu: 'Màn hình' })),
    ...(qTre.length >= 2 ? (khach.data?.rows ?? []) : []).map((k) => ({
      href: `/customers/${k.id}`,
      ten: k.ten_dn ?? k.code ?? '',
      phu: k.code ?? '',
    })),
  ];
  const di = (href: string) => {
    dong();
    router.push(href);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Đang gõ tên khách thì không có màn nào khớp: Enter mở khách đầu tiên.
        if (ds[0]) di(ds[0].href);
      }}
    >
      <input
        ref={o}
        type="search"
        aria-label="Tên màn hình, mã, tên hoặc MST khách"
        placeholder="Tên màn hình, mã, tên hoặc MST khách"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <LoiHop loi={khach.error} />
      <ul className="ds ds-tim">
        {ds.map((d) => (
          <li key={d.href}>
            <button type="button" onClick={() => di(d.href)}>
              <span>{d.ten}</span>
              <small className="mo">{d.phu}</small>
            </button>
          </li>
        ))}
      </ul>
      {!ds.length && !khach.isFetching ? <p className="mo">Không có kết quả.</p> : null}
    </form>
  );
}
