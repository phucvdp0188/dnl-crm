import { Suspense } from 'react';
import { DanhSachKhaoSat } from '../../../features/khao-sat/danh-sach';

export default function Trang() {
  // `useSearchParams` cần ranh giới Suspense khi build.
  return (
    <Suspense>
      <DanhSachKhaoSat />
    </Suspense>
  );
}
