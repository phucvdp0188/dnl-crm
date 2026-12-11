import { Suspense } from 'react';
import { DanhSachHopDong } from '../../../features/contracts';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachHopDong />
    </Suspense>
  );
}
