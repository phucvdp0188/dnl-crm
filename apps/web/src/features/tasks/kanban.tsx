'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LoiHop, Nhan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, ngay } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

type TtCv = S['TaskStatus']['trang_thai'];
const LOAI_KEO = 'application/x-dnl-cong-viec';

/** Cột theo trạng thái; kéo thả hoặc ô chọn (điện thoại, bàn phím). Máy chủ quyết định có được đổi. */
export function KanbanViec({ rows }: { rows: S['TaskListItem'][] }) {
  const duocSua = useQuyen()('CV_SUA');
  const [thaVao, setThaVao] = useState<string | null>(null);
  const m = useGhi((v: { id: string; version: number; trang_thai: TtCv }, khoa) =>
    lay(
      api.POST('/v1/tasks/{id}:move-status', {
        params: {
          path: { id: v.id },
          header: { 'Idempotency-Key': khoa, 'If-Match': `"${v.version}"` },
        },
        body: { trang_thai: v.trang_thai },
      }),
    ),
  );
  const chuyen = (id: string, trang_thai: TtCv) => {
    const r = rows.find((x) => x.id === id);
    if (!r || r.trang_thai === trang_thai || m.isPending) return;
    m.mutate({ id, version: r.version, trang_thai });
  };
  const cacTrangThai = luaChon('TT_CV');

  return (
    <>
      <LoiHop loi={m.error} />
      <div className="kanban">
        {cacTrangThai.map((cot) => {
          const ds = rows.filter((r) => r.trang_thai === cot.ma);
          return (
            <section
              key={cot.ma}
              className={thaVao === cot.ma ? 'cot tha-vao' : 'cot'}
              aria-label={`Cột ${cot.nhan}`}
              onDragOver={(e) => {
                if (!duocSua || !e.dataTransfer.types.includes(LOAI_KEO)) return;
                e.preventDefault();
                setThaVao(cot.ma);
              }}
              onDragLeave={() => setThaVao((x) => (x === cot.ma ? null : x))}
              onDrop={(e) => {
                e.preventDefault();
                setThaVao(null);
                chuyen(e.dataTransfer.getData(LOAI_KEO), cot.ma as TtCv);
              }}
            >
              <h2>
                {cot.nhan} <Nhan>{ds.length}</Nhan>
              </h2>
              <ul>
                {ds.map((r) => (
                  <li
                    key={r.id}
                    className="the-ch"
                    draggable={duocSua}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(LOAI_KEO, r.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                  >
                    <Link id={`cv-${r.id}`} href={`/tasks/${r.id}`} draggable={false}>
                      {r.tieu_de ?? r.code}
                    </Link>
                    <small>{r.ten_khach_hang ?? '—'}</small>
                    <small className="mo">
                      {r.ten_nguoi_thuc_hien ?? 'Chưa giao'}
                      {r.checklist_tong ? ` · Đầu mục ${r.checklist_xong}/${r.checklist_tong}` : ''}
                    </small>
                    {r.han_xu_ly ? (
                      <small>
                        <Nhan mau={r.qua_han ? 'xau' : 'thuong'}>Hạn {ngay(r.han_xu_ly)}</Nhan>
                      </small>
                    ) : null}
                    {duocSua ? (
                      <select
                        // Tiêu đề chỉ nối qua id, không nằm trong `aria-label`: Sentry chép thuộc tính đó khi bấm.
                        aria-label="Trạng thái việc"
                        aria-describedby={`cv-${r.id}`}
                        value={r.trang_thai ?? ''}
                        disabled={m.isPending}
                        onChange={(e) => chuyen(r.id, e.target.value as TtCv)}
                      >
                        {cacTrangThai.map((l) => (
                          <option key={l.ma} value={l.ma}>
                            {l.nhan}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
