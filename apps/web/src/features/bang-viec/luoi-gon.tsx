'use client';

/** Lưới gọn: khách × nhóm việc, mỗi ô một ký hiệu; chạm ô để xem các cột của nhóm. */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { HopThoai } from '../../components/ui';
import type { S } from '../../lib/kieu';
import { O_GON, o_gon, viecTrongNhom } from './quy-tac';

type Hang = S['WorkBoard']['hang'][number];
type Nhom = S['WorkBoard']['nhom'][number] & { cot: S['WorkBoard']['cot'] };

export function LuoiGon({
  hang,
  nhom,
  moTa,
  veO,
  dangMo,
}: {
  hang: Hang[];
  nhom: Nhom[];
  moTa: string;
  /** Vẽ một ô ma trận; `dong` đóng hộp nhóm trước khi mở hộp duyệt việc. */
  veO: (h: Hang, c: S['WorkBoard']['cot'][number], dong: () => void) => ReactNode;
  dangMo?: ReactNode;
}) {
  const [chon, setChon] = useState<{ khach: string; nhom: string } | null>(null);
  const h = hang.find((x) => x.khach_hang_id === chon?.khach);
  const g = nhom.find((x) => x.id === chon?.nhom);
  return (
    <>
      <div
        className="bang-khung"
        role="region"
        aria-label="Lưới gọn khách và nhóm việc"
        tabIndex={0}
      >
        <table className="luoi-gon">
          <caption className="an">{moTa}</caption>
          <thead>
            <tr>
              <th scope="col" className="khach">
                Khách hàng
              </th>
              {nhom.map((x) => (
                <th key={x.id} scope="col">
                  {x.ten}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hang.map((r) => (
              <tr key={r.khach_hang_id}>
                <th scope="row" className="khach">
                  <Link href={`/customers/${r.khach_hang_id}`}>{r.ten_khach_hang}</Link>
                  <small className="mo">
                    xong {r.xong}/{r.tong}
                  </small>
                </th>
                {nhom.map((x) => {
                  const cac = viecTrongNhom(r, x.cot);
                  const st = o_gon(cac.map((v) => v.o.st));
                  const { dau, nhan, mau } = O_GON[st];
                  const lop = `o-gon mau-${mau}`;
                  const noi = `${r.ten_khach_hang}, ${x.ten}: ${nhan}`;
                  return (
                    <td key={x.id}>
                      {cac.length ? (
                        <button
                          type="button"
                          className={lop}
                          title={`${x.ten}: ${nhan}`}
                          onClick={() => setChon({ khach: r.khach_hang_id, nhom: x.id })}
                        >
                          <span aria-hidden="true">{dau}</span>
                          <span className="an">{noi}</span>
                        </button>
                      ) : (
                        <span className={lop}>
                          <span aria-hidden="true">{dau}</span>
                          <span className="an">{noi}</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="chu-giai-gon mo">
        {Object.values(O_GON).map((x) => (
          <span key={x.dau}>
            <span className={`o-gon mau-${x.mau}`} aria-hidden="true">
              {x.dau}
            </span>{' '}
            {x.nhan}
          </span>
        ))}
      </p>
      <HopThoai
        ten={h && g ? `${g.ten} – ${h.ten_khach_hang}` : 'Việc trong nhóm'}
        mo={!!(h && g)}
        dong={() => setChon(null)}
      >
        {h && g ? (
          <ul className="ds-o-gon">
            {viecTrongNhom(h, g.cot).map(({ c }) => (
              <li key={c.id}>
                <span>{c.ten}</span>
                {veO(h, c, () => setChon(null))}
              </li>
            ))}
          </ul>
        ) : null}
      </HopThoai>
      {dangMo}
    </>
  );
}
