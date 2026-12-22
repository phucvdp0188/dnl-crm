import { Suspense } from 'react';
import { DanhSachPhieuThu } from '../../../features/cong-no/phieu-thu';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachPhieuThu />
    </Suspense>
  );
}
