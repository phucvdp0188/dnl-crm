'use client';

import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { NutHop } from '../../components/ui';
import { phanTichTien } from '../../lib/dinh-dang';

/** Bộ lọc theo khách: ô tìm và chọn có sẵn, thêm nút bỏ lọc. */
export function LocKhach({ giaTri, doi }: { giaTri: string; doi: (id: string) => void }) {
  return (
    <div className="o rong">
      <ChonKhach ten="Lọc theo khách" giaTri={giaTri} doi={doi} />
      {giaTri ? (
        <button type="button" onClick={() => doi('')}>
          Bỏ lọc khách
        </button>
      ) : null}
    </div>
  );
}

/** Ô tiền gõ tay → số; `loi` khi có chữ không phải số. Rỗng là `null`. */
export function soTien(s: string): { v: number | null; loi: boolean } {
  const p = phanTichTien(s);
  return p.loi ? { v: null, loi: true } : { v: p.gia_tri, loi: false };
}

/** Nút xóa mềm có hỏi lại. */
export function NutXoaDong({
  ten,
  dangGui,
  loi,
  xoa,
}: {
  ten: string;
  dangGui: boolean;
  loi: Error | null;
  xoa: () => void;
}) {
  const [x, setX] = useState(0);
  return (
    <NutHop nut="Xóa" ten={ten} nguyHiem>
      {(dong) => (
        <div>
          <p>Dòng này sẽ bị xóa khỏi danh sách (xóa mềm, vẫn còn trong nhật ký). Tiếp tục?</p>
          {loi ? (
            <p role="alert" className="bao loi">
              {loi.message}
            </p>
          ) : null}
          <div className="nhom-nut">
            <button
              type="button"
              className="nguy-hiem"
              disabled={dangGui}
              onClick={() => {
                setX(x + 1);
                xoa();
              }}
            >
              {dangGui ? 'Đang xóa…' : 'Xóa dòng này'}
            </button>
            <button type="button" onClick={dong}>
              Hủy
            </button>
          </div>
        </div>
      )}
    </NutHop>
  );
}
