import { Suspense } from 'react';
import { TrangNhom } from '../../../../features/bang-viec/nhom';

export default function Trang() {
  return (
    <Suspense>
      <TrangNhom />
    </Suspense>
  );
}
