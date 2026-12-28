'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, type FocusEvent, type KeyboardEvent } from 'react';
import { BieuTuong } from './bieu-tuong';
import { moTa, type NhomMuc } from './menu';

/**
 * Tab nhóm trên thanh trên: liên kết tới trang đầu của nhóm cộng nút mũi tên mở bảng thả
 * liệt kê mọi trang của nhóm. Esc đóng và trả focus về nút, mũi tên lên xuống đi giữa các mục.
 */
export function TabNhom({
  nhom,
  href,
  dangO,
  hienTai,
  mo,
  doiMo,
}: {
  nhom: NhomMuc;
  href: string;
  dangO: (href: string) => boolean;
  hienTai: boolean;
  mo: boolean;
  doiMo: (mo: boolean) => void;
}) {
  const id = useId();
  const goc = useRef<HTMLDivElement>(null);
  const nut = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mo) return;
    const ra = (e: MouseEvent) => {
      if (!goc.current?.contains(e.target as Node)) doiMo(false);
    };
    document.addEventListener('mousedown', ra);
    return () => document.removeEventListener('mousedown', ra);
  }, [mo, doiMo]);

  const phim = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!mo) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      doiMo(false);
      nut.current?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const ds = [...(goc.current?.querySelectorAll<HTMLAnchorElement>('.tha a') ?? [])];
    if (!ds.length) return;
    e.preventDefault();
    const i = ds.indexOf(document.activeElement as HTMLAnchorElement);
    const buoc = e.key === 'ArrowDown' ? 1 : -1;
    ds[(i + buoc + ds.length) % ds.length]?.focus();
  };

  const roiFocus = (e: FocusEvent<HTMLDivElement>) => {
    if (mo && !goc.current?.contains(e.relatedTarget as Node | null)) doiMo(false);
  };

  return (
    <div className="tab-bao" ref={goc} onKeyDown={phim} onBlur={roiFocus}>
      <Link href={href} className="tab-lk" aria-current={hienTai ? 'true' : undefined}>
        {nhom.ten}
      </Link>
      <button
        ref={nut}
        type="button"
        className="tab-mui"
        aria-expanded={mo}
        aria-controls={mo ? id : undefined}
        aria-label={`Mở danh sách trang ${nhom.ten}`}
        onClick={() => doiMo(!mo)}
      >
        <span aria-hidden="true">▾</span>
      </button>
      {mo ? (
        <div className="tha" id={id}>
          {nhom.muc.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              aria-current={dangO(m.href) ? 'page' : undefined}
              onClick={() => doiMo(false)}
            >
              <BieuTuong ten={m.icon} />
              <span>
                <strong>{m.ten}</strong>
                <small>{moTa(m.href)}</small>
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
