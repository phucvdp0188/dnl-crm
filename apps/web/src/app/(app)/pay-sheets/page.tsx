import { Suspense } from 'react';
import { TrangLuong } from '../../../features/luong';

export default function Trang() {
  return (
    <Suspense>
      <TrangLuong />
    </Suspense>
  );
}
