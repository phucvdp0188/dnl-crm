import { Suspense } from 'react';
import { DanhSachCongNo } from '../../../features/cong-no';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachCongNo />
    </Suspense>
  );
}
