import { Suspense } from 'react';
import { TrangHoaHong } from '../../../features/doi-tac/hoa-hong';

export default function Trang() {
  return (
    <Suspense>
      <TrangHoaHong />
    </Suspense>
  );
}
