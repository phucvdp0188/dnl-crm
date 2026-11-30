import { Suspense } from 'react';
import { DanhSachBaoGia } from '../../../features/quotes';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachBaoGia />
    </Suspense>
  );
}
