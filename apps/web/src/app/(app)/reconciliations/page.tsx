import { Suspense } from 'react';
import { DanhSachDoiChieu } from '../../../features/cong-no/doi-chieu';

export default function Trang() {
  return (
    <Suspense>
      <DanhSachDoiChieu />
    </Suspense>
  );
}
