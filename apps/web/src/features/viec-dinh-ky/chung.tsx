'use client';

/** Phần dùng chung của lịch nghĩa vụ, mẫu việc, sinh việc, chứng từ. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { O, OChon } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useMe, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { tabViecDinhKy } from './quy-tac';

export const TRANG_VIEC_DINH_KY = [
  '/compliance-calendar',
  '/task-templates',
  '/recurring-tasks',
  '/document-checklists',
  '/document-receipts',
] as const;

export function TabViecDinhKy() {
  const duong = usePathname();
  const me = useMe();
  return (
    <nav className="tab" aria-label="Các trang việc định kỳ">
      {tabViecDinhKy(me).map((t) => (
        <Link key={t.href} href={t.href} aria-current={duong === t.href ? 'page' : undefined}>
          {t.ten}
        </Link>
      ))}
    </nav>
  );
}

export function OTick({
  ten,
  chon,
  doi,
  disabled,
}: {
  ten: string;
  chon: boolean;
  doi: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="o-tick">
      <input
        type="checkbox"
        checked={chon}
        disabled={disabled}
        onChange={(e) => doi(e.target.checked)}
      />{' '}
      {ten}
    </label>
  );
}

/** Chọn nhiều giá trị bằng ô đánh dấu. Giá trị đang chọn mà không còn trong danh sách vẫn hiện để bỏ. */
export function ChonNhieu({
  ten,
  luaChon,
  chon,
  doi,
  goiY,
}: {
  ten: string;
  luaChon: { ma: string; nhan: string }[];
  chon: readonly string[];
  doi: (v: string[]) => void;
  goiY?: string;
}) {
  const id = useId();
  const la = chon.filter((x) => !luaChon.some((l) => l.ma === x)).map((x) => ({ ma: x, nhan: x }));
  return (
    <fieldset className="rong" aria-describedby={goiY ? id : undefined}>
      <legend>{ten}</legend>
      <div className="ds-tick" role="group" aria-label={ten} tabIndex={0}>
        {[...luaChon, ...la].map((l) => (
          <OTick
            key={l.ma}
            ten={l.nhan}
            chon={chon.includes(l.ma)}
            doi={(c) => doi(c ? [...chon, l.ma] : chon.filter((x) => x !== l.ma))}
          />
        ))}
      </div>
      {goiY ? (
        <small id={id} className="mo">
          {goiY}
        </small>
      ) : null}
    </fieldset>
  );
}

/** Mọi khách trong phạm vi, để đổi id đã lưu thành tên. Chỉ tải khi cần. */
function useMoiKhach(can: boolean) {
  const q = useQuery({
    queryKey: ['customers', 'tat-ca'],
    enabled: can,
    queryFn: async () => {
      const rows: S['Customer'][] = [];
      let cursor: string | undefined;
      do {
        const t = await lay(
          api.GET('/v1/customers', { params: { query: { cursor, limit: 200 } } }),
        );
        rows.push(...t.rows);
        cursor = t.next_cursor ?? undefined;
      } while (cursor);
      return rows;
    },
  });
  return q.data;
}

const tenKhach = (k: { code: string; ten_dn?: string | null }) => `${k.code} · ${k.ten_dn ?? ''}`;

/** Tìm rồi thêm từng khách; danh sách đã chọn có nút bỏ. */
export function ChonNhieuKhach({
  ten,
  chon,
  doi,
  goiY,
}: {
  ten: string;
  chon: readonly string[];
  doi: (v: string[]) => void;
  goiY?: string;
}) {
  const [q, setQ] = useState('');
  const [nhanDaChon, setNhanDaChon] = useState<Record<string, string>>({});
  const tre = useTre(q.trim());
  const kq = useQuery({
    queryKey: ['customers', 'chon', tre],
    queryFn: () =>
      lay(api.GET('/v1/customers', { params: { query: { q: tre || undefined, limit: 20 } } })),
  });
  const tatCa = useMoiKhach(chon.some((id) => !nhanDaChon[id]));
  const nhanCua = (id: string) => {
    const k = tatCa?.find((x) => x.id === id);
    return nhanDaChon[id] ?? (k ? tenKhach(k) : 'Khách đã chọn');
  };
  return (
    <fieldset className="rong">
      <legend>{ten}</legend>
      <div className="luoi-o">
        <O
          ten="Tìm khách hàng"
          type="search"
          placeholder="Gõ tên, mã, SĐT hoặc MST"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
        <OChon
          ten="Thêm khách"
          trong="— Chọn để thêm —"
          value=""
          luaChon={(kq.data?.rows ?? [])
            .filter((k) => !chon.includes(k.id))
            .map((k) => ({ ma: k.id, nhan: tenKhach(k) }))}
          onChange={(e) => {
            const k = kq.data?.rows.find((x) => x.id === e.target.value);
            if (!k) return;
            setNhanDaChon((n) => ({ ...n, [k.id]: tenKhach(k) }));
            doi([...chon, k.id]);
          }}
        />
      </div>
      {chon.length ? (
        <ul className="da-chon">
          {chon.map((id) => (
            <li key={id}>
              <span id={`da-chon-${id}`}>{nhanCua(id)}</span>{' '}
              <button
                type="button"
                // Tên khách không đặt vào `aria-label`: Sentry chép thuộc tính đó khi bấm.
                aria-labelledby={`bo-chon-${id} da-chon-${id}`}
                onClick={() => doi(chon.filter((x) => x !== id))}
              >
                <span aria-hidden="true">✕</span>
                <span className="an" id={`bo-chon-${id}`}>
                  Bỏ
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {goiY ? <small className="mo">{goiY}</small> : null}
    </fieldset>
  );
}
