'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { LoiApi, phien } from '../lib/api';

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            // Lỗi 4xx thử lại cũng vô ích.
            retry: (lan, loi) =>
              lan < 2 && !(loi instanceof LoiApi && loi.status >= 400 && loi.status < 500),
          },
        },
      }),
  );

  useEffect(() => {
    // Đăng xuất hoặc đổi người thì bỏ mọi dữ liệu đã tải của người trước.
    let cu: string | null = null;
    const bo = phien.theoDoi(() => {
      const p = phien.doc();
      const moi = p.trang_thai === 'da_dang_nhap' ? p.me.id : null;
      if (cu && cu !== moi) qc.clear();
      cu = moi;
    });
    // Trang công khai không cần phiên: không gọi refresh bằng cookie của nhân viên.
    if (!/^\/(bao-gia|doi-chieu|duyet-bao-cao|khao-sat)\//.test(window.location.pathname))
      void phien.lamMoi();
    return bo;
  }, [qc]);

  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
