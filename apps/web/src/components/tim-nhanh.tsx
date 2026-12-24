'use client';

/** Ctrl+K: chuyển nhanh tới một màn hình, hoặc mở một khách hàng theo mã, tên, MST. */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, lay } from '../lib/api';
import { useMe, useTre } from '../lib/hooks';
import { BieuTuong } from './bieu-tuong';
import { MAN_TIM } from '../features/dashboard/bo-loc';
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

/** Ô tìm và kết quả: tên màn hình, và (từ 2 ký tự) mọi nhóm bản ghi của `GET /v1/search`. */
export function KetQua({ dong, tuFocus = true }: { dong: () => void; tuFocus?: boolean }) {
  const me = useMe();
  const router = useRouter();
  const [q, setQ] = useState('');
  const qTre = useTre(q.trim());
  const o = useRef<HTMLInputElement>(null);
  // Chờ hộp thoại mở xong (showModal) rồi mới đưa con trỏ vào ô tìm.
  useEffect(() => {
    if (!tuFocus) return;
    const khung = requestAnimationFrame(() => o.current?.focus());
    return () => cancelAnimationFrame(khung);
  }, [tuFocus]);
  const khach = useQuery({
    queryKey: ['search', qTre],
    queryFn: () => lay(api.GET('/v1/search', { params: { query: { q: qTre, toi_da: 6 } } })),
    enabled: me.actor_type === 'staff' && qTre.length >= 2,
  });
  // Ô nhúng trên Tổng quan (không tự focus) chỉ liệt kê khi đã gõ: không lặp lại cả menu.
  const chuaGo = !tuFocus && !q.trim();
  const man = chuaGo
    ? []
    : menuTheoQuyen(me.permissions, mangRieng(me) === 'phap_ly').filter((m) =>
        khong_dau(m.ten).includes(khong_dau(q)),
      );
  const nhom = qTre.length >= 2 ? (khach.data?.nhom ?? []) : [];
  const ds = [
    ...man.map((m) => ({ href: m.href, ten: m.ten, phu: 'Màn hình' })),
    ...nhom.flatMap((n) =>
      n.muc.map((m) => ({
        href: `${MAN_TIM[n.ma]?.duong ?? '/customers'}/${m.id}`,
        ten: m.tieu_de,
        phu: [n.ten, m.code, m.phu_de].filter(Boolean).join(' · '),
      })),
    ),
  ];
  const conNua = nhom.filter((n) => n.con_nua).map((n) => n.ten);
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
        aria-label="Tên màn hình, mã, tên, MST khách, SĐT…"
        placeholder="Tên màn hình, mã, tên, MST khách, SĐT…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <LoiHop loi={khach.error} />
      {ds.length ? (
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
      ) : null}
      {conNua.length ? (
        <p className="mo">Còn kết quả ở: {conNua.join(', ')}. Gõ thêm để thu hẹp.</p>
      ) : null}
      {!chuaGo && !ds.length && !khach.isFetching ? <p className="mo">Không có kết quả.</p> : null}
    </form>
  );
}
