import { Suspense } from 'react';
import { DanhSachChungTu } from '../../../features/viec-dinh-ky/chung-tu';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachChungTu />
    </Suspense>
  );
}
