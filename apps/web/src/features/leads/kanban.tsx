'use client';

import type { GiaiDoan } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { Nhan, NutHop, O, Tai, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useTre } from '../../lib/hooks';
import { useChuyenGiaiDoan } from './chuyen-giai-doan';
import { FormCoHoi } from './form';

const LOAI_KEO = 'application/x-dnl-co-hoi';

export function Kanban() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [nguoi, setNguoi] = useState('');
  const [cuaToi, setCuaToi] = useState(false);
  const [thaVao, setThaVao] = useState<GiaiDoan | null>(null);
  const tre = useTre(q.trim());
  const chuyen = useChuyenGiaiDoan();
  const bang = useQuery({
    queryKey: ['leads', tre, nguoi, cuaToi],
    queryFn: () =>
      lay(
        api.GET('/v1/leads', {
          params: {
            query: {
              q: tre || undefined,
              nguoi_phu_trach: nguoi || undefined,
              cua_toi: cuaToi ? 'true' : undefined,
            },
          },
        }),
      ),
    placeholderData: (cu) => cu,
  });

  return (
    <>
      <TieuDe ten="Cơ hội" phu="Kéo thẻ sang cột khác hoặc dùng ô “Giai đoạn” để đổi.">
        <NutHop nut="Thêm cơ hội" chinh>
          {(dong) => (
            <FormCoHoi
              xong={(l) => {
                dong();
                router.push(`/leads/${l.id}`);
              }}
            />
          )}
        </NutHop>
      </TieuDe>
      <div className="loc">
        <O ten="Tìm" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <ChonNhanVien ten="Người phụ trách" trong="Tất cả" giaTri={nguoi} doi={setNguoi} />
        <label>
          <input type="checkbox" checked={cuaToi} onChange={(e) => setCuaToi(e.target.checked)} />
          Chỉ của tôi
        </label>
      </div>
      {chuyen.hop}
      <Tai q={bang}>
        {(d) => (
          <div className="kanban">
            {(d.giai_doan as GiaiDoan[]).map((gd) => {
              const tong = (d.tong as Record<string, { so: number; gia_tri: number }>)[gd];
              return (
                <section
                  key={gd}
                  className={thaVao === gd ? 'cot tha-vao' : 'cot'}
                  aria-label={`Cột ${nhan('GD_CH', gd)}`}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes(LOAI_KEO)) return;
                    e.preventDefault();
                    setThaVao(gd);
                  }}
                  onDragLeave={() => setThaVao((x) => (x === gd ? null : x))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setThaVao(null);
                    const [id, tu] = e.dataTransfer.getData(LOAI_KEO).split('|');
                    if (id && tu !== gd) chuyen.chuyen(id, gd);
                  }}
                >
                  <h2>
                    {nhan('GD_CH', gd)} <Nhan>{tong?.so ?? 0}</Nhan>
                  </h2>
                  <p className="mo">{tien(tong?.gia_tri ?? 0)}</p>
                  <ul>
                    {d.rows
                      .filter((r) => r.giai_doan === gd)
                      .map((r) => (
                        <li
                          key={r.id}
                          className="the-ch"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(LOAI_KEO, `${r.id}|${gd}`);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                        >
                          <Link id={`ch-${r.id}`} href={`/leads/${r.id}`} draggable={false}>
                            {r.ten_ch ?? r.code}
                          </Link>
                          <small>
                            {[r.ten_dn ?? r.ten_dn_moi, r.ten_lien_he].filter(Boolean).join(' · ')}
                          </small>
                          <small className="mo">
                            {tien(r.gia_tri_du_kien)} · {r.ten_nguoi_phu_trach ?? 'Chưa giao'}
                          </small>
                          {r.ngay_hen_tiep ? (
                            <small>
                              <Nhan mau={r.qua_hen_tiep ? 'xau' : 'thuong'}>
                                Hẹn {ngay(r.ngay_hen_tiep)}
                              </Nhan>
                            </small>
                          ) : null}
                          <select
                            // Tên cơ hội chỉ nối qua id, không nằm trong `aria-label`: Sentry chép thuộc tính đó khi bấm.
                            aria-label="Giai đoạn"
                            aria-describedby={`ch-${r.id}`}
                            value={gd}
                            disabled={chuyen.dangGui}
                            onChange={(e) => chuyen.chuyen(r.id, e.target.value as GiaiDoan)}
                          >
                            {luaChon('GD_CH').map((l) => (
                              <option key={l.ma} value={l.ma}>
                                {l.nhan}
                              </option>
                            ))}
                          </select>
                        </li>
                      ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </Tai>
    </>
  );
}
