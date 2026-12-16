'use client';

import Link from 'next/link';
import { The } from '../../components/ui';
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { dongThoiGian, type DongThoiGian } from './quy-tac';

const mauThanh = (d: DongThoiGian): string =>
  d.trang_thai === 'hoan_thanh' ? 'xong' : d.qua_han ? 'tre' : d.trang_thai === 'huy' ? 'bo' : '';

/** Mỗi việc một thanh từ ngày bắt đầu đến hạn; xếp dọc nên không cuộn ngang trên điện thoại. */
export function DongThoiGianDuAn({ rows }: { rows: S['TaskListItem'][] }) {
  if (!rows.length) return null;
  return (
    <The ten="Dòng thời gian">
      <details open>
        <summary>{rows.length} bước</summary>
        <ol className="ds dtg" aria-label="Các bước theo thời gian">
          {dongThoiGian(rows).map((d) => (
            <li key={d.id}>
              <div>
                {d.buoc}. <Link href={`/tasks/${d.id}`}>{d.ten}</Link>
              </div>
              <small className="mo">
                {d.bat_dau || d.han
                  ? `Bắt đầu ${ngay(d.bat_dau)} · Hạn ${ngay(d.han)}`
                  : 'Chưa có ngày'}{' '}
                · {nhan('TT_CV', d.trang_thai)}
                {d.qua_han ? ' · Quá hạn' : ''}
                {d.cho.length ? ` · Chờ bước ${d.cho.join(', ')}` : ''}
              </small>
              {d.trai === null ? null : (
                <div className="dtg-nen" aria-hidden="true">
                  <div
                    className={`dtg-thanh ${mauThanh(d)}`}
                    style={{ marginLeft: `${d.trai}%`, width: `${d.rong}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      </details>
    </The>
  );
}
