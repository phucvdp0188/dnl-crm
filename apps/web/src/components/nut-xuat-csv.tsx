'use client';

import { useState } from 'react';
import { API_URL, phien, thanhLoi } from '../lib/api';
import { homNay } from '../lib/dinh-dang';
import { LoiHop } from './ui';

/**
 * Nút "Xuất CSV": gọi đúng điểm xuất của API (`/v1/…:export`) với bộ lọc đang áp dụng. Máy chủ lọc
 * phạm vi, ẩn cột giá vốn khi thiếu GIA_NHAP; web chỉ tải file về. Nhãn cố định, không đưa bộ lọc
 * vào thuộc tính.
 */
export function NutXuatCsv({
  duong,
  loc,
  tep,
}: {
  duong: '/v1/orders:export' | '/v1/quotes:export' | '/v1/contracts:export';
  loc: Record<string, string | undefined>;
  tep: string;
}) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState<Error | null>(null);
  async function tai() {
    setDang(true);
    setLoi(null);
    try {
      const qs = new URLSearchParams(
        Object.entries(loc).filter((e): e is [string, string] => !!e[1]),
      ).toString();
      const res = await phien.fetch(new Request(`${API_URL}${duong}${qs ? `?${qs}` : ''}`));
      if (!res.ok) throw thanhLoi(await res.json().catch(() => null), res.status);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `${tep}-${homNay()}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setLoi(e instanceof Error ? e : new Error('Không xuất được file.'));
    } finally {
      setDang(false);
    }
  }
  return (
    <>
      <button type="button" disabled={dang} onClick={() => void tai()}>
        {dang ? 'Đang xuất…' : 'Xuất CSV'}
      </button>
      <LoiHop loi={loi} />
    </>
  );
}
