'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, lay } from '../lib/api';
import { thoiDiem } from '../lib/dinh-dang';
import { useGhi } from '../lib/hooks';
import { bieuTuongThongBao, duongTuThongBao } from '../lib/lien-ket';
import { BieuTuong } from './bieu-tuong';
import { LoiHop } from './ui';

export function Chuong() {
  const router = useRouter();
  const [mo, setMo] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => lay(api.GET('/v1/notifications', { params: { query: {} } })),
    refetchInterval: 60_000,
  });
  const doc = useGhi((id: string) =>
    lay(api.POST('/v1/notifications/{id}:read', { params: { path: { id } } })),
  );
  const docHet = useGhi(() => lay(api.POST('/v1/notifications:read-all')));
  const chuaDoc = q.data?.chua_doc ?? 0;

  useEffect(() => {
    if (!mo) return;
    const dong = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)
      )
        setMo(false);
    };
    document.addEventListener('pointerdown', dong);
    document.addEventListener('keydown', dong);
    return () => {
      document.removeEventListener('pointerdown', dong);
      document.removeEventListener('keydown', dong);
    };
  }, [mo]);

  return (
    <div className="chuong" ref={ref}>
      <button
        type="button"
        aria-expanded={mo}
        aria-label={`Thông báo, ${chuaDoc} chưa đọc`}
        onClick={() => setMo(!mo)}
      >
        <BieuTuong ten="chuong" />
        {chuaDoc > 0 ? <span className="nhan xau">{chuaDoc}</span> : null}
      </button>
      {mo ? (
        <div className="chuong-hop">
          <div className="the-dau">
            <h2>Thông báo</h2>
            <button type="button" disabled={!chuaDoc} onClick={() => docHet.mutate()}>
              Đã đọc tất cả
            </button>
          </div>
          <LoiHop loi={q.error ?? doc.error ?? docHet.error} />
          {q.data && !q.data.rows.length ? <p className="mo">Chưa có thông báo.</p> : null}
          <ul className="ds">
            {q.data?.rows.map((t) => (
              <li key={t.id} className={t.da_doc ? undefined : 'moi'}>
                <button
                  type="button"
                  onClick={() => {
                    if (!t.da_doc) doc.mutate(t.id);
                    const duong = duongTuThongBao(t.link);
                    if (duong) {
                      setMo(false);
                      router.push(duong);
                    }
                  }}
                >
                  <strong>
                    <span aria-hidden="true">{bieuTuongThongBao(t.loai)} </span>
                    {t.tieu_de}
                  </strong>
                  {t.noi_dung ? <span>{t.noi_dung}</span> : null}
                  <small className="mo">
                    {thoiDiem(t.created_at)}
                    {t.da_doc ? '' : ' · chưa đọc'}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
