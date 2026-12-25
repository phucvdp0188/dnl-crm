'use client';

import { useState } from 'react';
import { truongDoi } from './thay-doi-form';

/**
 * Bản đang sửa của một bản ghi có `version`. `goc` là bản form dựa vào (If-Match); chỉ trường khác `goc`
 * được gửi. Bản mới từ máy chủ tự thay khi chưa sửa gì; đang sửa dở thì giữ, để `XungDotPhienBan` hỏi.
 */
export function useBanNhap<R extends { version: number }, V extends object>(
  moi: R,
  tu: (r: R) => V,
) {
  const [tt, setTt] = useState(() => ({ goc: moi, v: tu(moi) }));
  const doi = truongDoi(tu(tt.goc), tt.v);
  const daDoi = Object.keys(doi).length > 0;
  if (moi.version > tt.goc.version && !daDoi) setTt({ goc: moi, v: tu(moi) });
  return {
    goc: tt.goc,
    v: tt.v,
    doi,
    daDoi,
    dat: <K extends keyof V>(k: K, gt: V[K]) => setTt((x) => ({ ...x, v: { ...x.v, [k]: gt } })),
    /** Lưu xong: form theo đúng bản máy chủ trả về. */
    nhan: (kq: R) => setTt({ goc: kq, v: tu(kq) }),
    /** Lấy bản mới làm gốc nhưng giữ phần đã nhập. */
    giuPhanDaNhap: () => setTt({ goc: moi, v: { ...tu(moi), ...doi } }),
  };
}
