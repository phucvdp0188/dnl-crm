import { Suspense } from 'react';
import { TrangHoSo } from '../../../features/ho-so';

export default function Trang() {
  return (
    <Suspense>
      <TrangHoSo />
    </Suspense>
  );
}
