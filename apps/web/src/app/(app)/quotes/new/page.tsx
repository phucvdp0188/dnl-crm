import { Suspense } from 'react';
import { SoanBaoGia } from '../../../../features/quotes';

export default function Trang() {
  return (
    <Suspense>
      <SoanBaoGia />
    </Suspense>
  );
}
