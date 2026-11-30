import { Suspense } from 'react';
import { DanhSachDon } from '../../../features/orders';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachDon />
    </Suspense>
  );
}
