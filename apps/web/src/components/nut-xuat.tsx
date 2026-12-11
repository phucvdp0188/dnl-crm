'use client';

import { useState } from 'react';
import { taiXuong } from '../lib/xuat';
import { taoXlsx, type TrangTinh } from '../lib/xlsx';
import { LoiHop } from './ui';

/**
 * Nút "Xuất Excel" dùng chung. `dung` lấy dữ liệu bằng chính các lệnh gọi (bộ lọc, quyền) của màn hình
 * rồi trả tên file và các sheet; nút chỉ dựng file và tải xuống. Nhãn cố định: không đưa tên khách,
 * tên người hay bộ lọc vào thuộc tính nào (Sentry chép `aria-label` khi bấm).
 */
export function NutXuat({ dung }: { dung: () => Promise<{ tep: string; trang: TrangTinh[] }> }) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState<Error | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={dang}
        onClick={() => {
          setDang(true);
          setLoi(null);
          dung()
            .then(({ tep, trang }) => taiXuong(taoXlsx(trang), tep))
            .catch((e: unknown) =>
              setLoi(e instanceof Error ? e : new Error('Không xuất được file.')),
            )
            .finally(() => setDang(false));
        }}
      >
        {dang ? 'Đang xuất…' : 'Xuất Excel'}
      </button>
      <LoiHop loi={loi} />
    </>
  );
}
