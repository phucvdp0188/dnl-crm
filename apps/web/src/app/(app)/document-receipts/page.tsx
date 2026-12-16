import { Suspense } from 'react';
import { TrangNhanChungTu } from '../../../features/viec-dinh-ky/nhan-chung-tu';

export default function Trang() {
  return (
    <Suspense>
      <TrangNhanChungTu />
    </Suspense>
  );
}
