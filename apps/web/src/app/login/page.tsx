import { Suspense } from 'react';
import { DangNhap } from '../../features/auth/dang-nhap';

export default function Trang() {
  return (
    <Suspense>
      <DangNhap />
    </Suspense>
  );
}
