import { Suspense } from 'react';
import { TrangBangViec } from '../../../features/bang-viec/bang';

export default function Trang() {
  return (
    <Suspense>
      <TrangBangViec />
    </Suspense>
  );
}
