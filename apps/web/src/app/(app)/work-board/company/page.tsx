import { Suspense } from 'react';
import { TrangToanCongTy } from '../../../../features/bang-viec/nhom';

export default function Trang() {
  return (
    <Suspense>
      <TrangToanCongTy />
    </Suspense>
  );
}
