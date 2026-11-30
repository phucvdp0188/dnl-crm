import { Suspense } from 'react';
import { DanhSachViec } from '../../../features/tasks';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachViec />
    </Suspense>
  );
}
