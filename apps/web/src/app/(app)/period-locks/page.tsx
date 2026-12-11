import { Suspense } from 'react';
import { TrangKhoaSo } from '../../../features/bang-viec/khoa-so';

export default function Trang() {
  return (
    <Suspense>
      <TrangKhoaSo />
    </Suspense>
  );
}
