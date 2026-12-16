import { Suspense } from 'react';
import { TrangZalo } from '../../../../features/zalo/cai-dat';

export default function Trang() {
  return (
    <Suspense>
      <TrangZalo />
    </Suspense>
  );
}
